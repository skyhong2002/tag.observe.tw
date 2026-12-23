'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import LoginLink from '@/components/LoginLink';
import { primaryAction, secondaryAction } from '@/lib/action-styles';
import { readerFetch } from '@/lib/reader';
import { asRequestError, type RequestError } from '@/lib/request';
import { useSession } from '@/lib/session';
import { pill, pillOff } from './ReaderToggle';

// 回報錯誤 on an article: wrong tags (with the list it should have), byline,
// outlet, or anything else. Admins get 「編輯這篇」 (/admin/media/) instead and
// review reports at /admin/
// (POST /auth/me/reports, app/src/reader/routes.ts).

const KINDS = [
  { key: 'tags', label: '標籤不對' },
  { key: 'byline', label: '署名或記者不對' },
  { key: 'media', label: '媒體或來源歸屬不對' },
  { key: 'other', label: '其他問題' },
] as const;
const field = 'mt-1 w-full rounded-md border border-zinc-300 bg-transparent px-2 py-1.5 text-sm dark:border-zinc-700';
export default function ReportButton({ articleId, tags }: { articleId: number; tags: string[] }) {
  const session = useSession();
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<(typeof KINDS)[number]['key']>('tags');
  const [tagText, setTagText] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<RequestError | null>(null);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  // An open form outlives the session, with what was typed in it.
  const [opened, setOpened] = useState(false);
  if (!session || (!session.enabled && !opened)) return null;
  // Admins fix the article themselves instead of filing a report.
  if (session.user?.role === 'admin')
    return (
      <a
        href={`/admin/media/?url=${encodeURIComponent(`${location.origin}/article/${articleId}/`)}`}
        className={`${pill} ${pillOff}`}
        title="管理員：改這篇的標籤、署名，或重抓"
      >
        編輯這篇
      </a>
    );
  if (!session.user && !opened)
    return (
      <LoginLink className={`${pill} ${pillOff}`} title="登入後回報這篇的錯誤">
        回報錯誤
      </LoginLink>
    );
  const open = () => {
    setKind('tags');
    setTagText(tags.join('、'));
    setMessage('');
    setError(null);
    setState('idle');
    setOpened(true);
    dialog.current?.showModal();
  };
  const suggested = tagText
    .split(/[、,，\n]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const valid = kind === 'tags' ? suggested.length > 0 : message.trim() !== '';
  const send = async () => {
    setState('sending');
    setError(null);
    try {
      await readerFetch('/auth/me/reports', {
        method: 'POST',
        body: { articleId, kind, message, ...(kind === 'tags' ? { tags: suggested } : {}) },
      });
      setState('sent');
    } catch (err) {
      setError(asRequestError(err));
      setState('idle');
    }
  };
  return (
    <>
      <button type="button" onClick={open} className={`${pill} ${pillOff}`}>
        回報錯誤
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpened(false)}
        className="m-auto w-[26rem] max-w-[calc(100vw-2rem)] rounded-lg border border-zinc-200 bg-white p-4 text-left text-sm text-zinc-900 shadow-xl backdrop:bg-black/40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
      >
        {state === 'sent' ? (
          <div>
            <h2 className="text-base font-semibold">謝謝回報</h2>
            <p className="mt-2 text-zinc-600 dark:text-zinc-400">
              管理員會看過，決定採納或不採納。結果和管理員的說明會列在
              <Link href="/my/settings/#reports" className="mx-1 text-brand-700 underline dark:text-brand-400">
                設定
              </Link>
              的「我的回報」。
            </p>
            <div className="mt-4 flex justify-end">
              <button type="button" className={secondaryAction} onClick={() => dialog.current?.close()}>
                關閉
              </button>
            </div>
          </div>
        ) : (
          <form
            method="dialog"
            onSubmit={(event) => {
              event.preventDefault();
              if (valid) send();
            }}
          >
            <h2 className="text-base font-semibold">回報這篇的錯誤</h2>
            <p className="mt-1 leading-6 text-zinc-600 dark:text-zinc-400">
              送出後由本站管理員查證，採納才會修改。處理結果和說明會出現在「設定」的「我的回報」。
            </p>
            <fieldset className="mt-3">
              <legend className="sr-only">問題類型</legend>
              <div className="flex flex-wrap gap-2">
                {KINDS.map((k) => (
                  <label key={k.key} className="flex items-center gap-1.5 py-1 pr-2">
                    <input type="radio" name="kind" checked={kind === k.key} onChange={() => setKind(k.key)} />
                    {k.label}
                  </label>
                ))}
              </div>
            </fieldset>
            {kind === 'tags' && (
              <label className="mt-3 block">
                這篇應該有的標籤（用頓號或逗號分開）
                <textarea rows={3} value={tagText} onChange={(e) => setTagText(e.target.value)} className={field} />
              </label>
            )}
            <label className="mt-3 block">
              {kind === 'tags' ? '補充說明（選填）' : '哪裡不對？'}
              <textarea
                rows={3}
                maxLength={1000}
                required={kind !== 'tags'}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className={field}
              />
            </label>
            {error && (
              <p role="alert" className="mt-2 text-red-700 dark:text-red-400">
                {error.message}
                {error.status === 401 && (
                  <>
                    {/* A new tab, so what was typed here is still here afterwards. */}
                    <LoginLink target="_blank" className="mx-1 underline">
                      在新分頁登入
                    </LoginLink>
                    後回來再送出，填好的內容會留著。
                  </>
                )}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={secondaryAction} onClick={() => dialog.current?.close()}>
                取消
              </button>
              <button type="submit" disabled={!valid || state === 'sending'} className={primaryAction}>
                {state === 'sending' ? '送出中…' : '送出'}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
