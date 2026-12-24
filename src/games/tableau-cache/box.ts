/** The box of the shelf: a balloon that shows tile after tile in its frame, and the last tiles on their way. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [FRAME, BED, CLAY] = ['#8a4f2c', '#5d4436', '#c4693f'];
const TILES: Readonly<Record<string, string>> = { c: '#9ad4ee', r: '#d8402f', y: '#f6c63f', n: '#8a5a37' };
/** A point: its tile is not there yet. */
const PICTURE = ['ccryrcc', 'crryrrc', 'rryyyrr', 'rryyyr.', 'crryr..', 'ccryr..', 'ccncn..', 'ccnnn..'];
const SIZE = [0.19, 0.19, 0.1] as const;

export function box({ room, block, ball, turned, group }: BoxKit): void {
  room({ ground: '#2f8078', far: '#174a50', eye: [0.75, 2, 5.2], at: [0.12, 0.88, 0] });
  const tile = (letter: string) => ({ color: TILES[letter], gloss: 0.65 });
  block([-0.1, 1, -0.04], [1.5, 1.7, 0.1], BED);
  for (const side of [-1, 1]) {
    block([-0.1 + side * 0.78, 1, 0], [0.16, 1.92, 0.26], FRAME, 0.04);
    block([-0.1, 1 + side * 0.88, 0], [1.72, 0.16, 0.26], FRAME, 0.04);
  }
  PICTURE.forEach((row, y) => [...row].forEach((letter, x) => {
    if (letter !== '.') block([-0.7 + x * 0.2, 1.7 - y * 0.2, 0.05], SIZE, tile(letter), 0.03);
  }));
  // Two tiles in the air, and the bowl that they come from.
  group({ at: [0.72, 1.2, 0.5], turn: [10, -25, 20] }, () => block([0, 0, 0], SIZE, tile('r'), 0.03));
  group({ at: [0.98, 0.86, 0.66], turn: [-20, 20, -25] }, () => block([0, 0, 0], SIZE, tile('c'), 0.03));
  turned([0.86, 0, 0.75], [[0, 0], [0.2, 0], [0.24, 0.05], [0.36, 0.26], [0.38, 0.36], [0.33, 0.36], [0.3, 0.27], [0, 0.25]], CLAY);
  for (const [x, z, letter] of [[0.76, 0.72, 'y'], [0.96, 0.7, 'c'], [0.87, 0.9, 'r']] as const) block([x, 0.33, z], [0.19, 0.12, 0.19], tile(letter), 0.03);
  ball([-0.1, 2, 0], 0.09, '#e9b64c');
}
