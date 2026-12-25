/** The rooms, as they are drawn: 1 character for 1 metre. `#` stone, `c` a slab that cracks, `~` water, `o` urchins, `W` a wheel, `T` a tablet, `L` a bell, `A` the way in, `Z` the way out. */
import type { LevelData, Mover, Sign } from '../../platform';
import type { Waters } from '../../platform/pools';

export type RoomId = 'seuil' | 'bassins';
export interface Room extends LevelData { readonly id: RoomId; readonly waters: Waters }

const SIGNS: Readonly<Record<string, Sign>> = { '.': {}, '~': {}, c: {}, o: { mark: 'urchin' }, W: { mark: 'wheel' }, T: { mark: 'piece' } };
const room = (id: RoomId, rows: readonly string[], waters: Waters = { pools: [], wheels: [] }): Room => ({
  id, rows, waters, signs: SIGNS,
  movers: rows.flatMap((row, from) => [...row].flatMap((sign, x): Mover[] => (sign === 'c' ? [{ x, y: rows.length - 1 - from, w: 1, h: 1, every: 1 }] : []))),
});

export const ROOMS: readonly Room[] = [
  // Weight: a gap that needs no run, then the first height where one has to choose how to come down.
  room('seuil', [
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
  ]),
  // Water: it takes a fall, then it covers the urchins once the wheel has sent it there.
  room('bassins', [
    '################',
    '#..............#',
    '#..............#',
    '#A.............#',
    '###............#',
    '#..............#',
    '#......W........',
    '#.....###......Z',
    '#~~~~~###.....##',
    '#~~~~~###.....##',
    '#~T~~####ooooo##',
    '################',
  ], { pools: [{ x: 1, y: 1, w: 5, h: 3, from: 3 }, { x: 9, y: 1, w: 5, h: 3, from: 0 }], wheels: [{ from: 0, to: 1, speed: 4 }] }),
];
