import Link from 'next/link';
import ArticleBody from '@/components/ArticleBody';
import ArticleImage from '@/components/ArticleImage';
import AuthorCredits from '@/components/AuthorCredits';
import DiscoverySources from '@/components/DiscoverySources';
import MediaHoverLink from '@/components/MediaHoverLink';
import MethodLink from '@/components/MethodLink';
import Phrases from '@/components/Phrases';
import ReadingRecorder from '@/components/reader/ReadingRecorder';
import ReportButton from '@/components/reader/ReportButton';
import SaveButton from '@/components/reader/SaveButton';
import SourceLink from '@/components/SourceLink';
import { kindNoun, topicHref } from '@/components/TopicCard';
import { primaryAction } from '@/lib/action-styles';
import { taipei } from '@/lib/api';
import { CONTENT_STATUS, type StoredContent } from '@/lib/article-content';
import { attributionRole } from '@/lib/author-display.mts';
import type { TopicKind } from '@/lib/pages';
import { readingTitle } from '@/lib/reading.mts';
import type { ArticleRelated as Related } from '@/lib/related';
import { publicArticleContent } from '@/lib/seo.mts';
import type { ArticleSimilarity } from '@/lib/similarity';
import AdminFullText from './AdminFullText';
import ArticleRelated, { OtherCoverage } from './ArticleRelated';
import ArticleSimilar from './ArticleSimilar';
import ArticleTags from './ArticleTags';

const summarySourceLabels: Record<string, string> = {
  'article:selector': '原文導言',
  'meta:description': '文章頁摘要',
  'meta:og:description': '文章頁摘要',
  'jsonld:abstract': '文章頁摘要',
  'jsonld:description': '文章頁摘要',
  'feed:description': '供稿摘要',
  'api:msn:abstract': '供稿摘要',
  'origin:meta:description': '原始供稿摘要',
};

/**
 * One article, as read at /article/[id]/ and at /feature/[media]/[id]/: a 專題
 * is an article whose page lists other stories, so both render the same way.
 */
