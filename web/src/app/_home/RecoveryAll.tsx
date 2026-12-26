'use client';

import styles from './home.module.css';
import { RETRY_ALL, useAnyWaiting } from './useRecovery';

/** Most of the page came back empty: one explanation and one button, so the panels below only say what they lack.
 *  Gone once every panel has its data. */
export default function RecoveryAll() {
  if (!useAnyWaiting()) return null;
  return (
    <div className={`${styles.notice} ${styles.recoveryAll}`}>
      <p role="status">
        <strong>資料來源暫時沒有回應</strong>，正在自動重試。
      </p>
      <button className={styles.rankingRetry} type="button" onClick={() => window.dispatchEvent(new Event(RETRY_ALL))}>
        全部重試
      </button>
    </div>
  );
}
