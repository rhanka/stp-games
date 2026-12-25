import type { GameShape, Rect } from '../../core/contract';
import { MOVE, seat, type State } from './rules';

export const view = { width: 336, height: 460 };
export interface Point { x: number; y: number }
export function layout(shape?: GameShape) {
  const wide = !!shape?.wide;
  const { width, height } = wide ? shape : view;
  const left = wide ? 8 : 4;
  // The capsule below pause can be 108 CSS pixels deep. The game writes its own message.
  const top = wide ? Math.max(82, 2 * shape.over.right + 8) : 96;
  const right = width - (wide ? 106 : 4);
  const bottom = height - (wide ? 8 : 80);
  const buttons = [0, 1, 2].map((i): Rect => wide
    ? { x: right + 6, y: height - 8 - (3 - i) * 70, width: 94, height: 62 }
    : { x: 4 + i * 111, y: height - 62, width: 106, height: 56 });
  const inset = wide ? shape.over.right : 0;
  return { width, height, wide, inset, buttons, left, right, top, bottom,
    field: [left, top, right, top, right, bottom, left, bottom] };
}
export type Layout = ReturnType<typeof layout>;
export function places(l: Layout, n: number) {
  const back = Math.ceil(n / 2);
  const dx = (l.right - l.left) / back;
  const dy = (l.bottom - l.top) / 2;
  const radius = Math.min(dx, dy) * 0.41;
  return Array.from({ length: n }, (_, i) => {
    const far = i < back;
    const cols = far ? back : n - back;
    const column = far ? i : n - 1 - i;
    const centre = column === 1 && cols === 3;
    return { x: l.left + (column + 0.5) * (l.right - l.left) / cols,
      y: l.top + (far ? 0.52 : 1.46) * dy + (centre ? (far ? -1 : 1) * radius * 0.13 : 0), radius };
  });
}
export type Spot = ReturnType<typeof places>[number];
export function positions(l: Layout, s: State, still: boolean): Spot[] {
  const row = places(l, s.tune.stones);
  const u = s.phase !== 'move' || still ? 0 : s.time / MOVE;
  const t = u * u * (3 - 2 * u);
  return row.map((_, id) => {
    const at = seat(s, id);
    const a = row[at], b = row[(at + 1) % row.length];
    const bend = Math.sin(Math.PI * t) * a.radius * 0.11;
    return { radius: a.radius, x: a.x + (b.x - a.x) * t + Math.sign(b.y - a.y) * bend,
      y: a.y + (b.y - a.y) * t - Math.sign(b.x - a.x) * bend };
  });
}
export function pick(l: Layout, s: State, still: boolean, x: number, y: number): number {
  const button = l.buttons.findIndex(b => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height);
  if (button >= 0) return s.tune.stones + button;
  let best = Infinity, found = -1;
  positions(l, s, still).forEach((p, id) => {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d <= p.radius * 1.18 && d < best) { found = id; best = d; }
  });
  return found;
}
