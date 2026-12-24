'use client';

import styles from './home.module.css';
import { RETRY_ALL } from './useRecovery';

/** Most of the page came back empty: one explanation and one button, so the panels below only say what they lack. */
export default function RecoveryAll() {
  return (
    <div className={`${styles.notice} ${styles.recoveryAll}`}>
      <p role="status">
        <strong>資料來源暫時沒有回應</strong>，下面有幾區還沒有內容。網頁會自己重試幾次，不必重新整理。
      </p>
      <button className={styles.rankingRetry} type="button" onClick={() => window.dispatchEvent(new Event(RETRY_ALL))}>
        全部重試
      </button>
    </div>
  );
}
