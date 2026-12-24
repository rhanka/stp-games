import type { Table } from '../game';
import type { Search } from '../parts';
import { VIEW } from '../picture';

/** Leads the light, or a thing, to a point: all that is as near as `near` is found. */
export function lead({ light, found, sound }: Table, { finds }: Search, x: number, y: number, near: number) {
  light.value = { x: Math.min(VIEW.width, Math.max(0, x)), y: Math.min(VIEW.height, Math.max(0, y)) };
  const seen = finds.flatMap((find, index) =>
    (!found.peek().includes(index) && Math.hypot((find.x / 100) * VIEW.width - x, (find.y / 100) * VIEW.height - y) < near ? [index] : []));
  if (!seen.length) return;
  found.value = [...found.peek(), ...seen];
  sound('pop');
}

/** Where the gesture begins. */
export const startOf = ({ from }: Search) => ({ x: (from.x / 100) * VIEW.width, y: (from.y / 100) * VIEW.height });
