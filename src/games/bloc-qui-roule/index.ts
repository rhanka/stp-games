/** Le bloc qui roule: a block of two cubes that tips over its edges. The engine of the tiles does the rest: docs/TILES.md */
import { createTileGame, type PlayRules, type Step } from '../../tiles/game';
import { upright } from '../../tiles/layout';
import { type Board, type Dir, DIRS, DX, DY } from '../../tiles/rules';
import { drawBox } from './box';
import { DAYS, LEVELS } from './levels';
import { blockOf, type Garden, gardenOf } from './rules';
import { texts } from './texts';
import { drawBloom } from './view2d';
import { gardenView } from './view3d';

const ROLL = 0.24;

export function rulesOf(board: Board): PlayRules & Garden {
  const garden = gardenOf(board);
  const { width } = board;
  const step = (state: string, dir: Dir): Step | null => {
    const to = garden.roll(state, dir);
    if (!to) return null;
    const isPressed = blockOf(to).turned !== blockOf(state).turned;
    return { to, dir, counts: true, time: ROLL, sound: isPressed ? 'flip' : 'move' };
  };
  const wayTo = (state: string, to: string) => DIRS.find((dir) => garden.roll(state, dir) === to)!;
  return {
    ...garden,
    swipe: step,
    tap(state, cell) {
      const under = garden.under(state);
      if (under.includes(cell)) return null;
      const middle = (of: (one: number) => number) => under.reduce((sum, one) => sum + of(one), 0) / under.length;
      const [dx, dy] = [(cell % width) - middle((one) => one % width), Math.floor(cell / width) - middle((one) => Math.floor(one / width))];
      // Towards the tile, by the longer side.
      const roll = step(state, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
      return roll && { steps: [roll] };
    },
    steps: (state, to) => [step(state, wayTo(state, to))!],
    pointer(state, to) {
      const dir = wayTo(state, to);
      const ahead = (one: number) => (one % width) * DX[dir] + Math.floor(one / width) * DY[dir];
      const [before, after] = [garden.under(state), garden.under(to)].map((cells) => [...cells].sort((a, b) => ahead(b) - ahead(a)));
      return [before[0], after[0]];
    },
  };
}

const [FIRST, LYING] = ['...../...../p..x./...../.....|2', '...../...../p..x./...../.....|2|;h0'];
const size = 352 / 5.64;
const cell = (column: number, row: number) => ({ x: 180 + (column - 2.5) * size, y: 253 + (row - 2.5) * size, width: size, height: size });
const { tutorial } = texts;

export default createTileGame({
  meta: {
    id: 'bloc-qui-roule',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: [...texts.rules],
    categories: ['reflexion'],
    educational: true,
    tutorial: [
      { ...tutorial[0], start: { prepared: FIRST }, target: cell(0, 2), action: 'move' },
      { ...tutorial[1], start: { prepared: LYING }, target: cell(3, 2), action: 'move' },
      { ...tutorial[2], start: { prepared: LYING }, target: upright.buttons.undo, action: 'undo' },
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
  viewOf: (board, rules) => gardenView(board, rules as ReturnType<typeof rulesOf>),
  reward: drawBloom,
  stride: 60,
  cover: { area: { x: 0, y: 64, size: 360 }, play: ({ wait }) => wait(0.1), box: drawBox },
});
