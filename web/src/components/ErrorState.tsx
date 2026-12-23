'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { primaryAction, secondaryAction } from '@/lib/action-styles';
import { RequestError } from '@/lib/request';
import LoginLink from './LoginLink';

/** The props Next passes to an error.tsx boundary. */
export interface ErrorProps {
  error: Error & { digest?: string };
  retry: () => void;
}

/**
 * The site's one way to say a read failed: what could not be shown, why, a
 * retry that asks again, and a way out. As the body of every error.tsx it
 * fills the page; `inline` is the same thing in place of one part of a page
 * whose other parts work. LoadFailure wraps it for server components.
 *
 * Server errors reach the browser as a generic message with a digest; the
 * digest is shown so a report can be matched to the server log. Calls made in
 * the browser throw a RequestError whose message already says why.
 */
export default function ErrorState({
  error,
  retry,
  title = '這個頁面暫時無法載入',
  detail,
  back = { href: '/', label: '回首頁' },
  inline = false,
  noindex = !inline,
}: {
  error?: Error & { digest?: string };
  /** May return a promise; the button waits for it. */
  retry: () => unknown;
  title?: string;
  /** Why, or what still works, when it is not the usual answer. */
  detail?: string;
  /** Another place to go; an inline error has the rest of its page, so none by default. */
  back?: { href: string; label: string } | null;
  inline?: boolean;
  /** Keep the page out of search indexes: what is missing is what the page is for. */
  noindex?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [tries, setTries] = useState(0);
  const known = error instanceof RequestError;
  useEffect(() => {
    if (error && !known) console.error(error);
  }, [error, known]);
  const why = detail ?? (known ? error.message : '資料來源暫時沒有回應，多半幾秒後就會恢復。可以重試一次，或先看其他頁面。');
  const again = () =>
    startTransition(async () => {
      await retry();
      setTries((n) => n + 1);
    });
  const buttons = (
    <div className="flex flex-wrap gap-2">
      {known && error.status === 401 ? (
        <LoginLink className={primaryAction}>重新登入</LoginLink>
      ) : (
        <button type="button" className={inline ? secondaryAction : primaryAction} disabled={pending} onClick={again}>
          {pending ? '重新載入中…' : '重新載入'}
        </button>
      )}
      {back && (!inline || back.href !== '/') && (
        <Link href={back.href} className={secondaryAction}>
          {back.label}
        </Link>
      )}
    </div>
  );
  // Still here after a retry: without a word, the button would look dead.
  const still = (
    <p role="status" className={tries > 0 && !pending ? 'text-sm text-zinc-600 dark:text-zinc-400' : 'sr-only'}>
      {tries > 0 && !pending && '剛才重試過，還是沒有成功。可以過幾分鐘再試。'}
    </p>
  );
  // Under a loading.tsx, or beside parts that work, the response is a 200, so this is
  // what keeps a transient failure out of the index (React hoists it to head).
  const robots = noindex && <meta name="robots" content="noindex" />;
  if (inline)
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-xl border border-zinc-300 bg-white p-4 text-left text-sm font-normal text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
      >
        {robots}
        <div className="space-y-1">
          <p className="font-medium">{title}</p>
          <p className="text-zinc-600 dark:text-zinc-400">{why}</p>
        </div>
        {buttons}
        {still}
      </div>
    );
  return (
    <div role="alert" className="max-w-2xl space-y-5 py-6">
      {robots}
      <div className="space-y-2">
        <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">暫時無法取得資料</p>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">{why}</p>
      </div>
      {buttons}
      {still}
      {error?.digest && (
        <p className="border-t border-zinc-200 pt-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          一直無法載入的話，歡迎到頁尾的「聯絡與移除請求」告訴我們，附上這串編號能更快找到原因：
          <code className="ml-1 font-mono tabular-nums">{error.digest}</code>
        </p>
      )}
    </div>
  );
}
