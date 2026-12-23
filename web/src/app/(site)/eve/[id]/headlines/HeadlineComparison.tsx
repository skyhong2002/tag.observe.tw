'use client';

import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import MediaIcon from '@/components/MediaIcon';
import SourceLink from '@/components/SourceLink';
import type { CompareArticle, HeadlineCamp } from '@/lib/headline-compare.mts';

import { articleHref } from '@/lib/reading.mts';
import { taipeiTime as time } from '@/lib/taipei-time';
import { CampJump, CampRows } from '../CampComparison';
import styles from './headlines.module.css';

const labels: Record<HeadlineCamp, string> = { blue: '偏藍媒體', green: '偏綠媒體', other: '其他媒體' };
export type Compared = Omit<CompareArticle, 'camp'> & { marks?: [number, number][] };
export type Column = { camp: HeadlineCamp; media: { media: string; lead: Compared; remaining: Compared[] }[] };

function HighlightedText({ article }: { article: Compared }) {
  const runs = [];
  let last = 0;
  for (const [start, end] of article.marks ?? []) {
    runs.push(article.title.slice(last, start), <mark key={start}>{article.title.slice(start, end)}</mark>);
    last = end;
  }
  runs.push(article.title.slice(last));
  return runs;
}

function HeadlineRow({ article, highlight, children }: { article: Compared; highlight: boolean; children?: ReactNode }) {
  return (
    <li className="news-row">
      <div className={styles.articleMeta}>
        <strong className={styles.mediaName}>
          <MediaIcon media={article.media} title={article.mediaTitle} size={18} />
          {article.mediaTitle}
        </strong>
        {article.publishedAt && <time dateTime={article.publishedAt}>{time(article.publishedAt)}</time>}
      </div>
      <p className={styles.headline}>
        <Link prefetch={false} href={articleHref(article)}>
          {highlight ? <HighlightedText article={article} /> : article.title}
        </Link>
      </p>
      <SourceLink url={article.url} showUrl />
      {children}
    </li>
  );
}

export default function HeadlineComparison({
  columns,
  partial = false,
}: {
  columns: Column[];
  /** Only the snapshot's picks, whose outlets' camps were not read. */
  partial?: boolean;
}) {
  const [highlight, setHighlight] = useState(true);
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
      <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">每家一則最貼近這件事的標題；黃底是其他媒體少用的詞，每則最多兩處。</p>
      {!partial && <CampJump prefix="camp" counts={columns.map((c) => ({ camp: c.camp, n: c.media.length }))} unit="家" />}
      <div className={styles.columns} style={partial ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}>
        {columns.map(({ camp, media }) => (
          <section key={camp} className={styles.column} data-camp={camp} aria-labelledby={`camp-${camp}`}>
            <header className={styles.campHeading}>
              <h3 className="scroll-mt-32" id={`camp-${camp}`}>
                {partial ? '尚未分類的媒體' : labels[camp]}
              </h3>
              <span>{media.length} 家</span>
            </header>
            <CampRows className={styles.picks} label="家">
              {media.map(({ media: id, lead, remaining }) => (
                <HeadlineRow key={id} article={lead} highlight={highlight}>
                  {remaining.length > 0 && (
                    <details className={styles.additional}>
                      <summary>同一家另 {remaining.length} 則</summary>
                      <ul className={styles.headlines}>
                        {remaining.map((article) => (
                          <HeadlineRow key={article.id} article={article} highlight={highlight} />
                        ))}
                      </ul>
                    </details>
                  )}
                </HeadlineRow>
              ))}
            </CampRows>
            {!media.length && <p className={styles.emptyColumn}>目前沒有收錄這類媒體的標題。</p>}
          </section>
        ))}
      </div>
    </section>
  );
}
