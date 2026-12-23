import Link from 'next/link';
import LoadFailure from '@/components/LoadFailure';
import MediaHoverLink from '@/components/MediaHoverLink';
import MethodLink from '@/components/MethodLink';
import NewsList from '@/components/NewsList';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { taipei } from '@/lib/api';
import { clipHeadline } from '@/lib/event-presentation.mts';
import { describeGap } from '@/lib/journalists';
import { readingTitle } from '@/lib/reading.mts';
import { relationLabel } from '@/lib/relation-label.mts';
import type { ArticleSimilarity } from '@/lib/similarity';

const percent = (value: number) => `${Math.round(value * 100)}%`;
const linkStyle = 'text-brand-700 hover:underline dark:text-brand-400';
// Order of publication is context, not a verdict: one neutral tone for both directions.
const tone = 'rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300';

function order(ownAt: string, otherAt: string): string {
  const minutes = Math.round((Date.parse(otherAt) - Date.parse(ownAt)) / 60_000);
  if (!Number.isFinite(minutes)) return '刊登先後不明';
  if (Math.abs(minutes) < 1) return '一分鐘內同時刊登';
  return minutes > 0 ? `本篇早 ${describeGap(minutes)} 刊登` : `對方早 ${describeGap(minutes)} 刊登`;
}

/** Stored matches of this article at other outlets, from the similarity index. */
export default function ArticleSimilar({ data, publishedAt }: { data: ArticleSimilarity | null; publishedAt: string }) {
  const windowDays = data?.windowDays ?? 7;
  let status: string | null = null;
  if (data && !data.indexedAt) status = '尚待比對';
  else if (data?.chars === null) status = '內文太短，未納入比對';
  else if (data && !data.matches.length) status = `前後 ${windowDays} 天內沒有其他媒體的相似內文`;
  return (
    <section aria-labelledby="similar-heading">
      <h3 id="similar-heading" className="mb-1 text-sm font-medium">
        他站相似報導
        {data && data.matches.length > 0 && (
          <span className="ml-2 text-xs font-normal text-zinc-600 dark:text-zinc-400">{data.matches.length} 篇</span>
        )}
      </h3>
      {/* The window, threshold and full caveat are in the footer's 資料來源與計算方式 (ArticleMethod). */}
      <p className="text-xs leading-6">
        <MethodLink>相似不等於抄襲</MethodLink>
      </p>
      {!data ? (
        <div className="mt-3">
          <LoadFailure title="相似報導暫時無法載入" detail="沒有讀到比對結果，不代表沒有相似的報導。" />
        </div>
      ) : status ? (
        <p role="status" className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
          {status}
        </p>
      ) : (
        <NewsList className="mt-2">
          {data.matches.map((match) => {
            const other = match.article;
            const headline = readingTitle(other.title);
            return (
              <li key={other.id} className="news-row py-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  <MediaHoverLink
                    media={other.media}
                    className="font-medium text-zinc-700 hover:underline max-lg:-my-3 pointer-coarse:-my-3 dark:text-zinc-300"
                  >
                    {other.mediaTitle}
                  </MediaHoverLink>
                  <time dateTime={other.publishedAt}>{taipei(other.publishedAt)}</time>
                  <span className={tone}>
                    {match.relation?.publication === 'unknown' ? '刊登時間未確認' : order(publishedAt, other.publishedAt)}
                  </span>
                  <span className="tabular-nums">相似 {percent(match.score)}</span>
                  {match.kind === 'identical' && <span className={tone}>內文相同</span>}
                  <span className={tone}>{relationLabel(match.relation)}</span>
                </div>
                <p className="mt-1 break-words text-[15px] leading-7">
                  <Link href={`/article/${other.id}/`} className="news-title hover:text-brand-700 dark:hover:text-brand-400">
                    <Phrases text={clipHeadline(headline.title)} />
                  </Link>
                </p>
                <SourceLink url={other.url} showUrl />
                {match.evidence && (
                  <details className="mt-0.5 text-xs">
                    <summary className="cursor-pointer py-1 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">
                      共同片段
                    </summary>
                    <p className="break-words border-l-2 border-zinc-200 pl-3 leading-6 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
                      {match.evidence}
                    </p>
                  </details>
                )}
              </li>
            );
          })}
        </NewsList>
      )}
      <p className="mt-2 text-xs">
        <Link href="/similarity/" className={linkStyle}>
          看各媒體的相似與引用
        </Link>
      </p>
    </section>
  );
}
