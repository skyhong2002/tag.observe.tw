'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { type CampShare, fetchCampShare, wholePercentages } from '@/lib/camp-share.mts';
import styles from './home.module.css';
import RecoveryNotice from './RecoveryNotice';
import { useRecovery } from './useRecovery';

const CAMPS = [
  { key: 'green', label: '偏綠' },
  { key: 'other', label: '其他' },
  { key: 'blue', label: '偏藍' },
] as const;

export default function CampShareSummary({
  initialShare,
  outlets,
  children,
}: {
  initialShare: CampShare | null;
  /** How many outlets the 「新聞媒體」 roster holds. */
  outlets?: number;
  children?: ReactNode;
}) {
  const scope = `新聞媒體${outlets ? ` ${outlets} 家` : ''}的篇數占比`;
  const recovery = useRecovery((signal) => fetchCampShare(signal), { needed: !initialShare });
  const share = initialShare ?? recovery.data;

  const camps = CAMPS.map((c) => ({ ...c, count: share?.camps.find((v) => v.camp === c.key)?.articles ?? 0 }));
  const percentages = wholePercentages(camps.map((c) => c.count));
  const description = share
    ? camps.map((c, i) => `${c.label} ${percentages[i]}%（${c.count.toLocaleString()} 篇）`).join('、')
    : '篇數占比暫時無法取得';
  return (
    <section className={styles.campShare} aria-label={`過去 24 小時${scope}`}>
      <p className={styles.campShareLabel}>
        過去 24 小時・{scope}
        <span>{share ? `${share.articles.toLocaleString()} 篇` : '—'}</span>
        {/* The event table counts every collected outlet; say which outlets this one counts. */}
        <small className={styles.campShareScope}>只算固定名單裡的「新聞媒體」；事件表算全部收錄媒體，所以比例不同</small>
      </p>
      <div className={styles.campShareChart}>
        {share ? (
          <div className={styles.bar} role="img" aria-label={description} title={description}>
            {camps
              .filter((c) => c.count > 0)
              .map((c) => (
                <span key={c.key} className={styles[c.key]} style={{ flexGrow: c.count }}>
                  <span className={styles.campShareText}>
                    <span>{c.label}</span>
                    <span>{percentages[camps.indexOf(c)]}%</span>
                  </span>
                </span>
              ))}
          </div>
        ) : (
          <div className={styles.campShareUnavailable}>
            {CAMPS.map((c) => (
              <span key={c.key}>
                <i className={styles[c.key]} aria-hidden="true" />
                {c.label} —
              </span>
            ))}
          </div>
        )}
      </div>
      <div className={styles.campShareLinks}>
        <Link href="/media/">媒體分類</Link>
        <a href="#method">本頁的資料來源與計算方式 ⓘ</a>
      </div>
      {!share && (
        <div className={styles.campShareStatus}>
          <RecoveryNotice what="篇數占比" state={recovery} />
        </div>
      )}
      {children && <div className={styles.campDirectorySlot}>{children}</div>}
    </section>
  );
}
