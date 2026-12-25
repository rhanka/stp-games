/** A level is made of pieces side by side: each one has its rows, from its highest one down to the ground, and its own things, counted from its left side. */
import type { LevelData, Mover, Placed, Sign, Wind } from '../../platform';
import type { Hush, Look, ToyLevel, Winder } from './toy';
import { moved } from './train';

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export interface Chunk {
  /** Tiles by which its ground, its things and what moves are higher; its lowest row goes down as far, unless it hangs in the air. */
  readonly raise?: number; readonly hangs?: boolean;
  readonly rows: readonly string[]; readonly movers?: readonly Mover[]; readonly things?: readonly Placed[]; readonly winds?: readonly Wind[]; readonly winders?: readonly Winder[];
  /** Places of a pendulum, and what its front is made of. */
  readonly pendulums?: readonly (readonly [x: number, y: number])[]; readonly look?: Look }

const KINDS: LevelData['kinds'] = { scarabee: { w: 1, h: 0.75, speed: 1.6, careful: true, top: 'ends' } };
export const SIGNS: Readonly<Record<string, Sign>> = { K: { mark: 'key' } };

export function join(id: string, height: number, chunks: readonly Chunk[], hush?: Omit<Hush, 'shown'>): ToyLevel {
  const rows = Array<string>(height).fill('');
  const movers: Mover[] = [];
  const things: Placed[] = [];
  const winds: Wind[] = [];
  const winders: Winder[] = [];
  const shown: (readonly [number, number])[] = [];
  const places: { x: number; look: Look }[] = [];
  for (const { raise = 0, ...chunk } of chunks.map((one) => ({ ...one, rows: [...one.rows, ...Array<string>(one.raise ?? 0).fill(one.hangs ? ' '.repeat(one.rows[0].length) : one.rows[one.rows.length - 1])] }))) {
    const from = rows[0].length;
    const width = chunk.rows[0].length;
    if (chunk.rows.length > height) throw new Error(`${id}, column ${from}: ${chunk.rows.length} rows in a level of ${height}`);
    if (chunk.rows.some((row) => row.length !== width)) throw new Error(`${id}, column ${from}: rows of ${chunk.rows.map((row) => row.length).join(' ')}`);
    for (let i = 0; i < height; i++) rows[i] += chunk.rows[i - (height - chunk.rows.length)] ?? ' '.repeat(width);
    for (const mover of chunk.movers ?? []) movers.push(moved(mover, from, raise));
    for (const [x, y] of chunk.pendulums ?? []) shown.push([x + from, y + raise]);
    places.push({ x: from, look: chunk.look ?? 'plain' });
    for (const wind of chunk.winds ?? []) winds.push({ ...wind, x: wind.x + from, y: wind.y + raise });
    for (const winder of chunk.winders ?? []) winders.push({ ...winder, x: winder.x + from, y: winder.y + raise });
    for (const thing of chunk.things ?? []) things.push({ ...thing, x: thing.x + from, y: thing.y + raise });
  }
  return { id, rows, movers, things, signs: SIGNS, kinds: KINDS, ...(winds.length > 0 && { winds }), ...(winders.length > 0 && { winders }), ...(hush && { hush: { ...hush, shown } }), places };
}

/** A level that goes up: its tiles are put one group after the other, at a height and from a column. */
export function tower(id: string, width: number, height: number, groups: readonly (readonly [y: number, x: number, tiles: string])[]): LevelData {
  const rows = Array.from({ length: height }, () => Array<string>(width).fill(' '));
  for (const [y, x, tiles] of groups) [...tiles].forEach((tile, i) => { rows[height - 1 - y][x + i] = tile; });
  return { id, rows: rows.map((row) => row.join('')), signs: SIGNS, kinds: KINDS };
}
