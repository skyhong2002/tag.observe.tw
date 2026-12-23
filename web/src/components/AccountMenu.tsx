'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { reloadSession, useSession } from '@/lib/session';
import Avatar from './Avatar';
import LoginLink from './LoginLink';
import PrefsSync from './reader/PrefsSync';

const READER_LINKS = [
  ['/my/', '我的動態'],
  ['/my/saved/', '我的收藏'],
  ['/my/reading/', '閱讀報告'],
  ['/my/settings/', '設定'],
] as const;

const item =
  'inline-flex items-center rounded-md px-2 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 pointer-coarse:min-h-11 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100';
const row =
  'flex w-full items-center rounded-md px-2 py-1.5 text-left hover:bg-zinc-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 pointer-coarse:min-h-11 dark:hover:bg-zinc-800';

// Sign-in entry in the header. Renders nothing until /auth/me answers, or at
// all when Google login is not configured, so the header never jumps for
// readers who don't use it. The opened list is plain links and a button behind
// a disclosure, like the site navigation: Tab walks it, Escape closes it.
export default function AccountMenu() {
  const session = useSession();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== 'Escape') return;
        setOpen(false);
        toggle.current?.focus();
      } else if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: A pathname change intentionally closes the menu.
  useEffect(() => setOpen(false), [path]);

  // Nobody knows whether the reader is signed in: saying so, and asking again, beats an empty corner.
  if (session?.unknown)
    return (
      <button
        type="button"
        disabled={checking}
        title="伺服器沒有回應，暫時無法確認你是否已登入。按一下再確認一次。"
        aria-label={checking ? '正在確認登入狀態' : '暫時無法確認登入狀態，重新確認'}
        onClick={async () => {
          setChecking(true);
          await reloadSession();
          setChecking(false);
        }}
        className={`${item} whitespace-nowrap disabled:cursor-wait disabled:opacity-60`}
      >
        <span aria-hidden="true">
          {checking ? (
            '確認中…'
          ) : (
            <>
              登入？<span className="max-sm:hidden">重新確認</span>
            </>
          )}
        </span>
      </button>
    );
  if (!session?.enabled) return null;
  const user = session.user;
  if (!user) return <LoginLink className={`${item} whitespace-nowrap`}>登入</LoginLink>;
  const label = user.name ?? user.email;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only notices focus leaving the list inside it.
    <div
      ref={box}
      className="relative flex"
      onBlur={(event) => {
        // Tabbing past the last entry leaves nothing open behind.
        if (event.relatedTarget && !box.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <PrefsSync />
      <button
        ref={toggle}
        type="button"
        aria-label={`帳號：${label}`}
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => setOpen(!open)}
        className="flex rounded-full hover:ring-2 hover:ring-brand-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:hover:ring-brand-800"
      >
        <Avatar src={user.picture} label={label} />
      </button>
      {open && (
        <div
          id="account-menu"
          className="absolute right-0 top-full mt-2 w-60 rounded-lg border border-zinc-200 bg-white p-2 text-sm shadow-lg dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="flex items-center gap-3 px-2 py-1.5">
            <Avatar src={user.picture} label={label} size={40} />
            <div className="min-w-0">
              <p className="truncate font-medium">{label}</p>
              {user.name && <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">{user.email}</p>}
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{user.role === 'admin' ? '管理員' : '讀者'}</p>
            </div>
          </div>
          {READER_LINKS.map(([href, label]) => (
            <Link key={href} href={href} className={row}>
              {label}
            </Link>
          ))}
          {user.role === 'admin' && (
            <Link href="/admin/" className={row}>
              管理後台
            </Link>
          )}
          <form method="post" action="/auth/logout">
            <button type="submit" className={row}>
              登出
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
