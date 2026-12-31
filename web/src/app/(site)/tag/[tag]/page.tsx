import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArticleFacets, ArticleList, ArticlePager, type ListingLink, ListScope } from '@/components/ArticleResults';
import EventId from '@/components/EventId';
import { filterChipClass, filterRowClass } from '@/components/FilterChips';
import LoadFailure from '@/components/LoadFailure';
import MediaTrend from '@/components/MediaTrend';
import PictureLink from '@/components/PictureLink';
import RelationLink from '@/components/RelationLink';
import FollowButton from '@/components/reader/FollowButton';
import { TabRow } from '@/components/SectionTabs';
import StructuredData from '@/components/StructuredData';
import TagChart from '@/components/TagChart';
import TagGroupChips from '@/components/TagGroupChips';
import TagKeywordHistory from '@/components/TagKeywordHistory';
import TagPerson from '@/components/TagPerson';
import TagScopes from '@/components/TagScopes';
import TagStatusPanel from '@/components/TagStatusPanel';
import TagVisual from '@/components/TagVisual';
import { secondaryAction } from '@/lib/action-styles';
import {
  fetchMedia,
  fetchTagArticles,
  fetchTagFlow,
  fetchTagGroups,
  fetchTagPerson,
  fetchTagRelations,
  fetchTagSeries,
  fetchTagStatus,
  fetchTagVisual,
  type MediaInfo,
  taipei,
} from '@/lib/api';
import { countArticles, fetchArticleListing, isCamp, validCursor } from '@/lib/article-search';
import { decodeRouteParam, pageMetadata, pageSchema } from '@/lib/seo.mts';
import { tagHours } from '@/lib/tag-query';

