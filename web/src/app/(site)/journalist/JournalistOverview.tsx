import FilterChips from '@/components/FilterChips';
import LoadFailure from '@/components/LoadFailure';
import { taipei } from '@/lib/api';
import { fetchJournalists, INDEX_HOURS } from '@/lib/journalists';
import JournalistTable from './JournalistTable';

const number = (value: number) => value.toLocaleString('zh-TW');

export default async function JournalistOverview({
  hours = 48,
  initialQuery = '',
  initialMedia = '',
}: {
  hours?: number;
  initialQuery?: string;
  initialMedia?: string;
}) {
  hours = (INDEX_HOURS as readonly number[]).includes(hours) ? hours : 48;
  const data = await fetchJournalists(hours);
  const periodLabel = (value: number) => (value < 48 ? `${value} 小時` : `${value / 24} 天`);
  return (
    <div className="space-y-4 pb-4">
      <header className="mb-3">
        <FilterChips
          label="期間"
          showLabel
          className="mt-3"
          items={INDEX_HOURS.map((value) => ({
            href: `/byline/?${new URLSearchParams({ hours: String(value), ...(initialQuery ? { q: initialQuery } : {}), ...(initialMedia ? { media: initialMedia } : {}) })}`,
            label: periodLabel(value),
            current: value === hours,
          }))}
        />
      </header>
      {data ? (
        <>
          <dl className="mb-4 flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">
            <div>
              <dt>個人／筆名署名</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {number(data.totals.journalists)}
              </dd>
            </div>
            <div>
              <dt>有人名署名的文章</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {number(data.totals.articles)}
                <span className="ml-1 text-xs font-normal">／{number(data.totals.credited)} 篇有署名欄位</span>
              </dd>
            </div>
            <div>
              <dt>相似度索引已比對</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {number(data.index.analyzed)}
                <span className="ml-1 text-xs font-normal">篇，{taipei(data.index.from)} 之後刊登</span>
              </dd>
            </div>
          </dl>
          <JournalistTable
            key={`${hours}:${initialQuery}:${initialMedia}`}
            rows={data.journalists}
            limit={data.limit}
            hours={hours}
            initialQuery={initialQuery}
            initialMedia={initialMedia}
          />
        </>
      ) : (
        <LoadFailure noindex title="記者資料暫時無法載入" detail="資料來源沒有回應，不代表沒有具名文章。可以重試一次。" />
      )}
    </div>
  );
}
