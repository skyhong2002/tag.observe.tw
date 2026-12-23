'use client';

import Link from 'next/link';
import { useState } from 'react';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import NewsList from '@/components/NewsList';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { primaryAction } from '@/lib/action-styles';
import { removeSave, type Save, saves, setSave, when } from '@/lib/reader';
import { asRequestError } from '@/lib/request';
import { button, field, Loading } from '../ReaderGate';

// Saved articles and events, newest first, each with the reader's own note.
export default function Saved() {
  const { value: list, error, reload } = saves.useLoad();
  // An expired session is explained by the card above (ReaderGate).
  if (list === undefined && error)
    return error.status === 401 ? null : <ErrorState inline title="收藏暫時無法載入" error={error} retry={reload} />;
  if (list === undefined) return <Loading />;
  if (!list?.length)
    return (
      <EmptyState
        title="還沒有收藏"
        actions={[
          { href: '/event/', label: '看今天的事件' },
          { href: '/article/', label: '看最新文章' },
        ]}
      >
        <p>在文章或事件頁按「收藏」，之後就能在這裡找到，並加上自己的註記。</p>
      </EmptyState>
    );
  return (
    <NewsList className="text-sm">
      {list.map((s) => (
        <SavedRow key={`${s.kind}:${s.id}`} save={s} />
      ))}
    </NewsList>
  );
}

function SavedRow({ save }: { save: Save }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(save.note ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (what: string, action: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await action();
      setEditing(false);
    } catch (err) {
      setError(`${what}。${asRequestError(err).message}`);
    } finally {
      setBusy(false);
    }
  };
  const a = save.article;
  const e = save.event;
  return (
    <li className="news-row py-3">
      <p className="text-xs text-zinc-600 dark:text-zinc-400">
        {save.kind === 'article'
          ? a
            ? `${a.mediaTitle} · ${when(a.publishedAt)}`
            : '文章'
          : e
            ? `事件 · 最近更新 ${when(e.lastTime)}`
            : '事件'}
        <span className="ml-2">收藏於 {when(save.savedAt)}</span>
      </p>
      {save.kind === 'article' ? (
        a ? (
          <>
            <Link href={`/article/${a.id}/`} className="news-title mt-1 block text-base font-medium hover:underline">
              <Phrases text={a.title} />
            </Link>
            <SourceLink url={a.url} showUrl />
          </>
        ) : (
          <p className="mt-1 text-zinc-600 dark:text-zinc-400">這篇文章已不在本站。</p>
        )
      ) : e ? (
        <Link href={`/eve/${e.id}/`} className="news-title mt-1 block text-base font-medium hover:underline">
          {e.tags.join('、') || `事件 #${e.id}`}
        </Link>
      ) : (
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">這個事件已不在本站。</p>
      )}
      {editing ? (
        <form
          className="mt-2 flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            run('註記沒有儲存，內容還在', () => setSave(save.kind, save.id, true, text));
          }}
        >
          <textarea value={text} onChange={(ev) => setText(ev.target.value)} rows={2} maxLength={500} className={field} aria-label="註記" />
          <div className="flex gap-2">
            <button type="submit" className={primaryAction} disabled={busy}>
              {busy ? '儲存中…' : '儲存註記'}
            </button>
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setError('');
              }}
            >
              取消
            </button>
          </div>
        </form>
      ) : (
        save.note && (
          <p className="mt-2 whitespace-pre-wrap rounded bg-amber-50 px-2 py-1 text-zinc-800 dark:bg-amber-950/40 dark:text-zinc-200">
            {save.note}
          </p>
        )
      )}
      {!editing && (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={() => {
              // What is saved now: an undo or another tab may have changed it.
              setText(save.note ?? '');
              setEditing(true);
            }}
          >
            {save.note ? '修改註記' : '加註記'}
          </button>
          <button type="button" className={button} disabled={busy} onClick={() => run('沒有取消收藏', () => removeSave(save))}>
            {busy ? '處理中…' : '取消收藏'}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </li>
  );
}
