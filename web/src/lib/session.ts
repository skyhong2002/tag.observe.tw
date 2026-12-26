'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { RequestError, requestJson } from './request';

// Who is signed in, from the gateway's /auth/me (app/src/auth/google-login.ts).
// Pages stay static and cacheable; the browser asks once per page load.
export type SessionUser = { id: number; email: string; name: string | null; picture: string | null; role: 'admin' | 'reader' };
export type Session = {
  /** Whether sign-in is set up on this server. Means nothing while `unknown`. */
  enabled: boolean;
  user: SessionUser | null;
  /** /auth/me could not be read, so nobody knows whether the reader is signed in. */
  unknown?: boolean;
  /** Was signed in when the page loaded; a later call answered 401. */
  expired?: boolean;
  /** Keeps an unsaved note mounted only for its original author. */
  expiredUserId?: number;
};

let current: Session | null = null;
let pending: Promise<Session> | null = null;
let watching = false;
const listeners = new Set<(session: Session) => void>();

function publish(session: Session) {
  current = session;
  for (const listener of listeners) listener(session);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A hiccup (a deploy restarting the gateway, a lost packet) gets two more tries before it counts. */
async function ask(): Promise<Session> {
  for (const delay of [0, 1000, 3000]) {
    if (delay) await wait(delay);
    try {
      const session = await requestJson<Session>('/auth/me');
      if (typeof session.enabled === 'boolean') return { enabled: session.enabled, user: session.user ?? null };
    } catch (error) {
      // Asking again at once would only make a rate limit worse.
      if (error instanceof RequestError && error.status === 429) break;
      // No such route: a server without the gateway in front, so sign-in really is not there.
      if (error instanceof RequestError && error.status === 404) return { enabled: false, user: null };
    }
  }
  return { enabled: false, user: null, unknown: true };
}

/** Asks /auth/me again, whatever is known now. */
export function reloadSession(): Promise<Session> {
  pending ??= ask().then((session) => {
    pending = null;
    // A failed re-check does not undo what is already known.
    if (!session.unknown || !current || current.unknown) publish(session);
    return current ?? session;
  });
  return pending;
}

export function loadSession(): Promise<Session> {
  return current && !current.unknown ? Promise.resolve(current) : reloadSession();
}

/** A reader's call answered 401: the session ended while the page was open. */
export function expireSession() {
  if (current?.user) publish({ enabled: true, user: null, expired: true, expiredUserId: current.user.id });
}

export function onSession(listener: (session: Session) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Coming back online, or back from signing in in another tab, settles an open question by itself. */
function watch() {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  const recheck = () => {
    if (document.visibilityState === 'visible' && (current?.unknown || current?.expired)) void reloadSession();
  };
  window.addEventListener('online', recheck);
  document.addEventListener('visibilitychange', recheck);
}

/** null while loading. */
export function useSession() {
  useEffect(() => {
    watch();
    void loadSession();
  }, []);
  return useSyncExternalStore(
    onSession,
    () => current,
    () => null,
  );
}

/** A JSON call under /auth/; a 401 also tells every button on the page that the session ended. */
export async function authFetch<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  try {
    return await requestJson<T>(path, init);
  } catch (error) {
    if (error instanceof RequestError && error.status === 401) expireSession();
    throw error;
  }
}

/** The gateway drops a return address over 512 characters (safeNext); keep the page then, without its query. */
export function loginHref(next: string) {
  return `/auth/google?next=${encodeURIComponent(next.length > 512 ? next.split(/[?#]/)[0] : next)}`;
}

/** `next` when it is a page of this site, else null: the same rule as the gateway's safeNext, for links drawn here. */
export function localPath(next: string | undefined): string | null {
  if (!next?.startsWith('/') || /^\/[/\\]/.test(next) || next.startsWith('/auth/') || next.length > 512) return null;
  return /[\u0000-\u001f]/.test(next) ? null : next;
}
