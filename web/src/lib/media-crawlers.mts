export interface MediaCrawler {
  media: string;
  title: string;
  country: string;
  countryCode: string;
  schedule: string;
  totalCollected?: number;
  crawlSchedule?: {
    intervalMinutes: number | null;
    reason: string;
    reviewedAt: string;
    nextEligibleAt: string | null;
    lastStartedAt: string | null;
    running: boolean;
  };
  crawlHealth?: { runs24h: number; failures24h: number; lastFailureAt: string | null };
  sourceKind?: 'discovery' | 'publisher';
  summary?: { total: number; withSummary: number; sources: string[]; exampleId: number | null } | null;
  crawler?: {
    methods: string[];
    transport: string | null;
    body: string;
    lastVerifiedMethod: string | null;
    links: Array<{ label: string; url: string }>;
  };
  /** Official 議題／專題 entry points; absent on older API builds. */
  topics?: MediaTopicSources;
}
export type TopicSourceKind = 'topic' | 'feature' | 'auto';
export interface MediaTopicSources {
  sources: Array<{ url: string; kind: TopicSourceKind; items: number; error?: string }>;
  checkedAt: string | null;
  lastSuccessAt: string | null;
  status: string;
  counts: { topic: number; feature: number };
  rulesUrl?: string;
}
export const topicSourceKindLabels: Record<TopicSourceKind, string> = { topic: '議題', feature: '專題', auto: '自動判定' };
export const topicTotal = (row: MediaCrawler) => (row.topics ? row.topics.counts.topic + row.topics.counts.feature : -1);

export const crawlerGroups = [
  { key: 'methods', label: '抓取方式' },
  { key: 'tools', label: '工具' },
  { key: 'content', label: '收錄內容' },
] as const;
export type CrawlerGroup = (typeof crawlerGroups)[number]['key'];
export type CrawlerFilters = Record<CrawlerGroup, string[]>;
export type CrawlerSort = 'title' | CrawlerGroup | 'topics' | 'code' | 'schedule' | 'totalCollected' | 'nextCrawl' | 'failures';
export const scheduleMinutes = (row: MediaCrawler) =>
  row.schedule === 'off'
    ? null
    : (row.crawlSchedule?.intervalMinutes ??
      (row.schedule === 'hourly' ? 60 : /^every (\d+) min$/.test(row.schedule) ? Number(row.schedule.match(/\d+/)?.[0]) : null));
export const scheduleLabel = (row: MediaCrawler) => {
  const minutes = scheduleMinutes(row);
  return row.schedule === 'off'
    ? '未啟用'
    : minutes === null
      ? '未知'
      : minutes === 60
        ? '每小時'
        : minutes % 60 === 0
          ? `每 ${minutes / 60} 小時`
          : `每 ${minutes} 分鐘`;
};
export type CrawlerState = 'off' | 'none' | 'ok' | 'some' | 'most';
/** How collecting went over the last 24 hours: every run fine, a few failed, or half and more. */
export function crawlerState(row: Pick<MediaCrawler, 'schedule' | 'crawlHealth'>): CrawlerState {
  if (row.schedule === 'off') return 'off';
  const { runs24h = 0, failures24h = 0 } = row.crawlHealth ?? {};
  if (!runs24h) return 'none';
  return !failures24h ? 'ok' : failures24h * 2 < runs24h ? 'some' : 'most';
}
export const crawlerStateLabel: Record<CrawlerState, string> = {
  off: '未啟用',
  none: '尚無紀錄',
  ok: '正常',
  some: '偶有失敗',
  most: '常失敗',
};
export const emptyCrawlerFilters = (): CrawlerFilters => ({ methods: [], tools: [], content: [] });

export function summaryTags(row: MediaCrawler): string[] {
  if (row.sourceKind === 'discovery') return ['見原媒體'];
  if (!row.summary) return ['尚無摘要統計'];
  if (!row.summary.total) return ['期間無文章'];
  if (!row.summary.withSummary) return ['未取得摘要'];
  const labels = row.summary.sources.map((source) => {
    if (source === 'article:selector') return '原文導言';
    if (source.startsWith('meta:') || source.startsWith('jsonld:')) return '文章頁摘要';
    if (source.startsWith('feed:') || source.startsWith('api:')) return '供稿摘要';
    if (source.startsWith('origin:')) return '原始供稿摘要';
    return '來源未記錄／其他';
  });
  return [...new Set(labels.length ? labels : ['來源未記錄／其他'])];
}

