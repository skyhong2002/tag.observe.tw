import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArticleFacets, ArticleList, ArticlePager, type ListingLink, ListScope, RangeChips } from '@/components/ArticleResults';
import EmptyState from '@/components/EmptyState';
import EventId from '@/components/EventId';
import LoadFailure from '@/components/LoadFailure';
import MethodLink from '@/components/MethodLink';
import PhoneDisclosure from '@/components/PhoneDisclosure';
import Phrases from '@/components/Phrases';
import SectionTabs from '@/components/SectionTabs';
import TagSummaryCard from '@/components/TagSummaryCard';
import { fetchMedia, fetchTagSeries, fetchTagStatus, type MediaInfo } from '@/lib/api';
import { countArticles, fetchArticleListing, isCamp, periodLabel, rangeDays, validCursor } from '@/lib/article-search';
import { clipHeadline, selectEventLead } from '@/lib/event-presentation.mts';
import { eventName } from '@/lib/event-types.mts';
import { fetchEvents } from '@/lib/pages';

// Site search over every stored article: title, summary and exact tag (we do
// not search article bodies), via /api/v1/articles. The query is typed in the
// header's search box, which this page fills with it; with no query the page
// sends readers to the plain listing (最新文章). The scope and what the
// camp bar counts are in the footer's 資料來源與計算方式 (SearchMethod).

type Search = { q?: string; days?: string; camp?: string; cursor?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const q = (await searchParams).q?.trim();
  return { title: q ? `搜尋：${q}` : '最新文章', robots: { index: false } };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 60);
  const days = rangeDays(sp.days, 31);
  const camp = isCamp(sp.camp) ? sp.camp : null;
  const cursor = validCursor(sp.cursor);
  const link: ListingLink = (patch) => {
    const next: Record<string, string | null> = { q, days: days === 31 ? null : String(days), camp, ...patch };
    const params = new URLSearchParams(Object.entries(next).filter((kv): kv is [string, string] => Boolean(kv[1])));
    return `/search/?${params}`;
  };

  // Nothing to search for: the plain listing is the same list without a term.
  if (!q) redirect('/article/');
  // On the first page, whether the query is also a tag, and that tag's standing.
  const first = !cursor;
  const [{ page, facets }, media, events, tagged, status, series] = await Promise.all([
    fetchArticleListing({ q, days, camp, cursor }),
    fetchMedia().catch((): MediaInfo => ({})),
    first ? fetchEvents(30).catch(() => null) : null,
    first ? countArticles({ tag: q, hours: days * 24 }) : null,
    first ? fetchTagStatus(q).catch(() => null) : null,
    first ? fetchTagSeries(q, 'all', 72).catch(() => null) : null,
  ]);
  const needle = q.toLocaleLowerCase('zh-TW');
  const relatedEvents = (events?.events ?? [])
    .filter(
      (e) =>
        e.relatedEventPk &&
        [...e.major, ...e.tags.map((t) => t.tag), ...e.news.map((n) => n.title)].some((s) => s.toLocaleLowerCase('zh-TW').includes(needle)),
    )
    .slice(0, 3);

  return (
    <div className="space-y-5">
      <SectionTabs here="/article/" />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">「{q}」的搜尋結果</h1>
        <p className="text-xs">
          <MethodLink />
        </p>
      </div>

      {!page ? (
        <LoadFailure
          title="搜尋暫時沒有結果可以顯示"
          detail="搜尋服務沒有回應，不代表沒有符合的報導。可以重試一次，或先看其他頁面。"
          back={{ href: '/article/', label: '看最新文章' }}
        />
      ) : (
        <>
          <RangeChips days={days} defaultDays={31} link={link} />

          {/* On phones the matches come first; what surrounds them follows the list. */}
          <div className="flex flex-col gap-5">
            {(tagged || relatedEvents.length > 0) && (
              <div className="space-y-4 max-sm:order-1">
                {tagged ? (
                  <PhoneDisclosure label={`「${q}」的關鍵字趨勢`}>
                    <TagSummaryCard tag={q} tagged={tagged} span={periodLabel(days)} status={status} points={series?.points ?? null} />
                  </PhoneDisclosure>
                ) : null}

                {relatedEvents.length > 0 && (
                  <section className="space-y-2" aria-label="相關焦點事件">
                    <h2 className="text-sm font-medium text-zinc-600 dark:text-zinc-400">相關焦點事件</h2>
                    <ul className="grid grid-cols-1 gap-2 md:grid-cols-3">
                      {relatedEvents.map((e) => {
                        const lead = selectEventLead(e.news, e.major);
                        return (
                          <li key={e.relatedEventPk}>
                            <Link
                              href={`/eve/${e.relatedEventPk}/`}
                              className="block h-full rounded-xl border border-zinc-300 bg-white p-3 text-sm hover:border-brand-700 dark:border-zinc-800 dark:bg-zinc-900"
                            >
                              <EventId id={e.relatedEventPk} tags={eventName(e)} />
                              <span className="mt-1 line-clamp-2 block font-medium">
                                <Phrases text={lead ? clipHeadline(lead.title) : e.major.join('、')} words={e.major} />
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
              {facets && facets.total > 0 && (
                <aside className="max-lg:order-1 lg:order-2">
                  <div className="lg:sticky lg:top-20">
                    <ArticleFacets facets={facets} subject={`「${q}」`} span={periodLabel(days)} camp={camp} link={link} media={media} />
                  </div>
                </aside>
              )}
              <div className="min-w-0 space-y-4">
                <h2 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold tracking-tight">
                  符合的報導
                  <ListScope facets={facets} span={periodLabel(days)} camp={camp} link={link} />
                </h2>
                <ArticleList page={page} q={q} empty={<NoResults q={q} days={days} camp={!!camp} link={link} />} />
                <ArticlePager page={page} cursor={cursor} link={link} />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Nothing matched: what was searched, why that can happen, and where to go instead. */
function NoResults({ q, days, camp, link }: { q: string; days: number; camp: boolean; link: ListingLink }) {
  return (
    <EmptyState
      title={
        <>
          {days === 31 ? '近一個月' : days === 1 ? '過去 24 小時' : `過去 ${days} 天`}沒有符合「{q}」的報導{camp && '（目前只看單一傾向）'}
        </>
      }
      actions={[
        days < 31
          ? { href: link({ days: null, cursor: null }), label: '改搜近一個月' }
          : camp
            ? { href: link({ camp: null, cursor: null }), label: '不限傾向再搜一次' }
            : { href: '/ranking/', label: '看現在的熱門關鍵字' },
        { href: '/article/query/', label: '進階查詢' },
        { href: '/event/', label: '看今天的事件' },
      ]}
    >
      <ul className="list-disc space-y-1 pl-5">
        <li>搜尋比對標題、摘要與標籤，不搜內文；試試較短或較常見的說法，例如人名只打姓名。</li>
        <li>確認有沒有錯字，或改用中文全名、英文縮寫的另一種寫法。</li>
        {days < 31 && <li>放寬期間，可能找到較早的報導。</li>}
      </ul>
    </EmptyState>
  );
}
