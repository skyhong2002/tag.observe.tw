import Link from 'next/link';
import FilterChips from '@/components/FilterChips';
import FormSuggestInput from '@/components/FormSuggestInput';
import LoadFailure from '@/components/LoadFailure';
import MediaIcon from '@/components/MediaIcon';
import MethodLink from '@/components/MethodLink';
import SectionTabs from '@/components/SectionTabs';
import SortHeading from '@/components/SortHeading';
import TableScroller, { RowDetails } from '@/components/TableScroller';
import { primaryAction } from '@/lib/action-styles';
import { taipei } from '@/lib/api';
import { relationshipQuery } from '@/lib/relationship-query.mts';
import { pageMetadata } from '@/lib/seo.mts';
import { fetchSimilarity, periodQuery } from '@/lib/similarity';
import { sourceRanking } from '@/lib/source-ranking.mts';
import { table } from '@/lib/table-styles';
import { similarityPeriod, similarityThreshold } from '../query';

export const revalidate = 60;
export const metadata = pageMetadata(
  '/similarity/sources/',
  '來源排行',
  '探索新聞明示的來源／引用，查看被註明篇數、註明來源的媒體與原文證據。',
);
export default async function SourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams,
    period = similarityPeriod(sp),
    threshold = similarityThreshold(sp);
  const params = relationshipQuery(sp);
  for (const [key, value] of periodQuery(period, threshold)) params.set(key, value);
  const data = await fetchSimilarity(period, threshold).catch(() => null);
  const ranked = data ? sourceRanking(data) : [];
  const rows = ranked.filter(
    (node) =>
      (!sp.country || node.countryCode === sp.country) &&
      (!sp.sourceQ || node.name.toLocaleLowerCase().includes(sp.sourceQ.toLocaleLowerCase())),
  );
  // Keep the graph's sort parameter intact when switching tabs.
  const sort = sp.sourceSort === 'name' || sp.sourceSort === 'country' || sp.sourceSort === 'citing' ? sp.sourceSort : 'incoming';
  const descending = sp.sourceDir ? sp.sourceDir === 'desc' : sort === 'incoming' || sort === 'citing';
  rows.sort((a, b) => {
    const diff =
      sort === 'incoming'
        ? a.incoming - b.incoming
        : sort === 'citing'
          ? a.citingMedia.length - b.citingMedia.length
          : a[sort].localeCompare(b[sort], 'zh-Hant');
    return descending ? -diff : diff;
  });
  const filters = new URLSearchParams(params);
  if (sp.sourceSort) filters.set('sourceSort', sort);
  if (sp.sourceDir) filters.set('sourceDir', descending ? 'desc' : 'asc');
  const sortHref = (key: string) => {
    const q = new URLSearchParams(filters);
    if (sp.sourceQ) q.set('sourceQ', sp.sourceQ);
    if (sp.country) q.set('country', sp.country);
    q.set('sourceSort', key);
    q.set('sourceDir', (key === sort ? !descending : key === 'incoming' || key === 'citing') ? 'desc' : 'asc');
    return `/similarity/sources/?${q}`;
  };
  const countries = data ? [...new Map(ranked.map((node) => [node.countryCode, node.country])).entries()] : [];
  const detailQuery = new URLSearchParams(periodQuery(period, threshold));
  detailQuery.set('direction', 'incoming');
  return (
    <div className="space-y-5 pb-8">
      <h1 className="text-2xl font-semibold tracking-tight">來源排行</h1>
      <SectionTabs here="/similarity/sources/" query={params.toString()} />

      <FilterChips
        label="來源排行期間"
        items={[24, 48, 72, 168].map((hours) => ({
          href: `/similarity/sources/?${new URLSearchParams({ ...Object.fromEntries(filters), from: '', to: '', hours: String(hours), ...(sp.sourceQ ? { sourceQ: sp.sourceQ } : {}), ...(sp.country ? { country: sp.country } : {}) })}`,
          label: hours < 48 ? `${hours} 小時` : `${hours / 24} 天`,
          current: data?.hours === hours,
        }))}
      />
      <form
        action="/similarity/sources/"
        className="flex flex-wrap items-end gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
      >
        {[...filters].map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
        <label htmlFor="sources-q" className="text-xs text-zinc-600 dark:text-zinc-400">
          搜尋來源
          <FormSuggestInput
            id="sources-q"
            source={{
              kind: 'list',
              items: data
                ? ranked.map((node) => ({
                    value: node.name,
                    media: node.external ? undefined : node.id,
                    hint: `${node.incoming.toLocaleString('zh-TW')} 篇`,
                  }))
                : [],
            }}
            name="sourceQ"
            defaultValue={sp.sourceQ}
            placeholder="媒體、通訊社或機構"
            wrapperClassName="mt-1"
            className="block rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:text-zinc-100"
          />
        </label>
        <label className="text-xs text-zinc-600 dark:text-zinc-400">
          來源所屬地區
          <select
            name="country"
            defaultValue={sp.country ?? ''}
            className="mt-1 block rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
          >
            <option value="">全部地區</option>
            {countries.map(([code, country]) => (
              <option key={code} value={code}>
                {country}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={primaryAction}>
          查詢
        </button>
      </form>
      {!data ? (
        <LoadFailure noindex title="來源排行暫時無法載入" detail="資料來源沒有回應，不代表沒有引用。可以重試一次。" />
      ) : (
        <>
          <p role="status" className="meta-dots text-xs text-zinc-600 dark:text-zinc-400">
            <span>符合 {rows.length} 個來源</span>
            <span>
              依{{ name: '來源', country: '所屬地區', incoming: '被註明篇數', citing: '註明來源的媒體數' }[sort]}
              {descending ? '遞減' : '遞增'}排序
            </span>
            <span>
              <MethodLink />
            </span>
            <span>統計更新 {taipei(data.generatedAt)}</span>
          </p>
          <TableScroller compact={[1, 2, 3]} phoneRows={30} unit="家" card label="來源排行，可左右捲動">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="bg-zinc-50 text-xs text-zinc-600 dark:text-zinc-400 dark:bg-zinc-900">
                <tr>
                  {(
                    [
                      ['name', '來源', 'lead'],
                      ['incoming', '被註明篇數', 'right'],
                      ['citing', '註明來源的媒體數', 'right'],
                      ['country', '所屬地區', 'left'],
                    ] as const
                  ).map(([key, label, align]) => (
                    <SortHeading key={key} align={align} label={label} active={key === sort} descending={descending} href={sortHref(key)} />
                  ))}
                  <th scope="col" className={table.cell}>
                    查看
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {rows.map((node) => {
                  const graph = new URLSearchParams(params);
                  graph.set('node', node.id);
                  graph.set('mode', 'citation');
                  graph.set('direction', 'incoming');
                  graph.set('view', 'evidence');
                  graph.set('limit', '0');
                  graph.delete('source');
                  graph.delete('target');
                  graph.delete('edgeKind');
                  graph.delete('edgeRelation');
                  graph.delete('edgeDirected');
                  graph.delete('relation');
                  graph.delete('q');
                  graph.delete('page');
                  return (
                    <tr key={node.id} className={table.row}>
                      <td className={table.lead}>
                        <div className={`${table.leadBox} flex items-center gap-2 max-sm:flex-col max-sm:items-start max-sm:gap-0`}>
                          <Link
                            href={`/media/${encodeURIComponent(node.id)}/references/?${detailQuery}`}
                            title={node.name}
                            className="flex min-w-0 max-w-full items-center gap-2 font-medium text-brand-700 hover:underline dark:text-brand-400"
                          >
                            <MediaIcon media={node.id} size={16} />
                            <span className={table.leadText}>{node.name}</span>
                          </Link>
                          {node.external && <p className="table-lead-extra text-xs text-zinc-600 dark:text-zinc-400">本期僅列引用</p>}
                        </div>
                        <RowDetails name={node.name} />
                      </td>
                      <td className={table.num}>{node.incoming.toLocaleString('zh-TW')}</td>
                      <td className={table.num}>{node.citingMedia.length}</td>
                      <td className={table.cell}>{node.country}</td>
                      <td className={table.cell}>
                        <Link href={`/similarity/?${graph}#graph-browser`} className="text-brand-700 hover:underline dark:text-brand-400">
                          關係圖 →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!rows.length && <p className="p-8 text-center text-zinc-600 dark:text-zinc-400">這段期間沒有符合篩選的明示來源或引用。</p>}
          </TableScroller>
        </>
      )}
    </div>
  );
}
