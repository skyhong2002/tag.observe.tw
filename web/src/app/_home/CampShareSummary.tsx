'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { type CampShare, fetchCampShare, wholePercentages } from '@/lib/camp-share.mts';
import styles from './home.module.css';
import RecoveryNotice from './RecoveryNotice';
import { useRecovery } from './useRecovery';

const CAMPS = [
  { key: 'green', label: '綠營傾向' },
  { key: 'other', label: '其他' },
  { key: 'blue', label: '藍營傾向' },
] as const;

export default function CampShareSummary({ initialShare, children }: { initialShare: CampShare | null; children?: ReactNode }) {
  const recovery = useRecovery((signal) => fetchCampShare(signal), { needed: !initialShare });
  const share = initialShare ?? recovery.data;

  const camps = CAMPS.map((c) => ({ ...c, count: share?.camps.find((v) => v.camp === c.key)?.articles ?? 0 }));
  const percentages = wholePercentages(camps.map((c) => c.count));
  const description = share
    ? camps.map((c, i) => `${c.label} ${percentages[i]}%（${c.count.toLocaleString()} 篇）`).join('、')
    : '新聞量分布暫時無法取得';
  return (
    <section className={styles.campShare} aria-label="過去 24 小時新聞量藍綠分布">
      <p className={styles.campShareLabel}>
        過去 24 小時新聞量
        <span>{share ? `${share.articles.toLocaleString()} 篇` : '—'}</span>
        {/* Other pages count every collected outlet; say which outlets this one counts. */}
        <small className={styles.campShareScope}>「新聞媒體」類別</small>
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
          <RecoveryNotice what="新聞量分布" state={recovery} />
        </div>
      )}
      {children && <div className={styles.campDirectorySlot}>{children}</div>}
    </section>
  );
}
