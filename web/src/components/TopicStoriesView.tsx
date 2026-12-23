import { notFound, permanentRedirect, redirect } from 'next/navigation';
import ArticleBody from '@/components/ArticleBody';
import ArticleImage from '@/components/ArticleImage';
import ArticleListItem from '@/components/ArticleListItem';
import Breadcrumb from '@/components/Breadcrumb';
import CompactArticleList from '@/components/CompactArticleList';
import NewsList from '@/components/NewsList';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { kindNoun, topicHref, topicMediaHref } from '@/components/TopicCard';
import { CONTENT_STATUS } from '@/lib/article-content';
import { count } from '@/lib/numbers';
import { fetchFeatureContent, fetchTopicStories, type TopicKind } from '@/lib/pages';
import { taipeiTime } from '@/lib/taipei-time';

export default async function TopicStoriesView({ media, id, kind }: { media: string; id: string; kind: TopicKind }) {
  const data = await fetchTopicStories(id);
  if (!data || data.media !== media) notFound();
  if (data.kind === 'article' && data.articleId) permanentRedirect(`/article/${data.articleId}/`);
  // 議題 and 專題 are told apart by behaviour, so a page can change kind; its
  // other address still works.
  if (data.kind !== kind) redirect(topicHref(media, id, data.kind === 'topic' ? 'topic' : 'feature'));
  const noun = kindNoun(kind);
  const content = kind === 'feature' && data.articleId ? await fetchFeatureContent(data.articleId) : null;
  return (
    <div className="space-y-5">
      <Breadcrumb
        items={[
          { href: `/${kind}/`, label: kind === 'feature' ? '專題' : '議題表' },
          { href: topicMediaHref(media, kind), label: data.mediaTitle },
        ]}
        current={data.title}
      />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">
          <Phrases text={data.title} />
        </h1>
        {kind === 'topic' && <SourceLink url={data.url} label={`原站${noun}`} showUrl />}
      </div>
      {kind === 'feature' && (
        <section aria-label="專題內容" className="max-w-[46rem] space-y-5">
          <ArticleImage src={content?.article.image ?? data.image} title={data.title} mediaTitle={data.mediaTitle} />
          {content?.content.body ? (
            <ArticleBody body={content.content.body} sourceUrl={data.url} />
          ) : content?.article.description ? (
            <ArticleBody body={content.article.description} sourceUrl={data.url} label="文章摘要" />
          ) : (
            <div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {content ? CONTENT_STATUS[content.content.status].detail : '專題內文尚待擷取，可先前往原站閱讀。'}
              </p>
              <SourceLink url={data.url} label={`原站${noun}`} showUrl className="mt-3" />
            </div>
          )}
        </section>
      )}
      {(data.stories.length > 0 || kind === 'topic') && (
        <div className="space-y-1 border-t border-zinc-200 pt-5 dark:border-zinc-800">
          <h2 className="font-semibold">{kind === 'feature' ? '專題相關新聞' : '議題新聞'}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {data.mediaTitle}的{noun}頁列出的報導，本站已發現 {count(data.total)} 篇，依報導日期由新到舊排列。哪些新聞放進這一頁由
            {data.mediaTitle}
            決定，可能包含原站一併列出的其他新聞。
          </p>
        </div>
      )}
      {data.stories.length ? (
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
      ) : kind === 'topic' ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">尚未取得這個{noun}的新聞清單，可先前往原站查看。</p>
      ) : null}
      {data.checkedAt && <p className="text-xs text-zinc-600 dark:text-zinc-400">最近檢查：{taipeiTime(data.checkedAt, true)}。</p>}
    </div>
  );
}
