import Link from 'next/link';
import { notFound } from 'next/navigation';
import AuthorCredits from '@/components/AuthorCredits';
import Breadcrumb from '@/components/Breadcrumb';
import FilterChips from '@/components/FilterChips';
import { campChip } from '@/components/MediaTagChips';
import NewsList from '@/components/NewsList';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { fetchMedia, taipei } from '@/lib/api';
import { authorCreditParts } from '@/lib/author-display.mts';
import { BYLINE_HOURS, type BylineDetail, bylineHours, bylineHref, CREDIT_LABELS, fetchBylines, periodLabel } from '@/lib/bylines';
import { count } from '@/lib/numbers';
import { PageDataError } from '@/lib/pages';
import { graphHref } from '@/lib/relationship-query.mts';
import { decodeRouteParam } from '@/lib/seo.mts';

export const revalidate = 120;
type Props = { params: Promise<{ key: string }>; searchParams: Promise<{ hours?: string; page?: string; media?: string }> };
export async function generateMetadata({ params }: Props) {
  const key = decodeRouteParam((await params).key);
  return { title: `${key.split(':').at(-1)} 的署名文章`, robots: { index: false, follow: true } };
}
export default async function BylinePage({ params, searchParams }: Props) {
  const key = decodeRouteParam((await params).key),
    sp = await searchParams,
    hours = bylineHours(sp.hours);
  const [data, outlets] = await Promise.all([
    fetchBylines<BylineDetail>(`/${encodeURIComponent(key)}`, { hours: String(hours), page: sp.page, media: sp.media }),
    fetchMedia().catch(() => null),
  ]);
  if (data === 'missing') notFound();
  if (!data) throw new PageDataError('The byline');
  const { byline } = data;
  const href = (page: number, media = sp.media) =>
    `/byline/${encodeURIComponent(key)}/?${new URLSearchParams({ hours: String(hours), page: String(page), ...(media ? { media } : {}) })}`;
  return (
    <div className="space-y-5 pb-8">
      <Breadcrumb
        items={[{ href: `/byline/?hours=${hours}&kind=${byline.kind}`, label: `署名 · ${CREDIT_LABELS[byline.kind]}` }]}
        current={byline.name}
      />
      <Link
        href={`/article/query/?credit=${encodeURIComponent(byline.name)}&days=${Math.min(hours / 24, 31)}`}
        className="inline-block text-sm text-brand-700 hover:underline dark:text-brand-400"
      >
        交叉查詢原文署名與來源 →
      </Link>
      <header className="space-y-3 border-b border-zinc-200 pb-5 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{byline.name}</h1>
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs dark:bg-zinc-800">{CREDIT_LABELS[byline.kind]}</span>
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          本期 {byline.articles.toLocaleString('zh-TW')} 篇署名文章 · {byline.outlets.length} 家刊登媒體
          {byline.roles.length > 0 && ` · 原文角色：${byline.roles.join('、')}`}
        </p>

        <FilterChips
          label="署名統計期間"
          items={BYLINE_HOURS.map((value) => ({ href: bylineHref(key, value), label: periodLabel(value), current: value === hours }))}
        />
        {byline.organization && (
          <div className="flex flex-wrap gap-4 text-sm">
            <Link
              className="text-brand-700 hover:underline dark:text-brand-400"
              href={`/media/${encodeURIComponent(byline.organization)}/?hours=${Math.min(hours, 168)}`}
            >
              機構與引用資料 →
            </Link>
            <Link
              className="text-brand-700 hover:underline dark:text-brand-400"
              href={graphHref({ hours: Math.min(hours, 168), node: byline.organization, mode: 'citation', view: 'evidence' })}
            >
              在關係圖查看 →
            </Link>
          </div>
        )}
        {byline.kind === 'person' &&
          (byline.roles.length === 0 || byline.roles.some((role) => /記者|編譯|翻譯|撰文|撰稿|整理|作者|文字|圖文/.test(role))) && (
            <Link
              href={`/journalist/${encodeURIComponent(byline.name)}/?hours=${hours}&threshold=0.65`}
              className="inline-block text-sm text-brand-700 hover:underline dark:text-brand-400"
            >
              跨媒體相似報導統計 →
            </Link>
          )}
      </header>
      <FilterChips
        label="刊登媒體篩選"
        items={[
          { href: href(0, ''), label: '全部媒體', current: !sp.media },
          ...byline.outlets.map((outlet) => ({
            href: href(0, outlet.media),
            label: `${outlet.name} ${count(outlet.count)}`,
            current: sp.media === outlet.media,
          })),
        ]}
      />
      <h2 className="sr-only">署名文章</h2>
      <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
        符合 {data.total.toLocaleString('zh-TW')} 篇 · 依刊登時間排序
      </p>
      <NewsList>
        {data.articles.map((article) => {
          const parts = authorCreditParts(article.credits, { media: article.media });
          const camp = outlets?.[article.media]?.camp;
          const raw = article.credits.join('、');
          return (
            <li key={article.id} className="news-row py-2.5">
              <div className="min-w-0">
                <div className="news-meta flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <Link
                    href={`/media/${article.media}/?hours=${Math.min(hours, 168)}`}
                    className="text-brand-700 hover:underline dark:text-brand-400"
                  >
                    {article.mediaTitle}
                  </Link>
                  <time dateTime={article.publishedAt}>{taipei(article.publishedAt)}</time>
                  {camp && camp !== 'other' && <span className={campChip[camp]}>{camp === 'blue' ? '偏藍' : '偏綠'}</span>}
                </div>
                <h3 className="text-base font-medium leading-6">
                  <Link href={`/article/${article.id}/`} className="news-headline block hover:text-brand-700 dark:hover:text-brand-400">
                    <Phrases text={article.title} />
                  </Link>
                </h3>
                <SourceLink url={article.url} showUrl />
              </div>
              <div className="news-credits min-w-0 break-words text-xs leading-5">
                {parts.map((p) => p.text).join('、') !== raw && <p className="text-xs text-zinc-600 dark:text-zinc-400">原文署名：{raw}</p>}
                {parts[0].text !== '未署名' && (
                  <div className="text-xs">
                    <AuthorCredits credits={article.credits} media={article.media} hours={hours} />
                  </div>
                )}
                {article.attributions.length > 0 && (
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    明示引用：
                    {article.attributions.map((source) => (
                      <Link
                        key={source.media}
                        href={`/media/${encodeURIComponent(source.media)}/?hours=${Math.min(hours, 168)}`}
                        className="mr-3 text-brand-700 hover:underline dark:text-brand-400"
                      >
                        {source.name}
                      </Link>
                    ))}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </NewsList>
      {!data.articles.length && <p className="py-8 text-center text-zinc-600 dark:text-zinc-400">這一頁沒有文章。</p>}
      <nav aria-label="署名文章分頁" className="flex justify-between text-sm">
        {data.page > 0 ? (
          <Link href={href(data.page - 1)} className="py-2 text-brand-700 dark:text-brand-400">
            ← 上一頁
          </Link>
        ) : (
          <span />
        )}
        <span className="py-2 text-zinc-600 dark:text-zinc-400">第 {data.page + 1} 頁</span>
        {(data.page + 1) * data.pageSize < data.total ? (
          <Link href={href(data.page + 1)} className="py-2 text-brand-700 dark:text-brand-400">
            下一頁 →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
}
