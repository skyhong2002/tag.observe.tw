import type { Camp, CoverageOutlet } from './event-thread.mts';

export type Outlet = { media: string; camp: Camp; counts: number[] };
export type Trend = { since: string; until: string; unit: 'hour' | 'day'; outlets: Outlet[] };
export type Metric = 'count' | 'share' | 'within' | 'cumulative';

const HOUR = 3600_000;
const offset = 8 * HOUR;
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

function windowOf({ since, until, unit }: Omit<Trend, 'outlets'>) {
  const step = unit === 'hour' ? HOUR : 24 * HOUR;
  const start = Math.floor((Date.parse(since) + offset) / step) * step - offset;
  const length = Math.ceil((Date.parse(until) - start) / step);
  return { start, step, length };
}

// Coverage has already deduplicated headlines. Use all of it, including the
// reports the event page folds away, independent of timeline pagination.
export function eventTrend({ from, to, byOutlet }: { from: string; to: string; byOutlet: CoverageOutlet[] }): Trend {
  const unit = Date.parse(to) - Date.parse(from) <= 72 * HOUR ? 'hour' : 'day';
  const { start, step, length } = windowOf({ since: from, until: to, unit });
  const outlets = byOutlet.map(({ media, camp, articles }) => {
    const counts = Array<number>(length).fill(0);
    for (const article of articles) {
      const i = Math.floor((Date.parse(article.publishedAt) - start) / step);
      if (i >= 0 && i < length) counts[i]++;
    }
    return { media, camp, counts };
  });
  return { since: from, until: to, unit, outlets };
}

export function comparison(trend: Trend, now: number) {
  const { start, step, length } = windowOf(trend);
  // Skip partial calendar buckets, including any future dates in a date picker.
  const first = Number(start < Date.parse(trend.since));
  const end = Math.min(length, Math.floor((Math.min(now, Date.parse(trend.until)) - start) / step));
  const times = Array.from({ length: end - first }, (_, i) => new Date(start + (i + first) * step).toISOString());
  const outlets = trend.outlets
    .map((o) => ({ ...o, counts: o.counts.slice(first, end) }))
    .filter((o) => sum(o.counts) > 0)
    .sort((a, b) => sum(b.counts) - sum(a.counts) || a.media.localeCompare(b.media));
  return { times, outlets, first, end };
}

export const totals = (rows: Outlet[], n: number) => Array.from({ length: n }, (_, i) => rows.reduce((s, o) => s + o.counts[i], 0));

export function values(metric: Metric, counts: number[], base: number[]) {
  let running = 0;
  return counts.map((n, i) => {
    if (metric === 'count') return n;
    if (metric === 'cumulative') return (running += n);
    return base[i] ? (100 * n) / base[i] : null;
  });
}
