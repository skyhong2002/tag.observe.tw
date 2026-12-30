import trafficHosts from '../../../app/data/media-traffic-hosts.json' with { type: 'json' };
import { mediaNames } from './media-names.mts';
import { type NewsSource, resolveCatalogSource, safeWebsiteUrl, type TrafficSource } from './media-traffic.mts';

export interface CrawlComparison {
  generatedAt: string;
  collectionStartedAt: string | null;
  months: string[];
  media: Array<{
    media: string;
    sourceKind: 'publisher' | 'discovery';
    firstAcquiredAt: string | null;
    monthly: Array<{ month: string; articles: number }>;
  }>;
}
export interface TrafficPoint {
  month: string;
  traffic: number | null;
  rawTraffic: number | null;
  growth: number | null;
  adjusted: boolean;
  ambiguous: boolean;
  /** Seeded from the GeneHong sheet (Similarweb in millions, rounded) for a month the worker never fetched. */
  fromSheet?: boolean;
}
/** Mirrors app/src/media-traffic/live.ts TrafficProfile: one month's audience
 *  countries, traffic channels, engagement and ranks from Similarweb. */
export interface TrafficProfile {
  month: string;
  countries: Array<{ code: string; share: number }>;
  channels: Partial<Record<TrafficChannel, number>>;
  bounceRate: number | null;
  pagesPerVisit: number | null;
  timeOnSite: number | null;
  globalRank: number | null;
  countryRank: { code: string; rank: number } | null;
  categoryRank: { category: string; rank: number } | null;
}
export type TrafficChannel =
  | 'Direct'
  | 'SearchOrganic'
  | 'SearchPaid'
  | 'SocialOrganic'
  | 'SocialPaid'
  | 'Referrals'
  | 'Mail'
  | 'DisplayAds'
  | 'GenAi'
  | 'Affiliate';
export const channelLabels: Record<TrafficChannel, string> = {
  Direct: '直接造訪',
  SearchOrganic: '自然搜尋',
  SearchPaid: '付費搜尋',
  SocialOrganic: '社群',
  SocialPaid: '付費社群',
  Referrals: '其他網站連入',
  Mail: '電子郵件',
  DisplayAds: '展示廣告',
  GenAi: '生成式 AI',
  Affiliate: '聯盟行銷',
};
export interface LiveTraffic {
  status: 'pending' | 'ok' | 'partial' | 'blocked' | 'failed';
  checkedAt: string | null;
  error: string | null;
  domains: Array<{
    domain: string;
    fetchedAt: string;
    monthly: Array<{ month: string; visits: number; source?: 'genehong' }>;
    profiles?: Record<string, TrafficProfile>;
  }>;
}
export interface RadarData {
  status: 'unconfigured' | LiveTraffic['status'];
  checkedAt: string | null;
  error: string | null;
  domains: Array<{
    domain: string;
    fetchedAt: string;
    dateStart: string;
    dateEnd: string;
    rank: number | null;
    bucket: number | null;
    bucketLowerBound?: number | null;
    /** Every stored period, oldest first (app/src/media-traffic/history.ts). */
    history?: Array<{ dateEnd: string; rank: number | null; bucket: number | null; bucketLowerBound: number | null }>;
  }>;
}
export interface ComparisonOutlet {
  key: string;
  media: string | null;
  name: string;
  domain: string | null;
  sourceKind: 'publisher' | 'discovery';
  firstAcquiredAt: string | null;
  traffic: TrafficPoint[];
  monthly: Array<{ month: string; articles: number }> | null;
  trafficFetchedAt?: string;
  referenceTraffic?: TrafficPoint[];
  referenceDomain?: string | null;
  radar?: RadarData['domains'][number];
  /** Newest Similarweb profile (countries, channels, engagement, ranks). */
  trafficProfile?: TrafficProfile;
  /** Set when another outlet owns this whole-domain figure (e.g. BBC 中文 under bbc.com); names that outlet. */
  sharedWith?: string;
  /** An admin's correction of Similarweb's Taiwan share (/api/v1/media-taiwan-shares). */
  taiwanOverride?: TaiwanShareOverride;
}
/** Mirrors app/src/media-traffic/taiwan-share.ts. */
export interface TaiwanShareOverride {
  share: number;
  note: string;
  updatedAt: string;
}
export interface ComparisonData {
  months: string[];
  trafficMonths: string[];
  crawlMonths: string[];
  outlets: ComparisonOutlet[];
  collectionStartedAt: string | null;
  generatedAt: string | null;
  trafficSource: 'reference-sheet' | 'similarweb-extension';
  liveTrafficStatus: LiveTraffic['status'] | null;
  liveTrafficCheckedAt: string | null;
  liveTrafficError: string | null;
  referenceMonths: string[];
  radarStatus: RadarData['status'] | null;
  radarCheckedAt: string | null;
  radarError: string | null;
}
const identity = (s: string) => s.replace(/\s/g, '').toLowerCase();
/** Fetch status of the automatic sources (Similarweb, Cloudflare Radar). */
export const sourceStatusLabels = {
  pending: '尚未抓取',
  ok: '抓取完成',
  partial: '部分網域未能更新',
  blocked: '來源拒絕連線',
  failed: '暫時無法取得資料',
  unconfigured: '尚未設定 API Token',
} as const;
/**
 * Taiwan's share of a site's visits. Similarweb lists only the top five
 * countries: when Taiwan is not among them its share is below the smallest
 * listed one, so `below` carries that bound instead of a guessed value.
 */
