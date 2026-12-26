'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { sessionProblem } from '@/components/reader/SignInCard';
import { primaryAction, secondaryAction } from '@/lib/action-styles';
import { authFetch, loginHref, useSession } from '@/lib/session';

export const note = 'mt-4 text-sm text-zinc-600 dark:text-zinc-400';

// Access is enforced by the gateway (/auth/admin/*); this only hides what a
// non-admin could not load anyway. `next` brings the admin back after login,
// query string included, so the bookmarklet's ?url= survives signing in. When
// the session ends while the page is open, what is on it stays, form included.
export default function AdminGate({ next, children }: { next: string; children: ReactNode }) {
  const session = useSession();
  if (!session)
    return (
      <p role="status" className={note}>
        載入中…
      </p>
    );
  const problem = sessionProblem(session, next);
  if (session.user?.role === 'admin' || session.expired)
    return (
      <div key={session.user?.id ?? session.previousUserId} hidden={session.checking} className={session.checking ? 'hidden' : 'contents'}>
        {problem && <div className="mb-6">{problem}</div>}
        {children}
      </div>
    );
  if (problem) return problem;
  if (!session.enabled) return <p className={note}>登入功能尚未開放。</p>;
  if (!session.user)
    return (
      <p className={note}>
        這個頁面只開放給管理員，請先以管理員帳號
        <a href={loginHref(next)} className="text-brand-700 underline dark:text-brand-400">
          登入
        </a>
        。
      </p>
    );
  return (
    <div className="task-panel mt-4 text-sm">
      <p className="text-lg font-semibold">這個頁面只開放給管理員。</p>
      <div className="mt-1 space-y-1 text-zinc-600 dark:text-zinc-400">
        <p>
          你目前登入的是 <span className="break-all font-medium text-zinc-900 dark:text-zinc-100">{session.user.email}</span>
          ，這個帳號是一般讀者。
        </p>
        <p>需要權限的話，請其他管理員在「帳號」分頁把你設為管理員，再重新載入這一頁。</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/my/" className={primaryAction}>
          回我的新文易數
        </Link>
        {/* Google asks which account every time (prompt=select_account). */}
        <a href={loginHref(next)} className={secondaryAction}>
          換一個帳號登入
        </a>
      </div>
    </div>
  );
}

/** JSON call to the gateway's admin API; throws RequestError with a message to print. */
export const adminFetch = authFetch;
