'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import ErrorState from '@/components/ErrorState';
import { filterChipClass } from '@/components/FilterChips';
import NewsList from '@/components/NewsList';
import { secondaryAction } from '@/lib/action-styles';
import { taipeiTime } from '@/lib/taipei-time';
import AdminGate, { adminFetch } from '../AdminGate';
import { type Batch, BatchBar, BatchCheck, useBatch, useQueueWrite } from '../batch';

type Status = 'pending' | 'approved' | 'revoked' | 'rejected';
type Kind = 'relation' | 'picture';
type Submission = {
  id: number | string;
  kind: 'relation' | 'picture';
  tag: string;
  type?: 'is-a' | 'related' | 'alias';
  target?: string;
  reason?: string | null;
  createdAt: string;
  createdBy: string | null;
  status: Status;
  imageUrl?: string | null;
  rightsConfirmed?: boolean;
  reviewReason?: string | null;
};
type Result = { items: Submission[]; next: number | string | null };
const STATUS: Record<Status, string> = { pending: '待審核', approved: '已公開', revoked: '已撤下', rejected: '未採納' };
// Relations are decided by readers' votes; pictures are public candidates on arrival (2026-10-15).
const RELATION_STATUS: Record<Status, string> = { pending: '投票中', approved: '已成立', revoked: '已撤下', rejected: '鎖定不成立' };
const TABS: Record<Kind, Status[]> = {
  relation: ['pending', 'approved', 'rejected', 'revoked'],
  picture: ['approved', 'revoked', 'rejected'],
};
const TYPES = { 'is-a': '上位分類', related: '相關詞', alias: '同義或別名' };
const button = secondaryAction;

export default function TagSubmissions({ kind, next }: { kind: Kind; next: string }) {
  return (
    <AdminGate next={next}>
      <Queue kind={kind} />
    </AdminGate>
  );
}

function Queue({ kind }: { kind: Kind }) {
  const [status, setStatus] = useState<Status>(kind === 'relation' ? 'pending' : 'approved');
  const labels = kind === 'relation' ? RELATION_STATUS : STATUS;
  const [before, setBefore] = useState<Result['next']>(null);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Result | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    // A completed review or explicit retry refreshes the current page.
    void revision;
    let current = true;
    setData(null);
    setError('');
    const query = new URLSearchParams({ status, kind, ...(before === null ? {} : { before: String(before) }) });
    adminFetch<Result>(`/auth/admin/tag-submissions?${query}`).then(
      (result) => {
        if (current) setData(result);
      },
      (err: Error) => {
        if (current) setError(err.message);
      },
    );
    return () => {
      current = false;
    };
  }, [status, kind, before, revision]);
  const [reason, setReason] = useState('');
  const write = useQueueWrite();
  const batch = useBatch(
    (data?.items ?? []).map((item) => ({
      id: item.id,
      name: item.type ? `#${item.tag} → ${TYPES[item.type]}：${item.target}` : `#${item.tag} 的圖片`,
    })),
    `${kind}:${status}:${before}`,
    write,
  );
  const reviewAll = (to: 'approved' | 'rejected' | 'revoked') =>
    batch.run(
      ({ id }) =>
        adminFetch(`/auth/admin/tag-submissions/${encodeURIComponent(String(id))}`, {
          method: 'PUT',
          body: { status: to, reason: reason.trim() },
        }),
      () => setRevision((v) => v + 1),
    );
  return (
    <fieldset disabled={write.busy} className="mt-6 min-w-0" aria-labelledby="tag-submissions-title">
      <h2 id="tag-submissions-title" className="text-lg font-semibold">
        {kind === 'picture' ? '讀者上傳的配圖' : '讀者提出的關係'}
      </h2>
      <p className="mt-2 max-w-4xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        {kind === 'picture'
          ? '讀者上傳的圖不需審核，送出後立即成為投票候選；顯示哪一張由其他讀者投票決定（上傳者不能投自己的圖）。不適合或授權有疑慮的圖，填寫理由後撤下，標籤會回到原本的配圖。'
          : '讀者提出的關係（含系統建議與常一起出現的詞）由投票決定：至少 1 位其他讀者同意、且同意比不同意多就成立。管理員可以鎖定成立或不成立，或撤下已成立的關係（它新增的分類成員會一併還原）。'}
      </p>
      <fieldset className="mt-3 flex flex-wrap gap-2">
        <legend className="sr-only">投稿狀態</legend>
        {TABS[kind].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === status}
            onClick={() => {
              setStatus(value);
              setBefore(null);
            }}
            className={filterChipClass(value === status)}
          >
            {labels[value]}
          </button>
        ))}
      </fieldset>
      {error ? (
        <div className="mt-4 max-w-2xl">
          <ErrorState inline title="投稿暫時無法載入" detail={error} retry={() => setRevision((v) => v + 1)} />
        </div>
      ) : !data ? (
        <p role="status" className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
          載入中…
        </p>
      ) : data.items.length ? (
        <>
          {(status === 'pending' || status === 'approved') && (
            <BatchBar batch={batch}>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={1000}
                aria-label="選取項目的共同理由"
                placeholder="共同理由（必填）"
                className="min-h-11 w-56 max-w-full rounded-lg border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-950"
              />
              {(status === 'pending'
                ? ([
                    ['approved', '鎖定成立'],
                    ['rejected', '鎖定不成立'],
                  ] as const)
                : ([['revoked', '撤下選取的']] as const)
              ).map(([to, label]) => (
                <button key={to} type="button" className={button} disabled={!reason.trim()} onClick={() => reviewAll(to)}>
                  {label}
                </button>
              ))}
            </BatchBar>
          )}
          <NewsList className="mt-1 text-sm">
            {data.items.map((item) => (
              <Row
                key={item.id}
                item={item}
                batch={item.status === 'pending' || item.status === 'approved' ? batch : null}
                onDone={() => setRevision((v) => v + 1)}
              />
            ))}
          </NewsList>
        </>
      ) : (
        <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">沒有{labels[status]}的投稿。</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {data?.next != null && (
          <button type="button" className={button} onClick={() => setBefore(data.next)}>
            更早的投稿
          </button>
        )}
        {before !== null && (
          <button type="button" className={button} onClick={() => setBefore(null)}>
            回到最新
          </button>
        )}
      </div>
    </fieldset>
  );
}

