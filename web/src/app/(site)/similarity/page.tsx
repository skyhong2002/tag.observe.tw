import LoadFailure from '@/components/LoadFailure';
import { externalTag } from '@/components/MediaTagChips';
import SectionTabs from '@/components/SectionTabs';
import { fetchCategories } from '@/lib/api';
import type { MediaCamps } from '@/lib/media-graph.mts';
import { pageMetadata } from '@/lib/seo.mts';
import { fetchSimilarity, periodQuery } from '@/lib/similarity';
import type { TaiwanReaders } from '@/lib/traffic-comparison.mts';
import { loadTaiwanReaders } from '../media/traffic/load';
import { type SimilarityQuery, similarityPeriod, similarityThreshold } from './query';
import SimilarityExplorer from './SimilarityExplorer';

export const metadata = pageMetadata(
  '/similarity/',
  '媒體關係圖',
  '探索新聞媒體間的內文相似與來源／引用關係，點選連線查看文章證據、刊登先後與來源線索。',
  true,
);
export default async function SimilarityPage({ searchParams }: { searchParams: Promise<SimilarityQuery> }) {
  const query = await searchParams;
  const period = similarityPeriod(query);
  const threshold = similarityThreshold(query);
  const params = periodQuery(period, threshold);
  const [data, categories, readers] = await Promise.all([
    fetchSimilarity(period, threshold).catch(() => null),
    fetchCategories().catch(() => []),
    loadTaiwanReaders().catch(() => ({}) as Record<string, TaiwanReaders>),
  ]);
  if (data) {
    const members = (key: string) => categories.find((category) => category.key === key)?.members ?? [];
    const camps: MediaCamps = {};
    for (const node of data.nodes) {
      if (members('blue').includes(node.id)) camps[node.id] = 'blue';
      else if (members('green').includes(node.id)) camps[node.id] = 'green';
    }
    const tags = categories
      .filter(({ key }) => key !== 'all' && key !== 'blue' && key !== 'green')
      .map((category) => ({ id: category.key, media: category.members, label: externalTag(category.label) }));
    return <SimilarityExplorer key={`${params}-${data.generatedAt}`} data={data} camps={camps} tags={tags} readers={readers} />;
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">媒體關係圖</h1>
      <SectionTabs here="/similarity/" query={String(params)} />
      <LoadFailure noindex title="分析資料暫時無法載入" detail="資料來源沒有回應，不代表沒有相似文章。期間與門檻都還在，可以重試一次。" />
    </div>
  );
}