export function similarwebTaiwanShare(profile: TrafficProfile | undefined): { share: number } | { below: number } | null {
  if (!profile?.countries.length) return null;
  const tw = profile.countries.find((c) => c.code === 'TW');
  return tw ? { share: tw.share } : { below: Math.min(...profile.countries.map((c) => c.share)) };
}
export type TaiwanShare =
  | { share: number; override?: TaiwanShareOverride; similarweb?: ReturnType<typeof similarwebTaiwanShare> }
  | { below: number }
  | null;
/** The share this site uses: an admin's correction when there is one, else Similarweb's. */
export function taiwanShare(profile: TrafficProfile | undefined, override?: TaiwanShareOverride | null): TaiwanShare {
  const similarweb = similarwebTaiwanShare(profile);
  return override ? { share: override.share, override, similarweb } : similarweb;
}
/** Value for sorting: the share; an unknown share outside the top five sorts after
 *  every known one (negative), ordered by its bound. */
export const taiwanSortValue = (tw: TaiwanShare) => (tw == null ? null : 'share' in tw ? tw.share : tw.below - 1);
interface TaiwanVisitEstimate {
  visits: number;
  /** Taiwan outside the top five: `visits` is only an upper bound and does not rank. */
  below?: true;
  /** The bound itself is zero, even before rounding or dividing by articles. */
  zeroBound?: true;
}
/** Estimated Taiwan visits for a month: visits × share. Outside the top five it is
 *  only an upper bound (`below`). */
export function taiwanVisits(visits: number | null | undefined, tw: TaiwanShare): TaiwanVisitEstimate | null {
  if (visits == null || tw == null) return null;
  if ('share' in tw) return { visits: Math.round(visits * tw.share) };
  if (visits === 0 || tw.below === 0) return { visits: 0, below: true, zeroBound: true };
  return { visits: Math.round(visits * tw.below), below: true };
}
/** Articles collected over the past 7 days (app/src/v1/media-stats); `full` once collected for a whole week. */
export interface WeeklyArticles {
  last7d: number;
  full: boolean;
}
/** One outlet's estimated Taiwan readers, for tables outside /media/traffic/. */
export interface TaiwanReaders extends TaiwanVisitEstimate {
  month: string;
  title: string;
  /** Taiwan visits per article published on the measured host; set by withPerArticle. */
  perArticle?: { visits: number; title: string };
  /** Why there is no per-article figure, when the reason is worth showing. */
  perArticleNote?: string;
}
/** Estimated Taiwan visits per media id in the latest traffic month, the same
 *  figure as the 台灣月造訪 column on /media/traffic/. */
