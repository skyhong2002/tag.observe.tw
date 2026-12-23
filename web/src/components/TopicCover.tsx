'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { isAllowedImage } from '@/lib/images';

/** A topic's cover, or a quiet tile as wide: outlets list covers their CDN
 *  later refuses (403 to anything but a browser, 404 on a retired microsite),
 *  and a broken image reads worse than none. The tile keeps every row's
 *  text starting at the same column, so a coverless topic does not look like
 *  a heading for the rows below it. */
export default function TopicCover({ src, href }: { src: string | null; href: string }) {
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  // Listen on the element itself: an image that failed before hydration has
  // already fired its error event, and React would never see it.
  useEffect(() => {
    const img = box.current?.querySelector('img');
    if (!img) return;
    const check = () => {
      if (img.complete && img.naturalWidth === 0) setFailed(true);
    };
    const fail = () => setFailed(true);
    check();
    img.addEventListener('error', fail);
    img.addEventListener('load', check);
    return () => {
      img.removeEventListener('error', fail);
      img.removeEventListener('load', check);
    };
  }, []);
  if (!isAllowedImage(src) || failed) {
    return (
      <span
        aria-hidden
        className="flex aspect-video w-28 shrink-0 items-center justify-center self-start rounded-md border border-dashed border-zinc-300 text-zinc-500 max-sm:w-20 dark:border-zinc-700 dark:text-zinc-400"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" />
        </svg>
      </span>
    );
  }
  return (
    <span ref={box} className="aspect-video w-28 max-sm:w-20 shrink-0 self-start overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
      <Link href={href} tabIndex={-1} aria-hidden className="block h-full w-full">
        <Image src={src} alt="" width={224} height={126} className="h-full w-full object-cover" />
      </Link>
    </span>
  );
}