function Row({ item, batch, onDone }: { item: Submission; batch: Batch | null; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const review = async (status: 'approved' | 'rejected' | 'revoked') => {
    if (!reason.trim() || (status === 'approved' && item.kind === 'picture' && !item.rightsConfirmed)) return;
    if (!batch?.write.begin()) return;
    setBusy(true);
    setError('');
    try {
      await adminFetch(`/auth/admin/tag-submissions/${encodeURIComponent(String(item.id))}`, {
        method: 'PUT',
        body: { status, reason: reason.trim() },
      });
      if (live.current) onDone();
    } catch (err) {
      if (live.current) setError((err as Error).message);
    } finally {
      batch.write.end();
      if (live.current) setBusy(false);
    }
  };
  return (
    <li aria-busy={busy} className="flex items-start gap-3 py-3 text-sm [overflow-wrap:anywhere] max-sm:flex-wrap sm:gap-4">
      {batch && <BatchCheck batch={batch} id={item.id} name={`#${item.tag}`} />}
      {item.imageUrl && (
        <img
          src={item.imageUrl}
          alt={`讀者為 ${item.tag} 上傳的圖片`}
          width={160}
          height={160}
          loading="lazy"
          className="max-h-40 max-w-full rounded object-contain shrink-0"
        />
      )}
      <div className="min-w-0 flex-1 space-y-1.5 max-sm:basis-60">
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          #{item.id} · {item.kind === 'picture' ? '圖片投稿' : '關係投稿'} · {item.createdBy ?? '帳號已移除'} ·{' '}
          <time dateTime={item.createdAt}>{taipeiTime(item.createdAt, true)}</time>
        </p>
        <p className="font-medium">
          <Link className="text-brand-700 underline dark:text-brand-400" href={`/tag/${encodeURIComponent(item.tag)}/`}>
            #{item.tag}
          </Link>
          {item.type && ` → ${TYPES[item.type]}：${item.target}`}
        </p>
        {item.kind === 'picture' && (
          <p className="text-zinc-600 dark:text-zinc-400">
            {item.rightsConfirmed ? '上傳者已確認具有使用與改作權利。' : '缺少上傳者的授權確認，請勿核准。'}
          </p>
        )}
        {item.reason && <p className="whitespace-pre-wrap">{item.reason}</p>}
        {item.status === 'pending' ? (
          <details className="space-y-2">
            <summary className="w-fit cursor-pointer py-1 font-medium text-brand-700 dark:text-brand-400">審核投稿</summary>
            <label className="block">
              {item.kind === 'relation' ? '鎖定理由' : '審核理由'}
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={1000}
                rows={2}
                disabled={busy}
                className="mt-1 w-full rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
                placeholder="記錄查證依據或未採納原因"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={button}
                disabled={busy || !reason.trim() || (item.kind === 'picture' && !item.rightsConfirmed)}
                onClick={() => review('approved')}
              >
                {busy ? '處理中…' : item.kind === 'relation' ? '鎖定成立' : '通過並公開'}
              </button>
              <button type="button" className={button} disabled={busy || !reason.trim()} onClick={() => review('rejected')}>
                {item.kind === 'relation' ? '鎖定不成立' : '不採納'}
              </button>
            </div>
          </details>
        ) : item.status === 'approved' ? (
          <div className="space-y-2">
            <p className="text-zinc-600 dark:text-zinc-400">
              已公開
              {item.reviewReason && `：${item.reviewReason}`}
            </p>
            <details className="space-y-2">
              <summary className="w-fit cursor-pointer py-1 font-medium text-brand-700 dark:text-brand-400">撤下投稿</summary>
              <label className="block">
                撤下理由
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={1000}
                  rows={2}
                  disabled={busy}
                  className="mt-1 w-full rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
                  placeholder="為什麼撤下（例如授權不明、關係不正確）"
                />
              </label>
              <button type="button" className={button} disabled={busy || !reason.trim()} onClick={() => review('revoked')}>
                {busy ? '處理中…' : '撤下'}
              </button>
            </details>
          </div>
        ) : (
          <p className="text-zinc-600 dark:text-zinc-400">
            {STATUS[item.status]}
            {item.reviewReason && `：${item.reviewReason}`}
          </p>
        )}
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    </li>
  );
}
