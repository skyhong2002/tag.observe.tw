import Link from 'next/link';
import ArticleThumbnail from '@/components/ArticleThumbnail';
import AuthorCredits from '@/components/AuthorCredits';
import DiscoverySources from '@/components/DiscoverySources';
import MediaHoverLink from '@/components/MediaHoverLink';
import { campChip } from '@/components/MediaTagChips';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { taipei } from '@/lib/api';
import type { DiscoverySource } from '@/lib/article-content';
import { clipHeadline } from '@/lib/event-presentation.mts';
import { leftoverEntities } from '@/lib/plain-spaces';
import { readingTitle } from '@/lib/reading.mts';

interface ListArticle {
  id?: number | null;
  title: string;
  url: string | null;
  image: string | null;
  description?: string | null;
  tags: string[];
  authors: string[];
  publishedAt: string | null;
  publishedDate?: string;
  media?: string;
  mediaTitle?: string;
  discoverySources?: DiscoverySource[];
}

/** Shared by publisher feeds and the publisher's topic/feature membership lists. */
export default function ArticleListItem({
  article,
  href,
  showMedia = false,
  camp,
}: {
  article: ListArticle;
  href: string | null;
  showMedia?: boolean;
  camp?: 'blue' | 'green' | 'other';
}) {
  const headline = readingTitle(article.title);
  const title = (
    <>
      {headline.section && <span className="mr-1.5 text-xs font-normal text-brand-700 dark:text-brand-400">{headline.section}</span>}
      <Phrases text={clipHeadline(headline.title)} words={article.tags} />
    </>
  );
  return (
    <li id={article.id ? `article-${article.id}` : undefined} className="news-row scroll-mt-32 py-2.5">
      <article className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="news-meta flex items-center gap-x-2 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
            {showMedia && article.media && (
              <MediaHoverLink media={article.media} className="min-w-0 font-medium text-brand-700 hover:underline dark:text-brand-400">
                <span className="truncate">{article.mediaTitle ?? article.media}</span>
              </MediaHoverLink>
            )}
            {article.publishedAt ? (
              <time dateTime={article.publishedDate ?? article.publishedAt}>{article.publishedDate ?? taipei(article.publishedAt)}</time>
            ) : (
              <span>報導日期不明</span>
            )}
            {camp && camp !== 'other' && <span className={campChip[camp]}>{camp === 'blue' ? '偏藍' : '偏綠'}</span>}
            <AuthorCredits credits={article.authors} media={article.media} className="min-w-0 max-w-40 truncate" />
          </div>
          <h3 className="text-base font-medium leading-6">
            {href ? (
              <Link
                prefetch={false}
                href={href}
                className="news-headline block content-center hover:text-brand-700 dark:hover:text-brand-400"
              >
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
          {article.description && (
            <p className="mt-1 hidden text-xs leading-5 text-zinc-600 group-data-[summaries=true]/list:line-clamp-2 dark:text-zinc-400">
              {leftoverEntities(article.description)}
            </p>
          )}
          <SourceLink url={article.url} showUrl />
          {article.tags.length > 0 && (
            <ul aria-label="關鍵字" className="news-tags flex flex-wrap gap-x-2 text-xs leading-5">
              {article.tags.slice(0, 6).map((tag) => (
                <li key={tag}>
                  <Link
                    prefetch={false}
                    href={`/tag/${encodeURIComponent(tag)}/`}
                    className="inline-flex items-center text-zinc-600 hover:text-brand-700 hover:underline dark:text-zinc-400 dark:hover:text-brand-400"
                  >
                    #{tag}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <DiscoverySources sources={article.discoverySources} />
        </div>
        {href && <ArticleThumbnail src={article.image} href={href} title={headline.title} />}
      </article>
    </li>
  );
}
