import Link from 'next/link';
import { ArticleList } from '@/components/ArticleResults';
import FormSuggestInput from '@/components/FormSuggestInput';
import LoadFailure from '@/components/LoadFailure';
import MediaTrend from '@/components/MediaTrend';
import { FormOutletPicker } from '@/components/OutletPicker';
import SectionTabs from '@/components/SectionTabs';
import { primaryAction, quietAction } from '@/lib/action-styles';
import { fetchMedia, type MediaInfo } from '@/lib/api';
import { QUERY_DAYS, queryArticles, validCursor } from '@/lib/article-search';
import { resolveSource } from '@/lib/article-source';

export const metadata = { title: '進階文章查詢', robots: { index: false, follow: true } };
export const revalidate = 60;
type Query = {
  q?: string;
  credit?: string;
  media?: string;
  source?: string;
  tag?: string;
  section?: string;
  days?: string;
  from?: string;
  to?: string;
  cursor?: string;
};
const input =
  'mt-1 block min-w-0 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:text-zinc-100';
const validDay = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
export default async function ArticleQueryPage({ searchParams }: { searchParams: Promise<Query> }) {
  const sp = await searchParams,
    days = QUERY_DAYS.find((d) => String(d) === sp.days) ?? 7,
    cursor = validCursor(sp.cursor);
  const filters: Record<string, string> = { hours: String(days * 24) };
  for (const key of ['q', 'credit', 'media', 'source', 'tag', 'section'] as const) if (sp[key]?.trim()) filters[key] = sp[key].trim();
  let error = '';
  if (sp.from || sp.to) {
    if (!sp.from || !sp.to || !validDay(sp.from) || !validDay(sp.to) || sp.from > sp.to) error = '請選擇有效的開始與結束日期。';
    else {
      const since = Date.parse(`${sp.from}T00:00:00+08:00`),
        until = Date.parse(`${sp.to}T00:00:00+08:00`) + 86400000;
      if (until - since > 31 * 86400000) error = '日期範圍最多 31 天。';
      else {
        filters.since = new Date(since).toISOString();
        filters.until = new Date(until).toISOString();
      }
    }
  }
  const media = await fetchMedia().catch((): MediaInfo => ({}));
  // Readers type an outlet's name; the API and old links use its code.
  const source = filters.source ? resolveSource(filters.source, media) : null;
  const sourceError = filters.source && !source ? `找不到「${filters.source}」這家來源，請從建議清單選一家。` : '';
  if (source) filters.source = source.media;
  const result = await (error || sourceError
    ? null
    : queryArticles({ ...filters, limit: '30', facets: '1', trend: '1', ...(cursor ? { cursor } : {}) }));
  const href = (nextCursor?: string) =>
    `/article/query/?${new URLSearchParams(Object.entries({ ...sp, cursor: nextCursor }).filter((entry): entry is [string, string] => !!entry[1]))}`;
  return (
    <div className="space-y-5 pb-8">
      <SectionTabs here="/article/query/" />
      <h1 className="text-2xl font-semibold tracking-tight">進階查詢</h1>

      <form
        action="/article/query/"
        className="grid grid-cols-2 gap-3 border-y border-zinc-200 py-4 dark:border-zinc-800 [&>label]:min-w-0 lg:grid-cols-3"
      >
        <label htmlFor="query-q" className="text-xs text-zinc-600 dark:text-zinc-400">
          標題、摘要或標籤
          <FormSuggestInput
            id="query-q"
            source={{ kind: 'tags' }}
            submitOnPick={false}
            name="q"
            defaultValue={sp.q}
            maxLength={60}
            placeholder="搜尋字詞"
            className={input}
          />
        </label>
        <label htmlFor="query-credit" className="text-xs text-zinc-600 dark:text-zinc-400">
          原文署名包含
          <FormSuggestInput
            id="query-credit"
            source={{ kind: 'credits', hours: Math.min(days * 24, 720) }}
            submitOnPick={false}
            name="credit"
            defaultValue={sp.credit}
            maxLength={120}
            placeholder="姓名、筆名或編輯部"
            className={input}
          />
        </label>
        <label htmlFor="query-media" className="text-xs text-zinc-600 dark:text-zinc-400">
          刊登媒體
          <FormOutletPicker
            id="query-media"
            name="media"
            defaultValue={sp.media ?? ''}
            outlets={Object.entries(media)
              .map(([key, value]) => ({ media: key, name: value.title ?? key }))
              .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'))}
            className={input}
          />
        </label>
        <label htmlFor="query-source" className="text-xs text-zinc-600 dark:text-zinc-400">
          文中寫明的來源
          <FormSuggestInput
            id="query-source"
            source={{ kind: 'sources' }}
            submitOnPick={false}
            showOnEmpty
            name="source"
            defaultValue={source?.name ?? sp.source}
            placeholder="例如：中央社"
            aria-invalid={!!sourceError}
            aria-describedby={sourceError ? 'source-error' : undefined}
            className={`${input} aria-invalid:ring-2 aria-invalid:ring-red-600`}
          />
          {sourceError && (
            <span id="source-error" role="alert" className="mt-1 block text-sm font-medium text-red-700 dark:text-red-400">
              {sourceError}
            </span>
          )}
        </label>
        <label htmlFor="query-tag" className="text-xs text-zinc-600 dark:text-zinc-400">
          完整標籤
          <FormSuggestInput
            id="query-tag"
            source={{ kind: 'tags' }}
            submitOnPick={false}
            name="tag"
            defaultValue={sp.tag}
            maxLength={60}
            placeholder="例如：台積電"
            className={input}
          />
        </label>
        <label className="text-xs text-zinc-600 dark:text-zinc-400">
          原站分類（完整名稱）
          <input name="section" defaultValue={sp.section} maxLength={64} placeholder="例如：政治" className={input} />
        </label>
        <label className="max-lg:col-span-full text-xs text-zinc-600 dark:text-zinc-400">
          最近期間
          <select name="days" defaultValue={String(days)} className={input}>
            {QUERY_DAYS.map((value) => (
              <option key={value} value={value}>
                最近 {value} 天
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-zinc-600 dark:text-zinc-400">
          開始日期
          <input
            aria-invalid={!!error}
            aria-describedby="date-help"
            type="date"
            name="from"
            defaultValue={sp.from}
            className={`${input} aria-invalid:ring-2 aria-invalid:ring-red-600`}
          />
        </label>
        <label className="text-xs text-zinc-600 dark:text-zinc-400">
          結束日期（含當日）
          <input
            aria-invalid={!!error}
            aria-describedby="date-help"
            type="date"
            name="to"
            defaultValue={sp.to}
            className={`${input} aria-invalid:ring-2 aria-invalid:ring-red-600`}
          />
        </label>
        <div id="date-help" className="col-span-full text-sm text-zinc-600 dark:text-zinc-400">
          {sp.from || sp.to ? '使用自訂日期，取代最近期間' : '指定日期可取代最近期間'}（台北時間{!error && '，最多 31 天'}）。
          {error && (
            <p role="alert" className="mt-1 font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 col-span-2 lg:col-span-3">
          <button type="submit" className={`${primaryAction} shrink-0 whitespace-nowrap`}>
            查詢文章
          </button>
          <Link href="/article/query/" className={`${quietAction} shrink-0 whitespace-nowrap`}>
            清除條件
          </Link>
        </div>
      </form>
      {error || sourceError ? null : result === 'invalid' ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          查詢條件有誤，請確認來源、媒體與日期範圍後再查一次。
        </p>
      ) : !result ? (
        <LoadFailure title="查詢結果暫時無法載入" detail="資料來源沒有回應，不代表沒有符合的文章。條件都還在，可以重試一次。" />
      ) : (
        <>
          <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
            符合 {result.facets?.total.toLocaleString('zh-TW') ?? '—'} 篇文章 · 依刊登時間排序
          </p>
          {result.facets?.trend && (
            <MediaTrend
              title={filters.tag ? `#${filters.tag} 查詢結果的媒體趨勢` : '查詢結果的媒體趨勢'}
              unfiltered={!(filters.q || filters.credit || filters.source || filters.tag || filters.section || filters.media)}
              trend={result.facets.trend}
              names={Object.fromEntries(Object.entries(media).map(([key, o]) => [key, o.title ?? key]))}
              filters={filters}
              now={Date.now()}
            />
          )}
          <ArticleList page={result} empty="沒有符合這組條件的文章。" />
          <nav aria-label="查詢結果分頁" className="flex justify-between text-sm">
            {cursor ? (
              <Link href={href()} className="py-2 text-brand-700 dark:text-brand-400">
                ← 回到最新結果
              </Link>
            ) : (
              <span />
            )}{' '}
            {result.nextCursor && (
              <Link href={href(result.nextCursor)} className="py-2 text-brand-700 dark:text-brand-400">
                更早的文章 →
              </Link>
            )}
          </nav>
        </>
      )}
    </div>
  );
}