export default function ArticleView({
  content: { article, content: storedContent },
  related,
  similar,
  back,
  section,
  self,
  extra,
  longSide = false,
}: {
  content: StoredContent;
  related: Related | null;
  similar: ArticleSimilarity | null;
  /** The list this page was opened from. */
  back: { href: string; label: string };
  /** Replaces the section parsed from the title (e.g. 專題). */
  section?: string;
  /** The collection this page is, left out of 所屬議題與專題. */
  self?: { kind: TopicKind; id: string };
  /** Page-specific sections placed before 延伸閱讀. */
  extra?: React.ReactNode;
  /** The side column runs longer than the article (a 專題's own stories): other outlets' reports then stay
   *  under the article; otherwise they take the full width below both. */
  longSide?: boolean;
}) {
  const content = publicArticleContent(storedContent);
  const state =
    content.source === 'publisher:excerpt' && content.status !== 'expired'
      ? { label: '原站僅提供摘要', detail: '這個來源提供的是節錄內容，本站未將其收錄為完整正文。' }
      : CONTENT_STATUS[content.status];
  const headline = readingTitle(article.title);
  const summary = article.summary?.trim();
  const sectionLabel = section ?? headline.section;
  const collections = (article.collections ?? []).filter((c) => !(self && c.kind === self.kind && c.id === self.id));
  const coverage = (
    <div className="border-t border-zinc-200 pt-6 dark:border-zinc-800">
      <OtherCoverage data={related} similar={<ArticleSimilar data={similar} publishedAt={article.publishedAt} />} />
    </div>
  );
  return (
    // Wide screens: the article, its way to the original and other outlets' reports; what the story belongs to
    // and this outlet's other reports beside it, wide enough for a printed address. One group, centred.
    <div className="mx-auto grid max-w-[46rem] grid-cols-1 gap-x-12 gap-y-10 pb-10 lg:max-w-[80rem] lg:grid-cols-[minmax(0,46fr)_minmax(0,31fr)]">
      <article className="min-w-0">
        <nav aria-label="文章導覽" className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm sm:mb-6">
          <Link
            href={back.href}
            className="inline-flex min-h-9 items-center text-zinc-600 hover:text-brand-700 dark:text-zinc-400 dark:hover:text-brand-400"
          >
            ← {back.label}
          </Link>
          <div className="flex flex-wrap gap-2">
            <SaveButton kind="article" id={article.id} />
            <ReportButton articleId={article.id} tags={article.tags ?? []} />
          </div>
          <ReadingRecorder articleId={article.id} />
        </nav>
        <header className="mb-6">
          <p className="mb-2 flex flex-wrap items-center gap-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
            <MediaHoverLink media={article.media} className="hover:underline">
              {article.mediaTitle}
            </MediaHoverLink>
            {sectionLabel && (
              <>
                <span aria-hidden="true">/</span>
                <span>{sectionLabel}</span>
              </>
            )}
          </p>
          <h1 className="break-words text-[1.625rem] font-semibold leading-[1.4] tracking-tight sm:text-[2.125rem]">
            <Phrases text={headline.title} words={article.tags} />
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-600 dark:text-zinc-400">
            <AuthorCredits credits={article.authors} media={article.media} attributions={content.attributions} />
            <time dateTime={article.publishedDate ?? article.publishedAt}>{article.publishedDate ?? taipei(article.publishedAt)}</time>
            {content.body && (
              <span className="text-xs" title="本站擷取的全文字數，標點符號也算；原站標示的字數可能不計標點，所以會有差距。">
                全文約 {content.chars.toLocaleString('zh-TW')} 字（含標點）
              </span>
            )}
          </div>
        </header>
        {summary && (
          <section aria-label="文章摘要" className="mb-7 border-l-2 border-brand-200 pl-4 dark:border-brand-700">
            <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-sm font-medium">文章摘要</h2>
              <span className="text-xs text-zinc-600 dark:text-zinc-400">
                {article.mediaTitle} · {summarySourceLabels[article.summarySource ?? ''] ?? '媒體提供的摘要'}
              </span>
            </div>
            <p className="whitespace-pre-wrap break-words text-base leading-8 text-zinc-700 dark:text-zinc-300">{summary}</p>
          </section>
        )}
        <AdminFullText
          id={article.id}
          excerpt={
            content.body ? (
              <ArticleBody body={content.body} repeats={summary} />
            ) : !summary && article.description ? (
              <ArticleBody body={article.description} label="文章摘要" />
            ) : null
          }
          state={
            <>
              <strong>{state.label}</strong> · {state.detail}
            </>
          }
        >
          {/^https?:\/\//i.test(article.url) && (
            <a
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              data-analytics="open_original"
              className={`mt-3 max-w-full max-sm:w-full ${primaryAction}`}
            >
              <span className="truncate">到〈{article.mediaTitle}〉讀全文</span>
              <span aria-hidden="true">↗</span>
              <span className="sr-only">（另開視窗）</span>
            </a>
          )}
          <div className="mt-1">
            <SourceLink url={article.url} label="原站文章" showUrl />
          </div>
        </AdminFullText>
        <div className="mt-6">
          <ArticleImage src={article.image} title={headline.title} mediaTitle={article.mediaTitle} />
        </div>
        <div className="mt-3">
          <DiscoverySources sources={article.discoverySources} />
        </div>
        {collections.length > 0 && (
          <nav aria-label="所屬議題與專題" className="mt-5 space-y-2 text-sm">
            {(['topic', 'feature'] as const).map((kind) => {
              const ofKind = collections.filter((c) => c.kind === kind);
              return ofKind.length ? (
                <div key={kind} className="flex gap-3">
                  <span className="shrink-0 text-zinc-600 dark:text-zinc-400">{kindNoun(kind)}</span>
                  <ul className="flex flex-wrap gap-x-4 gap-y-2">
                    {ofKind.map((collection) => (
                      <li key={collection.id}>
                        <Link
                          href={topicHref(collection.media, collection.id, kind)}
                          className="text-brand-700 hover:underline dark:text-brand-300"
                        >
                          {collection.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })}
          </nav>
        )}
        <ArticleTags data={related} tags={article.tags} />
        {longSide && <div className="mt-10">{coverage}</div>}
      </article>
      {!longSide && <div className="min-w-0 lg:col-span-2 lg:row-start-2">{coverage}</div>}
      <footer className="min-w-0 space-y-7 border-t lg:col-start-2 lg:row-start-1 border-zinc-200 pt-6 lg:border-t-0 lg:border-l lg:pt-1 lg:pl-8 dark:border-zinc-800">
        {extra}
        {content.attributions.length > 0 && (
          <section>
            <h2 className="mb-3 text-sm font-medium">文章來源與引用</h2>
            <ul className="space-y-3 text-sm">
              {content.attributions.map((source) => (
                <li key={source.media} className="border-l-2 border-zinc-200 pl-4 dark:border-zinc-700">
                  <p className="font-medium">
                    <Link
                      href={`/media/${encodeURIComponent(source.media)}/references/?hours=168&direction=incoming`}
                      className="text-brand-700 hover:underline dark:text-brand-400"
                    >
                      {attributionRole(source)} {source.name}
                    </Link>
                    <span className="ml-2 text-xs font-normal text-zinc-600 dark:text-zinc-400">{source.country}</span>
                  </p>
                  <p className="mt-1 break-words leading-7 text-zinc-600 dark:text-zinc-400">{source.evidence}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs">
              <MethodLink />
            </p>
          </section>
        )}
        <ArticleRelated data={related} mediaTitle={article.mediaTitle} />
      </footer>
    </div>
  );
}
