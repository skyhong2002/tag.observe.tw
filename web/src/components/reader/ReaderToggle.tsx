'use client';

import { type ReactNode, useState } from 'react';
import LoginLink from '@/components/LoginLink';
import { attempt } from '@/lib/notice';
import type { Loading } from '@/lib/reader';
import { reloadSession, useSession } from '@/lib/session';

export const pill =
  'inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 pointer-coarse:min-h-11';
export const pillOff =
  'border-zinc-300 text-zinc-700 hover:border-brand-600 hover:text-brand-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-brand-400';
export const pillOn = 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-500 dark:bg-brand-950 dark:text-brand-200';

type Face = { icon: ReactNode; label: string; title: string };

/**
 * 追蹤 and 收藏: on, off, and everything in between. Nothing shows while the
 * session loads or when sign-in is off; signed-out readers get a link to sign
 * in and come back. When the session or the list could not be read, the button
 * stays and says so (it offers to look again) instead of claiming 未追蹤.
 * Why a press failed is said in a notice: a phone never sees a title.
 */
export default function ReaderToggle<T>({
  id,
  list,
  isOn,
  change,
  verb,
  off,
  on,
  loginTitle,
  className = '',
}: {
  /** Names this button's notices. */
  id: string;
  list: Loading<T>;
  isOn: (value: T) => boolean;
  change: (on: boolean) => Promise<unknown>;
  /** 追蹤 or 收藏. */
  verb: string;
  off: Face;
  on: Face;
  loginTitle: string;
  className?: string;
}) {
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    await action();
    setBusy(false);
  };
  if (!session || (!session.enabled && !session.unknown)) return null;
  if (session.enabled && !session.user)
    return (
      <LoginLink className={`${pill} ${pillOff} ${className}`} title={loginTitle}>
        {off.icon} {off.label}
      </LoginLink>
    );
  if (session.unknown || (list.error && !list.value))
    return (
      <button
        type="button"
        disabled={busy}
        title={`暫時無法確認是否已${verb}，按一下再確認一次`}
        onClick={() =>
          run(() =>
            attempt(id, `還是無法確認是否已${verb}`, async () => {
              if (session.unknown) {
                if ((await reloadSession()).unknown) throw list.error;
              } else await list.get();
            }),
          )
        }
        className={`${pill} ${pillOff} ${className}`}
      >
        {off.icon}
        {busy ? '確認中…' : `重新確認${verb}`}
      </button>
    );
  const pressed = Boolean(list.value && isOn(list.value));
  const face = pressed ? on : off;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={!list.value || busy}
      title={face.title}
      onClick={() => run(() => attempt(id, pressed ? `沒有取消${verb}` : `沒有${verb}成功`, () => change(!pressed)))}
      className={`${pill} ${pressed ? pillOn : pillOff} ${className}`}
    >
      {face.icon}
      {face.label}
    </button>
  );
}
