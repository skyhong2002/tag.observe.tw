import Link from 'next/link';
import { redirect } from 'next/navigation';
import CountryFlag from '@/components/CountryFlag';
import EmptyState from '@/components/EmptyState';
import FilterChips from '@/components/FilterChips';
import MediaHoverLink from '@/components/MediaHoverLink';
import MediaIcon from '@/components/MediaIcon';
import { campChip, externalTag, isLeaningTag, tagChip } from '@/components/MediaTagChips';
import MethodLink from '@/components/MethodLink';
import PhoneDisclosure from '@/components/PhoneDisclosure';
import SectionTabs from '@/components/SectionTabs';
import SortIndicator from '@/components/SortIndicator';
import TableScroller, { RowDetails } from '@/components/TableScroller';
import { API_ORIGIN, taipei } from '@/lib/api';
import { taiwanVisitsText } from '@/lib/media-traffic.mts';
import { PageDataError } from '@/lib/pages';
import { pageMetadata } from '@/lib/seo.mts';
import { table } from '@/lib/table-styles';
import { shortDay, taipeiDayKey } from '@/lib/taipei-time';
import { shortMonth, type TaiwanReaders } from '@/lib/traffic-comparison.mts';
import { loadTaiwanReaders } from './traffic/load';

export const revalidate = 120;
export const metadata = pageMetadata(
  '/media/',
  '媒體收錄概況',
  '查看本站追蹤的新聞媒體、近期收錄篇數與更新狀態，進入各媒體頁探索報導、關鍵字及媒體關係。',
  true,
);

type Status = 'ok' | 'stale' | 'failing' | 'disabled';
type Camp = 'blue' | 'green' | 'other';
const CAMPS: Record<Exclude<Camp, 'other'>, { label: string; short: string }> = {
  blue: {
    label: '偏藍',
    short: '偏藍',
  },
  green: {
    label: '偏綠',
    short: '偏綠',
  },
};
// Readership of the collected edition (app/data/media-scope.json), in the
// order the filter lists them.
const SCOPE_ORDER = ['tw', 'tw-gov', 'tw-foreign', 'intl-zh', 'hkmo', 'sgmy', 'overseas-zh', 'zh-special', 'cn', 'foreign'];
interface MediaScope {
  scope: string;
  scopeLabel: string;
  language: string;
  languageLabel: string;
  coverage: string | null;
}
const discoveryBadge =
  'shrink-0 whitespace-nowrap rounded bg-amber-50 px-1.5 py-px text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800';
interface MediaRow {
  media: string;
  sourceKind?: 'discovery' | 'publisher';
  title: string;
  country: string;
  countryCode: string;
  scope?: MediaScope | null;
  icon: string | null;
  category: string | null;
  categoryLabel: string | null;
  /** Tags from site.observe.tw (the outlet's domains together); the camp is separate. */
  labels: Array<{ key: string; label: string }>;
  tagDomains?: string[];
  camp: Camp;
  schedule: string;
  today: number;
  last24h: number;
  last7d: number;
  collectingSince: string | null;
  pendingDate: number;
  taggedShare24h: number | null;
  lastArticle: string | null;
  lastCrawlOk: string | null;
  status: Status;
  /** Joined from /media/traffic/'s load, not part of /api/v1/media-stats. */
  readers?: TaiwanReaders;
}
interface Stats {
  generatedAt: string;
  todayStart: string;
  totals: {
    today: number;
    last24h: number;
    publishingMedia24h: number;
    activeSources: number;
    disabledSources: number;
    pendingDate: number;
    taggedShare24h: number | null;
    statusCounts: Record<Status, number>;
  };
  media: MediaRow[];
}

