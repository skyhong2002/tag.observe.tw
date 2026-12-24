import { TabRow } from '@/components/SectionTabs';

export type RankingTab = 'burst' | 'growth' | 'new' | 'group';

/** The four ways into the keywords, on every one of their pages. `hrefs` keeps a page's own filters where they apply. */
export default function RankingTabs({ current, hrefs = {} }: { current: RankingTab; hrefs?: Partial<Record<RankingTab, string>> }) {
  const tabs: Array<[RankingTab, string, string]> = [
    ['burst', '熱門排行', '/ranking/'],
    ['growth', '正在發酵', '/ranking/?order=growth'],
    ['new', '新出現', '/ranking/new/'],
    ['group', '依群組', '/group/'],
  ];
  return (
    <TabRow
      label="關鍵字排行"
      scroll={false}
      tabs={tabs.map(([key, label, href]) => ({ href: hrefs[key] ?? href, label, current: key === current }))}
    />
  );
}
