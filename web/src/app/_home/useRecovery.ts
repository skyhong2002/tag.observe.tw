'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/** Fired by RecoveryAll: every panel still waiting tries again. */
export const RETRY_ALL = 'home-retry-all';
// How many panels are still without their data. RecoveryAll shows while there are any.
let waiting = 0;
let counted = false;
const listeners = new Set<() => void>();
function count(by: 1 | -1) {
  waiting += by;
  counted = true;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
/** True until the panels have reported and none of them is waiting any more. */
export const useAnyWaiting = () =>
  useSyncExternalStore(
    subscribe,
    () => !counted || waiting > 0,
    () => true,
  );

const TRIES = 3;
const TIMEOUT_MS = 8000;

/**
 * One home panel whose data was missing from the server render. The page is
 * ISR, so refreshing it would only bring back the same stored copy; the panel
 * reads the public API itself instead: by itself a few times, ever further
 * apart, then when asked. `auto: false` leaves the first try to the reader too.
 */
export function useRecovery<T>(load: (signal: AbortSignal) => Promise<T>, { needed = true, auto = true, first = 3000 } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [tries, setTries] = useState(auto ? 0 : TRIES);
  const [asked, setAsked] = useState(0);
  const [pending, setPending] = useState(false);
  const loader = useRef(load);
  const done = !needed || data !== null;
  useEffect(() => {
    if (done || tries >= TRIES) return;
    let active = true;
    const controller = new AbortController();
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(
      async () => {
        setPending(true);
        deadline = setTimeout(() => controller.abort(), TIMEOUT_MS);
        try {
          const result = await loader.current(controller.signal);
          if (active) setData(result);
        } catch {
          // Asked for by hand: one honest answer, not another hidden round.
          if (active) setTries((n) => (asked > 0 ? TRIES : n + 1));
        } finally {
          clearTimeout(deadline);
          if (active) setPending(false);
        }
      },
      asked > 0 ? 0 : first * 2 ** tries,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(deadline);
      controller.abort();
    };
  }, [done, tries, asked, first]);
  const retry = useCallback(() => {
    setTries(0);
    setAsked((n) => n + 1);
  }, []);
  useEffect(() => {
    if (done) return;
    count(1);
    window.addEventListener(RETRY_ALL, retry);
    return () => {
      count(-1);
      window.removeEventListener(RETRY_ALL, retry);
    };
  }, [done, retry]);
  return { data, pending, waiting: pending || tries < TRIES, asked: asked > 0, retry };
}
