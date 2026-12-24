/** Les toits en vue: houses of all heights, and birds that count the roofs in view. */
import type { TutorialStep } from '../../core/contract';
import { gridGame, type GridGame } from '../../grids/game';
import { cellRect, UPRIGHT } from '../../grids/layout';
import { bit } from '../../grids/logic';
import { box } from './box';
import { drawStreet } from './houses';
import { faultIn, isRight, readTown, RULES, type Town } from './rules';
import { texts } from './texts';
import { DAYS, PATH } from './towns';
import { boardFor, drawBrush, drawFlat } from './view';
import { solid } from './view3d';

const kept = new Map<string, Town>();
export function read(text: string, way: number): Town {
  const key = `${text}/${way}`;
  let town = kept.get(key);
  if (!town) kept.set(key, (town = readTown(text, way)));
  return town;
}

/** In its last row, the bird on the left sees one roof. */
const LESSON = '2143341212344321:ffff';
const board = boardFor({ columns: 4, rows: 4 });
const steps: Omit<TutorialStep, 'text' | 'keys'>[] = [
  { start: { options: { niveau: 'facile' }, prepared: LESSON }, target: UPRIGHT.brushes(5)[3], action: 'brush' },
  { target: cellRect(board, 12), action: 'place' },
  { target: UPRIGHT.buttons[1], action: 'hint' },
  { start: { options: { niveau: 'facile' }, prepared: `${LESSON}|103223010123321.` }, target: cellRect(board, 15), action: 'won' },
];

export const game: GridGame<Town> = {
  id: 'les-toits-en-vue',
  texts,
  meta: { educational: true },
  tutorial: steps.map((step, i) => ({ ...step, ...texts.tutorial[i] })),
  // Two streets are built, and their windows are lit.
  cover: {
    box,
    options: { niveau: 'facile' }, area: { x: 4, y: 0, size: 352 },
    play({ tap, wait }) {
      const at = boardFor({ columns: 4, rows: 4 });
      const brushes = UPRIGHT.brushes(5);
      const { solution } = read(PATH.facile[0], 0);
      for (let height = 0; height < 4; height++) {
        tap(brushes[height].x + brushes[height].width / 2, brushes[height].y + brushes[height].height / 2);
        solution.forEach((value, cell) => {
          if (value !== height || (cell > 8 && cell % 4 !== 1)) return;
          const { x, y, width } = cellRect(at, cell);
          tap(x + width / 2, y + width / 2);
        });
      }
      wait(1);
    },
  },
  grids: PATH,
  days: DAYS,
  ways: 8,
  read: (text, _level, way) => read(text, way),
  board: boardFor,
  values: ({ columns }) => columns,
  rules: RULES,
  parts: ({ lines }) => lines.length,
  isRight,
  fault: faultIn,
  flat: drawFlat,
  brush: drawBrush,
  solid,
  picture: drawStreet,
  // A small town takes two minutes.
  series: { facile: 3 },
  cell: ({ columns, birds }, values, at, without) => {
    const [row, column] = [Math.floor(at / columns), at % columns];
    const seen = (line: number) => [birds[2 * line], birds[2 * line + 1]] as const;
    return texts.cell(values[at] + 1, row + 1, seen(row), column + 1, seen(columns + column), Array.from({ length: columns }, (_, height) => height + 1).filter((height) => without & bit(height - 1)));
  },
  ending: 2.6,
};

export default gridGame(game);
