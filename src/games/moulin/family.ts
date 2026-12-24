import type { BoardGame, Step } from '../../boards/types';
import type { TutorialStep } from '../../core/contract';
import { centreOf, layoutOf } from '../../boards/view';
import { Morris, SIZE, isPoint, partsOf } from './rules';
import { texts } from './texts';
import { drawFlat } from './view';
import { drawBox } from './box';
import { ground } from './place';
import { drawSolid } from './view3d';

const options = { mode: 'duo' }; // no move of the computer between two steps
/** Around a point of the 2D board. */
const around = (cell: number) => {
  const layout = layoutOf(SIZE);
  const { x, y } = centreOf(SIZE, layout, cell);
  return { x: x - layout.cell / 2, y: y - layout.cell / 2, width: layout.cell, height: layout.cell };
};
const { tutorial: told } = texts;
const tutorial: TutorialStep[] = [
  { text: told.place[0], keys: told.place[1], start: { options }, target: around(17), action: 'move' },
  { text: told.mill, start: { options, prepared: '17 0 16 48' }, target: around(18), action: 'then-take' },
  { text: told.take, start: { options, prepared: '17 0 16 48|18' }, target: around(0), action: 'take' },
  { text: told.block, start: { options, prepared: '17 0 48 3' }, target: around(6), action: 'block' },
  { text: told.slide, start: { options, prepared: '31 32 22 48 40 27 26 45 30 0 3 18 38 12 17 10 21 23' }, target: around(22), action: 'then-take' },
];

export const board: BoardGame<Morris> = {
  id: 'moulin',
  texts,
  size: SIZE,
  isCell: isPoint,
  start: () => new Morris(),
  levels: {
    facile: { depth: 1, nodes: 2000, spread: 30, slip: 0.5 },
    moyen: { depth: 2, nodes: 4000, spread: 40, slip: 0.3 },
    difficile: { depth: 14, nodes: 80_000, spread: 0, slip: 0 },
  },
  ask: ({ hands, counts, turn }, done: readonly Step[]) => {
    const last = done.at(-1)?.does;
    if (last === 'place' || last === 'land') return texts.take;
    if (last === 'lift') return counts[turn] > 3 ? texts.slide : texts.fly;
    return hands[turn] > 0 ? texts.place : texts.choose;
  },
  plate: ({ hands, counts }, side) => (hands[side] > 0 ? texts.inHand(hands[side]) : texts.onBoard(counts[side])),
  why(position, move) {
    const { from, to } = partsOf(move);
    if (position.closes(position.turn + 1, to, from)) return texts.closes;
    return position.closes(2 - position.turn, to) ? texts.blocks : '';
  },
  achieves(position, move) {
    const { from, to } = partsOf(move);
    const done: string[] = [];
    if (position.closes(position.turn + 1, to, from)) done.push('take');
    if (position.closes(2 - position.turn, to)) done.push('block');
    return done;
  },
  // Where to begin: afterwards, everyone knows.
  shows: ({ counts }) => counts[0] + counts[1] < 2,
  drawFlat,
  drawSolid,
  ground,
  tutorial,
  cover: {
    box: drawBox,
    options: { mode: 'duo' },
    area: { x: 10, y: 58, size: 340 },
    play({ tap, wait }) {
      const layout = layoutOf(SIZE);
      for (const cell of [17, 16, 10, 24, 18, 12, 38, 3, 31, 22, 32]) {
        const { x, y } = centreOf(SIZE, layout, cell);
        tap(x, y);
        wait(0.8);
      }
    },
  },
};
