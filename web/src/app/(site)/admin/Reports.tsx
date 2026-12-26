'use client';

import Link from 'next/link';
import { useState } from 'react';
import EmptyState from '@/components/EmptyState';
import FilterButtons from '@/components/FilterButtons';
import NewsList from '@/components/NewsList';
import Phrases from '@/components/Phrases';
import SourceLink from '@/components/SourceLink';
import { secondaryAction } from '@/lib/action-styles';
import { taipeiTime } from '@/lib/taipei-time';
import { useLoad } from '@/lib/use-load';
import { adminFetch } from './AdminGate';
import AdminLoad from './AdminLoad';
import { type Batch, BatchBar, BatchCheck, useBatch, useQueueWrite } from './batch';

// Readers' corrections (POST /auth/me/reports), newest open ones first.
// 套用 writes the suggested tags through the same endpoint as /admin/media/,
// so the change is logged and protected from later crawls.

type Status = 'open' | 'accepted' | 'rejected';
type Report = {
  id: number;
  kind: 'tags' | 'byline' | 'media' | 'other';
  tags: string[] | null;
  currentTags: string[];
  message: string;
  status: Status;
  createdAt: string;
  resolution: string | null;
  reporter: { email: string | null; name: string | null };
  article: { id: number; title: string; media: string; mediaTitle: string; url: string | null } | null;
};
const KIND: Record<Report['kind'], string> = { tags: '標籤', byline: '署名', media: '媒體歸屬', other: '其他' };
const STATUS: Record<Status, string> = { open: '待處理', accepted: '已採納', rejected: '未採納' };
const when = (iso: string) => taipeiTime(iso, true);
const button = secondaryAction;

export default function Reports() {
  const [status, setStatus] = useState<Status>('open');
  // Each status is its own read, so one that failed says nothing about the others.
  const { data, error, reload } = useLoad(status, () =>
    adminFetch<{ open: number; reports: Report[] }>(`/auth/admin/reports?status=${status}`),
  );
  const [reply, setReply] = useState('');
  const write = useQueueWrite();
  const batch = useBatch(
    (data?.reports ?? []).map((report) => ({ id: report.id, name: `#${report.id} ${report.article?.title ?? '文章已不在本站'}`, report })),
    status,
    write,
  );
  // 採納並套用 only touches reports that suggest tags for an article still here; the others are just accepted.
  // A suggestion replaces an article's whole tag list, so a second one for the same article would undo the first.
  const resolveAll = (to: Status, applyTags = false) => {
    const retagged = new Set<number>();
    return batch.run(async ({ report }) => {
      const id = applyTags && report.tags ? report.article?.id : undefined;
      if (id !== undefined && retagged.has(id)) throw Error('同一篇文章的另一筆建議剛套用，請看過新的差異再處理。');
      // Noted once the tags are written, even if closing the report then fails.
      await resolveReport(report, to, reply, applyTags, () => id !== undefined && retagged.add(id));
    }, reload);
  };
  return (
    <fieldset disabled={write.busy} className="min-w-0" aria-label="讀者回報">
      <FilterButtons
        label="處理狀態"
        options={(Object.keys(STATUS) as Status[]).map((s) => [s, s === 'open' && data ? `${STATUS[s]} ${data.open}` : STATUS[s]] as const)}
        value={status}
        onChange={setStatus}
      />
      {data && error && <AdminLoad what="最新的回報" error={error} retry={reload} />}
      {!data ? (
        <AdminLoad what={`${STATUS[status]}的回報`} error={error} retry={reload} />
      ) : !data.reports.length ? (
        <div className="mt-4">
          <EmptyState title={`沒有${STATUS[status]}的回報`}>
            <p>讀者在文章頁按「回報錯誤」送出後會出現在「待處理」。</p>
          </EmptyState>
        </div>
      ) : (
        <>
          {status === 'open' && (
            <BatchBar batch={batch}>
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                maxLength={255}
                aria-label="給這些讀者的共同說明"
                placeholder="給讀者的說明（選填）"
                className="min-h-11 w-56 max-w-full rounded-lg border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-950"
              />
              <button type="button" className={button} onClick={() => resolveAll('accepted', true)}>
                採納並套用建議標籤
              </button>
              <button type="button" className={button} onClick={() => resolveAll('accepted')}>
                採納
              </button>
              <button type="button" className={button} onClick={() => resolveAll('rejected')}>
                不採納
              </button>
            </BatchBar>
          )}
          <NewsList className="mt-1 text-sm">
            {data.reports.map((r) => (
              <ReportRow key={r.id} report={r} batch={batch} onDone={reload} />
            ))}
          </NewsList>
        </>
      )}
    </fieldset>
  );
}

