import type { CoverageOutlet } from '../../../lib/event-thread.mts';
import { fetchThreadPart } from '../../../lib/event-thread-api';
import { matchEvidence } from '../../../lib/evidence-match.mts';
import { loadTopics } from '../../../lib/evidence-source.mts';
import type { EvidenceResponse } from '../../../lib/evidence-types.mts';
import { evidenceWindow } from '../../../lib/evidence-window.mts';
import { createSharedFetch } from '../../../lib/shared-fetch.mts';

const shared = createSharedFetch(16);
const starts: number[] = [];
let active = 0;

async function evidence(id: string): Promise<EvidenceResponse> {
  // Also cap cold thread scans when all source days are already cached.
  const now = Date.now();
  while (starts.length && starts[0] <= now - 60_000) starts.shift();
  if (active >= 3 || starts.length >= 60) throw new Error('Busy');
  starts.push(now);
  active++;
  try {
    const coverage = await fetchThreadPart<{ byOutlet: CoverageOutlet[] }>(id, '/coverage', AbortSignal.timeout(5000));
    if (!coverage) throw new Error('Coverage unavailable');
    const { articles, dates, truncated } = evidenceWindow(coverage.byOutlet);
    const { topics, status, stale } = await loadTopics(dates);
    return { ...matchEvidence(articles, topics), dates, status, stale, truncated };
  } finally {
    active--;
  }
}

// Same-origin supplement for the event reader. Neither SSR nor the v1 API
// waits for the cross-site comparison or changes the stored event thread.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (!/^[1-9]\d{0,9}$/.test(id)) return new Response(null, { status: 400, headers });
  try {
    return Response.json(await shared(id, 60_000, () => evidence(id)), { headers });
  } catch {
    // Failed requests are evicted so the reader can try again.
    return new Response(null, { status: 503, headers });
  }
}
