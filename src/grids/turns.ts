/** A grid that is filled one try after the other: each full row is a try that gets its answer. No value comes twice in a row. */
import type { Action, GameModule } from '../core/contract';
import { gridGame, type GridGame, GridRound, type Zone } from './game';
import { bit, type Hint, isOne, type Puzzle } from './logic';
import { texts } from './texts';

export interface TurnGame<P extends Puzzle> extends GridGame<P> {
  readonly turns: {
    /** The row to fill now, or -1 when all of them are full. */
    row(puzzle: P, values: ArrayLike<number>): number;
    /** The answer to the last try, in words. */
    told(puzzle: P, values: ArrayLike<number>): string;
    /** The oldest try of the player has made room for another one. */
    readonly washed: string;
  };
}

/** The brushes write in the cell that is aimed at. The aim then goes to the next empty cell of the row. */
class TurnRound<P extends Puzzle> extends GridRound<P> {
  // The first grid is set up by the parent, before the fields of this class would be: `declare` writes nothing over it.
  declare protected readonly game: TurnGame<P>;
  declare private row: number;
  declare private aim: number;

  protected override setUp(): void {
    this.aim = -1;
    super.setUp();
  }

  // Where it is written ----------------------------------------------------------------------------------------------

  protected override get idle(): number {
    return this.sheet.finish >= 0 ? -1 : this.aim;
  }
  protected override get chosen(): number {
    return -1;
  }
  protected override inHand(at: number): boolean {
    return this.isInRow(at);
  }
  private isInRow(at: number): boolean {
    return Math.floor(at / this.puzzle.columns) === this.row;
  }

  /** The next empty cell of the row, unless the one that is aimed at still is. */
  private aimNext(): void {
    const { game: { turns }, puzzle, sheet } = this;
    const { columns } = puzzle;
    this.row = turns.row(puzzle, sheet.values);
    const first = this.row * columns;
    if (!this.isInRow(this.aim) || sheet.values[this.aim] >= 0) {
      const from = this.isInRow(this.aim) ? this.aim - first : 0;
      for (let i = 0; i < columns; i++) {
        this.aim = first + ((from + i) % columns);
        if (sheet.values[this.aim] < 0) break;
      }
    }
    sheet.cursor = this.aim;
  }

  /** What stands beside a try, its answer, is a part of its last cell. */
  protected override cellUnder(x: number, y: number): number {
    const { seen, board: { left, top, pitch, tray }, puzzle: { columns, rows } } = this;
    seen.x = NaN;
    const at = super.cellUnder(x, y);
    const row = Math.floor((seen.y - top) / pitch);
    const beside = seen.x >= left + columns * pitch && seen.x < tray.x + tray.width && row >= 0 && row < rows && row !== this.row;
    return at < 0 && beside ? (row + 1) * columns - 1 : at;
  }

  /** A touch on a cell of the row: the next shell goes there. What was in it goes away. On another row: its try is read again, and the aim is at its column. */
  protected override touchCell(at: number): void {
    const { game, puzzle, puzzle: { columns }, sheet: { values, without } } = this;
    this.closePanel();
    if (!this.isInRow(at)) {
      this.aim = this.row * columns + (at % columns);
      this.sheet.cursor = this.aim;
      if (game.cell && values[at] >= 0) this.say(game.cell(puzzle, values, at, 0));
      this.ctx.did?.('aim');
      return;
    }
    if (values[at] >= 0) {
      this.begin();
      this.set(at, -1, without[at]);
      this.aim = at;
      this.commit(true);
      this.ctx.did?.('clear');
      return;
    }
    this.aim = at;
    this.sheet.cursor = at;
    this.sayCell();
    this.ctx.did?.('aim');
  }

  /** Nothing is painted with a slide. */
  protected override slide(): void {}

  protected override act(zone: Zone, index: number): void {
    if (zone === 'brush' && index >= 0 && index < this.count) this.writeValue(index);
    else super.act(zone, index);
  }

  private writeValue(value: number): void {
    const { sheet: { values, without }, puzzle: { columns }, aim, row } = this;
    this.begin();
    if (this.excludes) {
      this.commit(this.set(aim, -1, without[aim] ^ bit(value)));
      this.ctx.did?.('mark');
      return;
    }
    // It was elsewhere in the row: it moves.
    for (let at = row * columns; at < (row + 1) * columns; at++) if (values[at] === value && at !== aim) this.set(at, -1, without[at]);
    this.commit(this.set(aim, value, without[aim]));
    this.ctx.did?.('place');
  }