async function resolveReport(r: Report, status: Status, resolution: string, applyTags: boolean, onTagged?: () => void) {
  if (applyTags && r.article && r.tags) {
    await adminFetch(`/auth/admin/articles/${r.article.id}/tags`, { method: 'PUT', body: { tags: r.tags } });
    onTagged?.();
  }
  await adminFetch(`/auth/admin/reports/${r.id}`, { method: 'PUT', body: { status, resolution } });
}

function ReportRow({ report: r, batch, onDone }: { report: Report; batch: Batch; onDone: () => Promise<void> }) {
  const [reply, setReply] = useState(r.resolution ?? '');
  const [error, setError] = useState('');
  const resolve = async (status: Status, applyTags = false) => {
    if (!batch.write.begin()) return;
    setError('');
    try {
      await resolveReport(r, status, reply, applyTags);
      await onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      batch.write.end();
    }
  };
  const current = new Set(r.currentTags);
  const suggested = new Set(r.tags ?? []);
  return (
    <li className="flex items-start gap-3 py-3 [overflow-wrap:anywhere]">
      {r.status === 'open' && <BatchCheck batch={batch} id={r.id} name={`回報 #${r.id}`} />}
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          #{r.id} · {KIND[r.kind]} · {r.reporter.name ?? r.reporter.email ?? '已刪除帳號'} · {when(r.createdAt)}
        </p>
        {r.article ? (
          <div>
            <Link href={`/article/${r.article.id}/`} className="block font-medium hover:underline">
              【{r.article.mediaTitle}】<Phrases text={r.article.title} words={r.currentTags} />
            </Link>
            <SourceLink url={r.article.url} showUrl />
          </div>
        ) : (
          <p className="text-zinc-600 dark:text-zinc-400">文章已不在本站。</p>
        )}
        {r.tags && (
          <p className="flex flex-wrap gap-1 text-xs">
            {[...new Set([...r.currentTags, ...r.tags])].map((t) => (
              <span
                key={t}
                className={`rounded px-1.5 py-px ${!current.has(t) ? 'bg-brand-100 text-brand-900 dark:bg-brand-950 dark:text-brand-200' : !suggested.has(t) ? 'bg-red-100 text-red-900 line-through dark:bg-red-950 dark:text-red-200' : 'bg-zinc-100 dark:bg-zinc-800'}`}
                title={!current.has(t) ? '建議新增' : !suggested.has(t) ? '建議移除' : '不變'}
              >
                {!current.has(t) && '＋'}
                {t}
              </span>
            ))}
          </p>
        )}
        {r.message && <p className="whitespace-pre-wrap">{r.message}</p>}
        {r.status === 'open' ? (
          <details>
            <summary className="w-fit cursor-pointer py-1 text-sm font-medium text-brand-700 dark:text-brand-400">處理回報</summary>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                maxLength={255}
                placeholder="給讀者的說明（選填）"
                className="min-w-48 flex-1 rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-xs dark:border-zinc-700"
              />
              {r.tags && r.article && (
                <button type="button" className={button} onClick={() => resolve('accepted', true)}>
                  套用建議標籤並採納
                </button>
              )}
              <button type="button" className={button} onClick={() => resolve('accepted')}>
                採納
              </button>
              <button type="button" className={button} onClick={() => resolve('rejected')}>
                不採納
              </button>
              {r.article && (
                <Link
                  href={`/admin/media/?url=${encodeURIComponent(`${location.origin}/article/${r.article.id}/`)}&report=${r.id}`}
                  className={`${button} inline-flex items-center`}
                >
                  打開編輯（標籤、署名、重抓）
                </Link>
              )}
            </div>
          </details>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            {STATUS[r.status]}
            {r.resolution && `：${r.resolution}`}
            <button type="button" className={button} onClick={() => resolve('open')}>
              改回待處理
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-xs text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    </li>
  );
}
