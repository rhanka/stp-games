/** Les bassins: water that fills whole layers, and numbers on the edges of the garden. */
import type { TutorialStep } from '../../core/contract';
import type { GridGame } from '../../grids/game';
import { cellRect, UPRIGHT } from '../../grids/layout';
import { box } from './box';
import { DAYS, PATH } from './ponds';
import { pondsGame } from './round';
import { faultIn, isRight, type Ponds, readPonds, RULES, WATER, wetIn } from './rules';
import { texts } from './texts';
import { boardFor, drawBrush, drawFlat, drawPlan } from './view';
import { solid } from './view3d';

const kept = new Map<string, Ponds>();
export function read(text: string, way: number): Ponds {
  const key = `${text}/${way}`;
  let ponds = kept.get(key);
  if (!ponds) kept.set(key, (ponds = readPonds(text, way > 0)));
  return ponds;
}

/** The basins of the lesson, empty. Then all of them have their water, except the one on the left, whose last layer is missing. */
const LESSON = 'abbbcabbccadddceeddceeeee:32121';
const ALMOST = `${LESSON}|.111.111..1111...11111111`;
const board = boardFor({ columns: 5, rows: 5 });
const [first, last] = [cellRect(board, 10), cellRect(board, 0)];
const steps: Omit<TutorialStep, 'text' | 'keys'>[] = [
  { start: { options: { niveau: 'facile' }, prepared: LESSON }, target: { ...last, height: first.y + first.height - last.y }, action: 'paint' },
  { target: cellRect(board, 1), action: 'place' },
  { target: UPRIGHT.buttons[1], action: 'hint' },
  { start: { options: { niveau: 'facile' }, prepared: ALMOST }, target: cellRect(board, 0), action: 'won' },
];

export const game: GridGame<Ponds> = {
  id: 'les-bassins',
  texts,
  meta: { educational: true },
  tutorial: steps.map((step, i) => ({ ...step, ...texts.tutorial[i] })),
  // Some basins are full, and the last ones wait for their water.
  cover: {
    box,
    options: { niveau: 'moyen' }, area: { x: 4, y: 0, size: 352 },
    play({ tap, wait }) {
      const ponds = read(PATH.moyen[0], 0);
      const at = boardFor(ponds);
      ponds.solution.forEach((value, cell) => {
        // The surface of a basin: its first cell with water.
        if (value !== WATER || ponds.above[cell].some((one) => one < cell && ponds.solution[one] === WATER) || ponds.basin[cell] > 5) return;
        const { x, y, width } = cellRect(at, cell);
        tap(x + width / 2, y + width / 2);
      });
      wait(1);
    },
  },
  grids: PATH,
  days: DAYS,
  ways: 2,
  read: (text, _level, way) => read(text, way),
  board: boardFor,
  values: () => 2,
  marks: true,
  rules: RULES,
  parts: ({ lines }) => lines.length,
  isRight,
  fault: faultIn,
  flat: drawFlat,
  brush: drawBrush,
  solid,
  leads: true,
  picture: drawPlan,
  // A small garden takes a minute.
  series: { facile: 3, moyen: 2 },
  cell: ({ columns, rows, basin, layer, lines, clues }, values, at) => {
    const [row, column] = [Math.floor(at / columns), at % columns];
    return texts.cell(values[at], basin[at] + 1, layer[at].length, [wetIn(values, lines[row]), clues[row]], [wetIn(values, lines[rows + column]), clues[rows + column]], [row + 1, column + 1]);
  },
  ending: 3,
};

export default pondsGame(game);
