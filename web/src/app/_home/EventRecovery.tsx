'use client';

import Link from 'next/link';
import { CampBadge, SplitBar } from '@/components/CampBar';
import { eventHeadline, eventHref } from '@/components/EventCard';
import { fetchHomeEvents } from '@/lib/home-events.mts';
import { count } from '@/lib/numbers';
import styles from './home.module.css';
import RecoveryNotice from './RecoveryNotice';
import { useRecovery } from './useRecovery';

const SHOWN = 8;

/** 焦點事件 when the server render had no events: this hour's stories as headlines, without the full layout. */
export default function EventRecovery() {
  const recovery = useRecovery(() => fetchHomeEvents());
  const events = recovery.data;
  if (!events)
    return (
      <div className={styles.empty}>
        <span aria-hidden="true">◎</span>
        <h2>焦點事件{recovery.waiting ? '重新載入中' : '暫時無法取得'}</h2>
        <RecoveryNotice what="事件" state={recovery} />
        <Link prefetch={false} href="/event/">
          前往事件表 <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  if (!events.length) return <NoEvents />;
  return (
    <>
      <p className={styles.notice} role="status">
        先列出這個小時的前 {Math.min(SHOWN, events.length)} 件事，稍後再打開首頁就會是今天的完整整理。
      </p>
      <div className={styles.storyList}>
        {events.slice(0, SHOWN).map((event) => (
          <article key={event.rank} className={styles.story}>
            <div className={styles.storyBody}>
              <p className={styles.storyTags}>
                <span className={styles.storyIndex}>{String(event.rank).padStart(2, '0')}</span>
                {event.major.slice(0, 3).join(' / ')}
              </p>
              <h3>
                <Link prefetch={false} href={eventHref(event) ?? `/event/#event-${event.rank}`}>
                  {eventHeadline(event)}
                </Link>
              </h3>
              {event.coverage && event.coverage.outlets.length > 0 && (
                <div className={styles.compactDistribution}>
                  <SplitBar c={event.coverage} width="w-16" />
                  <span>
                    {event.coverage.outlets.length} 家媒體 · {count(event.coverage.articles)} 篇關聯報導
                  </span>
                  <CampBadge c={event.coverage} />
                </div>
              )}
            </div>
          </article>
        ))}
        <Link prefetch={false} href="/event/" className={styles.more}>
          探索更多事件 <span aria-hidden="true">→</span>
        </Link>
      </div>
    </>
  );
}

/** The reads worked and the table is empty: just after midnight, or a very quiet hour. */
export function NoEvents() {
  return (
    <div className={styles.empty}>
      <span aria-hidden="true">◎</span>
      <h2>今天還沒有整理出事件</h2>
      <p>事件每小時整理一次，剛過午夜或新聞量少的時段要等一兩個小時才會出現。</p>
      <Link prefetch={false} href="/event/">
        看前幾天的事件 <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
