'use client';

import type { ReactNode } from 'react';
import ErrorState from '@/components/ErrorState';
import { primaryAction } from '@/lib/action-styles';
import { loginHref, reloadSession, type Session } from '@/lib/session';

const card = 'max-w-2xl rounded-lg border p-5 text-sm';

/** Why a page for signed-in people shows something else; null when the session is good. */
export function sessionProblem(session: Session, next: string): ReactNode {
  if (session.unknown)
    return (
      <div className="max-w-2xl">
        <ErrorState
          inline
          title="暫時無法確認登入狀態"
          detail="伺服器沒有回應，所以不知道你是否已登入；你的資料沒有變動。"
          retry={reloadSession}
        />
      </div>
    );
  if (session.expired)
    return (
      <div role="alert" className={`${card} border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40`}>
        <p className="font-medium">登入已過期</p>
        <p className="mt-1 text-zinc-700 dark:text-zinc-300">重新登入後會回到這一頁。你存過的資料都還在。</p>
        <a href={loginHref(next)} className={`${primaryAction} mt-3`}>
          重新登入
        </a>
      </div>
    );
  return null;
}
