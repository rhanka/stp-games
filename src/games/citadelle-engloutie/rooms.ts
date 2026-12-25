import type { Jet } from './breath';
/** The rooms, as they are drawn: 1 character for 1 metre. `#` stone, `c` a slab that cracks, `~` water, `o` urchins, `W` a wheel, `D` a door that a basin opens, `T` a tablet, `L` a bell, `A` the way in, `Z` the way out. */
import type { LevelData, Mover, Sign } from '../../platform';
import type { Waters } from '../../platform/pools';

export type RoomId = 'seuil' | 'bassins' | 'dalles' | 'puits' | 'souffle';
/** Shut until the basin `pool` is `deep`: a float in it lifts the door. The sea does not: it stands on both sides. */
export interface Door { readonly mover: number; readonly pool: number; readonly deep: number }
export interface Room extends LevelData { readonly id: RoomId; readonly waters: Waters; readonly door?: Door;
  readonly jets?: readonly Jet[];
  /** The sea never comes here: she learns to move. */
  readonly dry?: true;
  /** The sea is low when she comes in; it comes and goes for ever, and it is what carries her up. */
  readonly lift?: true }

const SIGNS: Readonly<Record<string, Sign>> = { '.': {}, '~': {}, c: {}, D: {}, o: { mark: 'urchin' }, W: { mark: 'wheel' }, T: { mark: 'piece' } };
export const room = (id: RoomId, rows: readonly string[], waters: Waters = { pools: [], wheels: [] }, door?: Door): Room => ({
  id, rows, waters, door, signs: SIGNS,
  movers: rows.flatMap((row, from) => [...row].flatMap((sign, x): Mover[] => (sign === 'c' || sign === 'D' ? [{ x, y: rows.length - 1 - from, w: 1, h: sign === 'D' ? 2 : 1, every: 1, solid: sign === 'D' }] : []))),
});

/** The way down. The first room is in the game, the others come with later.ts: deeper.ts. */
export const ROAD: readonly RoomId[] = ['seuil', 'bassins', 'dalles', 'puits', 'souffle'];
/** Weight: a gap that needs no run, then the first height where one has to choose how to come down. */
export const FIRST: Room = { ...room('seuil', [
  '#..........#####',
  '#..............#',
  '#A.............#',
  '#####..####....#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#.....####ccc###',
  '#..............#',
  '#...............',
  '#L.............Z',
  '################',
]), dry: true };
