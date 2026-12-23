'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { asRequestError, type RequestError } from './request';

/**
 * One read owned by one component: undefined data while it loads, the error
 * when it fails, and a `reload` that asks again. `key` names what is being
 * read; when it changes, the old answer is dropped at once (it would otherwise
 * be shown under the new filter), and only the latest request may answer.
 */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<{ key: string; data?: T; error?: RequestError }>({ key });
  const latest = useRef(0);
  // Both follow the last render, so a `reload` handed out under an earlier key (a batch that
  // finishes after the filter changed) refreshes what is on screen now, under its own name.
  const loader = useRef(load);
  const shown = useRef(key);
  useEffect(() => {
    loader.current = load;
    shown.current = key;
  });
  const reload = useCallback(async () => {
    const id = ++latest.current;
    const key = shown.current;
    try {
      const data = await loader.current();
      if (id === latest.current) setState({ key, data });
    } catch (error) {
      // What was on screen stays: a failed refresh does not make it untrue.
      if (id === latest.current) setState((now) => ({ key, ...(now.key === key ? { data: now.data } : {}), error: asRequestError(error) }));
    }
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new key is a new read; `reload` itself never changes.
  useEffect(() => {
    void reload();
    return () => {
      latest.current++;
    };
  }, [key, reload]);
  /** A write answered with the new state; it also outdates any read still in flight. */
  const set = useCallback(
    (data: T) => {
      latest.current++;
      setState({ key, data });
    },
    [key],
  );
  const now = state.key === key ? state : undefined;
  return { data: now?.data, error: now?.error, reload, set };
}