// Status palette is reserved for state; every status also has an icon and a label.
const STATUS: Record<Status, { label: string; color: string; path: string }> = {
  ok: { label: '正常', color: 'currentColor', path: 'M5 10.5l3 3 7-7' },
  stale: { label: '無近期文章', color: 'currentColor', path: 'M10 5v5l3 2' },
  failing: { label: '抓取失敗', color: '#d03b3b', path: 'M6 6l8 8M14 6l-8 8' },
  disabled: { label: '未啟用', color: '#71717a', path: 'M6 10h8' },
};
const STATUS_ORDER: Status[] = ['ok', 'stale', 'failing', 'disabled'];
// Every column header sorts; numbers start descending, text ascending.
const collator = new Intl.Collator('zh-Hant-TW-u-co-stroke');
const SORTS = {
  name: (r: MediaRow) => r.title,
  today: (r: MediaRow) => r.today,
  last24h: (r: MediaRow) => r.last24h,
  last7d: (r: MediaRow) => r.last7d,
  tagged: (r: MediaRow) => r.taggedShare24h ?? -1,
  // An upper bound (Taiwan outside the top five) does not rank, as on /media/traffic/.
  readers: (r: MediaRow) => (r.readers && !r.readers.below ? r.readers.visits : -1),
  perArticle: (r: MediaRow) => (r.readers?.perArticle && !r.readers.below ? r.readers.perArticle.visits : -1),
  latest: (r: MediaRow) => (r.lastArticle ? Date.parse(r.lastArticle) : 0),
  status: (r: MediaRow) => STATUS_ORDER.indexOf(r.status),
  // Unknown values sort after every known one.
  scope: (r: MediaRow) => (r.scope ? SCOPE_ORDER.indexOf(r.scope.scope) : SCOPE_ORDER.length) * 1000 + (r.countryCode.codePointAt(0) ?? 0),
  language: (r: MediaRow) => r.scope?.languageLabel ?? '\uffff',
  camp: (r: MediaRow) => CAMP_ORDER.indexOf(r.camp),
  category: (r: MediaRow) => labelText(r) || '\uffff',
  schedule: (r: MediaRow) => scheduleMinutes(r.schedule),
} satisfies Record<string, (r: MediaRow) => number | string>;
type SortKey = keyof typeof SORTS;
const ASC_FIRST = new Set<SortKey>(['name', 'status', 'scope', 'language', 'camp', 'category', 'schedule']);
const CAMP_ORDER: Camp[] = ['green', 'other', 'blue'];
// Before 2026-10-24 the tags were tag's own labels, filtered with ?category=<key>.
// Old links land on the site.observe.tw tag of the same meaning when the
// directory has it, on the camp filter for 偏藍／偏綠, else on every outlet.
const LEGACY_TAGS: Record<string, string> = {
  news: '新聞',
  '3c': '科技',
  women: '女性',
  finance: '財經',
  health: '健康',
  travel: '旅遊',
  game: '遊戲',
  sports: '運動',
  movie: '娛樂',
  government: '公家',
};
const labelText = (r: MediaRow) => r.labels.map(({ label }) => label).join('、');
/** `off`, `hourly` or `every N min` (app/src/crawl schedules); off sorts last. */
function scheduleMinutes(schedule: string) {
  if (schedule === 'hourly') return 60;
  const every = /^every (\d+) min$/.exec(schedule);
  return every ? Number(every[1]) : Number.POSITIVE_INFINITY;
}
function scheduleLabel(schedule: string) {
  const minutes = scheduleMinutes(schedule);
  if (!Number.isFinite(minutes)) return schedule === 'off' ? '未啟用' : schedule;
  if (minutes === 60) return '每小時';
  return minutes % 60 === 0 ? `每 ${minutes / 60} 小時` : `每 ${minutes} 分鐘`;
}

// Tolerates a cached response from before the API returned `camp`.
const campBadge = (r: MediaRow) => (r.camp === 'blue' || r.camp === 'green' ? CAMPS[r.camp] : null);

function StatusBadge({ status }: { status: Status }) {
  const s = STATUS[status];
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-zinc-700 dark:text-zinc-300">
      <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
        <circle cx="10" cy="10" r="9" fill="none" stroke={s.color} strokeWidth="2" />
        <path d={s.path} fill="none" stroke={s.color} strokeWidth="2" strokeLinecap="round" />
      </svg>
      {s.label}
    </span>
  );
}

