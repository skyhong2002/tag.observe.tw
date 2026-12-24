import Link from 'next/link';
import { type TagStatus, taipeiHour } from '@/lib/api';
import type { TagSeries } from '@/lib/tag-series-history.mts';

// Where the tag stands, in the two rankings the site has, side by side: 新聞媒體
// (the ranking's news basis) and 所有媒體 (the chart below). Both state the same
// measure, the rank by 分數, so a different number is a different set of
// outlets and nothing else.

const muted = 'text-zinc-600 dark:text-zinc-400';
// Orange is what can be pressed; a rise is the darker ink.
const rising = 'font-medium text-zinc-900 dark:text-zinc-100';

function Scope({
  name,
  outlets,
  href,
  rank,
  score,
  count,
  hour,
  extra,
}: {
  name: string;
  outlets: number;
  href: string;
  rank: number | null;
  score: number | null;
  count: number | null;
  hour: string;
  extra?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 p-4" aria-label={`${name} ${outlets} 家的排行`}>
      <h2 className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm font-medium">
        <span>
          {name} <span className="tabular-nums">{outlets} 家</span>
        </span>
        <Link
          href={href}
          className={`inline-flex items-center text-xs font-normal text-brand-700 hover:underline max-lg:-my-3 pointer-coarse:-my-3 dark:text-brand-400`}
        >
          看排行 →
        </Link>
      </h2>
      <p className="mt-1 text-2xl font-semibold leading-tight tabular-nums">{rank ? `第 ${rank} 名` : '未入榜'}</p>
      <p className={`mt-1 text-xs leading-5 tabular-nums ${muted}`}>
        依分數{score !== null && ` ${score.toFixed(1)}`}
        {count !== null && <span className="block whitespace-nowrap">24 小時 {count.toLocaleString('zh-TW')} 篇</span>}
      </p>
      {extra}
      <p className={`text-xs leading-5 tabular-nums ${muted}`}>{taipeiHour(hour)} 時段</p>
    </section>
  );
}

export default function TagScopes({ status, series }: { status: TagStatus | null; series: TagSeries }) {
  const news = status?.ranking ?? null;
  const last = series.points.findLast((p) => p.score !== null) ?? null;
  if (!news && !last) return null;
  const delta = news && news.rank24h !== null ? news.rank24h - news.rank : null;
  return (
    <div className="grid grid-cols-2 divide-x divide-zinc-200 rounded-xl border border-zinc-300 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
      {news ? (
        <Scope
          name="新聞媒體"
          outlets={news.basisMediaCount}
          href={`/ranking/?category=${news.category}&order=score`}
          rank={news.rank}
          score={news.normalized}
          count={news.count}
          hour={news.hourStart}
          extra={
            <p className={`text-xs leading-5 tabular-nums ${muted}`}>
              {news.new ? (
                <span className={rising}>新上榜</span>
              ) : delta === null ? (
                '沒有 24 小時前的名次'
              ) : delta > 0 ? (
                <span className={rising}>▲ 比昨天升 {delta} 名</span>
              ) : delta < 0 ? (
                `▼ 比昨天降 ${-delta} 名`
              ) : (
                '名次和昨天相同'
              )}
            </p>
          }
        />
      ) : (
        <p className={`p-4 text-sm ${muted}`}>目前不在新聞媒體排行榜上。</p>
      )}
      {last ? (
        <Scope
          name="所有媒體"
          outlets={series.basis.media.length}
          href="/ranking/?category=all&order=score"
          rank={last.rank}
          score={last.score}
          count={last.count}
          hour={last.t}
        />
      ) : (
        <p className={`p-4 text-sm ${muted}`}>所有媒體的排行暫時沒有資料。</p>
      )}
    </div>
  );
}
