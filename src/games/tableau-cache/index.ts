/** Tableau caché: numbers on the edges, tiles in the grid, and a picture that shows at the end. */
import type { GameContext, TutorialStep } from '../../core/contract';
import { gridGame, GridRound, type GridGame } from '../../grids/game';
import { cellRect, UPRIGHT } from '../../grids/layout';
import { box } from './box';
import { LARGE, SMALL } from './pictures';
import { faultIn, isRight, type Picture, readPicture, RULES } from './rules';
import { texts } from './texts';
import { drawPicture } from './tones';
import { boardFor, drawBrush, drawFlat } from './view';
import { solid } from './view3d';

/** Their order on the path, from what asks the fewest deductions, then those of the days: make.ts gives it. */
const small = (list: readonly number[]) => list.map((index) => `s${index}`);
const large = (list: readonly number[]) => list.map((index) => `l${index}`);
export const PATH = {
  facile: small([1, 15, 18, 33, 36, 3, 9, 17, 19, 22, 26, 27, 30, 37, 39, 2, 5, 8, 11, 13, 14, 23, 24, 28, 34, 35, 38, 6, 31, 12]),
  moyen: large([4, 52, 85, 8, 34, 40, 15, 22, 81, 83, 10, 16, 27, 33, 51, 62, 78, 84, 88, 26, 47, 70, 36, 43, 25, 9]),
  difficile: large([12, 54, 58, 17, 6, 21, 14, 57, 32, 59, 74, 76, 29, 35, 11, 13, 23, 44, 55, 3, 45, 50, 69, 72, 31, 41, 0, 38, 60, 67, 42, 75, 66, 64]),
};
export const DAYS = {
  facile: small([25, 7, 21, 29, 0, 10, 16, 32, 4, 20]),
  moyen: large([1, 20, 65, 28, 87, 24, 39, 77, 86, 37, 82, 2]),
  difficile: large([56, 53, 80, 73, 61, 18, 68, 5, 79, 30, 63, 7, 48, 49, 19, 46, 71]),
};

const kept = new Map<string, Picture>();
/** `s3`: the fourth small picture. */
export function read(name: string, way: number): Picture {
  const key = `${name}/${way}`;
  let picture = kept.get(key);
  if (!picture) {
    const index = Number(name.slice(1));
    kept.set(key, (picture = readPicture((name[0] === 's' ? SMALL : LARGE)[index], way > 0, index)));
  }
  return picture;
}

const board = boardFor({ columns: 5, rows: 5 });
/** The house: its third row is full. */
const START = { options: { niveau: 'facile' }, prepared: 's1' };
const AFTER = { options: { niveau: 'facile' }, prepared: 's1|.......1..11111.1.1......' };
const NEARLY = { options: { niveau: 'facile' }, prepared: 's1|..1...111.11111.111..11..' };
const middleOfRow = cellRect(board, 10);
const [brush] = [UPRIGHT.brushes(2)];
const steps: Omit<TutorialStep, 'text' | 'keys'>[] = [
  { start: START, target: { ...middleOfRow, width: middleOfRow.width * 5 }, action: 'paint' },
  { start: AFTER, target: cellRect(board, 17), action: 'place' },
  { target: brush[1], action: 'brush' },
  { target: UPRIGHT.buttons[1], action: 'hint' },
  { start: NEARLY, target: cellRect(board, 23), action: 'won' },
];

export const game: GridGame<Picture> = {
  id: 'tableau-cache',
  texts,
  meta: { educational: true },
  tutorial: steps.map((step, i) => ({ ...step, ...texts.tutorial[i] })),
  // The balloon half found: the numbers, some gold, and the tiles.
  cover: {
    box,
    options: { niveau: 'moyen' }, area: { x: 0, y: 0, size: 348 },
    play({ tap, wait }) {
      const at = boardFor({ columns: 10, rows: 10 });
      const { solution } = read(PATH.moyen[0], 0);
      solution.forEach((value, cell) => {
        if (!value || cell > 74) return;
        const { x, y, width } = cellRect(at, cell);
        tap(x + width / 2, y + width / 2);
      });
      wait(1);
    },
  },
  grids: PATH,
  days: DAYS,
  ways: 2,
  read: (name, _level, way) => read(name, way),
  board: boardFor,
  values: () => 2,
  marks: true,
  rules: RULES,
  parts: ({ lines }) => lines.length,
  isRight,
  fault: faultIn,
  name: ({ columns, index }) => (columns > 5 ? texts.large : texts.small)[index],
  flat: drawFlat,
  brush: drawBrush,
  solid,
  picture: drawPicture,
  // A small picture takes a minute.
  series: { facile: 3 },
  cell: ({ columns, rows, clues }, values, at) => {
    const [row, column] = [Math.floor(at / columns), at % columns];
    return texts.cell(values[at], row + 1, clues[row], column + 1, clues[rows + column]);
  },
  ending: 3.3,
};

/** Explains the gap between runs once a move resolves on touch or when the keys aim at an unfinished multi-number clue, at most once per message in a round. */
class ClueRound extends GridRound<Picture> {
  private readonly seenClues = new Set<string>();

  private tipAt(at: number): string | null {
    const { sheet, puzzle: { columns, rows, clues } } = this;
    if (at < 0 || sheet.finish >= 0 || sheet.wrong || sheet.hint) return null;
    for (const part of [Math.floor(at / columns), rows + (at % columns)]) {
      const clue = clues[part];
      if (sheet.right[part] >= 0 || clue.length < 2) continue;
      const tip = texts.gap(clue);
      if (this.seenClues.has(tip)) continue;
      this.seenClues.add(tip);
      return tip;
    }
    return null;
  }

  protected override sayCell(): boolean {
    if (this.keys) {
      const { game, zone, puzzle, sheet: { cursor, values, without } } = this;
      if (!game.cell || zone !== 'board' || cursor < 0) return false;
      const line = game.cell(puzzle, values, cursor, without[cursor]);
      const tip = this.tipAt(cursor);
      this.sayNamed(tip ? `${line} ${tip}` : line);
      return true;
    }
    const tip = this.tipAt(this.sheet.cursor);
    if (!tip) return false;
    this.say(tip);
    return true;
  }
}

export default gridGame(game, (ctx: GameContext) => new ClueRound(game, ctx));
