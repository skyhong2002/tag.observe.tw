'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type BatchFailure, type BatchRow, eachInTurn } from '@/lib/batch.mts';
import { notify } from '@/lib/notice';
import { count } from '@/lib/numbers';

// Reviewing many rows at once with the endpoints a single row already uses: one
// request after another, with how far it got and which rows were refused and why.

type Id = BatchRow['id'];

/** A queue has one writer, whether the action is for a single row or the whole selection. */
export function useQueueWrite() {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  return {
    busy,
    begin() {
      if (locked.current) return false;
      locked.current = true;
      setBusy(true);
      return true;
    },
    end() {
      locked.current = false;
      setBusy(false);
    },
  };
}

export function useBatch<T extends BatchRow>(rows: readonly T[], key: string, write: ReturnType<typeof useQueueWrite>) {
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(new Set());
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failures, setFailures] = useState<BatchFailure[]>([]);
  const list = useRef(key);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  // Another tab or page is another list.
  useEffect(() => {
    list.current = key;
    setChosen(new Set());
    setFailures([]);
  }, [key]);
  const selected = rows.filter((row) => chosen.has(row.id));
  return {
    write,
    rows,
    selected,
    progress,
    failures,
    has: (id: Id) => chosen.has(id),
    toggle: (id: Id) =>
      setChosen((now) => {
        const next = new Set(now);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    toggleAll: () => setChosen(selected.length === rows.length ? new Set() : new Set(rows.map((row) => row.id))),
    /** `act` on each chosen row in turn, then `after` once. Refused rows stay chosen, so they can be tried again. */
    run: async (act: (row: T) => Promise<unknown>, after: () => unknown) => {
      if (!selected.length || !write.begin()) return;
      try {
        const from = list.current;
        setFailures([]);
        const failed = await eachInTurn(
          selected,
          act,
          (done) => setProgress({ done, total: selected.length }),
          () => live.current,
        );
        if (!live.current) return;
        setProgress(null);
        if (from === list.current) {
          setFailures(failed);
          setChosen(new Set(failed.map((f) => f.id)));
        } else if (failed.length)
          // The rows are in the list the admin has left; do not mark anything in this one.
          notify({ key: 'batch', tone: 'error', text: `剛才那一批有 ${count(failed.length)} 筆沒有完成，還留在原本的清單。` });
        await after();
      } finally {
        write.end();
      }
    },
  };
}

export type Batch = Pick<
  ReturnType<typeof useBatch>,
  'write' | 'rows' | 'selected' | 'progress' | 'failures' | 'has' | 'toggle' | 'toggleAll'
>;

/** Above the list: choose all, what to do with the chosen, how far it is, and what was refused. */
export function BatchBar({ batch, children }: { batch: Batch; children: ReactNode }) {
  const { rows, selected, progress, failures } = batch;
  if (!rows.length && !failures.length) return null;
  return (
    <div className="mt-3 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap">
          <input
            type="checkbox"
            className="size-4"
            checked={rows.length > 0 && selected.length === rows.length}
            disabled={!!progress}
            onChange={batch.toggleAll}
          />
          全選這一頁
        </label>
        <span role="status" className="whitespace-nowrap tabular-nums text-zinc-600 dark:text-zinc-400">
          {progress ? `處理中 ${count(progress.done + 1)}／${count(progress.total)}` : `已選 ${count(selected.length)} 筆`}
        </span>
        <fieldset disabled={!!progress || !selected.length} className="flex min-w-0 flex-wrap items-center gap-2">
          <legend className="sr-only">對選取的項目</legend>
          {children}
        </fieldset>
      </div>
      {failures.length > 0 && (
        <div role="alert" className="text-red-700 dark:text-red-400">
          <p>{count(failures.length)} 筆沒有完成，仍然勾選著，可以再試一次：</p>
          <ul className="list-disc pl-5">
            {failures.map((f) => (
              <li key={f.id}>
                {f.name}：{f.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function BatchCheck({ batch, id, name }: { batch: Batch; id: Id; name: string }) {
  return (
    <label className="-my-2 -ml-2 grid size-11 shrink-0 cursor-pointer place-items-center">
      <input type="checkbox" className="size-4" checked={batch.has(id)} disabled={!!batch.progress} onChange={() => batch.toggle(id)} />
      <span className="sr-only">選取{name}</span>
    </label>
  );
}
