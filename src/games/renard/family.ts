import type { BoardGame, Step } from '../../boards/types';
import { centreOf, layoutOf } from '../../boards/view';
import type { TutorialStep } from '../../core/contract';
import { drawBox } from './box';
import { piece } from './pieces';
import { ground } from './place';
import { Chase, EATEN, EATEN_EASY, SIZE, isJump, isPlace } from './rules';
import { texts } from './texts';
import { drawFlat } from './view';
import { drawSolid } from './view3d';

const options = { mode: 'duo' }; // no move of the computer between two steps
/** Around a place of the 2D board. */
const around = (cell: number) => {
  const layout = layoutOf(SIZE);
  const { x, y } = centreOf(SIZE, layout, cell);
  return { x: x - layout.cell / 2, y: y - layout.cell / 2, width: layout.cell, height: layout.cell };
};
const { tutorial: told } = texts;
const tutorial: TutorialStep[] = [
  { text: told.fox[0], keys: told.fox[1], start: { options }, target: around(31), action: 'move' },
  { text: told.jump, start: { options, prepared: '24-31 16-23 31-24 28-29' }, target: around(22), action: 'take' },
  { text: told.goose, start: { options, prepared: '24-31|17' }, target: around(24), action: 'move' },
  { text: told.guard, start: { options, prepared: '24-31 16-23 31-24|15' }, target: around(22), action: 'guard' },
];

/** The last turns before the fox gets away are counted aloud. */
const WARNED = 5;

/** True when this move of a goose leaves the fox nothing to jump. */
const guards = (position: Chase, move: number): boolean => {
  if (position.turn === 0 || position.threats() === 0) return false;
  position.play(move);
  const left = position.threats();
  position.undo();
  return left === 0;
};

export const board: BoardGame<Chase> = {
  id: 'renard',
  texts,
  size: SIZE,
  isCell: isPlace,
  // Easier at the first level, on the side of the player only: two more geese, or fewer of them to catch. Measured in docs/BOARD_FAMILY.md.
  start: (rival) => (rival?.level === 'facile' ? new Chase(rival.side === 0, rival.side === 0 ? EATEN : EATEN_EASY) : new Chase()),
  // The fox, then the geese: they are not alike, so neither is what makes them strong.
  levels: {
    facile: [{ depth: 1, nodes: 2000, spread: 30, slip: 1 }, { depth: 1, nodes: 2000, spread: 30, slip: 0.35 }],
    moyen: [{ depth: 1, nodes: 2000, spread: 30, slip: 0.5 }, { depth: 2, nodes: 6000, spread: 20, slip: 0.15 }],
    difficile: [{ depth: 14, nodes: 80_000, spread: 0, slip: 0 }, { depth: 4, nodes: 20_000, spread: 12, slip: 0.05 }],
  },
  ask({ turn, left }, done: readonly Step[]) {
    const last = done.at(-1)?.does;
    if (last === 'land') return texts.again;
    if (left <= WARNED) return turn === 0 ? texts.hold(left) : texts.hurry(left);
    return turn === 0 ? texts.fox : last === 'lift' ? texts.walk : texts.goose;
  },
  plate: (position, side) => (side === 0 ? texts.eaten(position.eaten, position.enough) : texts.geese(position.geese)),
  why: (position, move) => (isJump(move) ? texts.eats : guards(position, move) ? texts.guards : ''),
  achieves: (position, move) => (isJump(move) ? ['take'] : guards(position, move) ? ['guard'] : []),
  drawFlat,
  drawSolid,
  ground,
  piece,
  tutorial,
  cover: {
    box: drawBox,
    options: { mode: 'duo' },
    area: { x: 10, y: 58, size: 340 },
    play({ tap, wait }) {
      const layout = layoutOf(SIZE);
      for (const cell of [24, 31, 16, 23]) {
        const { x, y } = centreOf(SIZE, layout, cell);
        tap(x, y);
        wait(0.8);
      }
    },
  },
};
