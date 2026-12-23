import ArticleListItem from '@/components/ArticleListItem';
import CompactArticleList from '@/components/CompactArticleList';
import NewsList from '@/components/NewsList';
import { count } from '@/lib/numbers';
import type { TopicStoryIndex } from '@/lib/pages';
import { taipeiTime } from '@/lib/taipei-time';

/** The stories the outlet lists on its 專題 page: the feature's own reading list. */
export default function FeatureStories({ data }: { data: TopicStoryIndex }) {
  if (!data.stories.length) return null;
  return (
    <section aria-labelledby="feature-stories-heading" className="space-y-3">
      <div className="space-y-1">
        <h2 id="feature-stories-heading" className="text-base font-semibold">
          專題相關新聞
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">原站專題頁列出 {count(data.total)} 篇，依報導日期由新到舊排列。</p>
      </div>
      <CompactArticleList count={data.stories.length} order="依報導日期">
        <NewsList>
          {data.stories.map((story) => (
            <ArticleListItem
              key={story.key}
              article={{ ...story, publishedAt: story.date }}
              href={story.id ? `/article/${story.id}/` : story.url}
            />
          ))}
        </NewsList>
      </CompactArticleList>
      {data.checkedAt && <p className="text-xs text-zinc-600 dark:text-zinc-400">最近檢查：{taipeiTime(data.checkedAt, true)}。</p>}
    </section>
  );
}
