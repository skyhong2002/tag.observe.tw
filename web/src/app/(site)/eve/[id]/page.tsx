import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CAMP_LABEL, CampBadge, FullBar } from '@/components/CampBar';
import CampPair, { type PairSide } from '@/components/CampPair';
import EventChart, { type EventSeriesPoint } from '@/components/EventChart';
import EventEvidence from '@/components/EventEvidence';
import EventId from '@/components/EventId';
import EventTagCloud from '@/components/EventTagCloud';
import KeywordFlow, { KeywordFlowLegend } from '@/components/KeywordFlow';
import LoadFailure from '@/components/LoadFailure';
import MediaHoverLink from '@/components/MediaHoverLink';
import MethodLink from '@/components/MethodLink';
import Phrases from '@/components/Phrases';
import FollowButton from '@/components/reader/FollowButton';
import SaveButton from '@/components/reader/SaveButton';
import SafeImage from '@/components/SafeImage';
import { TabRow } from '@/components/SectionTabs';
import SourceLink from '@/components/SourceLink';
import StructuredData from '@/components/StructuredData';
import { primaryAction } from '@/lib/action-styles';
import { taipei, taipeiHour } from '@/lib/api';
import { eventContinuations } from '@/lib/event-continuations.mts';
import { eventHeadlinePicks } from '@/lib/event-headline-picks.mts';
import { eventThreadCover, eventThreadHeadline, eventThreadLead } from '@/lib/event-presentation.mts';
import {
  bestRank,
  CAMP_ORDER,
  type Camp,
  type CoverageOutlet,
  dailySeries,
  dayKey,
  defaultDir,
  firstReports,
  flattenArticles,
  groupByDay,
  groupByHour,
  hourKey,
  leadStories,
  OUTLET_SORTS,
  type OutletSort,
  outletRows,
  relevanceFloor,
  splitByRelevance,
  type ThreadHour,
  tagStats,
  threadDays,
} from '@/lib/event-thread.mts';
import { fetchThreadPart } from '@/lib/event-thread-api';
import { isAllowedImage } from '@/lib/images';
import { threadKeywordFlow } from '@/lib/keyword-flow.mts';
import { mediaNames } from '@/lib/media-names.mts';
import { count } from '@/lib/numbers';
import type { EventCoverage } from '@/lib/pages';
import { articleHref } from '@/lib/reading.mts';
import { pageMetadata, pageSchema } from '@/lib/seo.mts';
import { dayWithWeekday, taipeiDayKey } from '@/lib/taipei-time';
import ContinuationLinks from './ContinuationLinks';
import HourTable from './HourTable';
import OutletTable from './OutletTable';
import {
  ByOutlet,
  CAMP_TEXT,
  CampColumns,
  CampDot,
  type GroupSpan,
  LeadStories,
  LooseReports,
  SectionTitle,
  StatTiles,
  Timeline,
} from './sections';

export const revalidate = 120;

interface News {
  id?: number | null;
  title: string;
  url: string;
  image: string | null;
  media: string;
}
interface Hour extends ThreadHour {
  news: News[];
}
interface Thread {
  id: number;
  firstTime: string;
  lastTime: string;
  hours: number;
  allTags: string[];
  majorTags: string[];
  maxTag: string | null;
  maxScore: number;
  hoursTotal: number | null;
  combinedFrom?: number[];
  combinedTo?: number[];
}
interface Coverage {
  majorTags: string[];
  from: string;
  to: string;
  articles: number;
  outlets: number;
  camps: Array<{ camp: Camp; label: string; outlets: number; articles: number }>;
  blindspot: Camp[];
  byOutlet: CoverageOutlet[];
}
type ThreadData = { thread: Thread; related: number[]; hours: Hour[] };
type View = 'timeline' | 'camps' | 'outlets';
const HEADLINES_SHOWN = 80;
const VIEWS: Array<[View, string]> = [
  ['timeline', '依時間'],
  ['camps', '藍綠對照'],
  ['outlets', '依媒體'],
];

const fetchThread = (id: string) => fetchThreadPart<ThreadData>(id, '');
/** The event is named by its latest hour's lead headline, as the table and
 *  home page do: the thread's major tags pile up every story it absorbed. */
