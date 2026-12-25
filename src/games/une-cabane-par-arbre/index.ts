import type { TutorialStep } from '../../core/contract';
import { gridGame, GridRound, type GridGame, type Stroke } from '../../grids/game';
import { cellRect, UPRIGHT } from '../../grids/layout';
import { box } from './box';
import { PATH } from './levels';
import { count, HUT, isDone, isRight, problem, read, type Glade } from './rules';
import { deductions } from './solver';
import { texts } from './texts';
import { boardFor, brush, flat } from './view';
import { forest, solid } from './view3d';

const lesson = PATH.facile[0];
const clearing = read(lesson);
const board = boardFor(clearing);
const firstHut = clearing.solution.indexOf(HUT);
if (firstHut < 0) throw Error('Tutorial clearing has no hut.');
const almost = clearing.solution.map((value, i) => i === firstHut ? '.' : value).join('');
const steps: Omit<TutorialStep, 'text' | 'keys'>[] = [
  { start: { prepared: lesson }, target: cellRect(board, 10), action: 'place' },
  { target: { ...cellRect(board, 15), width: board.pitch * 5 }, action: 'paint' },
  { target: UPRIGHT.buttons[1], action: 'hint' },
  { start: { prepared: lesson + '|' + almost }, target: cellRect(board, firstHut), action: 'won' },
];

class Clearing extends GridRound<Glade> {
  get pitch() { return this.solid.camera.camera.pose.pitch; }

  protected override isDone() {
    return isDone(this.puzzle, this.sheet.values);
  }

  protected override slide(stroke: Stroke, x: number, y: number) {
    if (!this.puzzle.given[stroke.from]) super.slide(stroke, x, y);
  }

  protected override touchCell(at: number, other: boolean) {
    if (this.puzzle.given[at]) return;
    super.touchCell(at, other);
    if (this.keys && this.sheet.values[at] === 0) this.ctx.did?.('paint');
  }
}

export const game: GridGame<Glade> = {
  id: 'une-cabane-par-arbre',
  texts,
  meta: { educational: true },
  tutorial: steps.map((step, i) => ({ ...step, ...texts.tutorial[i] })),
  cover: {
    box,
    area: { x: 4, y: 0, size: 352 },
    play({ tap, wait }) {
      for (const i of [4, 10, 14, 21]) {
        const { x, y, width } = cellRect(board, i);
        tap(x + width / 2, y + width / 2);
      }
      wait(1);
    },
  },
  grids: PATH,
  ways: 1,
  read: text => read(text),
  board: boardFor,
  values: () => 2,
  marks: true,
  slidesMarks: true,
  leads: true,
  explainOnly: true,
  rules: deductions(texts.why),
  parts: p => p.lines.length,
  isRight,
  fault(p, values) {
    const bad = problem(p, values);
    return bad && { cells: bad.cells, parts: bad.parts, text: texts.bad[bad.kind] };
  },
  cell(p, values, at) {
    const row = Math.floor(at / p.columns);
    const col = at % p.columns;
    const line = p.rows + col;
    return texts.cell(!!p.given[at], values[at], row + 1, count(p.lines[row], values), p.clues[row], col + 1, count(p.lines[line], values), p.clues[line]);
  },
  brush: (r, value, x, y, size) => brush(r, value, x, y, size), flat, solid,
  ending: 2.4,
};

export default gridGame(game, ctx => {
  const round: Clearing = new Clearing({ ...game, solid: forest(() => round.pitch) }, ctx);
  return round;
});
