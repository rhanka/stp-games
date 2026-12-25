import type { Action } from '../../core/contract';
import type { Eye } from '../../tiles/eye';
import { inside, type Layout } from '../../tiles/layout';
import { link, other, type MapOfSea } from './rules';

export const buttons = ['again', 'undo', 'hint'] as const;
export const tray = { rim: 0, high: 0.18, pitch: 1.08 };
export type Point = { x: number; y: number };

export function places(map: MapOfSea, eye: Eye) {
  return map.islands.map(({ x, y }) => {
    const p = { x: 0, y: 0 };
    eye.spot(y * map.width + x, p);
    return p;
  });
}

export function neighbour(map: MapOfSea, at: number, key: Action) {
  const here = map.islands[at];
  for (const e of here.edges) {
    const i = other(map.edges[e], at);
    const { x, y } = map.islands[i];
    if (key === 'left' && x < here.x || key === 'right' && x > here.x ||
        key === 'up' && y < here.y || key === 'down' && y > here.y) return i;
  }
  return -1;
}

export function touch(map: MapOfSea, eye: Eye, layout: Layout) {
  const points = places(map, eye);
  const size = Math.min(...map.islands.map(i => eye.around(i.y * map.width + i.x).width));
  const button = (p: Point) => buttons.findIndex(id => inside(layout.buttons[id], p.x, p.y));
  function pick(p: Point) {
    let best = -1, distance = Math.max(size * 0.43, layout.low ? layout.size * 1.86 : 24);
    points.forEach(({ x, y }, i) => {
      const d = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
      if (d < distance) { best = i; distance = d; }
    });
    return best;
  }
  // Project on the segment in the actual picture, including perspective.
  function along(e: number, p: Point) {
    const { a, b } = map.edges[e];
    const from = points[a], dx = points[b].x - from.x, dy = points[b].y - from.y;
    const x = p.x - from.x, y = p.y - from.y;
    const length = Math.hypot(dx, dy);
    return { t: (x * dx + y * dy) / length ** 2, off: Math.abs(x * dy - y * dx) / length };
  }
  function aim(start: number, p: Point) {
    const hit = pick(p);
    if (hit >= 0 && hit !== start) return hit;
    let best = hit, closest = Math.max(20, size * 0.31);
    for (const e of map.islands[start].edges) {
      const { t, off } = along(e, p);
      const f = map.edges[e].a === start ? t : 1 - t;
      if (off <= closest && f >= 0.47 && f <= 1.25) { best = other(map.edges[e], start); closest = off; }
    }
    return best;
  }
  function gap(p: Point) {
    const edges = map.edges.flatMap((_, e) => {
      const { t, off } = along(e, p);
      return t > 0 && t < 1 && off < size * 0.19 ? [e] : [];
    });
    return edges.length === 1 ? edges[0] : -1;
  }
  return { pick, aim, button, gap, points, size };
}

export class Hand {
  start = -1;
  cursor = 0;
  focus = -1;
  keys = false;
  preview = -1;
  down: { at: number; button: number; gap: number } | null = null;

  cancel() {
    this.down = null;
    this.preview = -1;
  }

  pointer(map: MapOfSea, plan: ReturnType<typeof touch>, phase: 'down' | 'move' | 'up' | 'cancel', p: Point) {
    if (phase === 'cancel') return this.cancel();
    if (phase === 'down') {
      this.keys = false;
      this.focus = -1;
      this.down = { at: plan.pick(p), button: plan.button(p), gap: plan.gap(p) };
      return;
    }
    if (!this.down) return;
    const { at, button, gap } = this.down;
    const end = at < 0 ? -1 : plan.aim(at, p);
    if (phase === 'move') {
      this.preview = link(map, at, end);
      return;
    }
    this.cancel();
    if (button >= 0) return plan.button(p) === button ? buttons[button] : undefined;
    if (at < 0) {
      if (gap >= 0 && plan.pick(p) < 0 && plan.gap(p) === gap) return map.edges[gap];
      return;
    }
    if (end < 0) return;
    this.cursor = end;
    return end === at ? this.select() : { a: at, b: end };
  }

  private select() {
    const a = this.start, b = this.cursor;
    this.start = a < 0 ? b : -1;
    if (a >= 0 && a !== b) return { a, b };
    return 'select' as const;
  }

  key(map: MapOfSea, key: Action) {
    this.cancel();
    this.keys = true;
    if (key === 'secondary') {
      if (this.start >= 0) {
        const a = this.start;
        this.start = -1;
        if (link(map, a, this.cursor) >= 0) return { a, b: this.cursor, erase: true };
        return 'select' as const;
      }
      return 'undo' as const;
    }
    if (key === 'primary') return this.focus < 0 ? this.select() : buttons[this.focus];
    if (this.focus >= 0) {
      if (key === 'up') this.focus = -1;
      else this.focus = (this.focus + (key === 'left' ? 2 : 1)) % 3;
    } else {
      const next = neighbour(map, this.cursor, key);
      if (next >= 0) this.cursor = next;
      else if (key === 'down') this.focus = 2;
    }
    return 'aim' as const;
  }
}
