import type { CoverageOutlet } from '../../../lib/event-thread.mts';
import { fetchThreadPart } from '../../../lib/event-thread-api';
import { matchEvidence } from '../../../lib/evidence-match.mts';
import { loadTopics } from '../../../lib/evidence-source.mts';
import type { EvidenceResponse } from '../../../lib/evidence-types.mts';
import { evidenceWindow } from '../../../lib/evidence-window.mts';
import { createSharedFetch } from '../../../lib/shared-fetch.mts';

const shared = createSharedFetch(16);
const starts = new Set<{ client: string }>();
let active = 0;
class Limited extends Error {}

// The coverage promise can be shared with SSR in either request order.
// Stop waiting for this reader only, never abort the shared fetch.
async function coverageWithinDeadline(id: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fetchThreadPart<{ byOutlet: CoverageOutlet[] }>(id, '/coverage', 'required'),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Coverage timeout')), 5000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function evidence(id: string, client: string | null): Promise<EvidenceResponse | null> {
  // The gateway forwards cloudflared's cf-connecting-ip, absent on internal
  // requests. Keep at most 60 starts in memory, deleting each after a minute.
  if (client && Array.from(starts).filter((s) => s.client === client).length >= 12) throw new Limited();
  if (active >= 3 || starts.size >= 60) throw new Error('Busy');
  const start = { client: client ?? '' };
  starts.add(start);
  setTimeout(() => starts.delete(start), 60_000).unref();
  active++;
  try {
    const coverage = await coverageWithinDeadline(id);
    if (!coverage) return null;
    const { articles, dates, truncated } = evidenceWindow(coverage.byOutlet);
    const { topics, status, stale } = await loadTopics(dates);
    return { ...matchEvidence(articles, topics), dates, status, stale, truncated };
  } finally {
    active--;
  }
}

// Same-origin supplement for the event reader. Neither SSR nor the v1 API
// waits for the cross-site comparison or changes the stored event thread.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (!/^[1-9]\d{0,9}$/.test(id)) return new Response(null, { status: 400, headers });
  try {
    const result = await shared(
      id,
      60_000,
      () => evidence(id, request.headers.get('cf-connecting-ip')),
      // A busy source may recover immediately. Its own 429/error cooldowns
      // continue to apply even when the comparison is recomputed.
      (data) => data === null || data.status === 'ok' || data.status === 'empty',
    );
    return result ? Response.json(result, { headers }) : new Response(null, { status: 404, headers });
  } catch (error) {
    // Failed requests are evicted so the reader can try again.
    if (error instanceof Limited) return new Response(null, { status: 429, headers: { ...headers, 'Retry-After': '60' } });
    return new Response(null, { status: 503, headers });
  }
}
