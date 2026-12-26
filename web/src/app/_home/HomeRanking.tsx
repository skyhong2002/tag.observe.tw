'use client';

import Link from 'next/link';
import Sparkline from '@/components/Sparkline';
import { fetchHomeRanking, type HomeRankingRow, homeRankingRows } from '@/lib/home-ranking.mts';
import { count } from '@/lib/numbers';
import styles from './home.module.css';
import RecoveryNotice from './RecoveryNotice';
import { useRecovery } from './useRecovery';

function RankChange({ e }: { e: HomeRankingRow }) {
  if (e.new) return <span className={styles.rankNew}>新</span>;
  if (e.rank24h === null || e.rank24h === e.rank) return <span className={styles.rankSame}>－</span>;
  const up = e.rank24h > e.rank;
  return (
    <span className={up ? styles.rankUp : styles.rankDown} title={`24 小時前第 ${e.rank24h} 名`}>
      {up ? '▲' : '▼'}
      {Math.abs(e.rank24h - e.rank)}
    </span>
  );
}

/** `initialRows` is null when the server render could not get a ready snapshot; the panel then retries on its own. */
export default function HomeRanking({ initialRows }: { initialRows: HomeRankingRow[] | null }) {
  const recovery = useRecovery((signal) => fetchHomeRanking(signal).then(homeRankingRows), { needed: !initialRows });
  const rows = initialRows ?? recovery.data;
  if (!rows) return <RecoveryNotice what="排行" state={recovery} />;
  if (rows.length === 0) return <p className={styles.notice}>目前沒有可列出的熱門關鍵字。</p>;
  return (
    <ol className={styles.ranking}>
      {rows.map((e, i) => (
        <li key={e.tag}>
          <Link prefetch={false} href={`/tag/${encodeURIComponent(e.tag)}/`}>
            <span className={styles.rank}>{String(i + 1).padStart(2, '0')}</span>
            <span className={styles.rankBody}>
              <strong>
                {e.tag} <RankChange e={e} />
              </strong>
              <small>
                {e.mediaCount} 家媒體 · {count(e.count)} 篇
              </small>
            </span>
            <span className={styles.rankTrend}>
              {e.trend.length > 1 && <Sparkline values={e.trend} color="currentColor" className="h-6 w-14" />}
              <span className={styles.burst}>
                <span className={styles.scoreLabel}>分數</span> {e.normalized.toFixed(1)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
