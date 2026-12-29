import type { BoardGame, Side, Step } from '../../boards/types';
import { areaOf, centreOf, layoutOf } from '../../boards/view';
import type { TutorialStep } from '../../core/contract';
import { drawBox } from './box';
import { tiles } from './pads';
import { piece } from './pieces';
import { ground } from './place';
import { AROUND, Pond, SIZE, partsOf } from './rules';
import { texts } from './texts';
import { drawSolid } from './view3d';

const options = { mode: 'duo' }; // no move of the computer between two steps
const around = (cell: number) => areaOf(SIZE, cell);
const { tutorial: told } = texts;
const tutorial: TutorialStep[] = [
  { text: told.hop[0], keys: told.hop[1], start: { options }, target: around(38), action: 'then-sink' },
  { text: told.sink, start: { options, prepared: '|45-38' }, target: around(10), action: 'near' },
  { text: told.win, start: { options, prepared: '45-38-10 3-11-44 38-31-17 11-18-32 31-24-19 18-11-23 24-18-3 11-4-12|18-11' }, target: around(5), action: 'win' },
];

/** The hops of each frog once this move is played. */
const after = (position: Pond, move: number): readonly [mine: number, theirs: number] => {
  const { turn } = position;
  position.play(move);
  const hops = [position.hops(turn), position.hops(turn === 0 ? 1 : 0)] as const;
  position.undo();
  return hops;
};

/** The hops of a side, with a frog that has hopped and has not sunk a pad yet. */
const hopsNow = (position: Pond, side: Side, done: readonly Step[]): number => {
  const [from, to] = [done[0]?.cell, done[1]?.cell];
  if (to === undefined) return position.hops(side);
  return AROUND[side === position.turn ? to : position.frogs[side]].filter((cell) => cell !== to && (cell === from || position.isFree(cell))).length;
};

export const board: BoardGame<Pond> = {
  id: 'mare',
  texts,
  size: SIZE,
  upright: { width: 360, height: 360 },
  start: () => new Pond(),
  levels: {
    facile: { depth: 1, nodes: 2000, spread: 60, slip: 0.4 },
    moyen: { depth: 2, nodes: 6000, spread: 20, slip: 0.2 },
    difficile: { depth: 12, nodes: 60_000, spread: 0, slip: 0 },
  },
  ask: (_, done) => (done.length > 1 ? texts.sink : texts.hop),
  plate: (position, side, done) => texts.hops(hopsNow(position, side, done)),
  why(position, move) {
    const [mine, theirs] = after(position, move);
    return theirs === 0 ? texts.wins : texts.why(mine, theirs);
  },
  achieves(position, move) {
    const { sunk } = partsOf(move);
    return [...(AROUND[position.frogs[position.turn === 0 ? 1 : 0]].includes(sunk) ? ['near'] : []), ...(after(position, move)[1] === 0 ? ['win'] : [])];
  },
  // In 2D the water is with the garden. The pads leave one by one.
  drawFlat: () => {},
  drawSolid,
  tiles,
  ground,
  piece,
  tutorial,
  cover: {
    box: drawBox,
    options: { mode: 'duo' },
    area: { x: 10, y: 58, size: 340 },
    play({ tap, wait }) {
      const layout = layoutOf(SIZE);
      for (const cell of [38, 10]) {
        const { x, y } = centreOf(SIZE, layout, cell);
        tap(x, y);
        wait(0.8);
      }
    },
  },
};
