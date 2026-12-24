/** Le code des coquillages: a row of shells to find, from the answers of the sea to some tries. */
import type { TutorialStep } from '../../core/contract';
import { type TurnGame, turnGame } from '../../grids/turns';
import { cellRect, UPRIGHT } from '../../grids/layout';
import { bit } from '../../grids/logic';
import { box } from './box';
import { DAYS, PATH } from './codes';
import { answerOf, type Code, isRight, lastRow, readCode, rowOf, RULES } from './rules';
import { texts } from './texts';
import { boardFor, drawBrush, drawCode, drawFlat } from './view';
import { solid } from './view3d';

const kept = new Map<string, Code>();
export function read(text: string, way: number): Code {
  const key = `${text}/${way}`;
  let code = kept.get(key);
  if (!code) kept.set(key, (code = readCode(text, way)));
  return code;
}

/** One pearl, then two: the first shell is the one of the first try. */
const LESSON = '5:cab:ced,dab';
const board = boardFor({ columns: 3, rows: 5 });
const brush = (kind: number) => UPRIGHT.brushes(6)[kind];
const steps: Omit<TutorialStep, 'text' | 'keys'>[] = [
  { start: { options: { niveau: 'facile' }, prepared: LESSON }, target: brush(2), action: 'place' },
  { target: cellRect(board, 8), action: 'aim' },
  { target: UPRIGHT.buttons[1], action: 'hint' },
  { start: { options: { niveau: 'facile' }, prepared: `${LESSON}|24330120.......` }, target: brush(1), action: 'won' },
];

export const game: TurnGame<Code> = {
  id: 'le-code-des-coquillages',
  texts,
  meta: { educational: true },
  tutorial: steps.map((step, i) => ({ ...step, ...texts.tutorial[i] })),
  // Two shells of the row are there, and the next cell is chosen.
  cover: {
    box,
    options: { niveau: 'moyen' }, area: { x: 4, y: 0, size: 352 },
    play({ tap, wait }) {
      const { code } = read(PATH.moyen[0], 0);
      const brushes = UPRIGHT.brushes(7);
      for (const kind of code.slice(0, 3)) tap(brushes[kind].x + brushes[kind].width / 2, brushes[kind].y + brushes[kind].height / 2);
      wait(1);
    },
  },
  grids: PATH,
  days: DAYS,
  ways: 5,
  read: (text, _level, way) => read(text, way),
  board: boardFor,
  values: ({ kinds }) => kinds,
  turns: {
    row: rowOf,
    told(code, values) {
      const row = lastRow(code, values);
      const { pearls, pebbles } = answerOf(code, values, row)!;
      return code.columns === 3 && row === code.tries ? texts.explained(pearls, pebbles) : texts.told(pearls, pebbles);
    },
    washed: texts.washed,
  },
  rules: RULES,
  parts: ({ tries }) => tries,
  isRight,
  fault: () => null,
  flat: drawFlat,
  brush: drawBrush,
  solid,
  picture: drawCode,
  cell(code, values, at, without) {
    const { columns, kinds } = code;
    const row = Math.floor(at / columns);
    const shells = Array.from({ length: columns }, (_, i) => values[row * columns + i]);
    const answer = answerOf(code, values, row);
    return answer ? texts.tried(row + 1, shells, answer.pearls, answer.pebbles)
      : texts.row(shells, (at % columns) + 1, Array.from({ length: kinds }, (_, kind) => kind).filter((kind) => without & bit(kind)));
  },
  // A row of three shells takes a minute, a row of four with two tries to compare a little more.
  series: { facile: 3, moyen: 2 },
  ending: 2.4,
};

export default turnGame(game);
