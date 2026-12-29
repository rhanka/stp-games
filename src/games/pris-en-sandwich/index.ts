import { createBoardGame } from '../../boards/module';
import type { BoardGame, PieceLook } from '../../boards/types';
import { areaOf, centreOf, layoutOf } from '../../boards/view';
import type { TutorialStep } from '../../core/contract';
import { drawBox } from './box';
import { isCentre, Sandwich, SIZE } from './rules';
import { texts } from './texts';
import { drawFlat, drawFlatPiece, readBoard } from './view';
import { courtyardGround, drawSolid, drawSolidPiece } from './view3d';

const options = { mode: 'duo' };
const around = (cell: number) => areaOf(SIZE, cell);
const { tutorial: told } = texts;

const tutorial: TutorialStep[] = [
  { text: told.start[0], keys: told.start[1], start: { options }, target: around(42), action: 'then-land' },
  { text: told.slide, start: { options, prepared: '|42' }, target: around(26), action: 'slide' },
  { text: told.capture, start: { options, prepared: '42-26 21-19 45-44 19-27|44' }, target: around(28), action: 'capture' },
  { text: told.safe, start: { options, prepared: '42-26 18-17 45-43 21-19|26' }, target: around(18), action: 'safe' },
  { text: told.corner, start: { options, prepared: '56-16 1-9 57-17 9-10 16-8 10-11|17' }, target: around(1), action: 'corner' },
];

// Wide-screen 2D field share (WIDE_HEIGHT = 460, FRAME = 9, VIEW_BUTTONS = 66, MARGIN = 12):
// - 1280 x 800: stage 1256x776, logical 744.5x460, free 495.8x452 -> 452x452 / (744.5*460) = 0.597
// - 1280 x 720: stage 1256x696, logical 830.1x460, free 564.1x452 -> 452x452 / (830.1*460) = 0.535
// - 1024 x 768: stage 1000x744, logical 618.3x460, free 380.3x452 -> 380.3x380.3 / (618.3*460) = 0.509
// All three exceed 0.47; in 3D the low stone height (0.24) keeps framing even larger.
const PIECE: PieceLook = { radius: 0.40, height: 0.24, drawFlat: drawFlatPiece, drawSolid: drawSolidPiece };

export const board: BoardGame<Sandwich> = {
  id: 'pris-en-sandwich',
  texts,
  size: SIZE,
  upright: { width: 360, height: 360 },
  start: () => new Sandwich(),
  levels: {
    facile: { depth: 1, nodes: 180, spread: 45, slip: 0.25 },
    moyen: { depth: 3, nodes: 2400, spread: 18, slip: 0.08 },
    difficile: { depth: 6, nodes: 14_000, spread: 4, slip: 0 },
  },
  ask: (_position, done) => (done.length === 0 ? texts.move : texts.land),
  plate: (position, side) => {
    if (side === 0) readBoard(position);
    return texts.left(position.count[side]);
  },
  why: (position, move) => {
    if (position.isWinMove(move)) return texts.winsMove;
    const caps = position.captureCount(move);
    if (caps > 0) {
      if (position.isCornerCapture(move) && caps === 1) return texts.cornerTake;
      return caps === 1 ? texts.takesOne : texts.takesMany(caps);
    }
    if (position.isSelfInserted(move)) return texts.safeBetween;
    return isCentre(move & 63) ? texts.pushes : texts.repositions;
  },
  achieves: (position, move) => {
    const done: string[] = ['slide'];
    if (position.captureCount(move) > 0) done.push('capture');
    if (position.isCornerCapture(move)) done.push('corner');
    if (position.isSelfInserted(move)) done.push('safe');
    return done;
  },
  shows: () => false,
  piece: PIECE,
  ground: courtyardGround,
  drawFlat,
  drawSolid,
  tutorial,
  cover: {
    box: drawBox,
    options: { mode: 'duo' },
    area: { x: 10, y: 58, size: 340 },
    play({ tap, wait }) {
      const layout = layoutOf(SIZE);
      for (const cell of [42, 26, 21, 19, 45, 44, 19, 27, 44, 28]) {
        const { x, y } = centreOf(SIZE, layout, cell);
        tap(x, y);
        wait(0.45);
      }
    },
  },
};

export default createBoardGame(board);
