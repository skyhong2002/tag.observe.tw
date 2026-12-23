'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { dismiss, dismissErrors, type Notice, notify, useNotices } from '@/lib/notice';
import { asRequestError } from '@/lib/request';

const button =
  'inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-wait disabled:opacity-60 pointer-coarse:min-h-11';
/** Long enough to read and reach 復原; the clock stops while the pointer or focus is on it. */
const SHOW_MS = 12_000;

/** Messages about what the reader just did (lib/notice.ts), above the bottom edge of every page. */
export default function Notices() {
  const notices = useNotices();
  const path = usePathname();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a page change is what clears them.
  useEffect(() => dismissErrors(), [path]);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col items-center gap-2 px-4">
      {/* Always in the page, so a message added later is announced. */}
      <div role="status" className="contents">
        {notices
          .filter((n) => n.tone === 'info')
          .map((n) => (
            <Item key={n.key} notice={n} />
          ))}
      </div>
      <div role="alert" className="contents">
        {notices
          .filter((n) => n.tone === 'error')
          .map((n) => (
            <Item key={n.key} notice={n} />
          ))}
      </div>
    </div>
  );
}

function Item({ notice }: { notice: Notice }) {
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState(false);
  const { key, text, tone, action } = notice;
  useEffect(() => {
    // A failure stays until it is read; only good news goes away by itself.
    if (tone === 'error' || busy || held) return;
    const timer = setTimeout(() => dismiss(key), SHOW_MS);
    return () => clearTimeout(timer);
  }, [key, tone, busy, held]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hovering or focusing only pauses the timer.
    <div
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="pointer-events-auto flex w-full max-w-lg items-center gap-2 rounded-xl border border-zinc-300 bg-white py-1.5 pl-4 pr-1.5 text-sm text-zinc-900 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <p className={`min-w-0 flex-1 break-words py-1 ${tone === 'error' ? 'text-red-700 dark:text-red-400' : ''}`}>{text}</p>
      {action && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await action.run();
              dismiss(key);
            } catch (error) {
              notify({ ...notice, tone: 'error', text: `${action.label}沒有成功。${asRequestError(error).message}` });
            } finally {
              setBusy(false);
            }
          }}
          className={`${button} text-brand-700 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-950`}
        >
          {busy ? '處理中…' : action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="關閉這則訊息"
        onClick={() => dismiss(key)}
        className={`${button} text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800`}
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
}
