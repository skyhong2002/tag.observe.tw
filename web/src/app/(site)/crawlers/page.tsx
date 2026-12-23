import MediaCrawlersTable from '@/components/MediaCrawlersTable';
import MethodLink from '@/components/MethodLink';
import SectionTabs from '@/components/SectionTabs';
import { API_ORIGIN, taipei } from '@/lib/api';
import type { MediaCrawler } from '@/lib/media-crawlers.mts';
import { PageDataError } from '@/lib/pages';
import { pageMetadata } from '@/lib/seo.mts';

export const revalidate = 120;
export const metadata = pageMetadata(
  '/crawlers/',
  '資料蒐集：新聞爬蟲',
  '查看各新聞來源的擷取方式、最近收錄與爬取狀態，了解本站新聞資料的涵蓋範圍與更新限制。',
  true,
);

export default async function CrawlersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const response = await fetch(`${API_ORIGIN}/api/v1/media-stats`, { next: { revalidate }, signal: AbortSignal.timeout(8000) }).catch(
    () => null,
  );
  if (!response?.ok) throw new PageDataError('Crawler status');
  const data = (await response.json()) as {
    media: MediaCrawler[];
    generatedAt: string;
    summaryWindow?: { since: string; until: string };
  };
  const observed = data.media.filter((row) => (row.summary?.total ?? 0) > 0);
  const withSummary = observed.filter((row) => (row.summary?.withSummary ?? 0) > 0).length;
  return (
    <div className="space-y-5">
      <SectionTabs here="/crawlers/" />
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">新聞爬蟲</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          直接下載網頁（Undici、curl）或用瀏覽器載入動態內容（Playwright、Chromium）。 <MethodLink />
        </p>
      </header>
      {data.summaryWindow && (
        <section aria-label="摘要統計範圍" className="rounded-lg bg-zinc-50 px-4 py-3 text-sm dark:bg-zinc-900">
          {/* What counts as 摘要 is in the footer's 資料來源與計算方式 (CrawlerMethod). */}
          <p>
            近 7 天有文章的 {observed.length} 家刊登媒體中，{withSummary} 家至少一篇已取得摘要。
            <span className="text-xs text-zinc-600 dark:text-zinc-400"> 更新於 {taipei(data.summaryWindow.until)}（台北）</span>
          </p>
        </section>
      )}
      <MediaCrawlersTable key={q} media={data.media} initialQuery={q} asOf={data.generatedAt} />
    </div>
  );
}
