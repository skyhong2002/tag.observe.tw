import { type ReactNode, useId } from 'react';
import { CAMP_LONG, CAMP_TEXT } from '@/components/EventCampDot';
import type { Camp } from '@/lib/event-thread.mts';

export function CampJump({ prefix, camps }: { prefix: string; camps: Camp[] }) {
  return (
    <nav
      aria-label="跳到各陣營"
      className="sticky top-16 z-20 mb-2 flex rounded-lg border border-zinc-300 bg-white text-sm shadow-sm md:hidden dark:border-zinc-700 dark:bg-zinc-900"
    >
      {camps.map((c) => (
        <a
          key={c}
          href={`#${prefix}-${c}`}
          className={`inline-flex min-h-11 flex-1 items-center justify-center font-medium ${CAMP_TEXT[c]}`}
        >
          {CAMP_LONG[c]}
        </a>
      ))}
    </nav>
  );
}

/** Keep the complete comparison in the same list on every screen. */
export function CampRows({ children, className, label }: { children: ReactNode[]; className: string; label: string }) {
  const id = useId();
  if (children.length <= 3) return <ul className={className}>{children}</ul>;
  return (
    <div className="flex flex-col">
      <input className="peer sr-only md:hidden" type="checkbox" id={id} aria-controls={id + '-rows'} />
      <label
        htmlFor={id}
        className="order-last flex min-h-11 cursor-pointer items-center justify-center gap-1 text-sm font-medium text-brand-700 peer-checked:[&>.more]:hidden peer-not-checked:[&>.less]:hidden peer-focus-visible:outline-2 md:hidden dark:text-brand-400"
      >
        <span className="more">
          展開其餘 {children.length - 3} {label} ▾
        </span>
        <span className="less">收合 ▴</span>
      </label>
      <ul id={id + '-rows'} className={`${className} max-md:peer-not-checked:[&>li:nth-child(n+4)]:hidden`}>
        {children}
      </ul>
    </div>
  );
}
