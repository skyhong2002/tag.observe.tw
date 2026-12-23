'use client';

import { useEffect, useState } from 'react';
import { notify } from '@/lib/notice';

/** Copies `text`; says 已複製 for a moment, or how to do it by hand when the browser refuses. */
export default function CopyButton({
  text,
  what,
  label = '複製',
  className,
}: {
  text: string;
  /** The thing copied, for the message when it fails: 網址, 金鑰. */
  what: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 3000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      // Missing outside https, refused by some in-app browsers.
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      notify({ key: 'copy', tone: 'error', text: `瀏覽器不讓網頁複製${what}，請選取文字後自己複製。` });
    }
  };
  return (
    <button type="button" className={`shrink-0 whitespace-nowrap ${className ?? ''}`} disabled={!text} onClick={copy}>
      <span aria-live="polite">{copied ? '已複製 ✓' : label}</span>
    </button>
  );
}
