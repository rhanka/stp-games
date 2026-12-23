/** Les caisses au quai: you walk and push, and can never pull. The engine of the tiles does the rest: docs/TILES.md */
import { createTileGame, type PlayRules, type Step } from '../../tiles/game';
import { upright } from '../../tiles/layout';
import { type Board, cellAt, type Dir, letterOf } from '../../tiles/rules';
import { drawBox } from './box';
import { DAYS, LEVELS } from './levels';
import { cratesOf, quayOf } from './rules';
import { texts } from './texts';
import { drawPennant } from './view2d';
import { quayView } from './view3d';

const [WALK, PUSH] = [0.13, 0.2];
/** For a walk to a tile that was tapped. */
const QUICK = 0.085;

export function rulesOf(board: Board): PlayRules & ReturnType<typeof quayOf> {
  const quay = quayOf(board);
  const step = (state: string, dir: Dir, time = WALK): Step | null => {
    const to = quay.step(state, dir);
    if (!to) return null;
    const counts = to.slice(1) !== state.slice(1);
    const arrives = counts && cratesOf(to).some((crate) => quay.isMark(crate) && !cratesOf(state).includes(crate));
    return { to, dir, counts, time: counts ? PUSH : time, sound: arrives ? 'capture' : counts ? 'move' : 'step' };
  };
  const walk = (state: string, way: readonly Dir[]): Step[] => {
    let at = state;
    return way.map((dir) => {
      const one = step(at, dir, QUICK)!;
      at = one.to;
      return one;
    });
  };
  /** The crate that a move pushes, where it goes, and the tile of the porter behind it. */
  const pushOf = (state: string, to: string) => {
    const [before, after] = [cratesOf(state), cratesOf(to)];
    const crate = before.find((cell) => !after.includes(cell))!;
    const end = after.find((cell) => !before.includes(cell))!;
    return { crate, end, behind: 2 * crate - end };
  };
  return {
    ...quay,
    swipe: (state, dir) => step(state, dir),
    tap(state, cell) {
      const { width } = board;
      const porter = cellAt(state, 0);
      if (cratesOf(state).includes(cell)) {
        // The crate beside the porter is pushed.
        const dir = ([0, 1, 2, 3] as const).find((one) => porter + [-width, 1, width, -1][one] === cell && (one % 2 === 0 || Math.floor(cell / width) === Math.floor(porter / width)));
        const push = dir === undefined ? null : step(state, dir);
        return push && { steps: [push] };
      }
      const way = quay.walk(state, cell);
      return way && way.length > 0 ? { steps: walk(state, way) } : null;
    },
    steps(state, to) {
      const { crate, end, behind } = pushOf(state, to);
      const way = quay.walk(state, behind) ?? [];
      const dir = ([-board.width, 1, board.width, -1].indexOf(end - crate)) as Dir;
      return [...walk(state, way), step(letterOf(behind) + state.slice(1), dir)!];
    },
    pointer(state, to) {
      const { crate, end } = pushOf(state, to);
      return [crate, end];
    },
  };
}

const { size, x, y } = { size: 60, x: 30, y: 108 };
const cell = (column: number, row: number) => ({ x: x + column * size, y: y + row * size, width: size, height: size });
const [FIRST, PUSHED, WRONG, LAST] = ['...../...../.pc.x/...../.....|2', '...../...../.pc.x/...../.....|2|<=', '..x../...../..c../.p.../.....|2', '..x../...../..c../..p../.....|2'];
const { tutorial } = texts;

export default createTileGame({
  meta: {
    id: 'caisses-au-quai',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: [...texts.rules],
    categories: ['reflexion'],
    educational: true,
    tutorial: [
      { ...tutorial[0], start: { prepared: FIRST }, target: cell(1, 2), action: 'move' },
      { ...tutorial[1], start: { prepared: PUSHED }, target: upright.buttons.undo, action: 'undo' },
      { ...tutorial[2], start: { prepared: WRONG }, target: upright.buttons.hint, action: 'hint' },
      { ...tutorial[3], start: { prepared: LAST }, target: cell(2, 3), action: 'move' },
    ],
  },
  levels: LEVELS,
  days: DAYS,
  chapters: texts.chapters,
  counted: texts.counted,
  aim: texts.aim,
  advice: texts.advice,
  rulesOf,
  viewOf: (board, rules) => quayView(board, rules as ReturnType<typeof rulesOf>),
  reward: drawPennant,
  stride: 34,
  cover: { area: { x: 0, y: 64, size: 360 }, play: ({ wait }) => wait(0.1), box: drawBox },
});
