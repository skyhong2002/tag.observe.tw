import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import EmptyState from '@/components/EmptyState';
import EventId from '@/components/EventId';
import LoadFailure from '@/components/LoadFailure';
import { eventMediaColumns } from '@/lib/event-headline-picks.mts';
import { eventThreadHeadline } from '@/lib/event-presentation.mts';
import { CAMP_ORDER } from '@/lib/event-thread.mts';
import { fetchThreadPart } from '@/lib/event-thread-api';
import type { CompareArticle, CompareCoverage } from '@/lib/headline-compare.mts';
import type { GroupHeadlinePart } from '@/lib/headline-group.mts';
import { mediaNames } from '@/lib/media-names.mts';
import { pageMetadata } from '@/lib/seo.mts';
import HeadlineComparison, { type Compared } from './HeadlineComparison';
import styles from './headlines.module.css';

export const revalidate = 120;

// Segment once on the server. Different browser dictionaries would otherwise
// change text runs during hydration. Only send offsets for the marked phrases.
function compact({ article, parts }: { article: CompareArticle; parts: GroupHeadlinePart[] }): Compared {
  const { camp: _camp, ...row } = article;
  const marks: [number, number][] = [];
  let offset = 0;
  for (const part of parts) {
    if (part.different) marks.push([offset, offset + part.text.length]);
    offset += part.text.length;
  }
  return marks.length ? { ...row, marks } : row;
}

interface ThreadData {
  thread: { id: number; majorTags: string[] };
  hours: Array<{
    hourStart: string;
    rank: number;
    major: string[];
    tags: Array<[string, number]>;
    news: Array<{ id: number | null; title: string; media: string; url: string }>;
  }>;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = await fetchThreadPart<ThreadData>(id, '');
  if (!data) return { title: '找不到事件', robots: { index: false } };
  return pageMetadata(
    `/eve/${data.thread.id}/headlines/`,
    `標題比較｜${eventThreadHeadline(data)}`,
    '藍、綠、其他媒體三欄比較，每家媒體先看一則標題，其他報導可個別展開。',
  );
}

export default async function HeadlinesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [data, coverage] = await Promise.all([fetchThreadPart<ThreadData>(id, ''), fetchThreadPart<CompareCoverage>(id, '/coverage')]);
  if (!data) notFound();
  // Use the event's complete coverage response, not the former two-headline
  // selector, which narrows the thread to one lead and a twelve-hour window.
  const coverageArticles: CompareArticle[] = (coverage?.byOutlet ?? []).flatMap((outlet) =>
    outlet.articles
      .filter((a) => a.title.trim() && /^https?:\/\//.test(a.url))
      .map((a) => ({
        id: a.id,
        title: a.title,
        url: a.url,
        publishedAt: a.publishedAt,
        media: outlet.media,
        mediaTitle: outlet.title,
        camp: outlet.camp,
      })),
  );
  // Keep all distinct snapshot reports when the coverage response is missing.
  const seen = new Set<string>();
  const fallback: CompareArticle[] = data.hours
    .flatMap((hour) => hour.news)
    .filter((n) => {
      const key = `${n.media}:${n.url}`;
      if (!n.title.trim() || !/^https?:\/\//.test(n.url) || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((n, i) => ({
      id: n.id ?? -(i + 1),
      title: n.title,
      media: n.media,
      mediaTitle: mediaNames[n.media]?.name ?? n.media,
      camp: 'other',
      url: n.url,
      // Snapshot picks have no publication timestamp; don't present the hour as one.
      publishedAt: '',
    }));
  const articles = coverageArticles.length ? coverageArticles : fallback;
  const columns = eventMediaColumns(articles, eventThreadHeadline(data))
    .filter((c) => coverageArticles.length || c.media.length)
    .sort((a, b) => CAMP_ORDER.indexOf(a.camp) - CAMP_ORDER.indexOf(b.camp))
    .map(({ camp, media }) => ({
      camp,
      media: media.map(({ media, lead, remaining }) => ({ media, lead: compact(lead), remaining: remaining.map(compact) })),
    }));
  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="麵包屑">
        <Link href="/event/">← 事件表</Link>
        <Link href={`/eve/${data.thread.id}/`}>完整事件頁 →</Link>
      </nav>
      <header className={styles.header}>
        <h1>各媒體標題比較</h1>
        <p className={styles.topic}>
          <EventId id={data.thread.id} tags={data.thread.majorTags} className="block" />
          {eventThreadHeadline(data)}
        </p>
      </header>
      {/* Without the coverage there is no telling which outlet leans where, so the fallback says what it is. */}
      {!coverage && (
        <LoadFailure
          title="各媒體的完整報導暫時無法載入"
          detail={articles.length ? '先列出事件表存下來的標題；這些還沒有分藍綠，也不是全部。' : undefined}
        />
      )}
      {articles.length ? (
        <HeadlineComparison columns={columns} partial={!coverageArticles.length} />
      ) : (
        coverage && (
          <EmptyState
            title="這個事件目前沒有可比較的標題"
            actions={[
              { href: `/eve/${data.thread.id}/`, label: '看事件頁' },
              { href: '/event/', label: '看其他事件' },
            ]}
          >
            <p>帶有這件事主要標籤的報導還沒有收錄到，或已經不在本站。</p>
          </EmptyState>
        )
      )}
    </div>
  );
}