export const revalidate = 60;
/** Reports above the figures; the rest of the page's thirty follow the charts. */
const NEWEST = 10;
/** How many of them a phone shows before 展開. */
const NEWEST_ON_PHONE = 5;
/** Whole Taipei days in the daily keyword flow, before today. */
const FLOW_DAYS = 13;
/** Hours since Taipei midnight, counting the current one, so the flow's days start at midnight. */
const hoursIntoToday = () => Math.floor(((Date.now() + 8 * 3600e3) % 864e5) / 3600e3) + 1;
type Params = { tag: string };
type Query = { hours?: string; camp?: string; cursor?: string; flow?: string };
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Query>;
}): Promise<Metadata> {
  const tag = decodeRouteParam((await params).tag);
  const sp = await searchParams;
  const hours = Math.max(48, tagHours(sp));
  const recent = await fetchTagArticles(tag, hours).catch(() => null);
  const headline = recent?.articles[0]?.title;
  const description = headline
    ? `「${tag}」新聞與媒體報導對照。近 ${hours} 小時收錄的報導包括：${Array.from(headline).slice(0, 70).join('')}。查看關鍵字熱度與逐時趨勢。`
    : `追蹤「${tag}」相關新聞，對照各媒體報導、關鍵字熱度與逐時趨勢，探索相關事件。`;
  return {
    ...pageMetadata(`/tag/${encodeURIComponent(tag)}/`, `${tag}新聞與趨勢`, description, true),
    alternates: {
      canonical: `https://tag.observe.tw/tag/${encodeURIComponent(tag)}/`,
      types: { 'application/rss+xml': [{ url: `/feeds/tag/${encodeURIComponent(tag)}.xml`, title: `新文易數｜${tag}` }] },
    },
    // One camp or an older page of the list is a view of this page, not another one.
    ...(isCamp(sp.camp) || validCursor(sp.cursor) ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function TagPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Query> }) {
  const tag = decodeRouteParam((await params).tag);
  const sp = await searchParams;
  // The footer's @notes/tag/[tag] makes the same series request for the basis list.
  const hours = tagHours(sp);
  const camp = isCamp(sp.camp) ? sp.camp : null;
  const cursor = validCursor(sp.cursor);
  const span = hours % 24 === 0 ? `過去 ${hours / 24} 天` : `過去 ${hours} 小時`;
  const link = (patch: Parameters<ListingLink>[0] & { hours?: string }) => {
    const next: Record<string, string | null> = {
      hours: hours === 72 ? null : String(hours),
      camp,
      cursor,
      flow: flowSpan === 'day' ? null : flowSpan,
      ...patch,
    };
    const query = new URLSearchParams(Object.entries(next).filter((kv): kv is [string, string] => Boolean(kv[1])));
    return `/tag/${encodeURIComponent(tag)}/${query.size ? `?${query}` : ''}`;
  };
  // Keywords riding along: by day over two weeks unless the reader asks for hours.
  const flowSpan: 'day' | 'hour' = sp.flow === 'hour' ? 'hour' : 'day';
  const [series, { page, facets }, media, status, mentions, flowData, person, groups, visual, relations] = await Promise.all([
    fetchTagSeries(tag, 'all', hours),
    // The list and its camp split use the chart's window and every tagged article in it.
    fetchArticleListing({ tag, hours, camp, cursor }),
    fetchMedia().catch((): MediaInfo => ({})),
    fetchTagStatus(tag).catch(() => null),
    // Reports that name the tag in their title or summary but were not tagged with it.
    cursor ? Promise.resolve(null) : countArticles({ q: tag, hours }),
    fetchTagFlow(tag, flowSpan === 'day' ? FLOW_DAYS * 24 + hoursIntoToday() : hours, flowSpan).catch(() => null),
    fetchTagPerson(tag).catch(() => null),
    fetchTagGroups(tag).catch(() => []),
    // Older gateways lack the route: no picture rather than an error.
    fetchTagVisual(tag).catch(() => null),
    fetchTagRelations(tag).catch(() => null),
  ]);
  const flowHref = (v: 'day' | 'hour') => {
    const q = new URLSearchParams(
      Object.entries({ hours: hours === 72 ? null : String(hours), camp, flow: v === 'day' ? null : v }).filter(
        (kv): kv is [string, string] => Boolean(kv[1]),
      ),
    );
    return `/tag/${encodeURIComponent(tag)}/${q.size ? `?${q}` : ''}#keyword-flow`;
  };
  const tagged = facets?.total ?? 0;
  const untagged = mentions === null ? 0 : mentions - tagged;
  // The search range that covers the chart's window: the same one for 1, 3 and 7 days.
  const searchDays = hours <= 24 ? 1 : hours <= 72 ? 3 : hours <= 168 ? 7 : 31;
  const searchHref = `/search/?${new URLSearchParams({ q: tag, ...(searchDays === 31 ? {} : { days: String(searchDays) }) })}`;
  // A tag the site has never recorded: no articles, no counts, no ranking, history or events.
  if (
    status &&
    !relations?.relations.length &&
    !status.ranking &&
    !status.history &&
    status.threads.length === 0 &&
    status.related.length === 0 &&
    tagged === 0 &&
    !page?.articles.length &&
    !series.points.some((p) => p.count || p.hourlyCount)
  )
    notFound();
  // An older page of the list is a list; the first page opens with the newest few and keeps the rest below the figures.
  const older = cursor !== null;
  const newest = page && !older ? page.articles.slice(0, NEWEST) : (page?.articles ?? []);
  const rest = page && !older ? page.articles.slice(NEWEST) : [];
  const ranges = (
    <div className={filterRowClass}>
      {[24, 72, 168].map((h) => (
        <Link
          key={h}
          href={link({ hours: String(h), cursor: null })}
          aria-current={h === hours ? 'page' : undefined}
          className={filterChipClass(h === hours)}
        >
          {h === 24 ? '24 小時' : `${h / 24} 天`}
        </Link>
      ))}
    </div>
  );
  const reports = !page ? (
    <LoadFailure title="報導列表暫時無法載入" detail="資料來源沒有回應，不代表沒有報導；這一頁的走勢仍可參考。" />
  ) : (
    <section id="reports" className="min-w-0 scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold tracking-tight">
          {older ? '更早的報導' : '最新報導'}
          <ListScope facets={facets} span={span} camp={camp} link={link} />
        </h2>
        {ranges}
      </div>
      <ArticleList
        page={{ ...page, articles: newest }}
        phoneRows={older ? undefined : NEWEST_ON_PHONE}
        byHour={hours <= 24}
        empty={`${span}沒有標成 #${tag} 的報導${camp ? '（目前只看單一傾向）' : ''}。`}
      />
      {rest.length > 0 && (
        <a href="#more-reports" className={secondaryAction}>
          看其他報導 ↓
        </a>
      )}
      {older && <ArticlePager page={page} cursor={cursor} link={link} anchor="#reports" />}
      {untagged > 0 && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          另有 {untagged.toLocaleString()} 篇標題或摘要提到「{tag}」，但沒有這個標籤。
          <Link href={searchHref} className="text-brand-700 hover:underline dark:text-brand-400">
            看所有提到「{tag}」的文章 →
          </Link>
        </p>
      )}
    </section>
  );
  const outside =
    'inline-flex min-h-8 items-center whitespace-nowrap rounded-full border border-zinc-300 px-3 text-sm text-zinc-700 hover:border-brand-700 dark:border-zinc-700 dark:text-zinc-300';
  const side = (
    <>
      {facets && <ArticleFacets facets={facets} subject={`#${tag} `} span={span} camp={camp} link={link} media={media} />}
      {status && status.threads.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-medium text-zinc-600 dark:text-zinc-400">相關事件</h2>
          <ul className="divide-y divide-zinc-200 border-t border-zinc-300 text-sm dark:divide-zinc-800 dark:border-zinc-700">
            {status.threads.map((t) => (
              <li key={t.id} className="py-2">
                <Link href={`/eve/${t.id}/`} className="block hover:underline">
                  <EventId id={t.id} tags={t.majorTags} />
                </Link>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {taipei(t.firstTime)} 起 · 在榜 {t.hours} 小時
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="flex flex-wrap gap-2">
        <a
          href={`https://www.google.com/search?tbm=nws&q=${encodeURIComponent(tag)}`}
          className={outside}
          rel="noopener noreferrer"
          target="_blank"
        >
          Google 新聞 ↗
        </a>
        <a href={`/feeds/tag/${encodeURIComponent(tag)}.xml`} className={outside} title="用 RSS 閱讀器訂閱">
          RSS 訂閱
        </a>
      </p>
    </>
  );
  return (
    <div className="space-y-6">
      <StructuredData
        data={pageSchema(
          `/tag/${encodeURIComponent(tag)}/`,
          `${tag}新聞與趨勢`,
          [['/ranking/', '關鍵字排行']],
          (page?.articles ?? []).slice(0, 10).map((a) => ({ name: a.title, path: `/article/${a.id}/` })),
        )}
      />
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            <span className="text-zinc-600 dark:text-zinc-400">#</span>
            {tag}
          </h1>
          <FollowButton kind="tag" target={tag} />
          <TagGroupChips
            groups={groups}
            relations={relations?.relations}
            after={<RelationLink tag={tag} voting={relations?.voting ?? 0} />}
          />
        </div>
        {/* The picture and its 換圖 stay on one line; the text beside a sketch wraps instead. */}
        <div className="flex min-w-0 items-center gap-3 empty:hidden">
          {/* A sketch first; a place or logo before a namesake's bare line (「高雄」 is also an actor). */}
          {person?.avatar ? (
            <TagPerson person={person} />
          ) : visual ? (
            <TagVisual visual={visual} />
          ) : (
            person && <TagPerson person={person} />
          )}
          <PictureLink tag={tag} has={!!(person?.avatar ?? visual)} />
        </div>
      </header>
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">{reports}</div>
        <aside className="min-w-0 space-y-4">
          <TagScopes status={status} series={series} />
          {side}
        </aside>
      </div>
      {facets?.trend && (
        <MediaTrend
          title={`#${tag} 各媒體報導趨勢`}
          trend={facets.trend}
          names={Object.fromEntries(Object.entries(media).map(([key, o]) => [key, o.title ?? key]))}
          filters={{ tag }}
          now={Date.now()}
        />
      )}
      <section id="report-trend" className="scroll-mt-20 border-t border-zinc-300 pt-4 dark:border-zinc-700">
        <h2 className="mb-2 text-sm font-medium text-zinc-600 dark:text-zinc-300">
          報導趨勢（所有媒體 {series.basis.media.length} 家，{span}）
        </h2>
        <TagChart key={`${tag}:${hours}`} initial={series} />
      </section>
      {status && <TagStatusPanel status={status} />}
      {flowData && (
        <section id="keyword-flow" className="scroll-mt-20 space-y-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-lg font-semibold tracking-tight">關鍵字變化</h2>
            <TabRow
              label="關鍵字變化的單位"
              scroll={false}
              tabs={(
                [
                  ['day', '每日'],
                  ['hour', '每小時'],
                ] as const
              ).map(([v, name]) => ({ href: flowHref(v), label: name, current: v === flowSpan }))}
            />
          </div>
          <TagKeywordHistory key={`${tag}:${flowSpan}:${hours}`} initial={flowData} />
        </section>
      )}
      {page && rest.length > 0 && (
        <section id="more-reports" className="scroll-mt-20 space-y-4">
          <h2 className="text-lg font-semibold tracking-tight">其他報導</h2>
          <ArticleList page={{ ...page, articles: rest }} byHour={hours <= 24} empty="" />
          <ArticlePager page={page} cursor={cursor} link={link} anchor="#reports" />
        </section>
      )}
    </div>
  );
}
