/** Un chat par jardin: one cat in each row, column and garden, and never two side by side. */
import type { TutorialStep } from '../../core/contract';
import { gridGame, type GridGame } from '../../grids/game';
import { cellRect, UPRIGHT } from '../../grids/layout';
import { drawPlan } from './gardens';
import { CAT, faultIn, isRight, readVillage, RULES, type Village } from './rules';
import { texts } from './texts';
import { boardFor, drawBrush, drawFlat } from './view';
import { solid } from './view3d';
import { box } from './box';
import { DAYS, PATH } from './villages';

const kept = new Map<string, Village>();
export function read(text: string, way: number): Village {
  const key = `${text}/${way}`;
  let village = kept.get(key);
  if (!village) kept.set(key, (village = readVillage(text, way)));
  return village;
}

/** Its third row has a garden of one cell, and its first column a garden that takes the top of it. */
const LESSON = 'abBbcAddccaddEcdDdccdddcC';
const START = { options: { niveau: 'facile' }, prepared: LESSON };
const NEARLY = { options: { niveau: 'facile' }, prepared: `${LESSON}|..1..1.......1..1........` };
const board = boardFor({ columns: 5, rows: 5 });
const low = cellRect(board, 15);
const steps: Omit<TutorialStep, 'text' | 'keys'>[] = [
  { start: START, target: cellRect(board, 13), action: 'place' },
  { target: UPRIGHT.brushes(2)[1], action: 'brush' },
  { target: { ...low, height: low.height * 2 }, action: 'paint' },
  { target: UPRIGHT.buttons[1], action: 'hint' },
  { start: NEARLY, target: cellRect(board, 24), action: 'won' },
];

export const game: GridGame<Village> = {
  id: 'un-chat-par-jardin',
  texts,
  meta: { educational: true },
  tutorial: steps.map((step, i) => ({ ...step, ...texts.tutorial[i] })),
  // Some cats at home, the steps of each, and a lantern lit.
  cover: {
    box,
    options: { niveau: 'facile' }, area: { x: 4, y: 0, size: 352 },
    play({ tap, wait }) {
      const at = boardFor({ columns: 5, rows: 5 });
      const { solution } = read(PATH.facile[0], 0);
      solution.forEach((value, cell) => {
        if (!value || cell > 14) return;
        const { x, y, width } = cellRect(at, cell);
        tap(x + width / 2, y + width / 2);
      });
      wait(1);
    },
  },
  grids: PATH,
  days: DAYS,
  ways: 8,
  read: (text, _level, way) => read(text, way),
  board: boardFor,
  values: () => 2,
  marks: true,
  slidesMarks: true,
  rules: RULES,
  parts: ({ parts }) => parts.length,
  isRight,
  fault: faultIn,
  flat: drawFlat,
  brush: drawBrush,
  solid,
  picture: drawPlan,
  cell: (village, values, at) => {
    const { columns, garden, seen } = village;
    return texts.cell(values[at], seen[at].some((other) => values[other] === CAT), Math.floor(at / columns) + 1, (at % columns) + 1, garden[at], isRight(village, values, 2 * columns + garden[at]));
  },
  ending: 2.4,
};

export default gridGame(game);
