import Link from 'next/link';
import { BaselineBar } from '@/components/CampBar';
import EmptyState from '@/components/EmptyState';
import EventCard, { type EventTier } from '@/components/EventCard';
import EventDayView, { dayHref, hourHref, taipeiDay } from '@/components/EventDayView';
import { EventIndex, HourTimeline, ViewSwitch } from '@/components/EventOverview';
import MediaSidebar from '@/components/MediaSidebar';
import MethodLink from '@/components/MethodLink';
import { primaryAction } from '@/lib/action-styles';
import { fetchMedia, type MediaInfo, taipei, taipeiHour } from '@/lib/api';
import { readEventSnapshot } from '@/lib/event-snapshot';
import { dayStories, fetchEventDay, PageDataError } from '@/lib/pages';
import { archiveDay, canonicalQuery, pageMetadata } from '@/lib/seo.mts';
import { dayText } from '@/lib/taipei-time';

export const revalidate = 120;
type Search = { limit?: string; at?: string; day?: string; view?: string };
const validAt = (raw: unknown) =>
  typeof raw === 'string' && !Number.isNaN(Date.parse(raw)) && /^\d{4}-\d{2}-\d{2}T/.test(raw) ? new Date(raw).toISOString() : undefined;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const at = validAt(sp.at);
  if (at || sp.view === 'hour')
    return pageMetadata(
      canonicalQuery('/event/', { at, view: at ? undefined : 'hour' }),
      at ? `${taipeiHour(at)} · 每小時事件表` : '每小時事件表',
      '每小時依新聞標籤共現整理熱門事件，並排比較各家媒體的報導標題與刊登時間。',
      true,
    );
  const day = archiveDay(sp.day);
  const data = day ? await fetchEventDay(day) : null;
  return {
    ...pageMetadata(
      canonicalQuery('/event/', { day }),
      day ? `${dayText(day)} · 事件表` : '事件表',
      day && data?.threads.length
        ? `${dayText(day)} 共 ${dayStories(data.threads).length} 件新聞事件，依全天熱度排序，比較各媒體的報導標題與藍綠分布。`
        : '每天依新聞標籤共現整理熱門事件，依全天熱度排序，並排比較各家媒體的報導標題與刊登時間。',
      true,
    ),
    ...(day && !data?.threads.length ? { robots: { index: false, follow: true } } : {}),
  };
}

const atLink = (iso: string) => `/event/?at=${encodeURIComponent(iso)}`;

// Front-page weighting: a few big stories, a tier of cards, then a dense list.
const HERO = 3,
  CARDS = 9;
const tierOf = (rank: number): EventTier => (rank <= HERO ? 'hero' : rank <= CARDS ? 'card' : 'row');

export default async function EventPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  if (sp.at || sp.view === 'hour') return <HourView sp={sp} />;
  const day = archiveDay(sp.day);
  const [data, media] = await Promise.all([fetchEventDay(day), fetchMedia().catch((): MediaInfo => ({}))]);
  if (!data) throw new PageDataError('The day of events');
  return <EventDayView data={data} media={media} today={data.day === taipeiDay(new Date().toISOString())} />;
}