const headlineOf = eventThreadHeadline;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = await fetchThread(id);
  if (!data) return { title: '找不到事件', robots: { index: false } };
  const title = headlineOf(data);
  return pageMetadata(
    `/eve/${data.thread.id}/`,
    title,
    `「${title}」：${taipeiHour(data.thread.firstTime)} 至 ${taipeiHour(data.thread.lastTime)} 的報導對照，追蹤${data.thread.majorTags.slice(0, 3).join('、')}等關鍵字與事件時間線。`,
    true,
  );
}

/** Coverage in the shape the shared camp bars take; one copy counts outlets, one counts reports. */
function asEventCoverage(cov: Coverage, by: 'outlets' | 'articles'): EventCoverage {
  const camps: Record<Camp, number> = { blue: 0, green: 0, other: 0 };
  for (const c of cov.camps) camps[c.camp] = c[by];
  return {
    outlets: cov.byOutlet.map((o) => ({ media: o.media, camp: o.camp })),
    articles: cov.articles,
    camps,
    share: null,
    lean: null,
    tilt: null,
    blindspot: cov.blindspot,
  };
}

/** "10/08（四）" in Taipei time. */
const mdDay = (iso: string) => dayWithWeekday(taipeiDayKey(iso));

export default async function EventThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    view?: string;
    sort?: string;
    dir?: string;
    order?: string;
    at?: string;
    group?: string;
    trend?: string;
    all?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const view: View = VIEWS.some(([v]) => v === sp.view) ? (sp.view as View) : 'timeline';
  const sort: OutletSort = OUTLET_SORTS.includes(sp.sort as OutletSort) ? (sp.sort as OutletSort) : 'articles';
  const dir: 'asc' | 'desc' = sp.dir === 'asc' || sp.dir === 'desc' ? sp.dir : defaultDir(sort);
  // Headlines run newest first unless the reader asks for the story in order.
  const order: 'asc' | 'desc' = sp.order === 'asc' ? 'asc' : 'desc';
  // Headlines are grouped by day unless the reader asks for hours.
  const span: GroupSpan = sp.group === 'hour' ? 'hour' : 'day';
  // So does the trend chart; an ?at= link to one hour keeps it hourly.
  const trend: GroupSpan = sp.trend === 'hour' || (sp.at && sp.trend !== 'day') ? 'hour' : 'day';
  // Coverage and series are separate, heavier queries; the page still renders without them.
  const [data, cov, series] = await Promise.all([
    fetchThread(id),
    fetchThreadPart<Coverage>(id, '/coverage'),
    fetchThreadPart<{ tags: string[]; points: EventSeriesPoint[] }>(id, '/series'),
  ]);
  if (!data) notFound();
  const t = data.thread;
  const continuations = eventContinuations(t, data.related);
  const continuationCount = new Set([...continuations.previous, ...continuations.next, ...continuations.other]).size;
  const headline = headlineOf(data);
  // The headline is a real report; its coverage row adds the outlet's summary.
  const lead = eventThreadLead(data.hours);
  const leadReport = lead?.id
    ? cov?.byOutlet.flatMap((o) => o.articles.map((a) => ({ ...a, outlet: o }))).find((a) => a.id === lead.id)
    : undefined;
  const cover = eventThreadCover(data.hours, isAllowedImage);
  const stats = tagStats(data.hours, t.majorTags);
  const best = bestRank(data.hours);
  const peakHour = data.hours.reduce<Hour | null>((m, h) => (!m || h.score > m.score ? h : m), null);
  // The story by day: how many Taipei days it ran, and on how many it led.
  const days = threadDays(data.hours.map((h) => ({ ...h, hourStart: new Date(h.hourStart).toISOString() })));
  const daySpan = dayKey(new Date(t.lastTime).toISOString()) - dayKey(new Date(t.firstTime).toISOString()) + 1;
  const bestDays = best ? days.filter((d) => d.bestRank === best.rank).length : 0;
  // Snapshot hours and series points share the same UTC hour keys.
  const rankByHour = new Map(data.hours.map((h) => [new Date(h.hourStart).toISOString(), h.rank]));
  const rankAt = new Map(data.hours.map((h) => [hourKey(h.hourStart), h]));
  const flow = threadKeywordFlow(
    data.hours.map((h) => ({ hourStart: new Date(h.hourStart).toISOString(), tags: h.tags })),
    t.majorTags,
    trend,
  );
  const hourlyRanks = series?.points.map((p) => rankByHour.get(p.t) ?? null) ?? [];
  const chart = series && (trend === 'day' ? dailySeries(series.points, hourlyRanks) : { points: series.points, ranks: hourlyRanks });
  const rows = cov ? outletRows(cov.byOutlet) : [];
  // Reports naming only one of several broad major tags are mostly other news;
  // the headline list leads with the rest and folds those away.
  const { core, fringe } = cov
    ? splitByRelevance(cov.byOutlet, relevanceFloor(cov.byOutlet, cov.majorTags.length))
    : { core: [], fringe: [] };
  const coreCount = core.reduce((n, o) => n + o.articles.length, 0);
  // A big story has hundreds of headlines (66,000px on a phone); list the first ones.
  const all = sp.all === '1';
  const timed = flattenArticles(core, order);
  const shownTimed = all ? timed : timed.slice(0, HEADLINES_SHOWN);
  const groups = (span === 'hour' ? groupByHour : groupByDay)(shownTimed);
  const loose = flattenArticles(fringe, order);
  // The headline's own report already sits at the top of the page.
  const leads = leadStories(core.map((o) => ({ ...o, articles: o.articles.filter((a) => a.id !== lead?.id) })));
  const breaking = firstReports(core).sort((a, b) => CAMP_ORDER.indexOf(a.camp) - CAMP_ORDER.indexOf(b.camp));
  // The first thing to compare: up to three headlines a side, close to the event's own wording and unlike each other.
  const picks = eventHeadlinePicks(
    core.flatMap((o) =>
      o.articles
        .filter((a) => a.title.trim())
        .map((a) => ({
          id: a.id,
          title: a.title,
          url: a.url,
          publishedAt: a.publishedAt,
          media: o.media,
          mediaTitle: o.title,
          camp: o.camp,
        })),
    ),
    headline,
  );
  const sides = (camp: Camp): PairSide[] =>
    (picks.find((c) => c.camp === camp)?.picks ?? []).map(({ article: a }) => ({
      id: a.id,
      media: a.media,
      name: a.mediaTitle,
      title: a.title,
      url: a.url,
      time: taipei(a.publishedAt),
    }));
  const greens = sides('green'),
    blues = sides('blue');
  const campCount = (camp: Camp, by: 'outlets' | 'articles') => cov?.camps.find((c) => c.camp === camp)?.[by] ?? 0;
  const blindspotText =
    cov && cov.blindspot.length > 0 ? `${cov.blindspot.map((c) => `${CAMP_LABEL[c]}傾向媒體`).join('與')}在這段期間沒有相關報導` : null;
  const href = (q: Record<string, string | undefined>, hash?: string) => {
    const next = new URLSearchParams();
    const merged = {
      at: sp.at,
      view: view === 'timeline' ? undefined : view,
      order: order === 'desc' ? undefined : order,
      group: span === 'day' ? undefined : span,
      trend: sp.trend,
      all: all ? '1' : undefined,
      sort: sort === 'articles' ? undefined : sort,
      dir: sort === 'articles' && dir === 'desc' ? undefined : dir,
      ...q,
    };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    return `/eve/${t.id}/${next.size ? `?${next}` : ''}${hash ? `#${hash}` : ''}`;
  };
  // Header links: the active column flips direction, any other starts at its default.
  const sortHref = (s: OutletSort, d: 'asc' | 'desc') =>
    href({ sort: s === 'articles' && d === 'desc' ? undefined : s, dir: s === 'articles' && d === 'desc' ? undefined : d }, 'outlets');
  const sortHrefs = Object.fromEntries(
    OUTLET_SORTS.map((s) => [s, sortHref(s, s === sort ? (dir === 'asc' ? 'desc' : 'asc') : defaultDir(s))]),
  ) as Record<OutletSort, string>;
  // Headlines the snapshot kept, for threads whose coverage query is unavailable or empty.
  const seen = new Set<string>();
  const news: News[] = [];
  for (const h of data.hours)
    for (const n of h.news)
      if (!seen.has(n.url)) {
        seen.add(n.url);
        news.push(n);
      }
  const jump = [
    ...(cov ? ([['compare', '藍綠對照']] as const) : []),
    ...(leads.length > 0 ? ([['leads', '重點報導']] as const) : []),
    ['evidence', '新聞與影片'],
    ['trend', '時間變化'],
    ['tags', '標籤'],
    ['outlets', '各媒體報導量'],
    // The full list is long, so it closes the page and the jump links reach it.
    ['headlines', '標題列表'],
  ] as const;

  return (
    <div className="space-y-8">
      <StructuredData data={pageSchema(`/eve/${t.id}/`, headline, [['/event/', '事件表']])} />
      <header className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(240px,320px)] md:items-start">
        <div className="min-w-0 space-y-2.5">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            <Link href="/event/" className="hover:underline">
              事件表
            </Link>{' '}
            /
            <EventId id={t.id} tags={t.majorTags} className="ml-1" />
          </p>
          <h1 className="text-2xl font-semibold leading-snug tracking-tight md:text-[1.75rem]">
            {lead ? (
              <Link href={articleHref(lead)} className="hover:underline">
                <Phrases text={headline} words={t.majorTags} />
              </Link>
            ) : (
              <Phrases text={headline} words={t.majorTags} />
            )}
          </h1>
          {lead && (
            <div className="news-row">
              {leadReport?.description && (
                <p className="mb-1 line-clamp-2 max-w-[46rem] leading-relaxed text-zinc-700 md:line-clamp-3 dark:text-zinc-300">
                  {leadReport.description}
                </p>
              )}
              <p className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs text-zinc-600 dark:text-zinc-400">
                標題與摘要來自
                {leadReport && <CampDot camp={leadReport.outlet.camp} />}
                <MediaHoverLink media={lead.media} icon={14} className="max-lg:-my-2.5 pointer-coarse:-my-2.5 hover:underline">
                  {leadReport?.outlet.title ?? mediaNames[lead.media]?.name ?? lead.media}
                </MediaHoverLink>
                {leadReport && <span className="tabular-nums">{taipei(leadReport.publishedAt)}</span>}
              </p>
              {/* The article page only keeps an excerpt; the full text is on the outlet's site. */}
              <SourceLink url={lead.url} label="原站全文" showUrl />
            </div>
          )}
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {mdDay(t.firstTime)}
            {daySpan > 1 && ` 至 ${mdDay(t.lastTime)}`} · 上榜 {daySpan} 天（共 {t.hours} 小時）
            {t.hoursTotal && t.hoursTotal > t.hours ? `，含延續事件共 ${t.hoursTotal} 小時` : ''}
            {continuationCount > 0 && (
              <a href="#event-history" className="ml-2 text-brand-700 hover:underline dark:text-brand-400">
                前後續與相關事件 {continuationCount} 件 ↓
              </a>
            )}
          </p>
          {/* Phones show the major tags only; every tag is in the 標籤 section. */}
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="text-zinc-600 max-sm:sr-only dark:text-zinc-400">主要標籤</span>
            {t.majorTags.map((tag) => (
              <Link
                key={tag}
                href={`/tag/${encodeURIComponent(tag)}/`}
                className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-800 hover:underline dark:bg-brand-950 dark:text-brand-300"
              >
                {tag}
              </Link>
            ))}
            {stats
              .filter((s) => !s.major)
              .slice(0, 6)
              .map((s) => (
                <span key={s.tag} className="max-sm:hidden">
                  <Link
                    href={`/tag/${encodeURIComponent(s.tag)}/`}
                    className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs text-zinc-700 hover:underline dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    {s.tag}
                  </Link>
                </span>
              ))}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <FollowButton kind="event" target={String(t.id)} />
            <SaveButton kind="event" id={t.id} />
          </div>
        </div>
        {cover && (
          <Link
            href={articleHref(cover)}
            tabIndex={-1}
            aria-hidden="true"
            className="relative block aspect-video overflow-hidden rounded-xl bg-zinc-100 max-md:hidden dark:bg-zinc-800"
          >
            <SafeImage src={cover.image} alt="" fill sizes="(max-width: 768px) 100vw, 320px" className="object-cover" priority />
          </Link>
        )}
      </header>

      <nav
        className="-mx-4 flex gap-1 overflow-x-auto border-y border-zinc-200 px-4 py-1 text-sm [scrollbar-width:none] dark:border-zinc-800"
        aria-label="頁內段落"
      >
        {jump.map(([anchor, label]) => (
          <a
            key={anchor}
            href={`#${anchor}`}
            className="inline-flex min-h-9 shrink-0 items-center rounded-md px-2.5 text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {label}
          </a>
        ))}
      </nav>

      {cov && cov.articles > 0 && (
        <section className="space-y-4">
          <SectionTitle id="compare" note="偏綠與偏藍媒體各挑幾則，從最貼近這件事、彼此又不重複的標題選起；底線標出最不一樣的一兩處。">
            同一件事，偏綠與偏藍怎麼下標
          </SectionTitle>
          <div className="space-y-5 rounded-xl border border-zinc-300 bg-white p-4 md:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <FullBar c={asEventCoverage(cov, 'outlets')} />
            {blindspotText && (
              <p className="text-sm">
                <CampBadge c={asEventCoverage(cov, 'outlets')} />
              </p>
            )}
            {(greens.length > 0 || blues.length > 0) && (
              <ol className="space-y-5 [&>li+li]:border-t [&>li+li]:border-zinc-200 [&>li+li]:pt-5 dark:[&>li+li]:border-zinc-800">
                {Array.from({ length: Math.max(greens.length, blues.length) }, (_, i) => (
                  <li key={greens[i]?.id ?? blues[i]?.id}>
                    <CampPair green={greens[i] ?? null} blue={blues[i] ?? null} words={t.majorTags} />
                  </li>
                ))}
              </ol>
            )}
            <p>
              <Link prefetch={false} href={`/eve/${t.id}/headlines/`} className={primaryAction}>
                比較全部 {cov.outlets} 家媒體的標題 →
              </Link>
            </p>
          </div>
        </section>
      )}

      {leads.length > 0 && (
        <section className="space-y-3">
          <SectionTitle
            id="leads"
            note={
              <>
                帶到最多事件主要標籤的報導，每家媒體一則；點標題看本站節錄，全文請到原站。
                <a href="#headlines" className="ml-1 text-brand-700 hover:underline dark:text-brand-400">
                  最相關的 {count(coreCount)} 篇標題在頁尾 ↓
                </a>
              </>
            }
          >
            重點報導
          </SectionTitle>
          <LeadStories items={leads} />
        </section>
      )}

      <EventEvidence key={t.id} threadId={t.id} />

      <StatTiles
        tiles={[
          {
            label: '事件表名次（每小時）',
            value: best ? `最高第 ${best.rank} 名` : '—',
            note: best ? `${bestDays} 天登上第 ${best.rank} 名 · 共上榜 ${daySpan} 天` : undefined,
          },
          {
            label: '最高分（標籤爆發力）',
            value: (peakHour ? Math.max(peakHour.score, t.maxScore) : t.maxScore).toFixed(1),
            note: peakHour
              ? `${mdDay(peakHour.hourStart)}，由「${peakHour.tags[0]?.[0] ?? t.maxTag ?? '—'}」帶動`
              : (t.maxTag ?? undefined),
          },
          {
            label: '帶任一主要標籤的報導',
            value: cov ? `${count(cov.articles)} 篇` : '—',
            note: cov ? `${cov.outlets} 家媒體 · ${mdDay(cov.from)} 起` : '報導分布暫時無法取得',
          },
          {
            label: '報導媒體家數',
            value: cov ? (
              <span className="flex flex-wrap items-baseline gap-x-2 text-base">
                <span className={CAMP_TEXT.green}>偏綠 {campCount('green', 'outlets')}</span>
                <span className={CAMP_TEXT.other}>其他 {campCount('other', 'outlets')}</span>
                <span className={CAMP_TEXT.blue}>偏藍 {campCount('blue', 'outlets')}</span>
              </span>
            ) : (
              '—'
            ),
            note: cov
              ? `篇數 偏綠 ${count(campCount('green', 'articles'))} · 其他 ${count(campCount('other', 'articles'))} · 偏藍 ${count(campCount('blue', 'articles'))}`
              : undefined,
          },
        ]}
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <SectionTitle id="trend">時間變化</SectionTitle>
          <TabRow
            label="時間變化的單位"
            scroll={false}
            tabs={(
              [
                ['day', '每日'],
                ['hour', '每小時'],
              ] as const
            ).map(([v, name]) => ({
              href: href({ trend: v === 'day' ? (sp.at ? 'day' : undefined) : 'hour' }, 'trend'),
              label: name,
              current: v === trend,
            }))}
          />
        </div>
        {chart && chart.points.length > 1 && (
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <EventChart
              points={chart.points}
              tags={series?.tags ?? []}
              active={{ from: t.firstTime, to: t.lastTime }}
              ranks={chart.ranks}
              span={trend}
            />
          </div>
        )}
        {flow.rows.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">關鍵字變化</h3>
            <KeywordFlowLegend>
              <span>
                每欄是{trend === 'day' ? '一天' : '一個小時'}，列出這件事當時的高分關鍵字；從左往右看，哪些關鍵字在什麼時候加入、撐了多久。
              </span>
            </KeywordFlowLegend>
            <KeywordFlow {...flow} dense={trend === 'hour'} unit="分數" label="這件事各時段的關鍵字" />
          </div>
        )}
        <div key={t.id} id="event-history" className="scroll-mt-20 space-y-3">
          <ContinuationLinks ids={continuations.next} label="後續事件" />
          <HourTable
            key={`${t.id}:${sp.at ?? 'latest'}`}
            at={sp.at}
            hours={data.hours.map((h) => ({ ...h, label: taipeiHour(h.hourStart) }))}
            maxScore={Math.max(t.maxScore, ...data.hours.map((h) => h.score))}
          />
          <ContinuationLinks ids={continuations.previous} label="前因事件" />
          <ContinuationLinks ids={continuations.other} label="其他相關事件" />
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle id="tags">標籤（{stats.length}）</SectionTitle>
        <EventTagCloud stats={stats} hours={data.hours.length} />
      </section>

      <section className="space-y-3">
        <SectionTitle id="outlets">各媒體報導量{cov ? `（${cov.outlets} 家 · ${count(cov.articles)} 篇）` : ''}</SectionTitle>
        {!cov && <LoadFailure title="報導分布暫時無法載入" detail="沒有讀到各媒體的完整報導；事件的走勢、標籤與快照標題仍可參考。" />}
        {cov && cov.articles > 0 && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-300 bg-white p-4 text-sm md:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="space-y-1.5">
              <FullBar c={asEventCoverage(cov, 'outlets')} />
            </div>
            <div className="space-y-1.5">
              <FullBar c={asEventCoverage(cov, 'articles')} unit="篇" />
            </div>
            {breaking.length > 0 && (
              <div className="md:col-span-2">
                <p className="mb-1 text-xs text-zinc-600 dark:text-zinc-400">各陣營最早報導</p>
                <ul className="grid grid-cols-1 gap-2 md:grid-cols-3">
                  {breaking.map((f) => (
                    <li key={f.camp} className="min-w-0">
                      <p className={`flex items-center gap-1.5 text-xs ${CAMP_TEXT[f.camp]}`}>
                        <CampDot camp={f.camp} />
                        {f.outlet.title}
                        <span className="tabular-nums text-zinc-600 dark:text-zinc-400">{taipei(f.article.publishedAt)}</span>
                      </p>
                      <Link href={articleHref(f.article)} className="line-clamp-2 leading-snug hover:underline">
                        {f.article.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {blindspotText && (
              <p className="rounded-md bg-amber-50 px-3 py-1.5 text-sm text-amber-800 md:col-span-2 dark:bg-amber-950 dark:text-amber-200">
                盲點：{blindspotText}。
              </p>
            )}
            <p className="text-xs md:col-span-2">
              <MethodLink />
            </p>
          </div>
        )}
        {rows.length > 0 ? (
          <OutletTable rows={rows} sort={sort} dir={dir} hrefs={sortHrefs} />
        ) : (
          cov && <p className="text-sm text-zinc-600 dark:text-zinc-400">這段期間沒有帶主要標籤的報導。</p>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <SectionTitle
            id="headlines"
            note={
              loose.length > 0 && cov
                ? `帶到兩個以上主要標籤的 ${count(coreCount)} 篇；另外 ${count(loose.length)} 篇只帶到一個，收在列表最後。合計 ${count(coreCount + loose.length)} 篇。`
                : undefined
            }
          >
            {loose.length > 0 ? '最相關的標題' : '全部標題'}
            {coreCount > 0 ? `（${count(coreCount)} 篇）` : news.length ? `（${count(news.length)} 篇）` : ''}
          </SectionTitle>
          {coreCount > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <TabRow
                label="標題檢視方式"
                scroll={false}
                tabs={VIEWS.map(([v, name]) => ({
                  href: href({ view: v === 'timeline' ? undefined : v }, 'headlines'),
                  label: name,
                  current: v === view,
                }))}
              />
              {view !== 'outlets' && (
                <TabRow
                  label="標題分組單位"
                  scroll={false}
                  tabs={(
                    [
                      ['day', '每日'],
                      ['hour', '每小時'],
                    ] as const
                  ).map(([g, name]) => ({
                    href: href({ group: g === 'day' ? undefined : g }, 'headlines'),
                    label: name,
                    current: g === span,
                  }))}
                />
              )}
              <TabRow
                label="標題排列方式"
                scroll={false}
                tabs={(
                  [
                    ['desc', '最新在前'],
                    ['asc', '最舊在前'],
                  ] as const
                ).map(([o, name]) => ({
                  href: href({ order: o === 'desc' ? undefined : o }, 'headlines'),
                  label: name,
                  current: o === order,
                }))}
              />
            </div>
          )}
        </div>
        {(coreCount > 0 || news.length > 0) && (
          <p className="text-sm">
            <Link
              prefetch={false}
              href={`/eve/${t.id}/headlines/`}
              className="inline-flex items-center text-brand-700 hover:underline pointer-coarse:min-h-11 dark:text-brand-400"
            >
              每家一則並排，標出用詞差異 →
            </Link>
          </p>
        )}
        {coreCount > 0 ? (
          view === 'timeline' ? (
            <Timeline groups={groups} rankAt={rankAt} span={span} />
          ) : view === 'camps' ? (
            <CampColumns groups={groups} rankAt={rankAt} span={span} />
          ) : (
            <ByOutlet byOutlet={core} order={order} />
          )
        ) : null}
        {coreCount > 0 && view !== 'outlets' && shownTimed.length < timed.length && (
          <p className="text-sm">
            <Link
              prefetch={false}
              href={href({ all: '1' }, 'headlines')}
              scroll={false}
              className="text-brand-700 hover:underline dark:text-brand-400"
            >
              顯示其餘 {timed.length - shownTimed.length} 篇標題
            </Link>
            <span className="ml-2 text-xs text-zinc-600 dark:text-zinc-400">
              目前列出{order === 'desc' ? '最新' : '最早'} {count(shownTimed.length)} 篇
            </span>
          </p>
        )}
        {coreCount > 0 ? null : (
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-300 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {news.map((n) => (
              <li key={n.url} className="flex gap-3 p-3">
                {n.image && /^https?:\/\//.test(n.image) && (
                  <Link href={articleHref(n)} tabIndex={-1} aria-label={`閱讀：${n.title}`} className="flex-none">
                    <SafeImage
                      src={n.image}
                      alt=""
                      width={96}
                      height={64}
                      className="h-16 w-24 flex-none rounded-md object-cover"
                      loading="lazy"
                    />
                  </Link>
                )}
                <div className="min-w-0">
                  <Link href={articleHref(n)} className="line-clamp-2 font-medium hover:underline">
                    {n.title}
                  </Link>
                  <SourceLink url={n.url} showUrl />
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">{n.media}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {loose.length > 0 && <LooseReports items={loose} />}
      </section>
    </div>
  );
}