export function taiwanReadersByMedia(data: ComparisonData): Record<string, TaiwanReaders> {
  const month = data.trafficMonths.at(-1);
  const out: Record<string, TaiwanReaders> = {};
  if (!month) return out;
  for (const outlet of data.outlets) {
    if (!outlet.media || outlet.sharedWith) continue;
    const tw = taiwanShare(outlet.trafficProfile, outlet.taiwanOverride);
    const readers = taiwanVisits(outlet.traffic.find((p) => p.month === month)?.traffic, tw);
    if (!readers || !tw) continue;
    const basis =
      'share' in tw
        ? `${shortMonth(month)} 月造訪量 × 台灣占比 ${percent(tw.share)}${tw.override ? '（人工修正）' : ''}`
        : `${shortMonth(month)} 台灣不在前五大來源國家，最多約此數`;
    out[outlet.media] = { ...readers, month, title: `Similarweb 估算：${basis}` };
  }
  return out;
}
/** Articles an outlet publishes on the host its visits are measured on (/api/v1/media-output). */
export interface MediaOutput {
  media: string;
  host: string;
  sitemaps: string[];
  /** Taipei date → articles that day per its news sitemaps; finished days only. */
  days: Record<string, number>;
  capped: boolean;
  articles7d: number;
  onHost7d: number;
}
export type DailyOutput = { perDay: number; title: string } | { perDay: null; reason: string };
/** Visits and articles must cover the same pages: below this share of our articles on the measured host, no figure. */
const ON_HOST_MIN = 2 / 3;
const DAY = 86400e3;
/**
 * Articles a day on the measured host: the larger of the news sitemap's daily
 * average over the past week and our own 7-day pace on that host. Both only
 * undercount (the sitemap holds at most 1,000 URLs; we may not collect every
 * section), so the larger is the closer. An empty `counts` means the daily
 * count has not run yet: our whole collection stands in, as before.
 */
export function dailyOutput(
  counts: Record<string, MediaOutput>,
  outlet: Pick<ComparisonOutlet, 'media' | 'domain'>,
  week: WeeklyArticles | undefined,
  now = Date.now(),
): DailyOutput | null {
  const output = outlet.media ? counts[outlet.media] : undefined;
  const domain = outlet.domain;
  if (!Object.keys(counts).length)
    return week?.full && week.last7d > 0
      ? { perDay: week.last7d / 7, title: `本站近 7 天收錄 ${week.last7d.toLocaleString('zh-TW')} 篇 ÷ 7（網域尚未核對）` }
      : null;
  if (!output || !domain || output.host !== domain) return { perDay: null, reason: '流量網域與發稿量統計的網域不同' };
  if (output.articles7d > 0 && output.onHost7d / output.articles7d < ON_HOST_MIN)
    return {
      perDay: null,
      reason: `近 7 天收錄的文章只有 ${percent(output.onHost7d / output.articles7d)} 在 ${output.host}，造訪量和篇數不是同一批頁面`,
    };
  const weekAgo = new Date(now + 8 * 3600e3 - 7 * DAY).toISOString().slice(0, 10);
  const days = Object.entries(output.days).filter(([day]) => day >= weekAgo);
  const sitemap = days.length ? days.reduce((sum, [, n]) => sum + n, 0) / days.length : null;
  const ours = week?.full ? output.onHost7d / 7 : null;
  const perDay = Math.max(sitemap ?? 0, ours ?? 0);
  if (!perDay) return null;
  const parts = [
    sitemap != null &&
      `Google News sitemap 近 ${days.length} 天平均 ${Math.round(sitemap).toLocaleString('zh-TW')} 篇${output.capped ? '（達 1,000 筆上限，可能偏少）' : ''}`,
    ours != null && `本站收錄 ${output.host} 近 7 天 ${output.onHost7d.toLocaleString('zh-TW')} 篇 ÷ 7`,
  ].filter(Boolean);
  return {
    perDay,
    title: `每天約 ${Math.round(perDay).toLocaleString('zh-TW')} 篇：${parts.join('；')}${parts.length > 1 ? '，取較大者' : ''}`,
  };
}
/**
 * Taiwan visits shared out over the month's articles: an index, not readers per
 * article. Visits include the home page, non-news pages and older articles.
 */