/** One snapshot hour of the table (?at=, or the latest with ?view=hour). */
async function HourView({ sp }: { sp: Search }) {
  const limit = Math.min(30, Math.max(5, Number(sp.limit) || 30));
  const at = sp.at && !Number.isNaN(Date.parse(sp.at)) ? sp.at : undefined;
  const [data, media] = await Promise.all([readEventSnapshot(limit, at), fetchMedia().catch((): MediaInfo => ({}))]);
  if (!data) throw new PageDataError('The hour of events');
  if (data === 'missing' && at) return <NoSuchHour at={new Date(at).toISOString()} />;
  if (data === 'missing') throw new PageDataError('The latest hour of events');
  const archived = !!data.next;
  const max = Math.max(0, ...data.events.map((e) => e.score));
  const tiers = (['hero', 'card', 'row'] as const).map((t) => ({
    tier: t,
    items: data.events.filter((e) => tierOf(e.rank) === t),
  }));
  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">事件表</h1>
            <ViewSwitch view="hour" hourHref={archived ? atLink(data.hour) : hourHref()} dayHref={dayHref(taipeiDay(data.hour))} />
          </div>
          <a
            href="/feeds/events.xml"
            className="inline-flex min-h-8 items-center rounded-full border border-zinc-300 px-3 text-sm text-zinc-700 hover:border-brand-700 dark:border-zinc-700 dark:text-zinc-300"
            title="新事件出現時，用 RSS 閱讀器收到通知"
          >
            RSS 訂閱
          </a>
        </div>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {`${taipeiHour(data.hour)} 時段最重要的 ${data.events.length} 件事${data.stale ? '（分群排程延遲，顯示上次結果）' : ''}`}{' '}
          <MethodLink className="text-xs" />
        </p>
        {data.baseline && (
          <div className="mt-2">
            <BaselineBar b={data.baseline} />
          </div>
        )}
      </div>
      <nav className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center gap-2">
          {data.prev ? (
            <Link
              href={atLink(data.prev)}
              className="inline-flex items-center rounded-md bg-zinc-100 px-3 py-1 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            >
              ← 前一小時
            </Link>
          ) : (
            <span className="rounded-md px-3 py-1 text-zinc-600 dark:text-zinc-400">← 前一小時</span>
          )}
          {data.next ? (
            <Link
              href={atLink(data.next)}
              className="inline-flex items-center rounded-md bg-zinc-100 px-3 py-1 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            >
              後一小時 →
            </Link>
          ) : (
            <span className="rounded-md px-3 py-1 text-zinc-600 dark:text-zinc-400">後一小時 →</span>
          )}
          {archived && (
            <Link href={hourHref()} className={primaryAction}>
              回到最新
            </Link>
          )}
          <Link href={dayHref(taipeiDay(data.hour))} className="ml-auto text-brand-700 hover:underline dark:text-brand-400">
            看 {dayText(taipeiDay(data.hour))} 整天的事件 →
          </Link>
        </div>
        <HourTimeline hours={data.dayHours ?? []} dayStats={data.dayStats} current={data.hour} />
      </nav>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-8">
        <MediaSidebar label={`事件索引（${data.events.length} 件）`}>
          <div className="lg:sticky lg:top-4">
            <EventIndex events={data.events} />
          </div>
        </MediaSidebar>
        <div className="mt-5 min-w-0 space-y-6 lg:col-start-1 lg:row-start-1 lg:mt-0">
          {tiers.map(({ tier, items }) =>
            items.length === 0 ? null : tier === 'hero' ? (
              <ol key={tier} className="space-y-4" aria-label="頭條">
                {items.map((e) => (
                  <EventCard at={data.hour} key={e.rank} e={e} tier={tier} max={max} media={media} />
                ))}
              </ol>
            ) : tier === 'card' ? (
              <ol key={tier} className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="重要事件">
                {items.map((e) => (
                  <EventCard at={data.hour} key={e.rank} e={e} tier={tier} max={max} media={media} />
                ))}
              </ol>
            ) : (
              <section key={tier} aria-labelledby="more-heading">
                <h2
                  id="more-heading"
                  className="flex items-baseline gap-2 border-b border-zinc-300 pb-1 font-semibold dark:border-zinc-800"
                >
                  其他事件
                  <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">
                    第 {items[0].rank} 到 {items[items.length - 1].rank} 名
                  </span>
                </h2>
                <ol className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {items.map((e) => (
                    <EventCard at={data.hour} key={e.rank} e={e} tier={tier} max={max} media={media} />
                  ))}
                </ol>
              </section>
            ),
          )}
        </div>
      </div>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">計算時間 {data.builtAt ? taipei(data.builtAt) : '—'}</p>
    </div>
  );
}

/** ?at= names an hour nothing was kept for. Not a failure (asking again will not help) and not an empty hour. */
function NoSuchHour({ at }: { at: string }) {
  const day = taipeiDay(at);
  return (
    <div className="space-y-5">
      {/* The address is well formed, so the response is a 200; there is nothing here to index. */}
      <meta name="robots" content="noindex" />
      <h1 className="text-2xl font-semibold tracking-tight">事件表</h1>
      <EmptyState
        title={`沒有 ${taipeiHour(at)} 這個時段的事件表`}
        actions={[
          { href: dayHref(day), label: `看 ${dayText(day)} 整天的事件` },
          { href: hourHref(), label: '看最新時段' },
        ]}
      >
        <p>每小時的事件表是當時整理後存下來的，這個時段沒有存檔。可能早於本站開始整理事件的時間，或那個小時沒有整理成功。</p>
      </EmptyState>
    </div>
  );
}
