// Which way a connection bends so that it does not run through the logos and
// names of outlets it has nothing to do with. Straight is best; when a node is
// in the way the line goes round it. The bend is ECharts' `curveness`: the
// control point sits off the middle of the line by that share of its length.

export interface Obstacle {
  id: string;
  x: number;
  y: number;
  /** Half the logo plus a clear gap. */
  radius: number;
  /** The name under the logo, when it is shown. */
  label?: { left: number; right: number; top: number; bottom: number };
}
type Point = { x: number; y: number };

export function edgeControl(a: Point, b: Point, curveness: number): Point {
  return { x: (a.x + b.x) / 2 - (a.y - b.y) * curveness, y: (a.y + b.y) / 2 - (b.x - a.x) * curveness };
}

const STEPS = 28;
const BENDS = [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4, 0.5, -0.5, 0.65, -0.65, 0.8, -0.8, 1, -1];

/** How much of the curve lies over something else, in sample points; names weigh as much as logos. */
export function edgeCrossings(a: Point, b: Point, curveness: number, obstacles: readonly Obstacle[]): number {
  const c = edgeControl(a, b, curveness);
  let hits = 0;
  for (let step = 1; step < STEPS; step++) {
    const t = step / STEPS;
    const x = (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x;
    const y = (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y;
    for (const o of obstacles) {
      const box = o.label;
      if (Math.hypot(x - o.x, y - o.y) < o.radius || (box && x > box.left && x < box.right && y > box.top && y < box.bottom)) hits++;
    }
  }
  return hits;
}

/** The gentlest bend around `base` that crosses the fewest other outlets and stays inside the frame. */
export function routeEdge(
  a: Point & { id: string },
  b: Point & { id: string },
  base: number,
  obstacles: readonly Obstacle[],
  frame: { width: number; height: number },
): number {
  const others = obstacles.filter((o) => o.id !== a.id && o.id !== b.id);
  let best = base;
  let cost = Infinity;
  for (const bend of BENDS) {
    const curveness = base + bend;
    const c = edgeControl(a, b, curveness);
    // The curve's own middle is halfway to the control point.
    const mid = { x: (a.x + b.x + 2 * c.x) / 4, y: (a.y + b.y + 2 * c.y) / 4 };
    if (bend && (mid.x < 8 || mid.y < 8 || mid.x > frame.width - 8 || mid.y > frame.height - 8)) continue;
    const next = edgeCrossings(a, b, curveness, others) * 10 + Math.abs(bend) * 6;
    if (next < cost - 1e-9) {
      cost = next;
      best = curveness;
    }
  }
  return best;
}
