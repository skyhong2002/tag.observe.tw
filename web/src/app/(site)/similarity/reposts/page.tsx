import MethodLink from '@/components/MethodLink';
import SectionTabs from '@/components/SectionTabs';
import { relationshipQuery } from '@/lib/relationship-query.mts';
import { pageMetadata } from '@/lib/seo.mts';
import { periodQuery } from '@/lib/similarity';
import DailyTrend from '../DailyTrend';
import { type SimilarityQuery, similarityPeriod, similarityThreshold } from '../query';

export const metadata = pageMetadata(
  '/similarity/reposts/',
  '轉載統計 · 媒體關係圖',
  '逐日查看新聞比對篇數、相似配對與來源／引用，對照各媒體先刊、後續相似報導的篇數與比例。',
);

export default async function SimilarityRepostsPage({ searchParams }: { searchParams: Promise<SimilarityQuery> }) {
  const query = await searchParams;
  const threshold = similarityThreshold(query);
  return (
    <div className="space-y-5">
      <header className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">轉載統計</h1>
        <SectionTabs
          here="/similarity/reposts/"
          query={relationshipQuery({ ...query, ...Object.fromEntries(periodQuery(similarityPeriod(query), threshold)) }).toString()}
        />
        <div>
          <p className="meta-dots mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            <span>
              相似度門檻 {threshold}（內文約 {Math.round(threshold * 100)}% 相同才算相似）
            </span>
            <span>
              <MethodLink />
            </span>
          </p>
        </div>
      </header>
      <DailyTrend threshold={threshold} />
    </div>
  );
}
