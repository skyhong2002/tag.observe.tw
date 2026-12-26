'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { RequestError, requestJson } from './request';

// Who is signed in, from the gateway's /auth/me (app/src/auth/google-login.ts).
// Pages stay static and cacheable; signed-in tabs also recheck when they return to the foreground.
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
  previousUserId?: number;
  /** A different tab may have changed the cookie. Conceal private pages until verified. */
  checking?: boolean;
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
  if (pending) return pending;
  const request: Promise<Session> = ask().then((session) => {
    if (pending !== request) return pending ?? current ?? session;
    pending = null;
    // An unverified account cannot resume showing private data.
    if (session.unknown && current?.checking) {
      publish({ ...session, previousUserId: current.user?.id ?? current.previousUserId });
    } else if (!session.unknown || !current) publish(session);
    return current ?? session;
  });
  pending = request;
  return request;
}

export function loadSession(): Promise<Session> {
  watch();
  return current && !current.unknown ? Promise.resolve(current) : reloadSession();
}

/** Only a 401 for the still-current account may expire it. A foreground
 * check replaces this snapshot, even when it returns the same reader. */
export function onUnauthorized() {
  const started = current;
  return () => {
    if (!started?.user || started !== current || started.checking) return;
    pending = null;
    publish({ enabled: true, user: null, expired: true, previousUserId: started.user.id });
  };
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
  let left = false;
  const recheck = () => {
    if (document.visibilityState !== 'visible') {
      left = true;
      return;
    }
    if (!current || !(current.user || current.unknown || current.expired)) return;
    // Focus and visibility often fire together. Only a new absence invalidates an in-flight check.
    if (pending && !left) return;
    left = false;
    pending = null;
    // An expired account has already dropped its credentials. Only a verified reply can restore access.
    if (!current.expired && (current.user || current.previousUserId)) publish({ ...current, checking: true });
    void reloadSession();
  };
  window.addEventListener('blur', () => {
    left = true;
  });
  window.addEventListener('focus', recheck);
  window.addEventListener('online', recheck);
  document.addEventListener('visibilitychange', recheck);
}

/** null while loading. */
export function useSession() {
  useEffect(() => {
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
  const expireSession = onUnauthorized();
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
