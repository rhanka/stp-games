import type { BoardGame, PieceLook, Step } from '../../boards/types';
import { areaOf, centreOf, layoutOf } from '../../boards/view';
import type { TutorialStep } from '../../core/contract';
import { drawBox } from './box';
import { KingEscape, SIZE } from './rules';
import { texts } from './texts';
import { drawFlat, drawFlatPiece } from './view';
import { drawSolid, drawSolidPiece, ground } from './view3d';

const options = { mode: 'duo' };
const around = (cell: number) => areaOf(SIZE, cell);
const { tutorial: told } = texts;

const tutorial: TutorialStep[] = [
  { text: told.start[0], keys: told.start[1], start: { options }, target: around(10), action: 'then-land' },
  { text: told.slide, start: { options, prepared: '|10' }, target: around(12), action: 'slide' },
  { text: told.capture, start: { options, prepared: '22-15 17-16|10' }, target: around(17), action: 'capture' },
  { text: told.cornerCapture, start: { options, prepared: '3-2 17-19 10-9 19-5|2' }, target: around(4), action: 'corner-capture' },
  { text: told.kingCapture, start: { options, prepared: '10-12 17-18 38-36 31-32 3-17 18-20|45' }, target: around(31), action: 'king-capture' },
  { text: told.escape, start: { options, prepared: '10-12 17-16 3-2 24-3 38-37|3' }, target: around(6), action: 'escape' },
];

// Height 0.35 keeps 2 * height (0.70) covering the crowned king (0.6975) so 3D framing clears 45 %.
const PIECE: PieceLook = { radius: 0.36, height: 0.35, drawFlat: drawFlatPiece, drawSolid: drawSolidPiece };

export const board: BoardGame<KingEscape> = {
  id: 'le-roi-s-echappe',
  texts,
  size: SIZE,
  upright: { width: 360, height: 360 },
  start: () => new KingEscape(),
  // Besiegers (side 0), then king (side 1): calibrated pairs for fair chances from either side at each level.
  levels: {
    facile: [
      { depth: 1, nodes: 1200, spread: 80, slip: 0.6 },
      { depth: 1, nodes: 1200, spread: 80, slip: 0.55 },
    ],
    moyen: [
      { depth: 2, nodes: 4500, spread: 30, slip: 0.3 },
      { depth: 2, nodes: 4500, spread: 28, slip: 0.2 },
    ],
    difficile: [
      { depth: 4, nodes: 24_000, spread: 6, slip: 0 },
      { depth: 4, nodes: 24_000, spread: 6, slip: 0 },
    ],
  },
  ask: (_, done: readonly Step[]) => (done.at(-1)?.does === 'lift' ? texts.land : texts.pick),
  plate: (position, side) => texts.left(position.count[side]),
  why: (position, move) => {
    if (position.escapesCorner(move)) return texts.escapes;
    if (position.takesKing(move)) return texts.takesKing;
    if (position.capturesCount(move) > 0) return texts.takes;
    if (position.guardsCorner(move)) return texts.blocks;
    if (position.threatensKing(move)) return texts.threatens;
    return '';
  },
  achieves: (position, move) => {
    const done: string[] = ['slide'];
    if (position.capturesCount(move) > 0) done.push('capture');
    if (position.capturesAgainstCorner(move)) done.push('corner-capture');
    if (position.takesKing(move)) done.push('king-capture');
    if (position.escapesCorner(move)) done.push('escape');
    return done;
  },
  shows: () => false,
  ground,
  piece: PIECE,
  drawFlat,
  drawSolid,
  tutorial,
  cover: {
    box: drawBox,
    options: { mode: 'duo' },
    area: { x: 10, y: 58, size: 340 },
    play({ tap, wait }) {
      const layout = layoutOf(SIZE);
      for (const cell of [10, 12, 17, 16, 3, 2, 24, 3]) {
        const { x, y } = centreOf(SIZE, layout, cell);
        tap(x, y);
        wait(0.5);
      }
    },
  },
};
