'use client';

import Link from 'next/link';
import { type ReactNode, useMemo, useState } from 'react';
import MediaIcon from '@/components/MediaIcon';
import SourceLink from '@/components/SourceLink';
import { eventMediaColumns } from '@/lib/event-headline-picks.mts';
import type { CompareArticle, HeadlineCamp } from '@/lib/headline-compare.mts';
import type { GroupHeadlinePart } from '@/lib/headline-group.mts';
import { articleHref } from '@/lib/reading.mts';
import styles from './headlines.module.css';

const labels: Record<HeadlineCamp, string> = { blue: '偏藍媒體', green: '偏綠媒體', other: '其他媒體' };
const columnOrder: Record<HeadlineCamp, number> = { blue: 0, other: 1, green: 2 };
const time = (iso: string) =>
  iso
    ? new Intl.DateTimeFormat('zh-TW', {
        timeZone: 'Asia/Taipei',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
        .format(new Date(iso))
        // ICU versions use different spaces between date and time.
        .replace(/\s+/g, ' ')
    : '';

function HighlightedText({ parts }: { parts: GroupHeadlinePart[] }) {
  return parts.map((part, i) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: Stateless text runs are regenerated together for each comparison.
    part.different ? <mark key={`${i}-${part.text}`}>{part.text}</mark> : part.text,
  );
}

function HeadlineRow({
  article,
  parts,
  highlight,
  children,
}: {
  article: CompareArticle;
  parts: GroupHeadlinePart[];
  highlight: boolean;
  children?: ReactNode;
}) {
  return (
    <li>
      <div className={styles.articleMeta}>
        <strong className={styles.mediaName}>
          <MediaIcon media={article.media} title={article.mediaTitle} size={18} />
          {article.mediaTitle}
        </strong>
        {article.publishedAt && <time dateTime={article.publishedAt}>{time(article.publishedAt)}</time>}
      </div>
      <p className={styles.headline}>
        <Link prefetch={false} href={articleHref(article)}>
          {highlight ? <HighlightedText parts={parts} /> : article.title}
        </Link>
      </p>
      <SourceLink url={article.url} showUrl className="!min-h-5 !text-xs" />
      {children}
    </li>
  );
}

export default function HeadlineComparison({
  articles,
  focus,
  partial = false,
}: {
  articles: CompareArticle[];
  focus: string;
  /** Only the snapshot's picks, whose outlets' camps were not read. */
  partial?: boolean;
}) {
  const [highlight, setHighlight] = useState(true);
  const columns = useMemo(
    () =>
      eventMediaColumns(articles, focus)
        // An empty 偏藍 column would say no such outlet reported it.
        .filter((column) => !partial || column.media.length > 0)
        .sort((a, b) => columnOrder[a.camp] - columnOrder[b.camp]),
    [articles, focus, partial],
  );
  const selected = columns.reduce((n, c) => n + c.media.length, 0);
  return (
    <section className={styles.compare} aria-labelledby="headlines-heading">
      <div className={styles.sectionHeading}>
        <h2 id="headlines-heading">
          各媒體標題 <span className={styles.count}>{selected} 家媒體 · 每家一則</span>
        </h2>
        <label className={styles.toggle}>
          <input type="checkbox" checked={highlight} onChange={(e) => setHighlight(e.target.checked)} />
          標出用詞差異
        </label>
      </div>
      <div className={styles.columns} style={partial ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}>
        {columns.map(({ camp, media }) => (
          <section key={camp} className={styles.column} data-camp={camp} aria-labelledby={`camp-${camp}`}>
            <header className={styles.campHeading}>
              <h3 id={`camp-${camp}`}>{partial ? '尚未分類的媒體' : labels[camp]}</h3>
              <span>{media.length} 家</span>
            </header>
            <ul className={styles.picks}>
              {media.map(({ media: id, lead, remaining }) => (
                <HeadlineRow key={id} article={lead.article} parts={lead.parts} highlight={highlight}>
                  {remaining.length > 0 && (
                    <details className={styles.additional}>
                      <summary>這家媒體的其他 {remaining.length} 則標題</summary>
                      <ul className={styles.headlines}>
                        {remaining.map(({ article, parts }) => (
                          <HeadlineRow key={article.id} article={article} parts={parts} highlight={highlight} />
                        ))}
                      </ul>
                    </details>
                  )}
                </HeadlineRow>
              ))}
            </ul>
            {!media.length && <p className={styles.emptyColumn}>目前沒有收錄這類媒體的標題。</p>}
          </section>
        ))}
      </div>
    </section>
  );
}
