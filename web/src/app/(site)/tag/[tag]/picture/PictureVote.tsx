'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ErrorState from '@/components/ErrorState';
import { requestError } from '@/lib/request';
import { loginHref, onUnauthorized, reloadSession, useSession } from '@/lib/session';
import CurrentPicture from './CurrentPicture';

// Vote for a tag's picture or upload one (docs/tag-pictures.md). The most
// voted candidate is the tag's picture unless an admin locked one; admins
// lock or unlock here too. Explanations live in the footer's method notes.

type Candidate = {
  rank: number;
  kind: 'sketch' | 'place' | 'flag' | 'logo' | 'emoji';
  value: string | null;
  note: string | null;
  pageUrl: string | null;
  image: string | null;
  large: string | null;
  votes: number;
  uploaded: boolean;
  mine: boolean;
};
type State = {
  tag: string;
  kind: 'avatar' | 'visual';
  locked: boolean;
  hidden: boolean;
  shownRank: number | null;
  myVote: number | null;
  admin: boolean;
  /** An admin's 「這不是人物」 correction that can be undone. */
  restorable?: boolean;
  uploadsLeft: number;
  candidates: Candidate[];
};

// Keep the complete JSON request within app/src/pictures/routes.ts UPLOAD_LIMIT.
const UPLOAD_BODY_LIMIT = 15 * 1024 * 1024;
const UPLOAD_ENVELOPE_BYTES = JSON.stringify({ image: '', agree: true }).length;

const note = 'mt-3 text-sm text-zinc-600 dark:text-zinc-400';
const button = 'min-h-11 rounded-full border border-zinc-300 px-3 text-sm hover:border-brand-600 dark:border-zinc-700';

async function call<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const expireSession = onUnauthorized();
  const response = await fetch(path, {
    method: init.method ?? 'GET',
    cache: 'no-store',
    credentials: 'same-origin',
    signal: init.signal,
    ...(init.body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body) }),
  }).catch((error: unknown) => {
    // An abort is this page's own doing; anything else never reached the server.
    if (init.signal?.aborted) throw error;
    throw requestError(null);
  });
  const body = await response.json().catch((error: unknown) => {
    if (init.signal?.aborted || (error instanceof Error && error.name === 'AbortError') || response.ok) throw error;
    return {};
  });
  init.signal?.throwIfAborted();
  if (response.status === 401) expireSession();
  if (!response.ok) throw requestError(response.status, body.error);
  return body as T;
}

export default function PictureVote({ tag }: { tag: string }) {
  const session = useSession();
  if (!session)
    return (
      <p role="status" className={note}>
        載入中…
      </p>
    );
  if (session.unknown)
    return (
      <div className="mt-4">
        <ErrorState
          inline
          title="暫時無法確認登入狀態"
          detail="伺服器沒有回應，所以候選圖還不能顯示。"
          back={{ href: `/tag/${encodeURIComponent(tag)}/`, label: '回標籤頁' }}
          retry={reloadSession}
        />
        <CurrentPicture tag={tag} />
      </div>
    );
  if (!session.enabled) return <p className={note}>登入功能尚未開放。</p>;
  if (!session.user)
    return (
      <>
        <CurrentPicture tag={tag} />
        <p className={note}>
          {session.expired && '登入已過期。'}
          <a
            href={loginHref(`/tag/${encodeURIComponent(tag)}/picture/`)}
            className="inline-flex items-center text-brand-700 underline pointer-coarse:min-h-11 dark:text-brand-400"
          >
            {session.expired ? '重新登入' : '登入'}
          </a>
          後可以看所有候選圖與票數、投票選這個標籤的圖，或上傳一張成為候選（由大家投票決定顯示哪一張）。
        </p>
      </>
    );
  return <Board key={tag} tag={tag} />;
}

