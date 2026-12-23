'use client';

import { useSyncExternalStore } from 'react';
import { asRequestError } from './request';

// Short messages about something the reader just did, shown by
// components/Notices.tsx: why a button had no effect, or a way to undo it.

export type Notice = {
  /** What it is about; a newer message about the same thing replaces it. */
  key: string;
  text: string;
  tone: 'info' | 'error';
  action?: { label: string; run: () => Promise<unknown> };
};

/** Undo several removals in a row, without the messages filling a phone. */
const SHOWN = 3;
let notices: Notice[] = [];
const NONE: Notice[] = [];
const listeners = new Set<() => void>();
function publish(next: Notice[]) {
  notices = next;
  for (const listener of listeners) listener();
}

export const notify = (notice: Notice) => publish([...notices.filter((n) => n.key !== notice.key), notice].slice(-SHOWN));
export const dismiss = (key: string) => publish(notices.filter((n) => n.key !== key));
/** Failures belong to the page they happened on. */
export const dismissErrors = () => {
  if (notices.some((n) => n.tone === 'error')) publish(notices.filter((n) => n.tone !== 'error'));
};

/** Runs what a button does; when it fails, says so and why. Resolves to whether it worked. */
export async function attempt(key: string, what: string, run: () => Promise<unknown>): Promise<boolean> {
  try {
    await run();
    dismiss(key);
    return true;
  } catch (error) {
    notify({ key, tone: 'error', text: `${what}。${asRequestError(error).message}` });
    return false;
  }
}

export const currentNotices = () => notices;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const useNotices = () => useSyncExternalStore(subscribe, currentNotices, () => NONE);
