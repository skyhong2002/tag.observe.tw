'use client';

import type { ReactNode } from 'react';
import { sessionProblem } from '@/components/reader/SignInCard';
import { primaryAction } from '@/lib/action-styles';
import { loginHref, useSession } from '@/lib/session';

export const note = 'mt-4 text-sm text-zinc-600 dark:text-zinc-400';
export const card = 'rounded-lg border border-zinc-200 bg-white text-sm dark:border-zinc-800 dark:bg-zinc-900';
const focus =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-50 pointer-coarse:min-h-11';
export const button = `inline-flex min-h-9 items-center rounded-full border border-zinc-300 px-3 text-sm hover:border-brand-600 dark:border-zinc-700 ${focus}`;
export const primary = `inline-flex min-h-9 items-center rounded-full bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800 ${focus}`;
export const field =
  'rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900 pointer-coarse:min-h-11';

export const Loading = ({ children = '載入中…' }: { children?: ReactNode }) => (
  <p role="status" className={note}>
    {children}
  </p>
);

// The /my/ pages need a signed-in reader; the gateway enforces it (/auth/me/*),
// this only explains what to do instead of showing empty pages. When the
// session ends while the page is open, what is on it stays (a note being
// written, a list being read) under a card that says so.
export default function ReaderGate({ next, children }: { next: string; children: ReactNode }) {
  const session = useSession();
  if (!session) return <Loading />;
  const problem = sessionProblem(session, next);
  // One place in the tree for both, so an expiring session does not remount what is on the page.
  if (session.user || session.expired)
    return (
      <>
        {problem && <div className="mb-6">{problem}</div>}
        {children}
      </>
    );
  if (problem) return problem;
  if (!session.enabled) return <p className={note}>登入功能尚未開放。</p>;
  return (
    <div className={`${card} mt-4 max-w-2xl p-5 text-zinc-600 dark:text-zinc-400`}>
      <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">登入後才能使用這一頁</h2>
      <p className="mt-1">免費，用 Google 帳號就能登入。登入後可以：</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>追蹤標籤、媒體、記者與事件，集中在「我的動態」，也能用私人 RSS 訂閱</li>
        <li>收藏文章與事件，加上自己的註記</li>
        <li>在不同裝置同步深淺色與統計設定</li>
        <li>自願開啟閱讀報告，看自己讀的媒體與陣營分布</li>
        <li>申請個人 API 金鑰，取得較高的請求額度</li>
        <li>回報標籤、署名或媒體歸屬的錯誤</li>
      </ul>
      <a href={loginHref(next)} className={`${primaryAction} mt-4`}>
        用 Google 帳號登入
      </a>
    </div>
  );
}
