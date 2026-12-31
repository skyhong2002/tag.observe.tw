import { API_ORIGIN } from './api';

// The article list behind 搜尋新聞 (/search/) and 文章 (/article/): one page of
// /api/v1/articles with its camp and outlet facets.

export type Camp = 'green' | 'other' | 'blue';
export const CAMPS: Array<{ key: Camp; label: string; bar: string; badge: string | null }> = [
  {
    key: 'green',
    label: '偏綠',
    bar: 'bg-emerald-700 text-white',
    badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800',
  },
  { key: 'other', label: '其他', bar: 'bg-zinc-600 text-white', badge: null },
  {
    key: 'blue',
    label: '偏藍',
    bar: 'bg-blue-700 text-white',
    badge: 'bg-blue-50 text-blue-800 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-800',
  },
];
export const RANGES = [
  { days: 1, label: '24 小時' },
  { days: 3, label: '3 天' },
  { days: 7, label: '7 天' },
  { days: 31, label: '近一個月' },
];
export const QUERY_DAYS = [1, 2, 3, 7, 30, 31] as const;
export const PAGE = 30;
/** A period as the page words it, matching the range chips: 過去 24 小時, 過去 3 天, 近一個月. */
export const periodLabel = (days: number) => (days === 1 ? '過去 24 小時' : days === 31 ? '近一個月' : `過去 ${days} 天`);

export interface Hit {
  id: number;
  media: string;
  mediaTitle: string;
  camp: Camp;
  title: string;
  description: string | null;
  url: string;
  image: string | null;
  publishedAt: string;
  datePending: boolean;
  tags: string[];
}
export interface Facets {
  trend?: import('./media-trend.mts').Trend;
  total: number;
  camps: Record<Camp, number>;
  media: Array<{ media: string; count: number }>;
}
export interface SearchResult {
  count: number;
  nextCursor: string | null;
  facets?: Facets;
  articles: Hit[];
}

export const isCamp = (value: string | undefined): value is Camp => CAMPS.some((c) => c.key === value);
export const rangeDays = (value: string | undefined, fallback: number) =>
  RANGES.some((r) => String(r.days) === value) ? Number(value) : fallback;
export const validCursor = (value: string | undefined) => (value && /^\d+_\d+$/.test(value) ? value : null);

/** null when the read failed; 'invalid' when the API refused the filters (asking again will not help). */
export async function queryArticles(params: Record<string, string>): Promise<SearchResult | 'invalid' | null> {
  try {
    const res = await fetch(`${API_ORIGIN}/api/v1/articles?${new URLSearchParams(params)}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 400) return 'invalid';
    return res.ok ? ((await res.json()) as SearchResult) : null;
  } catch {
    return null;
  }
}
export async function searchArticles(params: Record<string, string>): Promise<SearchResult | null> {
  const result = await queryArticles(params);
  return result === 'invalid' ? null : result;
}

/**
 * One listing page plus the facets of the whole match. While one camp is
 * filtered the facets still describe every camp, so they come from a
 * separate one-row request.
 */
export async function fetchArticleListing({
  q,
  tag,
  days,
  hours = (days ?? 1) * 24,
  camp,
  cursor,
  settled = false,
}: {
  q?: string;
  /** Exact tag instead of (or besides) the keyword, as on the tag page. */
  tag?: string;
  days?: number;
  hours?: number;
  camp: Camp | null;
  cursor: string | null;
  /** Leave out articles whose publish time is still only when we found them. */
  settled?: boolean;
}): Promise<{ page: SearchResult | null; facets: Facets | undefined }> {
  const base = { ...(q ? { q } : {}), ...(tag ? { tag } : {}), ...(settled ? { settled: '1' } : {}), hours: String(hours) };
  const facetsParams: Record<string, string> = tag ? { facets: '1', trend: '1' } : { facets: '1' };
  const [page, overall] = await Promise.all([
    searchArticles({
      ...base,
      limit: String(PAGE),
      ...(camp ? { camp } : {}),
      ...(cursor ? { cursor } : {}),
      ...(camp ? {} : facetsParams),
    }),
    camp ? searchArticles({ ...base, limit: '1', ...facetsParams }) : Promise.resolve(null),
  ]);
  return { page, facets: (camp ? overall : page)?.facets };
}

/** How many articles match, without listing them: a one-row request with facets. */
export async function countArticles(params: { q?: string; tag?: string; hours: number }): Promise<number | null> {
  const r = await searchArticles({
    ...(params.q ? { q: params.q } : {}),
    ...(params.tag ? { tag: params.tag } : {}),
    hours: String(params.hours),
    limit: '1',
    facets: '1',
  });
  return r?.facets?.total ?? null;
}
