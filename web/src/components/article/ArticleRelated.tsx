import Link from 'next/link';
import EventId from '@/components/EventId';
import LoadFailure from '@/components/LoadFailure';
import MediaHoverLink from '@/components/MediaHoverLink';
import MethodLink from '@/components/MethodLink';
import NewsList from '@/components/NewsList';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { taipei } from '@/lib/api';
import { count } from '@/lib/numbers';
import { readingTitle } from '@/lib/reading.mts';
import type { ArticleRelated as Related, RelatedArticle } from '@/lib/related';

const linkStyle = 'text-brand-700 hover:underline dark:text-brand-400';

/** Reports shown before the rest fold under 再看 N 篇, an even number, for two columns. */
const SHOWN = 6;

function RelatedList({ id, title, items }: { id: string; title: string; items: RelatedArticle[] }) {
  if (!items.length) return null;
  const row = (item: RelatedArticle) => (
    <li key={item.id} className="news-row py-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-zinc-600 dark:text-zinc-400">
        <MediaHoverLink
          media={item.media}
          className="font-medium text-zinc-700 hover:underline max-lg:-my-3 pointer-coarse:-my-3 dark:text-zinc-300"
        >
          {item.mediaTitle}
        </MediaHoverLink>
        <time dateTime={item.publishedAt}>{taipei(item.publishedAt)}</time>
      </div>
      <p className="mt-1 break-words text-[15px] leading-7">
        <Link href={`/article/${item.id}/`} className="news-title hover:text-brand-700 dark:hover:text-brand-400">
          <Phrases text={readingTitle(item.title).title} words={item.sharedTags} />
        </Link>
      </p>
      <SourceLink url={item.url} showUrl />
      <p className="text-[13px] text-zinc-600 dark:text-zinc-400">共同關鍵字：{item.sharedTags.map((tag) => `#${tag}`).join(' ')}</p>
    </li>
  );
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="text-sm font-medium">
        {title}
        <span className="ml-2 text-xs font-normal text-zinc-600 dark:text-zinc-400">{count(items.length)} 篇</span>
      </h3>
      <NewsList className="mt-1">{items.slice(0, SHOWN).map(row)}</NewsList>
      {items.length > SHOWN && (
        <details className="group">
          <summary className="cursor-pointer list-none py-2 text-sm text-brand-700 hover:underline dark:text-brand-400 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">再看 {items.length - SHOWN} 篇 ▾</span>
            <span className="hidden group-open:inline">收起 ▴</span>
          </summary>
          <NewsList>{items.slice(SHOWN).map(row)}</NewsList>
        </details>
      )}
    </section>
  );
}

/** 其他媒體怎麼報: body matches (passed in as `similar`) and other outlets' reports on the subject, under the article itself. */
export function OtherCoverage({ data, similar }: { data: Related | null; similar: React.ReactNode }) {
  return (
    <section aria-labelledby="other-coverage" className="space-y-6">
      <h2 id="other-coverage" className="scroll-mt-20 text-lg font-semibold">
        其他媒體怎麼報
      </h2>
      <RelatedList id="related-other" title="相關報導" items={data?.otherMedia ?? []} />
      {similar}
    </section>
  );
}

/** Beside the article: the events it belongs to and this outlet's other reports on the subject. */
export default function ArticleRelated({ data, mediaTitle }: { data: Related | null; mediaTitle: string }) {
  const days = data?.windowDays ?? 3;
  const nothingRelated = data && !data.events.length && !data.otherMedia.length && !data.sameMedia.length;
  return (
    <section aria-labelledby="related-heading" className="space-y-7">
      {/* How stories are picked and ranked is in the footer's 資料來源與計算方式 (ArticleMethod). */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="related-heading" className="text-base font-semibold">
          延伸閱讀
        </h2>
        <MethodLink className="text-xs" />
      </div>
      {data && data.events.length > 0 && (
        <section aria-labelledby="related-events">
          <h3 id="related-events" className="text-sm font-medium">
            所屬事件
          </h3>
          <ul className="mt-2 space-y-2 text-sm">
            {data.events.map((event) => (
              <li key={event.id} className="border-l-2 border-zinc-300 pl-3 dark:border-zinc-700">
                <EventId id={event.id} tags={event.majorTags ?? event.sharedTags} className="block" />
                <Link href={`/eve/${event.id}/`} className={`${linkStyle} leading-7`}>
                  <Phrases text={readingTitle(event.title).title} words={event.sharedTags} />
                </Link>
                <p className="text-[13px] text-zinc-600 dark:text-zinc-400">
                  <span className="block tabular-nums">
                    {taipei(event.firstTime)} – {taipei(event.lastTime)}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <RelatedList id="related-same" title={`${mediaTitle}的其他相關報導`} items={data?.sameMedia ?? []} />
      {!data && <LoadFailure title="延伸閱讀暫時無法載入" detail="文章本身不受影響。" />}
      {nothingRelated && (
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
          {data.tags.length ? `前後 ${days} 天內沒有找到同一題的其他報導。` : '這篇沒有關鍵字，無法找出同一題的其他報導。'}
        </p>
      )}
    </section>
  );
}
