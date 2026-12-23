/** Le dernier pion: each jump takes a peg away, and one has to be left. The engine of the tiles does the rest: docs/TILES.md */
import { createTileGame, type PlayRules, type Step } from '../../tiles/game';
import type { Board } from '../../tiles/rules';
import { upright } from '../../tiles/layout';
import { drawBox } from './box';
import { DAYS, LEVELS } from './levels';
import { isPeg, type Jump, lastOf, type Pegs, pegsOf } from './rules';
import { texts } from './texts';
import { drawCrown } from './view2d';
import { pegsView } from './view3d';

const LEAP = 0.34;

export function rulesOf(board: Board): PlayRules & Pegs {
  const pegs = pegsOf(board);
  /** The same peg again costs nothing. */
  const step = (state: string, jump: Jump): Step => ({ to: pegs.jump(state, jump), counts: jump.from !== lastOf(state), time: LEAP, sound: 'capture' });
  /** The jumps of one peg that lead from a position to another. */
  const chain = (state: string, to: string): Jump[] => {
    const go = (now: string, from: number): Jump[] | null => {
      for (const jump of pegs.jumps(now, from)) {
        const next = pegs.jump(now, jump);
        if (next === to) return [jump];
        const rest = go(next, jump.to);
        if (rest) return [jump, ...rest];
      }
      return null;
    };
    for (let cell = 0; cell < board.tiles.length; cell++) {
      const found = isPeg(state, cell) ? go(state, cell) : null;
      if (found) return found;
    }
    return [];
  };
  return {
    ...pegs,
    swipe(state, dir, cell) {
      const jump = cell >= 0 ? pegs.way(cell, dir) : null;
      return jump && pegs.jumps(state, cell).includes(jump) ? step(state, jump) : null;
    },
    tap(state, cell, chosen) {
      if (!pegs.isHole(cell)) return { chosen: -1 };
      if (isPeg(state, cell)) return { chosen: cell === chosen ? -1 : cell };
      const here = pegs.jumps(state).filter(({ to }) => to === cell);
      // Without a peg chosen, a hole that only one can reach is clear enough.
      const jump = here.find(({ from }) => from === chosen) ?? (chosen < 0 && here.length === 1 ? here[0] : undefined);
      return jump ? { steps: [step(state, jump)] } : { chosen: -1 };
    },
    follow: (state) => (pegs.jumps(state, lastOf(state)).length > 0 ? lastOf(state) : -1),
    steps(state, to) {
      let now = state;
      return chain(state, to).map((jump) => {
        const one = step(now, jump);
        now = one.to;
        return one;
      });
    },
    pointer(state, to) {
      const [{ from, to: end }] = chain(state, to);
      return [from, end];
    },
    nameOf(state, cell, chosen) {
      const { tiles } = texts;
      if (!pegs.isHole(cell)) return tiles.none;
      if (isPeg(state, cell)) return cell === chosen ? tiles.chosen : tiles.peg;
      return 'xO'.includes(board.tiles[cell]) ? tiles.star : tiles.hole;
    },
  };
}

const FIRST = '_..._/...../.oo../...../_..._|1';
const size = 352 / 5.64;
const cell = (column: number, row: number) => ({ x: 180 + (column - 2.5) * size, y: 253 + (row - 2.5) * size, width: size, height: size });
const { tutorial } = texts;

export default createTileGame({
  meta: {
    id: 'dernier-pion',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: [...texts.rules],
    categories: ['reflexion'],
    educational: true,
    tutorial: [
      { ...tutorial[0], start: { prepared: FIRST }, target: cell(1, 2), action: 'choose' },
      { ...tutorial[1], start: { prepared: FIRST }, target: cell(3, 2), action: 'move' },
      { ...tutorial[2], start: { prepared: '_..._/.o.../.oo../...../_..._|2|0000001000000100000000000=' }, target: upright.buttons.undo, action: 'undo' },
      { ...tutorial[3], start: { prepared: FIRST }, target: upright.buttons.hint, action: 'hint' },
    ],
  },
  levels: LEVELS,
  days: DAYS,
  chapters: texts.chapters,
  counted: texts.counted,
  aim: texts.aim,
  advice: texts.advice,
  rulesOf,
  viewOf: (board, rules) => pegsView(board, rules as ReturnType<typeof rulesOf>),
  cursor: true,
  reward: drawCrown,
  cover: { area: { x: 0, y: 64, size: 360 }, play: ({ wait }) => wait(0.1), box: drawBox },
});
