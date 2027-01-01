import type { Camp, CoverageOutlet } from './event-thread.mts';
import colors from './media-colors.json' with { type: 'json' };

export type Outlet = { media: string; camp: Camp; counts: number[] };
export type Trend = { since: string; until: string; unit: 'hour' | 'day'; outlets: Outlet[] };
export type Metric = 'count' | 'share' | 'within' | 'cumulative';

// Select by outlet ID, independent of rank. Only vary the stroke when nearby
// colors would otherwise be hard to distinguish among the selected outlets.
const patterns = [undefined, [8, 4], [2, 3], [8, 3, 2, 3], [5, 3, 2, 3, 2, 3]];
function similarColor(a: string, b: string) {
  const channel = (hex: string, offset: number) => Number.parseInt(hex.slice(offset, offset + 2), 16);
  return Math.hypot(...[1, 3, 5].map((i) => channel(a, i) - channel(b, i))) < 80;
}

export function outletStyles(keys: string[], dark: boolean) {
  const palette: Record<string, string[]> = colors;
  const pairs = keys.map((key) => (Object.hasOwn(palette, key) ? palette[key] : ['#52525b', '#d4d4d8']));
  const styles: { color: string; dash?: number[] }[] = [];
  for (const pair of pairs) {
    // Check both themes so the line pattern survives a theme change.
    const similar = styles.filter((_, i) => pair.some((color, t) => similarColor(color, pairs[i][t])));
    const used = new Set(similar.map((s) => s.dash));
    const unused = patterns.findIndex((pattern) => !used.has(pattern));
    const dash = patterns[unused < 0 ? similar.length % patterns.length : unused];
    styles.push({ color: pair[dark ? 1 : 0], dash });
  }
  return styles;
}

const HOUR = 3600_000;
export const DAY = 24 * HOUR;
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

// The legend counts only the visible period, but a rolling point can still
// include an outlet whose last article predates the first visible bucket.
export function rankedOutlets(rows: Outlet[], first: number) {
  const volume = (o: Outlet) => sum(o.counts.slice(first));
  return rows.filter((o) => sum(o.counts) > 0).sort((a, b) => volume(b) - volume(a) || a.media.localeCompare(b.media));
}

export function comparison(trend: Trend, now: number) {
  const { start, step, length } = windowOf(trend);
  // Skip partial calendar buckets, including any future dates in a date picker.
  const first = Number(start < Date.parse(trend.since));
  const end = Math.min(length, Math.floor((Math.min(now, Date.parse(trend.until)) - start) / step));
  const times = Array.from({ length: end - first }, (_, i) => new Date(start + (i + first) * step).toISOString());
  const outlets = rankedOutlets(
    trend.outlets.map((o) => ({ ...o, counts: o.counts.slice(first, end) })),
    0,
  );
  return { times, outlets, period: { start: start + first * step, end: start + end * step, step } };
}

export const totals = (rows: Outlet[], n: number) => Array.from({ length: n }, (_, i) => rows.reduce((s, o) => s + o.counts[i], 0));

export type Period = { start: number; end: number; step: number };
export type Calculation = 'average' | 'sum' | 'weighted';

// The articles API caps requests at 31 days and automatically selects hourly
// buckets up to 72 hours. Balance the chunks so the final daily chunk isn't
// accidentally hourly. A page can have only a few complete days to fold.
export async function readTrend({ start, end, step }: Period, filters: Record<string, string>, signal: AbortSignal) {
  const length = (end - start) / step;
  const parts = Math.ceil(length / (step === DAY ? 31 : 72));
  const outlets = new Map<string, Outlet>();
  for (let part = 0; part < parts; part++) {
    const first = Math.floor((length * part) / parts);
    const last = Math.floor((length * (part + 1)) / parts);
    const since = new Date(start + first * step).toISOString();
    const until = new Date(start + last * step).toISOString();
    const params = new URLSearchParams({ ...filters, since, until, trend: '1', facets: '1', limit: '1' });
    const response = await fetch('/api/v1/articles?' + params, { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
    const data: Trend | undefined = response.ok ? (await response.json()).facets?.trend : undefined;
    if (!data || data.since !== since || data.until !== until) throw Error('Missing trend');
    const stride = step === DAY && data.unit === 'hour' ? 24 : 1;
    for (const row of data.outlets) {
      if (row.counts.length !== (last - first) * stride) throw Error('Incomplete trend');
      const merged = outlets.get(row.media) ?? { ...row, counts: Array<number>(length).fill(0) };
      for (let i = 0; i < row.counts.length; i++) merged.counts[first + Math.floor(i / stride)] += row.counts[i];
      outlets.set(row.media, merged);
    }
  }
  return [...outlets.values()];
}

export function values(metric: Metric, counts: number[], base: number[], first = 0, width = 1, calc: Calculation = 'average') {
  let running = 0;
  return counts.slice(first).map((n, i) => {
    if (metric === 'cumulative') return (running += n);
    const end = first + i + 1;
    if (end < width) return null;
    if (metric === 'within' && calc === 'average') {
      let total = 0;
      let periods = 0;
      for (let j = end - width; j < end; j++) {
        if (!base[j]) continue;
        total += (100 * counts[j]) / base[j];
        periods++;
      }
      return periods ? total / periods : null;
    }
    const numerator = sum(counts.slice(end - width, end));
    if (metric === 'count') return calc === 'average' ? numerator / width : numerator;
    // A window's share is weighted by the corresponding volume, so small
    // denominators do not carry as much weight as a whole day of coverage.
    const denominator = sum(base.slice(end - width, end));
    return denominator ? (100 * numerator) / denominator : null;
  });
}

export function formatTrend(n: number | null, ratio: boolean) {
  if (n == null) return '—';
  return ratio ? n.toFixed(1) + '%' : n.toLocaleString('zh-TW', { maximumFractionDigits: 2 });
}
