'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { notify } from './notice';
import { plainSpaces } from './plain-spaces';
import { asRequestError, RequestError, requestError } from './request';
import { authFetch, loadSession, onSession } from './session';

// A signed-in reader's own data, from the gateway's /auth/me/* routes
// (app/src/reader/routes.ts, docs/login.md#讀者功能). Pages stay static: these
// are fetched in the browser, once per page load, and shared by every button
// on the page through a small store.

export type FollowKind = 'tag' | 'media' | 'journalist' | 'event';
export type Follow = { kind: FollowKind; target: string /** An outlet's name. */; label?: string };
export type SaveKind = 'article' | 'event';
export type Save = {
  kind: SaveKind;
  id: number;
  note: string | null;
  savedAt: string;
  article?: { id: number; media: string; mediaTitle: string; title: string; url: string; publishedAt: string } | null;
  event?: { id: number; tags: string[]; lastTime: string } | null;
};
export type Prefs = {
  theme?: 'light' | 'dark' | null;
  analyticsOptOut?: boolean;
  hiddenMedia?: string[];
  history?: boolean;
  /** Legacy board preferences retained for existing accounts. */
  liveboard?: Record<string, unknown> | null;
};

export const FOLLOW_NOUN: Record<FollowKind, string> = { tag: '標籤', media: '媒體', journalist: '記者', event: '事件' };

/** JSON call to /auth/me/*; throws RequestError with a message to print. */
export const readerFetch = authFetch;

export type Loaded<T> = {
  /** undefined until the first read succeeds. */
  value?: T;
  /** The last read failed; `value` may still hold what an earlier one got. */
  error?: RequestError;
};
export type Loading<T> = Loaded<T> & {
  /** Reads it (again); rejects when that fails. */
  get: () => Promise<T>;
  /** The same for a retry button: the outcome shows in `error`. */
  reload: () => Promise<void>;
};
const NOTHING: Loaded<never> = {};

/** A value loaded once per page and pushed to every subscriber when it changes. */
function store<T>(load: () => Promise<T>) {
  let state: Loaded<T> = NOTHING;
  let pending: Promise<T> | null = null;
  let revision = 0;
  const listeners = new Set<() => void>();
  const publish = (next: Loaded<T>) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const set = (value: T) => {
    revision++;
    publish({ value });
  };
  const get = (): Promise<T> => {
    if (state.value !== undefined && !state.error) return Promise.resolve(state.value);
    if (pending) return pending;
    const startedAt = revision;
    const mine: Promise<T> = load().then(
      (v) => {
        if (pending === mine) pending = null;
        // A mutation completed while the first GET was in flight. Its newer
        // value must win both the subscriber state and this GET's result.
        if (revision === startedAt) set(v);
        return state.value === undefined ? v : state.value;
      },
      (error) => {
        if (pending === mine) pending = null;
        if (revision === startedAt) publish({ value: state.value, error: asRequestError(error) });
        throw error;
      },
    );
    pending = mine;
    return mine;
  };
  const reload = () => get().then(noop, noop);
  /** Signed in again, or as someone else: what was read before says nothing now. */
  const reset = () => {
    revision++;
    pending = null;
    publish(NOTHING);
    if (listeners.size) void reload();
  };
  function useLoad(): Loading<T> {
    const now = useSyncExternalStore(
      subscribe,
      () => state,
      () => NOTHING as Loaded<T>,
    );
    useEffect(() => {
      void reload();
    }, []);
    return { ...now, get, reload };
  }
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return { get, set, reload, reset, useLoad, useValue: () => useLoad().value };
}
const noop = () => {};

/** false when nobody is signed in (or sign-in is off); throws when that cannot be told. */
async function signedIn() {
  const session = await loadSession();
  if (session.unknown) throw new RequestError('暫時無法確認你是否已登入，請稍後再試。', null);
  // An expired session is not "nobody": whoever asked was signed in a moment ago.
  if (session.expired) throw requestError(401);
  return Boolean(session.user);
}

export const follows = store<Follow[] | null>(async () =>
  (await signedIn()) ? (await readerFetch<{ follows: Follow[] }>('/auth/me/follows')).follows : null,
);
export async function setFollow(follow: Follow, on: boolean) {
  const body = await readerFetch<{ follows: Follow[] }>('/auth/me/follows', { method: 'PUT', body: { ...follow, follow: on } });
  follows.set(body.follows);
}

export const saves = store<Save[] | null>(async () =>
  (await signedIn()) ? (await readerFetch<{ saves: Save[] }>('/auth/me/saves')).saves : null,
);
export async function setSave(kind: SaveKind, id: number, saved: boolean, note?: string | null) {
  const body = await readerFetch<{ saves: Save[] }>('/auth/me/saves', { method: 'PUT', body: { kind, id, saved, note } });
  saves.set(body.saves);
}

/**
 * Takes a save off the list and offers it back, note included: the server
 * deletes the note with the save, so this page is the last place that has it.
 */
export async function removeSave({ kind, id }: { kind: SaveKind; id: number }) {
  const saved = (await saves.get())?.find((s) => s.kind === kind && s.id === id);
  const note = saved?.note;
  // Several can be taken off in a row; each offer names its own.
  const name = [...(saved?.article?.title ?? saved?.event?.tags.join('、') ?? '')];
  const title = name.length > 24 ? `${name.slice(0, 23).join('')}…` : name.join('');
  await setSave(kind, id, false);
  notify({
    key: `unsaved:${kind}:${id}`,
    tone: 'info',
    text: `已取消收藏${title && `「${title}」`}${note ? '，連同你寫的註記' : ''}。`,
    action: { label: '復原', run: () => setSave(kind, id, true, note) },
  });
}

export const prefs = store<Prefs | null>(async () =>
  (await signedIn()) ? (await readerFetch<{ prefs: Prefs }>('/auth/me/prefs')).prefs : null,
);
/** Saves a change for a signed-in reader; does nothing for everyone else. */
export async function savePrefs(change: Prefs) {
  if (!(await signedIn())) return null;
  const body = await readerFetch<{ prefs: Prefs }>('/auth/me/prefs', { method: 'PUT', body: change });
  prefs.set(body.prefs);
  return body.prefs;
}

// The first answer only says whose data the stores are about to read; a later
// one that brings a reader back (or another reader) makes what they hold stale.
let last: number | null | undefined;
onSession((session) => {
  const user = session.user?.id ?? null;
  if (last !== undefined && user !== null && user !== last) for (const each of [follows, saves, prefs]) each.reset();
  last = user;
});

/** Adds or drops one outlet from the hidden list. Reads the list first: writing it from a guess would drop the others. */
export async function setHiddenMedia(media: string, hide: boolean) {
  const now = (await prefs.get())?.hiddenMedia ?? [];
  await savePrefs({ hiddenMedia: hide ? [...new Set([...now, media])] : now.filter((m) => m !== media) });
}

export const when = (iso: string) =>
  plainSpaces(
    new Date(iso).toLocaleString('zh-TW', {
      timeZone: 'Asia/Taipei',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
  );

export const followHref = (f: Follow) =>
  f.kind === 'tag'
    ? `/tag/${encodeURIComponent(f.target)}/`
    : f.kind === 'media'
      ? `/media/${encodeURIComponent(f.target)}/`
      : f.kind === 'journalist'
        ? `/journalist/${encodeURIComponent(f.target)}/`
        : `/eve/${f.target}/`;
