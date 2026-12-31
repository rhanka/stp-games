import { createBoardGame } from '../../boards/module';
import type { BoardGame, PieceLook } from '../../boards/types';
import { areaOf, centreOf, layoutOf } from '../../boards/view';
import type { TutorialStep } from '../../core/contract';
import { drawBox } from './box';
import { Nested, SIZE } from './rules';
import { texts } from './texts';
import { drawFlat, drawFlatPiece, readBoard } from './view';
import { drawSolid, drawSolidPiece } from './view3d';

const options = { mode: 'duo' };
const around = (cell: number) => areaOf(SIZE, cell);
const { tutorial: told } = texts;

const tutorial: TutorialStep[] = [
  { text: told.start[0], keys: told.start[1], start: { options }, target: around(40), action: 'move' },
  { text: told.forced, start: { options, prepared: '40' }, target: around(30), action: 'forced' },
  { text: told.win, start: { options, prepared: '0 10 30 11 34 3 1 4 5 6' }, target: around(2), action: 'win-sub' },
  { text: told.free, start: { options, prepared: '0 10 30 11 34 3 1 4 5 6 2 15 27' }, target: around(40), action: 'free' },
];

const PIECE: PieceLook = { radius: 0.39, height: 0.18, drawFlat: drawFlatPiece, drawSolid: drawSolidPiece };

export const board: BoardGame<Nested> = {
  id: 'le-morpion-gigogne',
  texts,
  size: SIZE,
  upright: { width: 360, height: 504 },
  start: () => new Nested(),
  levels: {
    facile: { depth: 1, nodes: 1000, spread: 80, slip: 0.55 },
    moyen: { depth: 2, nodes: 2500, spread: 20, slip: 0.15 },
    difficile: { depth: 8, nodes: 12_000, spread: 0, slip: 0 },
  },
  ask: (position) => (position.forced === -1 ? texts.free : texts.place),
  plate: (position, side) => {
    if (side === 0) readBoard(position);
    return texts.inPlay(position.won[side]);
  },
  why: (position, move) => {
    if (position.winsSub(move)) return texts.winsSub;
    if (position.blocksSub(move)) return texts.blocksSub;
    return position.sendsFree(move) ? texts.sendsFree : '';
  },
  achieves: (position, move) => {
    const done: string[] = [position.forced === -1 ? 'free' : 'forced'];
    if (position.winsSub(move)) done.push('win-sub');
    return done;
  },
  shows: () => true,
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
      for (const cell of [9, 27, 10, 30, 11, 34, 12, 28, 13]) {
        const { x, y } = centreOf(SIZE, layout, cell);
        tap(x, y);
        wait(0.6);
      }
    },
  },
};

export default createBoardGame(board);
