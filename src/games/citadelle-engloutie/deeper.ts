/** The rooms under the first one. */
import { FIRST, type Room, room } from './rooms';

export const DEEPER: readonly Room[] = [
  // Water: it takes a fall, then the wheel sends it to the other side, where it covers the urchins and lifts the door. Who dares jumps over them before it is full.
  // The door is at the very edge of the basin: with a ledge before it, whoever swam there without the wheel would stay on it, shut in, until the sea came back.
  room('bassins', [
    '################',
    '#............###',
    '#............###',
    '#A...........###',
    '###..........###',
    '#............###',
    '#.....W.........',
    '#....###.....D.Z',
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
  // The first spray passes above even a jump. Cross the next between blows, then come back under one on bent knees.
  // The last mouth looks across a running jump. The ebb uncovers it. Miss the jump and the step on the left leads back to the run.
  { ...room('souffle', [
    '################',
    '#..............#',
    '#..............#',
    '#..............#',
    '#A.............#',
    '#############..#',
    '#..............#',
    '#..............#',
    '#..............#',
    '#..#############',
    '#..............#',
    '#...............',
    '#..............Z',
    '######....######',
    '######....######',
    '#######.T.######',
    '################',
  ]), jets: [
    { mouth: 1.3, fan: 4.3, y: 15.2 },
    { mouth: 11.5, fan: 8.5, y: 13.36 },
    { mouth: 6, fan: 10, y: 9.45 },
    { mouth: 10, fan: 6, y: 5.45 },
  ] },
];
/** For the tests: all of them, in the order of the way down. */
export const ROOMS: readonly Room[] = [FIRST, ...DEEPER];
