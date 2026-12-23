'use client';

import { useEffect, useRef, useState } from 'react';
import { trafficNumber } from '@/lib/media-traffic.mts';
import { shortMonth, type TrafficPoint } from '@/lib/traffic-comparison.mts';

/** A few months of one source as a sparkline, oldest on the left; `ends` labels
 *  the first and last month underneath (tables say it in the column header
 *  instead). A point's month and value appear on mouse hover or on tap;
 *  tapping elsewhere closes it. */
export default function TrafficSparkline({
  traffic,
  months,
  label: sourceLabel,
  format = trafficNumber,
  ends = false,
}: {
  traffic: TrafficPoint[];
  months: string[];
  label: string;
  format?: (value: number | null) => string;
  ends?: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (active === null) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [active]);
  const found = months.map((month) => traffic.find((point) => point.month === month));
  const values = found.map((point) => point?.traffic ?? null);
  const known = values.filter((value): value is number => value !== null);
  if (known.length < 2) return null;
  const min = Math.min(...known);
  const span = Math.max(...known) - min || 1;
  const points = values.map((value, index) =>
    value === null ? null : [4 + (index * 56) / Math.max(1, values.length - 1), 20 - ((value - min) / span) * 16],
  );
  let path = '';
  let gap = true;
  for (const point of points) {
    if (!point) {
      gap = true;
      continue;
    }
    path += `${gap ? 'M' : 'L'}${point[0]},${point[1]} `;
    gap = false;
  }
  const text = (index: number) =>
    `${shortMonth(months[index])}：${format(values[index])}${found[index]?.fromSheet ? '（GeneHong 試算表）' : ''}`;
  const label = months.map((_, index) => text(index)).join('；');
  const monthLabel = (month: string) => `${Number(month.slice(4))}月`;
  return (
    <span ref={root} className="trend-spark relative inline-flex w-16 flex-col">
      <svg
        viewBox="0 0 64 24"
        className="h-6 w-16 overflow-visible text-brand-600 dark:text-brand-400"
        role="img"
        aria-label={`${sourceLabel}：${label}`}
      >
        <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" />
        {points.map(
          (point, index) =>
            point && (
              // biome-ignore lint/a11y/noStaticElementInteractions: The svg's aria-label already reads every month; points only add a pointer tooltip.
              <g
                key={months[index]}
                onPointerEnter={(event) => event.pointerType === 'mouse' && setActive(index)}
                onPointerLeave={(event) => event.pointerType === 'mouse' && setActive(null)}
                onClick={() => setActive(index)}
                className="cursor-pointer"
              >
                <circle cx={point[0]} cy={point[1]} r="8" fill="transparent" />
                <circle cx={point[0]} cy={point[1]} r={active === index ? 2.75 : 1.75} fill="currentColor" />
              </g>
            ),
        )}
      </svg>
      {ends && (
        <span aria-hidden="true" className="flex justify-between text-xs leading-3 text-zinc-600 dark:text-zinc-400">
          <span>{monthLabel(months[0])}</span>
          <span>{monthLabel(months.at(-1) as string)}</span>
        </span>
      )}
      {active !== null && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-full z-20 mr-1.5 -translate-y-1/2 whitespace-nowrap rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-white shadow dark:bg-zinc-100 dark:text-zinc-900"
        >
          {text(active)}
        </span>
      )}
    </span>
  );
}
