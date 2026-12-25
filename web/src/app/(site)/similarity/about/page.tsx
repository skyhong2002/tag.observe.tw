import Link from 'next/link';
import LoadFailure from '@/components/LoadFailure';
import MediaHoverLink from '@/components/MediaHoverLink';
import MediaIcon from '@/components/MediaIcon';
import MethodLink from '@/components/MethodLink';
import SectionTabs from '@/components/SectionTabs';
import SortIndicator from '@/components/SortIndicator';
import TableScroller, { RowDetails } from '@/components/TableScroller';
import { relationshipQuery } from '@/lib/relationship-query.mts';
import { pageMetadata } from '@/lib/seo.mts';
import { fetchSimilarity, periodQuery, type SimilarityData } from '@/lib/similarity';
import { table } from '@/lib/table-styles';
import { number, periodLabel, taipei } from '../format';
import { type SimilarityQuery, similarityPeriod, similarityThreshold } from '../query';

export const metadata = pageMetadata(
  '/similarity/about/',
  '內文擷取狀態',
  '查看新聞內文的擷取與比對狀態，了解相似度分析的資料涵蓋、更新情況與限制。',
);

export default async function SimilarityAboutPage({
  searchParams,
}: {
  searchParams: Promise<SimilarityQuery & { sort?: string; dir?: string }>;
}) {
  const query = await searchParams;
  const period = similarityPeriod(query);
  const threshold = similarityThreshold(query);
  const params = relationshipQuery({ ...query, ...Object.fromEntries(periodQuery(period, threshold)) }).toString();
  const data = await fetchSimilarity(period, threshold).catch(() => null);
  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">擷取狀態</h1>
        <SectionTabs here="/similarity/about/" query={params} />
        {data ? <Overview data={data} /> : <LoadFailure noindex title="本期統計暫時無法載入" />}
      </header>
      {data && <CoverageTable rows={data.coverage} params={params} sort={query.sort} dir={query.dir} />}
    </div>
  );
}

type CoverageRow = SimilarityData['coverage'][number];
const LOW = 0.8;

/** First in plain words: how much of what we collected could be compared, and what a gap does to the other pages. */
function Overview({ data }: { data: SimilarityData }) {
  const counted = data.coverage.filter((row) => !row.excludedFromStatistics);
  const sum = (key: 'total' | 'usable' | 'missing' | 'pending') => counted.reduce((n, row) => n + row[key], 0);
  const total = sum('total');
  const rate = total ? sum('usable') / total : 0;
  const low = counted.filter((row) => row.total > 0 && row.usable / row.total < LOW);
  return (
    <section
      aria-label="內文擷取是否正常"
      className="space-y-2 rounded-xl border border-zinc-300 p-4 text-sm leading-6 dark:border-zinc-800"
    >
      <h2 className="text-base font-semibold">{total ? `${Math.round(rate * 100)}% 的報導有內文可以比對` : '這段期間還沒有報導'}</h2>
      <p className="text-zinc-700 dark:text-zinc-300">
        {periodLabel(data)}收錄 {number(total)} 篇，{number(sum('usable'))} 篇取得了夠長的內文；{number(sum('missing'))} 篇沒取到，
        {number(sum('pending'))} 篇還在排隊。
      </p>
      <p className="text-zinc-700 dark:text-zinc-300">
        沒有內文的報導不會算進相似與轉載統計，所以缺得多的媒體，那些數字會偏低
        {low.length > 0 ? `。目前有 ${low.length} 家不到 ${LOW * 100}%，表裡以橘色標出。` : '。目前每家都在 80% 以上。'}
      </p>
      <p className="meta-dots text-xs text-zinc-600 dark:text-zinc-400">
        <span>統計更新 {taipei(data.generatedAt)}</span>
        <span>
          <MethodLink />
        </span>
      </p>
    </section>
  );
}
const share = (row: CoverageRow) => (row.total ? row.usable / row.total : -1);
// Every column header sorts, as on /media: numbers start descending, the name ascending.
const collator = new Intl.Collator('zh-Hant-TW-u-co-stroke');
const SORTS = {
  name: (row: CoverageRow) => row.name,
  total: (row: CoverageRow) => row.total,
  usable: (row: CoverageRow) => row.usable,
  share,
  indexed: (row: CoverageRow) => row.indexed,
  missing: (row: CoverageRow) => row.missing,
  pending: (row: CoverageRow) => row.pending,
} satisfies Record<string, (row: CoverageRow) => number | string>;
type SortKey = keyof typeof SORTS;
const cell = table.num;
const count = (value: number) => <span className={value ? '' : 'text-zinc-600 dark:text-zinc-400'}>{number(value)}</span>;
const percent = (value: number) => (value < 0 ? '—' : `${Math.round(value * 100)}%`);

