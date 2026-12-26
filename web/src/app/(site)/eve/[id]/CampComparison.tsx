import { type ReactNode, useId } from 'react';
import { CAMP_LABEL } from '@/components/CampBar';
import { CAMP_TEXT } from '@/components/EventCampDot';
import type { Camp } from '@/lib/event-thread.mts';

/** The phone's two columns, 偏綠 left and 偏藍 right, keep their names in view; 其他 follows below them. */
export function CampJump({ prefix, counts, unit }: { prefix: string; counts: Array<{ camp: Camp; n: number }>; unit: string }) {
  const order: Camp[] = ['green', 'blue', 'other'];
  return (
    <nav
      aria-label="跳到各陣營"
      className="sticky top-14 z-20 -mx-4 mb-2 grid grid-cols-[1fr_1fr_auto] border-y border-zinc-300 bg-white px-4 text-sm md:hidden dark:border-zinc-700 dark:bg-zinc-950"
    >
      {order.map((c) => {
        const n = counts.find((x) => x.camp === c)?.n;
        return n === undefined ? null : (
          <a key={c} href={`#${prefix}-${c}`} className={`inline-flex min-h-11 items-center gap-1 font-medium ${CAMP_TEXT[c]}`}>
            {CAMP_LABEL[c]}
            <span className="font-normal tabular-nums text-zinc-600 dark:text-zinc-400">
              {n} {unit}
              {c === 'other' && ' ↓'}
            </span>
          </a>
        );
      })}
    </nav>
  );
}

/** Rows a phone shows per camp before 展開; the CSS below hides from the seventh on. */
const SHOWN = 6;

/** Keep the complete comparison in the same list on every screen. */
export function CampRows({ children, className, label }: { children: ReactNode[]; className: string; label: string }) {
  const id = useId();
  if (children.length <= SHOWN) return <ul className={className}>{children}</ul>;
  return (
    <div className="flex flex-col">
      <input className="peer sr-only md:hidden" type="checkbox" id={id} aria-controls={id + '-rows'} />
      <label
        htmlFor={id}
        className="order-last flex min-h-11 cursor-pointer items-center justify-center gap-1 text-sm font-medium text-brand-700 peer-checked:[&>.more]:hidden peer-not-checked:[&>.less]:hidden peer-focus-visible:outline-2 md:hidden dark:text-brand-400"
      >
        <span className="more">
          展開其餘 {children.length - SHOWN} {label} ▾
        </span>
        <span className="less">收合 ▴</span>
      </label>
      <ul id={id + '-rows'} className={`${className} max-md:peer-not-checked:[&>li:nth-child(n+7)]:hidden`}>
        {children}
      </ul>
    </div>
  );
}
