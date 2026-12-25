/** A level is made of pieces side by side: each one has its rows, from its highest one down to the ground, and its own things, counted from its left side. */
import type { LevelData, Mover, Placed, Sign } from '../../platform';

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export interface Chunk { readonly rows: readonly string[]; readonly movers?: readonly Mover[]; readonly things?: readonly Placed[] }

export const SIGNS: Readonly<Record<string, Sign>> = { K: { mark: 'key' } };

export function join(id: string, height: number, chunks: readonly Chunk[]): LevelData {
  const rows = Array<string>(height).fill('');
  const movers: Mover[] = [];
  const things: Placed[] = [];
  for (const chunk of chunks) {
    const from = rows[0].length;
    const width = chunk.rows[0].length;
    for (let i = 0; i < height; i++) rows[i] += chunk.rows[i - (height - chunk.rows.length)] ?? ' '.repeat(width);
    for (const mover of chunk.movers ?? []) movers.push({ ...mover, x: mover.x + from });
    for (const thing of chunk.things ?? []) things.push({ ...thing, x: thing.x + from });
  }
  return { id, rows, movers, things, signs: SIGNS, kinds: { scarabee: { w: 1, h: 0.75, speed: 1.6, careful: true, top: 'ends' } } };
}
