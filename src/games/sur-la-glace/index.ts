/** Sur la glace: a penguin that slides until something stops it. The engine of the tiles does the rest: docs/TILES.md */
import { createTileGame, type PlayRules, type Step } from '../../tiles/game';
import { upright } from '../../tiles/layout';
import { type Board, cellAt, type Dir, DIRS } from '../../tiles/rules';
import { drawBox } from './box';
import { DAYS, LEVELS } from './levels';
import { type Ice, iceOf } from './rules';
import { texts } from './texts';
import { drawPrize } from './view2d';
import { iceView } from './view3d';

export function rulesOf(board: Board): PlayRules & Ice {
  const ice = iceOf(board);
  const { width, tiles } = board;
  const step = (state: string, dir: Dir): Step | null => {
    const way = ice.slide(state, dir);
    const end = way.at(-1);
    if (!end) return null;
    const catches = way.some(({ cell }) => tiles[cell] === 'f' && !ice.isGone(state, cell));
    // The further, the longer, but never slow.
    return { to: end.state, dir, counts: true, time: 0.16 + 0.055 * way.length, sound: catches ? 'pickup' : 'hop' };
  };
  const wayTo = (state: string, to: string) => DIRS.find((dir) => ice.slide(state, dir).at(-1)?.state === to)!;
  return {
    ...ice,
    swipe: step,
    tap(state, cell) {
      const at = cellAt(state, 0);
      const [dx, dy] = [(cell % width) - (at % width), Math.floor(cell / width) - Math.floor(at / width)];
      if (cell === at) return null;
      const slide = step(state, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
      return slide && { steps: [slide] };
    },
    steps: (state, to) => [step(state, wayTo(state, to))!],
    pointer: (state, to) => [cellAt(state, 0), cellAt(to, 0)],
  };
}

const [FIRST, SLID] = ['...../p..../...../...../....x|2', '...../p..../...../...../....x|2|D'];
const size = 352 / 5.64;
const cell = (column: number, row: number) => ({ x: 180 + (column - 2.5) * size, y: 253 + (row - 2.5) * size, width: size, height: size });
const { tutorial } = texts;

export default createTileGame({
  meta: {
    id: 'sur-la-glace',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: [...texts.rules],
    categories: ['reflexion'],
    educational: true,
    tutorial: [
      { ...tutorial[0], start: { prepared: FIRST }, target: cell(0, 4), action: 'move' },
      { ...tutorial[1], start: { prepared: SLID }, target: cell(4, 4), action: 'move' },
      { ...tutorial[2], start: { prepared: SLID }, target: upright.buttons.undo, action: 'undo' },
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
  viewOf: (board, rules) => iceView(board, rules as ReturnType<typeof rulesOf>),
  stride: 70,
  reward: drawPrize,
  cover: { area: { x: 0, y: 64, size: 360 }, play: ({ wait }) => wait(0.1), box: drawBox },
});
