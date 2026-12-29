import { createBoardGame } from '../../boards/module';
import type { BoardGame, PieceLook } from '../../boards/types';
import { areaOf, centreOf, layoutOf } from '../../boards/view';
import type { TutorialStep } from '../../core/contract';
import { drawBox } from './box';
import { Breakthrough, SIZE } from './rules';
import { texts } from './texts';
import { drawFlat, drawFlatPiece, readBoard } from './view';
import { drawSolid, drawSolidPiece } from './view3d';

const options = { mode: 'duo' };
const around = (cell: number) => areaOf(SIZE, cell);
const { tutorial: told } = texts;

const tutorial: TutorialStep[] = [
  { text: told.start[0], keys: told.start[1], start: { options }, target: around(51), action: 'then-land' },
  { text: told.advance, start: { options, prepared: '|51' }, target: around(43), action: 'advance' },
  { text: told.capture, start: { options, prepared: '51-43 12-20 43-35 20-28|35' }, target: around(28), action: 'capture' },
  {
    text: told.goal,
    start: { options, prepared: '51-43 11-19 43-35 19-26 35-27 3-11 27-19 11-18 19-11 18-27|11' },
    target: around(3),
    action: 'goal',
  },
];

// Pawns never stack (actual height 0.56); 0.45 keeps 2 * height (0.90) above the mesh and fits 1280 x 720 above 0.45.
const PIECE: PieceLook = { radius: 0.36, height: 0.45, drawFlat: drawFlatPiece, drawSolid: drawSolidPiece };

export const board: BoardGame<Breakthrough> = {
  id: 'la-percee',
  texts,
  size: SIZE,
  upright: { width: 360, height: 360 },
  start: () => new Breakthrough(),
  levels: {
    facile: { depth: 1, nodes: 400, spread: 120, slip: 0.5 },
    moyen: { depth: 2, nodes: 1800, spread: 30, slip: 0.12 },
    difficile: { depth: 4, nodes: 10_000, spread: 0, slip: 0 },
  },
  ask: () => texts.move,
  plate: (position, side) => {
    if (side === 0) readBoard(position);
    return texts.left(position.count[side]);
  },
  why: (position, move) => {
    if (position.isWinMove(move)) return texts.winsMove;
    return position.isCapture(move) ? texts.takes : texts.pushes;
  },
  achieves: (position, move) => {
    const done: string[] = ['advance'];
    if (position.isCapture(move)) done.push('capture');
    if (position.isWinMove(move)) done.push('goal');
    return done;
  },
  shows: () => false,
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
      for (const cell of [51, 43, 12, 20, 43, 35, 20, 28, 35, 28, 11, 19, 50, 42]) {
        const { x, y } = centreOf(SIZE, layout, cell);
        tap(x, y);
        wait(0.45);
      }
    },
  },
};

export default createBoardGame(board);
