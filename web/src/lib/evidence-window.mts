import type { CoverageOutlet } from './event-thread.mts';
import type { Article } from './evidence-types.mts';

const HOUR = 3600_000;
const taipeiDay = (ms: number) => new Date(ms + 8 * HOUR).toISOString().slice(0, 10);

function publicLink(value: string) {
  try {
    const url = new URL(value);
    return !url.username && !url.password && (url.protocol === 'https:' || url.protocol === 'http:');
  } catch {
    return false;
  }
}

// Avoid letting a long-running thread's most recent single-tag mentions
// displace its central reports. Don't mutate or retain the shared coverage.
export function evidenceWindow(outlets: CoverageOutlet[], now = Date.now()) {
  const candidates = outlets.flatMap((o) => o.articles.map((a) => ({ a, outlet: o.title || o.media })));
  candidates.sort((x, y) => y.a.hits - x.a.hits || y.a.publishedAt.localeCompare(x.a.publishedAt) || y.a.id - x.a.id);
  const seen = new Set<number>();
  const articles: Article[] = [];
  const days = new Map<string, number>();
  const adjacent = new Set<string>();
  let truncated = false;
  for (const { a, outlet } of candidates) {
    if (seen.has(a.id)) continue;
    if (articles.length === 300) {
      truncated = true;
      break;
    }
    const time = Date.parse(a.publishedAt);
    if (!Number.isSafeInteger(a.id) || a.id <= 0 || !a.title.trim() || !Number.isFinite(time) || !publicLink(a.url)) continue;
    seen.add(a.id);
    articles.push({ id: a.id, title: a.title, url: a.url, publishedAt: a.publishedAt, outlet });
    const day = taipeiDay(time);
    days.set(day, (days.get(day) ?? 0) + 1);
    // With capacity left, include nearby hours across midnight.
    for (const ms of [time + 6 * HOUR, time - 6 * HOUR]) if (ms <= now) adjacent.add(taipeiDay(ms));
  }
  const ranked = [...days.keys()].sort((a, b) => days.get(b)! - days.get(a)! || b.localeCompare(a));
  const dates = [...new Set([...ranked, ...adjacent])].slice(0, 3).sort();
  return { articles, dates, truncated: truncated || days.size > 3 };
}