const methodLabels: Record<string, string> = {
  '自動探索 RSS／Sitemap／HTML': '自動探索',
  'RSS／Atom／XML feed': 'RSS／Atom',
  'XML Sitemap': 'Sitemap',
  'HTML 選擇器解析': 'HTML 選擇器',
  'HTML 字串標記解析': 'HTML 字串標記',
  '公開 JSON API': 'JSON API',
  'YouTube Atom 影片列表': 'YouTube Atom',
};

export function crawlerTags(row: MediaCrawler): Record<CrawlerGroup, string[]> {
  const transport = row.crawler?.transport;
  const tools: string[] = [];
  if (transport?.includes('Undici')) tools.push('Undici');
  if (transport?.includes('curl')) tools.push(transport.includes('必要時 curl') ? 'curl（備援）' : 'curl');
  if (transport?.includes('Playwright')) tools.push('Playwright');
  if (transport?.includes('Chromium')) tools.push('Chromium');
  const body = row.crawler?.body;
  const content = body === '擷取正文（逐篇驗證）' ? ['正文'] : body === '標題／摘要／影片資料' ? ['標題', '影片資料'] : [body || '未設定'];
  if (row.sourceKind !== 'discovery' && ((row.summary?.withSummary ?? 0) > 0 || (!row.summary && body?.includes('摘要'))))
    content.push('摘要');
  return {
    methods: [...new Set((row.crawler?.methods ?? ['尚無資料']).map((method) => methodLabels[method] ?? method))],
    tools: tools.length ? tools : [transport || '未設定'],
    content,
  };
}

export function selectCrawlers(rows: MediaCrawler[], query: string, filters: CrawlerFilters, sort: CrawlerSort, descending: boolean) {
  const term = query.trim().toLocaleLowerCase();
  const value = (row: MediaCrawler) =>
    sort === 'topics'
      ? String(topicTotal(row) + 1).padStart(6, '0')
      : sort === 'title'
        ? row.title
        : sort === 'code'
          ? (row.crawler?.links.map((link) => link.label).join('、') ?? '')
          : sort === 'schedule'
            ? scheduleLabel(row)
            : sort === 'totalCollected'
              ? String(row.totalCollected ?? '')
              : sort === 'nextCrawl'
                ? (row.crawlSchedule?.nextEligibleAt ?? '')
                : sort === 'failures'
                  ? String(row.crawlHealth?.failures24h ?? '')
                  : crawlerTags(row)[sort].join('、');
  return rows
    .filter((row) => {
      const tags = crawlerTags(row);
      const text = [
        row.title,
        row.media,
        row.country,
        scheduleLabel(row),
        ...(row.crawler?.methods ?? []),
        row.crawler?.transport,
        row.crawler?.body,
        ...Object.values(tags).flat(),
        ...summaryTags(row),
        ...(row.topics?.sources.map((s) => s.url) ?? []),
      ].join(' ');
      return (
        text.toLocaleLowerCase().includes(term) &&
        crawlerGroups.every(({ key }) => !filters[key].length || filters[key].some((tag) => tags[key].includes(tag)))
      );
    })
    .sort((a, b) => {
      let order: number;
      if (sort === 'schedule' || sort === 'totalCollected' || sort === 'nextCrawl' || sort === 'failures') {
        const numeric = (row: MediaCrawler) =>
          sort === 'schedule'
            ? scheduleMinutes(row)
            : sort === 'totalCollected'
              ? (row.totalCollected ?? null)
              : sort === 'failures'
                ? (row.crawlHealth?.failures24h ?? null)
                : row.crawlSchedule?.nextEligibleAt
                  ? Date.parse(row.crawlSchedule.nextEligibleAt)
                  : null;
        const x = numeric(a);
        const y = numeric(b);
        if (x === null && y !== null) return 1;
        if (y === null && x !== null) return -1;
        order = (x ?? 0) - (y ?? 0);
      } else order = value(a).localeCompare(value(b), 'zh-Hant', { numeric: true });
      return (descending ? -order : order) || a.title.localeCompare(b.title, 'zh-Hant') || a.media.localeCompare(b.media);
    });
}
