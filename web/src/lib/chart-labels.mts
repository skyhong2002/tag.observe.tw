/** How far each label moves from its own height so that none sits within `gap` px of another; null heights stay put. */
export function spreadLabels(at: Array<number | null>, gap: number, bottom: number): number[] {
  const order = at.flatMap((y, i) => (y === null ? [] : [{ i, y, to: y }])).sort((a, b) => a.y - b.y);
  for (let k = 1; k < order.length; k++) order[k].to = Math.max(order[k].to, order[k - 1].to + gap);
  // Pushed past the axis: move the stack up again from the lowest one.
  let floor = bottom;
  for (let k = order.length - 1; k >= 0 && order[k].to > floor; k--) {
    order[k].to = floor;
    floor -= gap;
  }
  const shift = at.map(() => 0);
  for (const { i, y, to } of order) shift[i] = to - y;
  return shift;
}

// Thin the axis labels only. The line and tooltip still use every time slot.
export function trendTicks(count: number, plotWidth: number, hourly: boolean) {
  const ticks = new Set<number>();
  if (!count) return ticks;
  const last = count - 1;
  ticks.add(0);
  const width = Math.max(1, plotWidth);
  const intervals = hourly ? [1, 2, 3, 4, 6, 8, 12, 24, 36, 48] : [1, 2, 3, 5, 7, 10, 14];
  const target = last / Math.min(8, width / 72);
  const step = intervals.find((n) => n >= target) ?? last;
  // Leave room for the exact end time even when it falls just after a regular tick.
  for (let i = step; i < last && (last - i) * width >= last * 60; i += step) ticks.add(i);
  ticks.add(last);
  return ticks;
}