// Until our crawler has run for a week, 7-day totals are the days since it
// started plus whatever backlog the first listing still carried.
function SevenDayCell({ value, since, partial }: { value: number; since: string | null; partial: boolean }) {
  const md = since ? shortDay(taipeiDayKey(since)) : null;
  return (
    <td
      className={`${table.num} whitespace-nowrap ${partial ? 'text-zinc-600 dark:text-zinc-400' : 'text-zinc-600 dark:text-zinc-300'}`}
      title={partial && md ? `新系統 ${md} 才開始抓這家媒體，還不滿 7 天` : undefined}
    >
      {value.toLocaleString()}
      {partial && md && <span className="ml-1 text-xs">（{md} 起）</span>}
    </td>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border-l-2 border-zinc-300 pl-3 dark:border-zinc-700">
      <div className="text-xs text-zinc-600 dark:text-zinc-400">{label}</div>
      <div className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {note && <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{note}</div>}
    </div>
  );
}

export default async function MediaStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; dir?: string; status?: string; tag?: string; category?: string; camp?: string; scope?: string }>;
}) {
  const sp = await searchParams;
  const [res, readers] = await Promise.all([
    fetch(`${API_ORIGIN}/api/v1/media-stats`, { next: { revalidate } }).catch(() => null),
    loadTaiwanReaders().catch(() => ({}) as Record<string, TaiwanReaders>),
  ]);
  if (!res?.ok) throw new PageDataError('Media statistics');
  const data = (await res.json()) as Stats;
  const sort: SortKey = (sp.sort && sp.sort in SORTS ? sp.sort : 'last24h') as SortKey;
  const dir = sp.dir === 'asc' || sp.dir === 'desc' ? sp.dir : ASC_FIRST.has(sort) ? 'asc' : 'desc';
  const status = sp.status && sp.status in STATUS ? (sp.status as Status) : null;
  const camp = sp.camp && sp.camp in CAMPS ? (sp.camp as keyof typeof CAMPS) : null;
  const scopes = [...new Map(data.media.flatMap((m) => (m.scope ? [[m.scope.scope, m.scope.scopeLabel] as const] : []))).entries()].sort(
    ([a], [b]) => SCOPE_ORDER.indexOf(a) - SCOPE_ORDER.indexOf(b),
  );
  const scope = scopes.some(([key]) => key === sp.scope) ? (sp.scope as string) : null;
  // Any tag filters, most-carried first; a tag nobody carries (any more) shows every outlet.
  const carried = new Map<string, { label: string; n: number }>();
  for (const { key, label } of data.media.flatMap((m) => m.labels)) carried.set(key, { label, n: (carried.get(key)?.n ?? 0) + 1 });
  const tags = [...carried].sort(([a, x], [b, y]) => y.n - x.n || collator.compare(a, b));
  const tag = sp.tag && carried.has(sp.tag) ? sp.tag : null;
  let rows = data.media
    .map((m) => ({ ...m, readers: readers[m.media] }))
    .filter(
      (m) =>
        (!status || m.status === status) &&
        (!tag || m.labels.some((l) => l.key === tag)) &&
        (!camp || m.camp === camp) &&
        (!scope || m.scope?.scope === scope),
    );
  rows = [...rows].sort((a, b) => {
    const x = SORTS[sort](a),
      y = SORTS[sort](b);
    const c = typeof x === 'string' ? collator.compare(x, y as string) : x - (y as number);
    return (dir === 'asc' ? c : -c) || b.last24h - a.last24h || a.media.localeCompare(b.media);
  });
  const chosen = [
    camp && CAMPS[camp].label,
    scope && scopes.find(([key]) => key === scope)?.[1],
    status && STATUS[status].label,
    tag && externalTag(carried.get(tag)?.label ?? tag),
  ].filter(Boolean);
  const max = Math.max(1, ...rows.map((r) => r.last24h));
  // Unless the reader filters by one, when the row has to say why it is here.
  const shownLabels = (r: MediaRow) => r.labels.filter(({ key, label }) => key === tag || !isLeaningTag(label));
  const link = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const next = { sort, dir, status, tag, camp, scope, ...patch };
    const isDefault = next.sort === 'last24h' && next.dir === 'desc';
    for (const [k, v] of Object.entries(next)) if (v && !(isDefault && (k === 'sort' || k === 'dir'))) q.set(k, v);
    const s = q.toString();
    return s ? `/media/?${s}` : '/media/';
  };
  if (sp.category) {
    if (sp.category === 'blue' || sp.category === 'green') redirect(link({ camp: sp.category }));
    const legacy = carried.has(sp.category) ? sp.category : LEGACY_TAGS[sp.category];
    redirect(link({ tag: tag ?? (legacy && carried.has(legacy) ? legacy : null) }));
  }
  const t = data.totals;
  const readersMonth = Object.values(readers)[0]?.month;
  const weekAgo = new Date(data.generatedAt).getTime() - 7 * 86400e3;
  const partialWeek = (r: MediaRow) => r.collectingSince != null && new Date(r.collectingSince).getTime() > weekAgo;
  const pct = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`);
  const sortLink = (col: SortKey) =>
    link({ sort: col, dir: sort === col ? (dir === 'asc' ? 'desc' : 'asc') : ASC_FIRST.has(col) ? 'asc' : 'desc' });
  const Th = ({ col, label, className = '', title }: { col: SortKey; label: string; className?: string; title?: string }) => (
    <th
      className={`${table.cell} ${className}`}
      title={title}
      aria-sort={sort === col ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      <Link
        href={sortLink(col)}
        scroll={false}
        className={`inline-flex items-center gap-0.5 whitespace-nowrap hover:text-brand-700 ${sort === col ? 'text-zinc-900 dark:text-zinc-100' : ''}`}
      >
        {label}
        <SortIndicator active={sort === col} descending={dir === 'desc'} />
      </Link>
    </th>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">媒體收錄概況</h1>
        <Link href="/article/query/?days=7#media-trend" className="text-sm text-brand-700 hover:underline dark:text-brand-400">
          比較各媒體每日收錄量 →
        </Link>
      </div>
      <SectionTabs here="/media/" />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Tile label="今日文章" value={t.today.toLocaleString()} />
        <Tile
          label="24 小時文章"
          value={t.last24h.toLocaleString()}
          note={t.pendingDate ? `另 ${t.pendingDate.toLocaleString()} 篇發布時間待確認` : undefined}
        />
        <Tile
          label="24 小時有發稿的媒體"
          value={`${t.publishingMedia24h}`}
          note={`追蹤 ${t.activeSources} 家 · 停用 ${t.disabledSources} 家`}
        />
        <Tile label="有標籤的文章" value={pct(t.taggedShare24h)} note="24 小時內" />
      </div>
      {/* Camp and scope first: what most readers narrow by. Labels that only a few outlets carry fold away. */}
      <PhoneDisclosure label={`篩選媒體 · ${chosen.join('、') || '全部'}（${rows.length} 家）`}>
        <div className="space-y-2">
          <FilterChips
            scrollOnPhone
            showLabel
            label="媒體傾向"
            items={[
              { href: link({ camp: null }), label: '全部傾向', current: !camp },
              ...(Object.keys(CAMPS) as Array<keyof typeof CAMPS>).map((c) => ({
                href: link({ camp: c }),
                label: `${CAMPS[c].label} ${data.media.filter((m) => m.camp === c).length}`,
                current: camp === c,
              })),
            ]}
          />
          <FilterChips
            scrollOnPhone
            showLabel
            label="收錄狀態"
            items={[
              { href: link({ status: null }), label: '全部狀態', current: !status },
              ...(Object.keys(STATUS) as Status[]).map((s) => ({
                href: link({ status: s }),
                label: `${STATUS[s].label} ${t.statusCounts[s] ?? 0}`,
                current: status === s,
              })),
            ]}
          />
          {/* Two more ways to narrow, open once one of them is in use. */}
          <details open={!!(scope || tag)} className="group text-sm">
            <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 rounded-lg border border-zinc-300 px-3 text-zinc-700 hover:bg-zinc-100 pointer-coarse:min-h-11 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 [&::-webkit-details-marker]:hidden">
              更多篩選：報導範圍、其他標籤
              <span aria-hidden="true" className="transition-transform group-open:rotate-180">
                ▾
              </span>
            </summary>
            <div className="mt-2 space-y-2">
              <FilterChips
                scrollOnPhone
                showLabel
                label="報導範圍"
                items={[
                  { href: link({ scope: null }), label: '全部範圍', current: !scope },
                  ...scopes.map(([key, label]) => ({
                    href: link({ scope: key }),
                    label: `${label} ${data.media.filter((m) => m.scope?.scope === key).length}`,
                    current: scope === key,
                  })),
                ]}
              />
              <FilterChips
                scrollOnPhone
                showLabel
                label="其他標籤"
                items={[
                  { href: link({ tag: null }), label: '全部標籤', current: !tag },
                  ...tags.map(([key, { label, n }]) => ({
                    href: link({ tag: key }),
                    label: `${externalTag(label)} ${n}`,
                    current: tag === key,
                  })),
                ]}
              />
            </div>
          </details>
        </div>
      </PhoneDisclosure>
      <p className="meta-dots text-sm text-zinc-600 dark:text-zinc-400">
        <span>
          <MethodLink />
        </span>
        <span>統計更新 {taipei(data.generatedAt)}</span>
      </p>
      {rows.length === 0 ? (
        <EmptyState
          title="沒有同時符合這些條件的媒體"
          actions={[{ href: link({ camp: null, scope: null, status: null, tag: null }), label: '清除篩選' }]}
        >
          <p>目前條件：{chosen.join('、') || '不限'}。各組篩選要同時符合，拿掉其中一個就可能找到。</p>
        </EmptyState>
      ) : (
        <TableScroller compact={[2, 1, 3, 5]} phoneRows={30} unit="家" card label="媒體收錄概況表格，可左右捲動">
          <table className="w-full min-w-[60rem] text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
              <tr>
                <Th col="name" label="媒體" className={table.leadHead} />
                <Th col="today" label="今日" className="text-right" />
                <Th col="last24h" label="24 小時" className="sm:min-w-36" />
                <Th col="last7d" label="7 天" className="text-right" />
                <Th col="scope" label="範圍" />
                <Th col="camp" label="傾向" title="本站維護的固定名單，首頁與事件頁的藍綠對照也用這一份" />
                <Th
                  col="readers"
                  label="台灣月造訪"
                  className="text-right"
                  title={`Similarweb ${readersMonth ? shortMonth(readersMonth) : '最新一期'} 月造訪次數 × 台灣占比（估算）`}
                />
                <Th
                  col="perArticle"
                  label="每篇分攤造訪"
                  className="text-right sm:hidden 2xl:table-cell"
                  title="台灣月造訪 ÷ 當月發稿量（news sitemap 與本站收錄取大者）；含首頁與舊文，是指數不是讀者數"
                />
                <Th col="category" label="標籤" />
                <Th col="language" label="語言" className="sm:hidden 2xl:table-cell" />
                <Th col="tagged" label="標籤率" className="text-right" />
                <Th col="latest" label="最新文章" />
                <Th col="schedule" label="抓取" className="sm:hidden 2xl:table-cell" />
                <Th col="status" label="狀態" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {rows.map((r) => (
                <tr key={r.media} className={table.row}>
                  <td className={table.lead}>
                    {/* Capped on desktop too, so the table fits the 1280 px column at 1440; long names truncate (full name in title). */}
                    <div className={`${table.leadBox} sm:max-w-44`}>
                      <MediaHoverLink
                        media={r.media}
                        icon={false}
                        title={r.title}
                        className="flex min-w-0 items-center gap-2 whitespace-nowrap font-medium hover:underline"
                      >
                        <MediaIcon media={r.media} size={16} />
                        <span className={table.leadText}>{r.title}</span>
                      </MediaHoverLink>
                    </div>
                    <RowDetails name={r.title} />
                  </td>
                  <td className={table.num}>{r.today.toLocaleString()}</td>
                  <td
                    className={table.cell}
                    title={`${r.title}：24 小時 ${r.last24h.toLocaleString()} 篇${r.pendingDate ? `，另 ${r.pendingDate} 篇發布時間待確認` : ''}`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="hidden h-2 flex-1 sm:block" aria-hidden>
                        {r.last24h > 0 && (
                          <div
                            className="h-2 rounded-r bg-zinc-600 dark:bg-zinc-400"
                            style={{ width: `${Math.max(1.5, (r.last24h / max) * 100)}%` }}
                          />
                        )}
                      </div>
                      <span className="w-14 text-right tabular-nums">{r.last24h.toLocaleString()}</span>
                    </div>
                  </td>
                  <SevenDayCell value={r.last7d} since={r.collectingSince} partial={partialWeek(r)} />
                  <td className={`${table.cell} whitespace-nowrap`} title={r.scope?.coverage ?? r.country}>
                    <span className="inline-flex items-center gap-1.5">
                      <CountryFlag code={r.countryCode} country={r.country} />
                      {r.scope?.scopeLabel ?? r.country}
                    </span>
                  </td>
                  <td className={`${table.cell} whitespace-nowrap`}>
                    {campBadge(r) ? (
                      <span className={campChip[r.camp as keyof typeof campChip]}>{campBadge(r)?.short}</span>
                    ) : (
                      <span className="text-zinc-600 dark:text-zinc-400">—</span>
                    )}
                  </td>
                  <td
                    className={`${table.num} whitespace-nowrap ${r.readers?.below ? 'text-zinc-600 dark:text-zinc-400' : ''}`}
                    title={r.readers?.title}
                  >
                    {taiwanVisitsText(r.readers, 'monthly')}
                  </td>
                  <td
                    className={`${table.num} whitespace-nowrap sm:hidden 2xl:table-cell ${r.readers?.below ? 'text-zinc-600 dark:text-zinc-400' : ''}`}
                    title={r.readers?.perArticle?.title ?? r.readers?.perArticleNote}
                  >
                    {taiwanVisitsText(r.readers, 'perArticle')}
                  </td>
                  <td className={`${table.cell} whitespace-nowrap`}>
                    {shownLabels(r).length || r.sourceKind === 'discovery' ? (
                      <span className="flex gap-1">
                        {r.sourceKind === 'discovery' && <span className={discoveryBadge}>發現來源</span>}
                        {/* 傾向 has a column of its own; site.observe.tw’s 泛藍／泛綠 would read as a second verdict here. */}
                        {shownLabels(r).map(({ key, label }) => (
                          <span key={key} className={tagChip}>
                            {externalTag(label)}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="text-zinc-600 dark:text-zinc-400">—</span>
                    )}
                  </td>
                  <td className={`${table.cell} whitespace-nowrap sm:hidden 2xl:table-cell`}>{r.scope?.languageLabel ?? '—'}</td>
                  <td className={`${table.num} text-zinc-600 dark:text-zinc-400`}>{pct(r.taggedShare24h)}</td>
                  <td className={`${table.cell} whitespace-nowrap text-xs text-zinc-600 dark:text-zinc-400`}>
                    {r.lastArticle ? taipei(r.lastArticle) : '—'}
                  </td>
                  <td className={`${table.cell} whitespace-nowrap sm:hidden 2xl:table-cell text-zinc-600 dark:text-zinc-400`}>
                    {scheduleLabel(r.schedule)}
                  </td>
                  <td className={table.cell}>
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroller>
      )}
    </div>
  );
}
