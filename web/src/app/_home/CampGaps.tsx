import Link from 'next/link';
import { CampBadge } from '@/components/CampBar';
import { eventHeadline, eventHref } from '@/components/EventCard';
import type { CampGap } from '@/lib/home-events.mts';
import styles from './home.module.css';

/** `daily` is false when only this hour's events were read, so nothing is claimed about the day. */
export default function CampGaps({ gaps, daily }: { gaps: CampGap[]; daily: boolean }) {
  if (gaps.every((g) => g.items.length === 0)) {
    return <p className={styles.notice}>{daily ? '今天沒有藍綠落差明顯的事件。' : '這個小時的事件裡沒有藍綠落差明顯的。'}</p>;
  }
  return (
    <div className={styles.gapList}>
      {gaps.map((col) => (
        <div key={col.camp} className={styles.gapGroup}>
          <p className={styles.gapGroupTitle}>
            <i className={styles[col.camp]} aria-hidden="true" />
            {col.title}
          </p>
          {col.items.length === 0 ? (
            <p className={styles.muted}>{daily ? '今天' : '這個小時'}的事件裡沒有。</p>
          ) : (
            <ol>
              {col.items.map((e) => {
                const href = eventHref(e) ?? `/event/#event-${e.rank}`;
                return (
                  <li key={e.rank}>
                    <Link prefetch={false} href={href}>
                      {eventHeadline(e)}
                    </Link>
                    <p>{e.coverage && <CampBadge c={e.coverage} />}</p>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      ))}
    </div>
  );
}
