'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { taipei } from '@/lib/api';
import { count } from '@/lib/numbers';
import { useSession } from '@/lib/session';

// Admins read the whole stored body (GET /auth/admin/articles/:id/body,
// app/src/admin/routes.ts) in place of the reader excerpt, past the public
// seven-day window too. The page itself stays static and cacheable: everyone
// gets the excerpt first, and only an admin's browser swaps it, together with
// the line that says what the text is.
// The gateway enforces admin access.

type FullText = {
  body: string | null;
  chars: number;
  status: string | null;
  source: string | null;
  fetchedAt: string | null;
  archived: boolean;
};

export default function AdminFullText({
  id,
  excerpt,
  state,
  children,
}: {
  id: number;
  /** What every reader sees of the text. */
  excerpt: ReactNode;
  /** What readers are told about it. */
  state: ReactNode;
  /** The way to the original, the same for everyone. */
  children: ReactNode;
}) {
  const session = useSession();
  const admin = session?.user?.role === 'admin';
  const [text, setText] = useState<FullText | null>(null);
  useEffect(() => {
    if (!admin) return;
    let live = true;
    fetch(`/auth/admin/articles/${id}/body`, { cache: 'no-store', credentials: 'same-origin' })
      .then((response) => (response.ok ? (response.json() as Promise<FullText>) : null))
      .then((body) => live && setText(body))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [admin, id]);
  const full = admin ? text?.body : null;
  return (
    <>
      {full ? (
        <section aria-label="全文（管理員）">
          <p className="mb-3 text-xs text-amber-800 dark:text-amber-300">以下是全文，只有管理員看得到；讀者看到的是開頭節錄。</p>
          <p className="whitespace-pre-wrap break-words text-[1.125rem] leading-[1.95] text-zinc-800 dark:text-zinc-200">{full}</p>
        </section>
      ) : (
        excerpt
      )}
      {/* The next step: this page holds an opening at most, the report itself is on the outlet's site. */}
      <section
        className="mt-5 rounded-xl border border-zinc-300 bg-zinc-50 p-4 text-sm leading-6 dark:border-zinc-800 dark:bg-zinc-900"
        aria-label="內文狀態與原文"
      >
        <p className="text-zinc-700 dark:text-zinc-300">
          {full && text ? (
            <>
              <strong>管理員版全文</strong>
              {` · 本站存有 ${count(text.chars)} 字${text.fetchedAt ? `，擷取於 ${taipei(text.fetchedAt)}` : ''}。`}
            </>
          ) : (
            state
          )}
        </p>
        {children}
      </section>
    </>
  );
}