  protected override undo(): void {
    const { history, puzzle, sheet: { values } } = this;
    const last = history.at(-1);
    if (last) {
      // The hand goes back to the cell that is empty again.
      const first = this.game.turns.row(puzzle, last.values) * puzzle.columns;
      for (let at = first; at < first + puzzle.columns; at++) if (last.values[at] < 0 && values[at] >= 0) this.aim = at;
    }
    super.undo();
  }

  // Tries ------------------------------------------------------------------------------------------------------------

  protected override readParts(told: boolean): void {
    const { game: { turns }, puzzle, sheet } = this;
    const full = told && this.row >= 0 && turns.row(puzzle, sheet.values) !== this.row;
    super.readParts(told);
    if (sheet.finish >= 0) return;
    const text = full ? this.readTry() : '';
    this.aimNext();
    if (text) this.say(text);
    else if (told) this.sayCell();
  }

  protected override isDone(): boolean {
    const { puzzle: { solution, columns }, sheet: { values }, row } = this;
    for (let at = row * columns; at < (row + 1) * columns; at++) if (values[at] !== solution[at]) return false;
    return true;
  }
  protected override isFull(): boolean {
    return false;
  }

  /** The answer to a full row. What the player had ruled out goes to the next one. */
  private readTry(): string {
    const { game: { turns }, puzzle, sheet, row } = this;
    const { columns } = puzzle;
    const { values, without } = sheet;
    let text = turns.told(puzzle, values);
    this.helped = true;
    // The next row starts with its first cell, also when it takes the place of this one.
    this.aim = -1;
    const kept = without.slice(row * columns, (row + 1) * columns);
    if (turns.row(puzzle, values) < 0) {
      for (let at = puzzle.given!.indexOf(0); at < values.length; at++) this.set(at, at + columns < values.length ? values[at + columns] : -1, 0);
      text = `${text} ${turns.washed}`;
      // The rows have moved: what is right now is read again.
      super.readParts(false);
    }
    without.set(kept, turns.row(puzzle, values) * columns);
    this.sound('card');
    this.ctx.did?.('try');
    return text;
  }

  /** A row is short: one cell at a time, and the rest is still to be found. */
  protected override shorter(hint: Hint): Hint {
    const one = hint.rule !== 'mistake' && hint.cells.find(({ mask }) => isOne(mask));
    return one ? { ...hint, cells: [one] } : hint;
  }

  // Keys -------------------------------------------------------------------------------------------------------------

  /** Said after each shell too, while the keys stay on the brushes. */
  protected override sayCell(): boolean {
    const { game, puzzle, sheet: { cursor, values, without }, keys } = this;
    if (!keys || !game.cell || cursor < 0) return false;
    this.sayNamed(game.cell(puzzle, values, cursor, without[cursor]));
    return true;
  }

  protected override goTo(zone: 'board' | 'brush' | 'button', focus: number): void {
    this.sheet.cursor = this.aim;
    super.goTo(zone, focus);
  }

  /** Left and right aim. Up and down read the tries again: the aim does not move. */
  protected override pressBoard(action: Action, across: number, down: number): void {
    const { puzzle: { columns }, row, sheet } = this;
    if (action === 'secondary') {
      this.act('brush', this.count);
      this.sayNamed(texts.cross(this.excludes));
    } else if (action === 'primary' || (down > 0 && this.isInRow(sheet.cursor))) this.goTo('brush', 0);
    else if (down) {
      sheet.cursor = Math.max(sheet.cursor % columns, sheet.cursor + down * columns);
      this.sayCell();
    } else if (across) {
      const step = this.solid.step(across, 0).columns || across;
      this.aim = Math.min((row + 1) * columns - 1, Math.max(row * columns, this.aim + step));
      sheet.cursor = this.aim;
      this.sayCell();
      this.ctx.did?.('aim');
    }
  }
}

export const turnGame = <P extends Puzzle>(game: TurnGame<P>): GameModule => gridGame(game, (ctx) => new TurnRound(game, ctx));
