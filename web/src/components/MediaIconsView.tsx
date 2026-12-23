'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import MediaHoverLink from '@/components/MediaHoverLink';
import MediaIcon from '@/components/MediaIcon';
import { count as number } from '@/lib/numbers';
import { CAMP_TEXT } from './EventCampDot';

export type MediaBadge = { media: string; title: string; count: number; camp: 'blue' | 'green' | 'other' };

/** Keep complete badges in the cell. The long tail is only mounted on request,
 *  in the top layer so the table's scroll container cannot clip it. */
export default function MediaIconsView({ entries, tag }: { entries: MediaBadge[]; tag: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const visible = 3;
  return (
    <div className="flex items-center gap-1 text-xs tabular-nums">
      {entries.slice(0, visible).map(({ media, title, count }) => (
        <MediaHoverLink
          key={media}
          media={media}
          title={title}
          className="flex min-w-11 items-center justify-center gap-1 rounded bg-zinc-100 px-1 py-1 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
        >
          {count}
        </MediaHoverLink>
      ))}
      {entries.length > visible && (
        <>
          <button
            type="button"
            className="min-w-11 rounded py-1 font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-haspopup="dialog"
            aria-label={`另有 ${entries.length - visible} 家，查看「${tag}」的全部媒體`}
            onClick={() => {
              setOpen(true);
              dialog.current?.showModal();
            }}
          >
            +{entries.length - visible}
          </button>
          <dialog
            ref={dialog}
            aria-labelledby={id}
            onClose={() => setOpen(false)}
            className="fixed inset-0 m-auto max-h-[80dvh] w-96 max-w-[92vw] rounded-xl bg-background text-left text-sm text-foreground shadow-xl backdrop:bg-black/40"
          >
            {open && (
              <>
                <div className="sticky top-0 flex items-center justify-between gap-2 border-b border-zinc-200 bg-background px-4 py-2 dark:border-zinc-700">
                  <h2 id={id} className="whitespace-normal break-words font-semibold">
                    「{tag}」的報導媒體 · {entries.length} 家
                  </h2>
                  <button
                    type="button"
                    className="shrink-0 rounded-lg px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    onClick={() => dialog.current?.close()}
                  >
                    關閉
                  </button>
                </div>
                {entries.map(({ media, title, count, camp }) => (
                  <Link
                    key={media}
                    prefetch={false}
                    href={`/media/${encodeURIComponent(media)}/`}
                    className="flex min-h-11 items-center gap-2 px-4 hover:underline"
                  >
                    <MediaIcon media={media} size={16} />
                    <span className="whitespace-normal">{title}</span>
                    {camp !== 'other' && <span className={`shrink-0 text-xs ${CAMP_TEXT[camp]}`}>{camp === 'blue' ? '偏藍' : '偏綠'}</span>}
                    <span className="ml-auto shrink-0">{number(count)} 篇</span>
                  </Link>
                ))}
              </>
            )}
          </dialog>
        </>
      )}
    </div>
  );
}