function Board({ tag }: { tag: string }) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(0);
  const active = useRef(true);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const path = `/auth/pictures/${encodeURIComponent(tag)}`;
  const load = useCallback(() => {
    const id = ++latest.current;
    return call<State>(path)
      .then((s) => {
        if (!active.current || id !== latest.current) return;
        setState(s);
        setError('');
      })
      .catch((e: Error) => {
        if (active.current && id === latest.current) setError(e.message);
      });
  }, [path]);
  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
      latest.current++;
    };
  }, [load]);
  const act = async (run: () => Promise<unknown>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await run();
      if (active.current) load();
    } catch (e) {
      if (active.current) setError((e as Error).message);
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  };
  if (!state && error)
    return (
      <div className="mt-4">
        <ErrorState inline title="候選圖暫時無法載入" detail={error} retry={load} />
      </div>
    );
  if (!state)
    return (
      <p role="status" className={note}>
        載入中…
      </p>
    );
  const vote = (rank: number | null) => act(() => call(`${path}/vote`, { method: 'PUT', body: { rank } }));
  const lock = (rank: number | null) => act(() => call(`${path}/lock`, { method: 'PUT', body: { rank } }));
  return (
    <div aria-busy={busy} className="lg:grid lg:grid-cols-[fit-content(46rem)_24rem] lg:items-start lg:gap-8">
      <div>
        <p className={note}>
          {state.hidden
            ? '管理員目前隱藏了這個標籤的圖；票數照算。'
            : state.locked
              ? '管理員選定了目前的圖；票數照算，解除選定後由票數決定。'
              : '票數最多的那張就是這個標籤的圖。每人一票，可以改投。'}
        </p>
        {state.admin && state.kind === 'avatar' && (
          <div className={note}>
            <p>如果這個標籤指的是品牌、組織或其他事物，可以更正種類後上傳 logo。</p>
            <button
              type="button"
              disabled={busy}
              className={`${button} mt-2`}
              onClick={() => act(() => call(`${path}/kind`, { method: 'PUT', body: { kind: 'visual' } }))}
            >
              這不是人物，改用一般圖片
            </button>
          </div>
        )}
        {state.admin && state.kind === 'visual' && state.restorable && (
          <div className={note}>
            <p>這個標籤曾被更正為非人物。如果更正錯了，可以改回原本比對的人物，恢復原來的頭像。</p>
            <button
              type="button"
              disabled={busy}
              className={`${button} mt-2`}
              onClick={() => act(() => call(`${path}/kind`, { method: 'PUT', body: { kind: 'avatar' } }))}
            >
              這是人物，改回人物頭像
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        {state.candidates.length ? (
          <div className="mt-4 flex flex-wrap items-start gap-3">
            {state.candidates.map((c) => (
              <Card key={c.rank} c={c} state={state} busy={busy} onVote={vote} onLock={lock} />
            ))}
          </div>
        ) : (
          <p className={note}>還沒有任何圖，可以上傳第一張。</p>
        )}
        {state.admin && state.locked && (
          <button type="button" disabled={busy} className={`${button} mt-4`} onClick={() => lock(null)}>
            解除選定，改由票數決定
          </button>
        )}
      </div>
      <Upload key={state.kind} tag={tag} kind={state.kind} left={state.uploadsLeft} onDone={load} />
    </div>
  );
}

function Card({
  c,
  state,
  busy,
  onVote,
  onLock,
}: {
  c: Candidate;
  state: State;
  busy: boolean;
  onVote: (rank: number | null) => void;
  onLock: (rank: number | null) => void;
}) {
  const shown = state.shownRank === c.rank && !state.hidden;
  const mine = state.myVote === c.rank;
  return (
    <div className={`w-36 rounded-lg border-2 p-1.5 text-xs ${shown ? 'border-brand-600' : 'border-zinc-200 dark:border-zinc-800'}`}>
      <span className="flex h-[120px] items-center justify-center overflow-hidden">
        {c.kind === 'emoji' ? (
          <span className="text-6xl leading-none">{c.value}</span>
        ) : c.image ? (
          <img src={c.large ?? c.image} alt="" className="max-h-[120px] max-w-full object-contain" />
        ) : null}
      </span>
      <span className="mt-1 block tabular-nums">
        {c.votes} 票{shown && ' · 使用中'}
      </span>
      <span className="block truncate text-zinc-600 dark:text-zinc-400" title={c.note ?? undefined}>
        {c.uploaded ? (c.mine ? '你上傳的' : '讀者上傳') : (c.note ?? '自動找到')}
      </span>
      {c.mine && !mine ? (
        // Other readers decide whether an upload is shown; its uploader cannot vote for it.
        <p className="mt-1.5 rounded-full border border-dashed border-zinc-300 px-2 py-1 text-center text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
          由其他讀者投票
        </p>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => onVote(mine ? null : c.rank)}
          aria-pressed={mine}
          className={`mt-1.5 w-full rounded-full px-2 py-1 pointer-coarse:min-h-11 ${mine ? 'bg-brand-700 text-white' : 'border border-zinc-300 hover:border-brand-600 dark:border-zinc-700'}`}
        >
          {mine ? '已投（再按取消）' : '投這張'}
        </button>
      )}
      {state.admin && !(state.locked && shown) && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onLock(c.rank)}
          className="mt-1 w-full rounded-full px-2 py-1 text-zinc-600 dark:text-zinc-400 underline"
        >
          管理員選定
        </button>
      )}
    </div>
  );
}

