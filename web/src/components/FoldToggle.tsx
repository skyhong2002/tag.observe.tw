'use client';

import { useLayoutEffect, useRef } from 'react';

// Lists opened since the page was loaded, so coming back from an entry finds the list as it was left.
const opened = new Set<string>();
const here = () => `${location.pathname}${location.search}`;

/**
 * The box behind a phone's 再看 N 個: the first child of a `.fold`, whose `.fold-rest` rows wait for it
 * (globals.css). Every row is in the page's HTML and the box works without script. Script only keeps the
 * list open on the way back, and opens it for a link that points at one of the waiting rows.
 */
export default function FoldToggle({ id, label }: { id: string; label: string }) {
  const box = useRef<HTMLInputElement>(null);
  // After every render: another period or keyword is another address, while the box and its state stay.
  useLayoutEffect(() => {
    const input = box.current;
    if (!input) return;
    if (input.checked) opened.add(here());
    else if (opened.has(here())) input.checked = true;
  });
  useLayoutEffect(() => {
    const reveal = () => {
      const input = box.current;
      let name = location.hash.slice(1);
      try {
        name = decodeURIComponent(name);
      } catch {
        // A malformed address points at nothing here.
      }
      const target = name ? document.getElementById(name) : null;
      const waiting = target?.closest('.fold-rest');
      if (!waiting || !input || input.checked || !input.parentElement?.contains(waiting)) return;
      input.checked = true;
      // Remembered, so Back restores the reader's own place instead of jumping here again.
      opened.add(here());
      target?.scrollIntoView();
    };
    reveal();
    window.addEventListener('hashchange', reveal);
    return () => window.removeEventListener('hashchange', reveal);
  }, []);
  return (
    <input
      ref={box}
      type="checkbox"
      id={id}
      className="peer sr-only sm:hidden"
      aria-label={label}
      onChange={(event) => {
        if (event.target.checked) opened.add(here());
        else {
          opened.delete(here());
          // The rows above the button are gone: stay at the end of the list, not somewhere below it.
          event.target.labels?.[0]?.scrollIntoView({ block: 'center' });
        }
      }}
    />
  );
}

/** The visible half of FoldToggle, after the list. */
export function FoldLabel({ id, rest, unit }: { id: string; rest: number; unit: string }) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-lg text-sm font-medium text-brand-800 peer-checked:[&>.more]:hidden peer-not-checked:[&>.less]:hidden peer-focus-visible:outline-2 sm:hidden dark:text-brand-300"
    >
      <span className="more">
        再看 {rest} {unit} ▾
      </span>
      <span className="less">收合 ▴</span>
    </label>
  );
}