function CoverageTable({ rows, params, sort: rawSort, dir: rawDir }: { rows: CoverageRow[]; params: string; sort?: string; dir?: string }) {
  const sort: SortKey = rawSort && rawSort in SORTS ? (rawSort as SortKey) : 'total';
  const dir = rawDir === 'asc' || rawDir === 'desc' ? rawDir : sort === 'name' ? 'asc' : 'desc';
  const sorted = [...rows].sort((a, b) => {
    const x = SORTS[sort](a),
      y = SORTS[sort](b);
    const order = typeof x === 'string' ? collator.compare(x, y as string) : x - (y as number);
    return (dir === 'asc' ? order : -order) || b.total - a.total || collator.compare(a.name, b.name);
  });
  const counted = rows.filter((row) => !row.excludedFromStatistics);
  const sum = (key: 'total' | 'usable' | 'indexed' | 'missing' | 'pending') => counted.reduce((total, row) => total + row[key], 0);
  const sortLink = (col: SortKey) => {
    const next = new URLSearchParams(params);
    const nextDir = sort === col ? (dir === 'asc' ? 'desc' : 'asc') : col === 'name' ? 'asc' : 'desc';
    if (col !== 'total' || nextDir !== 'desc') {
      next.set('sort', col);
      next.set('dir', nextDir);
    }
    return `/similarity/about/?${next}#coverage-title`;
  };
  const Th = ({ col, label, className = '' }: { col: SortKey; label: string; className?: string }) => (
    <th className={`${table.cell} ${className}`} aria-sort={sort === col ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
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
    <section className="space-y-3" aria-labelledby="coverage-title">
      <div>
        <h2 id="coverage-title" className="scroll-mt-20 text-base font-semibold">
          各媒體擷取狀態
        </h2>
        <details className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
          <summary className="inline-flex cursor-pointer items-center py-1 text-brand-700 dark:text-brand-400">各欄是什麼意思</summary>
          <ul className="list-disc space-y-1 pl-5 leading-5">
            <li>有內文：取得完整內文，長度也足以比對。</li>
            <li>已比對：其中已經和其他媒體比過的篇數。</li>
            <li>沒取到：抓取失敗，或內文太短。</li>
            <li>排隊中：已收錄，內文還沒去抓。</li>
          </ul>
        </details>
      </div>
      <TableScroller compact={[1, 2, 3]} phoneRows={30} unit="家" card label="各媒體擷取狀態表格，可左右捲動">
        <table className="w-full min-w-[48rem] text-sm">
          <thead className="bg-zinc-50 text-left text-xs text-zinc-600 dark:text-zinc-400 dark:bg-zinc-950">
            <tr>
              <Th col="name" label="媒體" className={table.leadHead} />
              <Th col="total" label="收錄篇數" className="text-right" />
              <Th col="usable" label="有內文" className="text-right" />
              <Th col="share" label="有內文比例" className="w-[28%] min-w-40" />
              <Th col="indexed" label="已比對" className="text-right" />
              <Th col="missing" label="沒取到" className="text-right" />
              <Th col="pending" label="排隊中" className="text-right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {sorted.map((row) => {
              const value = share(row);
              const low = value >= 0 && value < LOW;
              return (
                <tr key={row.media} className={`${table.row} ${row.excludedFromStatistics ? 'text-zinc-600 dark:text-zinc-400' : ''}`}>
                  <td className={table.lead}>
                    <MediaHoverLink
                      media={row.media}
                      icon={false}
                      title={row.name}
                      className={`${table.leadBox} flex flex-wrap items-center gap-x-2 gap-y-1 font-medium hover:underline`}
                    >
                      <span className="flex min-w-0 max-w-full items-center gap-2">
                        <MediaIcon media={row.media} size={16} />
                        <span className={table.leadText}>{row.name}</span>
                      </span>
                      {row.excludedFromStatistics && (
                        <span
                          className={`${table.leadExtra} shrink-0 whitespace-nowrap rounded bg-zinc-100 px-1.5 py-px text-xs font-medium text-zinc-600 ring-1 ring-inset ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700`}
                        >
                          排除統計
                        </span>
                      )}
                    </MediaHoverLink>
                    <RowDetails name={row.name} />
                  </td>
                  <td className={cell}>{count(row.total)}</td>
                  <td className={cell}>{count(row.usable)}</td>
                  <td className={table.cell} title={`${row.name}：有內文 ${number(row.usable)}／${number(row.total)} 篇`}>
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1" aria-hidden>
                        {value > 0 && (
                          <div
                            className={`h-2 rounded-r ${low ? 'bg-amber-500' : 'bg-zinc-600 dark:bg-zinc-400'}`}
                            style={{ width: `${Math.max(1.5, value * 100)}%` }}
                          />
                        )}
                      </div>
                      <span className={`w-11 text-right tabular-nums ${low ? 'text-amber-700 dark:text-amber-400' : ''}`}>
                        {percent(value)}
                      </span>
                    </div>
                  </td>
                  <td className={cell}>{count(row.indexed)}</td>
                  <td className={cell}>{count(row.missing)}</td>
                  <td className={cell}>{count(row.pending)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-zinc-300 bg-zinc-50 font-medium dark:border-zinc-700 dark:bg-zinc-950">
            <tr>
              <th scope="row" className={`${table.leadHead} text-left font-medium`}>
                <div className={`${table.leadBox} truncate`} title="合計（不含排除統計）">
                  合計（不含排除統計）
                </div>
              </th>
              <td className={cell}>{number(sum('total'))}</td>
              <td className={cell}>{number(sum('usable'))}</td>
              <td className={table.num}>{percent(sum('total') ? sum('usable') / sum('total') : -1)}</td>
              <td className={cell}>{number(sum('indexed'))}</td>
              <td className={cell}>{number(sum('missing'))}</td>
              <td className={cell}>{number(sum('pending'))}</td>
            </tr>
          </tfoot>
        </table>
      </TableScroller>
    </section>
  );
}