function Upload({ tag, kind, left, onDone }: { tag: string; kind: State['kind']; left: number; onDone: () => void }) {
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const active = useRef(true);
  const pending = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      controller.current?.abort();
    };
  }, []);
  const path = `/auth/pictures/${encodeURIComponent(tag)}`;
  const upload = async (file: File) => {
    if (pending.current || !agree || left <= 0) return;
    if (4 * Math.ceil(file.size / 3) + UPLOAD_ENVELOPE_BYTES > UPLOAD_BODY_LIMIT) {
      setMessage('圖片檔案過大，請縮小後再上傳（編碼後請求上限 15 MiB）。');
      return;
    }
    pending.current = true;
    const request = new AbortController();
    controller.current = request;
    const deadline = Date.now() + 300_000;
    const timer = setTimeout(() => request.abort(), 300_000);
    setMessage('');
    setBusy('上傳中…');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      if (!active.current) return;
      const sent = await call<{ jobId?: string; status?: 'pending' | 'approved' | 'rejected' | 'revoked' }>(`${path}/upload`, {
        method: 'POST',
        body: { image: btoa(binary), agree: true },
        signal: request.signal,
      });
      if (!active.current) return;
      if (sent.jobId) {
        setBusy('轉素描中…（通常一兩分鐘內）');
        for (;;) {
          if (Date.now() >= deadline) request.abort();
          await new Promise<void>((resolve, reject) => {
            const aborted = () => {
              clearTimeout(wait);
              reject(Error('圖片處理等待已取消'));
            };
            const wait = setTimeout(() => {
              request.signal.removeEventListener('abort', aborted);
              resolve();
            }, 3000);
            if (request.signal.aborted) aborted();
            else request.signal.addEventListener('abort', aborted, { once: true });
          });
          if (!active.current) return;
          const job = await call<{
            state: string;
            error: string | null;
            result?: { status?: 'pending' | 'approved' | 'rejected' | 'revoked' };
          }>(`/auth/pictures/jobs/${encodeURIComponent(sent.jobId)}`, { signal: request.signal });
          if (!active.current) return;
          if (job.state === 'completed' || job.state === 'failed') {
            if (job.error) throw Error(`沒有用上：${job.error}`);
            if (!active.current) return;
            if (job.state === 'failed') throw Error('圖片處理未完成，請稍後再試。');
            sent.status = job.result?.status;
            break;
          }
        }
      }
      if (!active.current) return;
      setMessage(
        sent.status === 'revoked'
          ? '這張圖片先前已被管理員撤下，這次沒有新增。'
          : sent.status === 'rejected'
            ? '這張圖片先前未被採納，這次沒有新增。'
            : '已加入候選。顯示哪一張由其他讀者投票決定（你不能投自己上傳的圖）；不適合的圖管理員會撤下。',
      );
      onDone();
    } catch (e) {
      if (active.current) setMessage(request.signal.aborted ? '圖片處理等待已逾時，請稍後回來查看，勿重複上傳。' : (e as Error).message);
    } finally {
      clearTimeout(timer);
      if (controller.current === request) controller.current = null;
      pending.current = false;
      if (active.current) setBusy('');
    }
  };
  return (
    <section aria-busy={!!busy} className="mt-6 border-t border-zinc-300 pt-4 text-sm dark:border-zinc-700">
      <h2 className="font-semibold">上傳一張</h2>
      <p className={note}>
        {kind === 'avatar' ? '人物的照片會轉成素描；請用只有這個人、臉清楚的照片。' : '圖會去背、裁邊並轉成網站的單色。'}
        上傳後立即成為候選，由大家投票決定顯示哪一張；管理員可撤下不適合的圖。今天還能上傳 {left} 張。
      </p>
      <label className="mt-3 flex items-start gap-2">
        <input type="checkbox" disabled={!!busy} checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
        <span>我有權使用這張圖（自己拍的、官方提供的，或允許改作的開放授權）。</span>
      </label>
      <label
        className={`${button} mt-3 inline-flex items-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-600 ${agree && !busy && left > 0 ? 'cursor-pointer' : 'pointer-events-none opacity-50'}`}
      >
        <span aria-live="polite">{busy || '選擇圖片'}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/svg+xml"
          className="sr-only"
          disabled={!agree || !!busy || left <= 0}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) upload(file);
            e.target.value = '';
          }}
        />
      </label>
      {!agree && left > 0 && <p className={note}>請先勾選使用權聲明，才能選擇圖片。</p>}
      {message && (
        <p role="status" className="mt-2 text-zinc-600 dark:text-zinc-400">
          {message}
        </p>
      )}
    </section>
  );
}