export function withPerArticle(readers: TaiwanReaders, daily: DailyOutput | null): TaiwanReaders {
  if (!daily) return readers;
  if (daily.perDay === null) return { ...readers, perArticleNote: daily.reason };
  const days = new Date(Date.UTC(Number(readers.month.slice(0, 4)), Number(readers.month.slice(4)), 0)).getUTCDate();
  const articles = Math.round(daily.perDay * days);
  const title = `${readers.below ? '上限：' : ''}台灣月造訪 ÷ ${shortMonth(readers.month)} 推估 ${articles.toLocaleString('zh-TW')} 篇。${daily.title}。造訪含首頁、非新聞頁與舊文，是相對指數，不是每篇讀者數`;
  return { ...readers, perArticle: { visits: Math.round(readers.visits / articles), title } };
}
/** An unlisted share is still a bound at zero. Keep positive bounds at least one display unit (0.1%). */
export function taiwanBoundText(below: number, style: 'text' | 'symbol' = 'text') {
  if (below === 0) return '上限 0%';
  return `${style === 'symbol' ? '<' : '低於'} ${percent(Math.max(below, 0.001))}`;
}
/** Hover text for a corrected share: Similarweb's own figure and the reason. */
export function overrideTitle(tw: TaiwanShare) {
  if (!tw || !('override' in tw) || !tw.override) return undefined;
  const original =
    tw.similarweb == null ? '無資料' : 'share' in tw.similarweb ? percent(tw.similarweb.share) : taiwanBoundText(tw.similarweb.below);
  return `人工修正（Similarweb 為 ${original}）：${tw.override.note}・${tw.override.updatedAt.slice(0, 10).replaceAll('-', '/')}`;
}
/** Channels with a share, largest first. */
export const channelShares = (profile: TrafficProfile | undefined) =>
  Object.entries(profile?.channels ?? {})
    .filter(([, share]) => share > 0)
    .sort(([, a], [, b]) => b - a) as Array<[TrafficChannel, number]>;
export const percent = (value: number) => `${(value * 100).toLocaleString('zh-TW', { maximumFractionDigits: value < 0.1 ? 1 : 0 })}%`;
const regionNames = new Intl.DisplayNames(['zh-TW'], { type: 'region' });
// The locale's long forms (中國香港特別行政區…) do not fit a bar label.
const shortRegions: Record<string, string> = { HK: '香港', MO: '澳門' };
export const countryName = (code: string) => {
  if (shortRegions[code]) return shortRegions[code];
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
};

/** One-line Radar position: exact rank, a top-N bucket, or outside the largest bucket. */
export const radarText = (radar: ComparisonOutlet['radar'] | null) =>
  radar?.rank != null
    ? `第 ${radar.rank.toLocaleString('zh-TW')} 名`
    : radar?.bucket != null
      ? `前 ${radar.bucket.toLocaleString('zh-TW')} 名`
      : radar?.bucketLowerBound != null
        ? `未入前 ${radar.bucketLowerBound.toLocaleString('zh-TW')} 名`
        : '—';
export const shortMonth = (month: string) => `${month.slice(0, 4)}/${month.slice(4)}`;
export const taipeiMonth = (date: string) => new Date(Date.parse(date) + 8 * 3600e3).toISOString().slice(0, 7).replace('-', '');

