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
