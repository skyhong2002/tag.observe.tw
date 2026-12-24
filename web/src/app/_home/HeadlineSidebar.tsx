import Link from 'next/link';
import CampPair from '@/components/CampPair';
import EventId from '@/components/EventId';
import { taipei } from '@/lib/api';
import { loadComparisons } from '@/lib/compare-data';
import styles from './home.module.css';

export default async function HeadlineSidebar({ query }: { query: string }) {
  const data = await loadComparisons(false);
  const search = query.toLocaleLowerCase('zh-TW');
  const events = data.events
    .filter(
      (event) =>
        event.pair &&
        (!search ||
          [event.label, event.seedTitle, ...event.articles.map((a) => a.title)].join(' ').toLocaleLowerCase('zh-TW').includes(search)),
    )
    .slice(0, 3);
  return (
    <>
      {(data.stale || data.failed > 0) && (
        <p className={styles.notice}>{data.stale ? '事件更新延遲，顯示最近一次的對照。' : '部分來源暫時無法取得，顯示已載入的對照。'}</p>
      )}
      <div className={styles.headlineList}>
        {events.map((event) => {
          const pair = event.pair!.map((id) => event.articles.find((article) => article.id === id)!);
          const side = (camp: 'green' | 'blue') => {
            const a = pair.find((article) => article.camp === camp);
            return a ? { id: a.id, media: a.media, name: a.mediaTitle, title: a.title, url: a.url, time: taipei(a.publishedAt) } : null;
          };
          return (
            <article key={event.id} className={styles.headlineCard}>
              <h3>
                <EventId id={event.id} tags={event.focusTags.length ? event.focusTags : [event.label]} />
              </h3>
              <div className={styles.headlinePair}>
                <CampPair green={side('green')} blue={side('blue')} words={event.focusTags} stacked />
              </div>
              <Link href={`/eve/${encodeURIComponent(event.id)}/`} className={styles.headlineMore}>
                查看各家報導 <span aria-hidden="true">→</span>
              </Link>
            </article>
          );
        })}
      </div>
      {!events.length && (
        <p className={styles.notice}>
          {data.unavailable || data.failed
            ? '標題對照暫時無法取得，可以先到事件頁看各家標題。'
            : query
              ? '目前沒有符合搜尋的政治標題對照。'
              : '目前沒有足夠的藍綠相近報導可供對照。'}
        </p>
      )}
    </>
  );
}