/** One publisher per comparison row. Whole-site and news-channel figures must
 * never be added together; use the catalog's explicitly named primary row. */
export function primaryTraffic(rows: TrafficSource[], source?: NewsSource): TrafficSource | null {
  const exact = source ? rows.filter((r) => identity(r.name) === identity(source.name)) : [];
  const candidates = exact.length ? exact : rows.filter((r) => r.traffic !== null);
  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1 && candidates.every((r) => r.traffic === candidates[0].traffic)) return candidates[0];
  return null;
}

export function buildComparison(
  snapshots: Array<{ month: string; sources: TrafficSource[] }>,
  catalog: NewsSource[],
  crawl: CrawlComparison | null,
  /** Outlets removed from the site on request; their spreadsheet rows are dropped too. */
  hidden: ReadonlySet<string> = new Set(),
  live: LiveTraffic | null = null,
  radar: RadarData | null = null,
  taiwanShares: Record<string, TaiwanShareOverride> = {},
): ComparisonData {
  const outlets = new Map<string, ComparisonOutlet>();
  const collected = new Map(crawl?.media.map((m) => [m.media, m]) ?? []);
  for (const snapshot of snapshots) {
    const groups = new Map<string, { rows: TrafficSource[]; source?: NewsSource }>();
    for (const row of snapshot.sources) {
      const source = resolveCatalogSource(row, catalog);
      const key = source?.media ?? `unmapped:${identity(row.name)}`;
      const group = groups.get(key) ?? { rows: [], source };
      group.rows.push(row);
      groups.set(key, group);
    }
    for (const [key, group] of groups) {
      const row = primaryTraffic(group.rows, group.source);
      const acquired = collected.get(key);
      const outlet = outlets.get(key) ?? {
        key,
        media: group.source?.media ?? null,
        name: (group.source && mediaNames[group.source.media]?.name) || group.source?.name || group.rows[0].name,
        domain: null,
        sourceKind: acquired?.sourceKind ?? (['google_news', 'dongtaiwang'].includes(key) ? 'discovery' : 'publisher'),
        firstAcquiredAt: acquired?.firstAcquiredAt ?? null,
        traffic: [],
        monthly: acquired?.monthly ?? (crawl && group.source ? [] : null),
      };
      const domains = [...new Set(group.rows.map((r) => r.domain).filter((domain): domain is string => !!domain))];
      outlet.domain ??= row?.domain ?? (domains.length === 1 ? domains[0] : null);
      const adjusted = !!row && (/\/\s*\d+(?:\.\d+)?\s*$/.test(row.name) || row.notes.some((n) => /^原表流量公式：/.test(n)));
      outlet.traffic.push({
        month: snapshot.month,
        traffic: adjusted ? null : (row?.traffic ?? null),
        rawTraffic: row?.traffic ?? null,
        growth: adjusted ? null : (row?.growth ?? null),
        adjusted,
        ambiguous: row === null && group.rows.some((r) => r.traffic !== null),
      });
      outlets.set(key, outlet);
    }
  }
  for (const entry of crawl?.media ?? []) {
    if (outlets.has(entry.media)) continue;
    const source = catalog.find((s) => s.media === entry.media);
    outlets.set(entry.media, {
      key: entry.media,
      media: entry.media,
      name: mediaNames[entry.media]?.name || source?.name || entry.media,
      domain: null,
      sourceKind: entry.sourceKind,
      firstAcquiredAt: entry.firstAcquiredAt,
      monthly: entry.monthly,
      traffic: [],
    });
  }
  if (live || radar) {
    // Direct source data remains visible even when the crawler API is unavailable
    // and a publisher has never appeared in the reference spreadsheet.
    for (const source of catalog) {
      if (outlets.has(source.media)) continue;
      outlets.set(source.media, {
        key: source.media,
        media: source.media,
        name: mediaNames[source.media]?.name || source.name,
        domain: null,
        sourceKind: ['google_news', 'dongtaiwang'].includes(source.media) ? 'discovery' : 'publisher',
        firstAcquiredAt: null,
        monthly: crawl ? [] : null,
        traffic: [],
      });
    }
  }
  // Display fallback only: preserve the original spreadsheet domain and figures.
  // Crawler-only outlets also have reviewed websites in the name registry.
  for (const outlet of outlets.values()) {
    if (outlet.domain || !outlet.media) continue;
    const source = catalog.find((s) => s.media === outlet.media);
    const website = safeWebsiteUrl(source?.websiteUrl) ?? safeWebsiteUrl(mediaNames[outlet.media]?.sourceUrl);
    outlet.domain = website ? new URL(website).hostname.replace(/^www\./, '') : null;
  }
  const liveByDomain = new Map(live?.domains.map((row) => [row.domain, row]) ?? []);
  const radarByDomain = new Map(radar?.domains.map((row) => [row.domain, row]) ?? []);
  const useLive = live !== null;
  // Similarweb and Radar only measure whole domains. When several outlets sit on one
  // domain, the figure belongs to the one at the site root (or the shortest path);
  // a tie leaves the figure unassigned rather than repeating it on several rows.
  // The host its articles live on (media-traffic-hosts.json), else the catalog's website,
  // else the reviewed one in media-names (outlets the sheet never listed).
  const reviewed = (outlet: ComparisonOutlet) => (outlet.media ? safeWebsiteUrl(mediaNames[outlet.media]?.sourceUrl) : null);
  const articleHost = (outlet: ComparisonOutlet) =>
    outlet.media && outlet.media in trafficHosts.hosts
      ? `https://${trafficHosts.hosts[outlet.media as keyof typeof trafficHosts.hosts].host}/`
      : null;
  const sites = new Map<ComparisonOutlet, URL | null>();
  for (const outlet of outlets.values()) {
    const url = articleHost(outlet) ?? safeWebsiteUrl(catalog.find((s) => s.media === outlet.media)?.websiteUrl) ?? reviewed(outlet);
    sites.set(outlet, url ? new URL(url) : null);
  }
  const official = (outlet: ComparisonOutlet) => sites.get(outlet) ?? null;
  const hostOf = (url: URL) => url.hostname.replace(/^www\./, '');
  const owner = new Map<string, ComparisonOutlet | null>();
  const assignOwners = () => {
    const owners = new Map<string, ComparisonOutlet[]>();
    for (const outlet of outlets.values()) {
      const url = official(outlet);
      if (outlet.sourceKind !== 'publisher' || !url || (outlet.media && hidden.has(outlet.media))) continue;
      owners.set(hostOf(url), [...(owners.get(hostOf(url)) ?? []), outlet]);
    }
    owner.clear();
    for (const [domain, group] of owners) {
      const depth = (o: ComparisonOutlet) => official(o)?.pathname.replace(/\/+$/, '').length ?? 0;
      const best = Math.min(...group.map(depth));
      const top = group.filter((o) => depth(o) === best);
      owner.set(domain, top.length === 1 ? top[0] : null);
    }
  };
  assignOwners();
  // An outlet crawled through a host platform (三星傳媒 on n.yam.com, 路透社 on LINE TODAY)
  // that loses the shared domain is measured on its own reviewed site instead.
  let moved = false;
  for (const outlet of outlets.values()) {
    const url = official(outlet);
    const own = reviewed(outlet);
    if (!url || !own || owner.get(hostOf(url)) === outlet || owner.get(hostOf(url)) === undefined) continue;
    if (hostOf(new URL(own)) === hostOf(url)) continue;
    sites.set(outlet, new URL(own));
    moved = true;
  }
  if (moved) assignOwners();
  const ownsDomain = (outlet: ComparisonOutlet, domain: string) => {
    const holder = owner.get(domain);
    if (holder === undefined || holder === outlet) return true;
    outlet.sharedWith = holder?.name ?? domain;
    return false;
  };
  // Preserve GeneHong's original scope and units before applying official-domain sources.
  for (const outlet of outlets.values()) {
    outlet.referenceTraffic = outlet.traffic;
    outlet.referenceDomain = outlet.domain;
    const domain = official(outlet)?.hostname.replace(/^www\./, '') ?? outlet.domain;
    if (outlet.sourceKind === 'publisher' && domain && ownsDomain(outlet, domain)) outlet.radar = radarByDomain.get(domain);
  }
  if (useLive) {
    for (const outlet of outlets.values()) {
      const website = official(outlet);
      if (website) outlet.domain = website.hostname.replace(/^www\./, '');
      const current =
        outlet.sourceKind === 'publisher' && outlet.domain && ownsDomain(outlet, outlet.domain)
          ? liveByDomain.get(outlet.domain)
          : undefined;
      outlet.trafficFetchedAt = current?.fetchedAt;
      const profileMonths = Object.keys(current?.profiles ?? {}).sort();
      outlet.trafficProfile = profileMonths.length ? current?.profiles?.[profileMonths.at(-1) as string] : undefined;
      outlet.traffic = (current?.monthly ?? []).map((point) => ({
        month: point.month,
        traffic: point.visits,
        rawTraffic: point.visits,
        growth: null,
        adjusted: false,
        ambiguous: false,
        ...(point.source === 'genehong' ? { fromSheet: true } : {}),
      }));
    }
  }
  for (const outlet of outlets.values()) if (outlet.media && taiwanShares[outlet.media]) outlet.taiwanOverride = taiwanShares[outlet.media];
  const trafficMonths = [
    ...new Set(
      useLive
        ? [...outlets.values()].filter((o) => !o.media || !hidden.has(o.media)).flatMap((o) => o.traffic.map((p) => p.month))
        : snapshots.map((s) => s.month),
    ),
  ].sort();
  return {
    months: [...new Set([...trafficMonths, ...(crawl?.months ?? [])])].sort(),
    trafficMonths,
    crawlMonths: crawl?.months ?? [],
    outlets: [...outlets.values()].filter((outlet) => !outlet.media || !hidden.has(outlet.media)),
    collectionStartedAt: crawl?.collectionStartedAt ?? null,
    generatedAt: crawl?.generatedAt ?? null,
    trafficSource: useLive ? 'similarweb-extension' : 'reference-sheet',
    liveTrafficStatus: live?.status ?? null,
    liveTrafficCheckedAt: live?.checkedAt ?? null,
    liveTrafficError: live?.error ?? null,
    referenceMonths: snapshots.map((s) => s.month).sort(),
    radarStatus: radar?.status ?? null,
    radarCheckedAt: radar?.checkedAt ?? null,
    radarError: radar?.error ?? null,
  };
}

/** Zero before collection started is absence of history, not observed silence. */
export function collectionPoint(outlet: ComparisonOutlet, month: string) {
  if (!outlet.monthly || !outlet.firstAcquiredAt) return { articles: null, historical: true };
  const historical = month < taipeiMonth(outlet.firstAcquiredAt);
  const point = outlet.monthly.find((p) => p.month === month);
  return { articles: !point || (historical && point.articles === 0) ? null : point.articles, historical };
}

export function rankValues(outlets: ComparisonOutlet[], value: (outlet: ComparisonOutlet) => number | null) {
  const sorted = outlets
    .map((o) => ({ key: o.key, value: value(o) }))
    .filter((p) => p.value !== null)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  let rank = 0;
  return new Map(
    sorted.map((p, i) => {
      if (i === 0 || p.value !== sorted[i - 1].value) rank = i + 1;
      return [p.key, rank];
    }),
  );
}
