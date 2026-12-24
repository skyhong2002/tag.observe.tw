import type { ReactNode } from 'react';
import styles from './home.module.css';

/** What a panel says while its data is missing: that it is trying, or that it stopped and how to go on. */
export default function RecoveryNotice({
  what,
  state,
  children,
}: {
  /** The panel's data, as a noun: 排行, 記者資料. */
  what: string;
  state: { pending: boolean; waiting: boolean; asked: boolean; retry: () => void };
  /** Another way to the same thing. */
  children?: ReactNode;
}) {
  return (
    <div className={`${styles.notice} ${styles.recovery}`}>
      <p role="status">
        {what}還沒有載入{state.waiting ? '，正在重試…' : state.asked ? '，剛才重試過還是沒有成功。' : '。'}
      </p>
      <p>
        <button
          className={styles.rankingRetry}
          type="button"
          aria-label={`${state.pending ? '載入中' : '重試'}：${what}`}
          disabled={state.pending}
          onClick={state.retry}
        >
          {state.pending ? '載入中…' : '重試'}
        </button>
        {children}
      </p>
    </div>
  );
}
