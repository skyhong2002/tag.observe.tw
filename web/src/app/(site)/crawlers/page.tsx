import MediaCrawlersTable from '@/components/MediaCrawlersTable';
import MethodLink from '@/components/MethodLink';
import SectionTabs from '@/components/SectionTabs';
import { API_ORIGIN, taipei } from '@/lib/api';
import { crawlerState, type MediaCrawler } from '@/lib/media-crawlers.mts';
import { count } from '@/lib/numbers';
import { PageDataError } from '@/lib/pages';
import { pageMetadata } from '@/lib/seo.mts';

export const revalidate = 120;
export const metadata = pageMetadata(
  '/crawlers/',
  '資料蒐集：收錄狀況',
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
  const active = data.media.filter((row) => row.schedule !== 'off');
  const states = { ok: 0, some: 0, most: 0, none: 0, off: 0 };
  for (const row of active) states[crawlerState(row)]++;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">資料收錄狀況</h1>
      <SectionTabs here="/crawlers/" />
      <section aria-label="收錄是否正常" className="space-y-1 text-sm leading-6">
        <h2 className="text-base font-semibold">
          {active.length - states.most - states.none} 家媒體收錄正常
          {states.most > 0 && `，${states.most} 家最近常失敗`}
        </h2>
        <p className="text-zinc-700 dark:text-zinc-300">
          過去 24 小時：全部成功 {states.ok} 家、偶有失敗 {states.some} 家{states.most > 0 && `、常失敗 ${states.most} 家`}
          {states.none > 0 && `、還沒有紀錄 ${states.none} 家`}
        </p>
        <p className="meta-dots text-xs text-zinc-600 dark:text-zinc-400">
          {data.summaryWindow && (
            <span>
              有摘要 {count(withSummary)}／{count(observed.length)} 家
            </span>
          )}
          <span>統計更新 {taipei(data.generatedAt)}</span>
          <span>
            <MethodLink />
          </span>
        </p>
      </section>
      <MediaCrawlersTable key={q} media={data.media} initialQuery={q} asOf={data.generatedAt} />
    </div>
  );
}
