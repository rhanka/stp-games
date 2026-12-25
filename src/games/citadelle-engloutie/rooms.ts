/** The rooms, as they are drawn: 1 character for 1 metre. `#` stone, `c` a slab that cracks, `~` water, `o` urchins, `W` a wheel, `D` a door that a basin opens, `T` a tablet, `L` a bell, `A` the way in, `Z` the way out. */
import type { LevelData, Mover, Sign } from '../../platform';
import type { Waters } from '../../platform/pools';

export type RoomId = 'seuil' | 'bassins' | 'dalles' | 'puits';
/** Shut until the basin `pool` is `deep`: a float in it lifts the door. The sea does not: it stands on both sides. */
export interface Door { readonly mover: number; readonly pool: number; readonly deep: number }
export interface Room extends LevelData { readonly id: RoomId; readonly waters: Waters; readonly door?: Door;
  /** The sea never comes here: she learns to move. */
  readonly dry?: true;
  /** The sea is low when she comes in; it comes and goes for ever, and it is what carries her up. */
  readonly lift?: true }

const SIGNS: Readonly<Record<string, Sign>> = { '.': {}, '~': {}, c: {}, D: {}, o: { mark: 'urchin' }, W: { mark: 'wheel' }, T: { mark: 'piece' } };
const room = (id: RoomId, rows: readonly string[], waters: Waters = { pools: [], wheels: [] }, door?: Door): Room => ({
  id, rows, waters, door, signs: SIGNS,
  movers: rows.flatMap((row, from) => [...row].flatMap((sign, x): Mover[] => (sign === 'c' || sign === 'D' ? [{ x, y: rows.length - 1 - from, w: 1, h: sign === 'D' ? 2 : 1, every: 1, solid: sign === 'D' }] : []))),
});

export const ROOMS: readonly Room[] = [
  // Weight: a gap that needs no run, then the first height where one has to choose how to come down.
  { ...room('seuil', [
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
  ]), dry: true },
  // Water: it takes a fall, then the wheel sends it to the other side, where it covers the urchins and lifts the door. Who dares jumps over them before it is full.
  room('bassins', [
    '################',
    '#.............##',
    '#.............##',
    '#A............##',
    '###...........##',
    '#.............##',
    '#.....W.........',
    '#....###......DZ',
    '#~~~~###.....###',
    '#~~~~###.....###',
    '#~T~####ooooo###',
    '################',
  ], { pools: [{ x: 1, y: 1, w: 4, h: 3, from: 3 }, { x: 8, y: 1, w: 5, h: 3, from: 0 }], wheels: [{ from: 0, to: 1, speed: 3 }] }, { mover: 0, pool: 1, deep: 2 }),
  // The first two together: a run over slabs that give way ends in a jump of 4 m, and here the wheel empties. What was under the water is the way out.
  room('dalles', [
    '################',
    '#..............#',
    '#..............#',
    '#A...........W.#',
    '####cccc....####',
    '###............#',
    '###......#.....#',
    '###.....##.....#',
    '###~~~~~##.....#',
    '...~~~~~###....#',
    'Z..~~~~~###.T..#',
    '################',
  ], { pools: [{ x: 0, y: 1, w: 8, h: 3, from: 3 }, { x: 10, y: 1, w: 5, h: 6, from: 0 }], wheels: [{ from: 0, to: 1, speed: 5 }] }),
  // The sea as a lift: the way out is at the top, further than any hand. Twice a wall hangs from the vault, and the hole in the vault is on its other side: one crosses under it before the water is there, or waits for the next tide.
  { ...room('puits', [
    '################',
    '#..............#',
    '#...............',
    '#........oo....Z',
    '###..###########',
    '#......#.......#',
    '#......#.......#',
    '#......#.......#',
    '#......#.......#',
    '#..............#',
    '#..............#',
    '#..............#',
    '###########..###',
    '#......#.......#',
    '#......#.......#',
    '#A.....#.......#',
    '###............#',
    '#............###',
    '#..............#',
    '#.........T....#',
    '################',
  ]), lift: true },
];
