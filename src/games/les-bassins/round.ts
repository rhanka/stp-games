/** The finger moves water, not cells: it slides up and down in a basin, and whole layers follow. */
import type { GameModule } from '../../core/contract';
import { gridGame, type GridGame, GridRound, type Stroke } from '../../grids/game';
import { DRY, type Ponds, WATER } from './rules';

class PondsRound extends GridRound<Ponds> {
  /** What a gesture writes: water, or the note that a layer is dry. */
  private kind(other: boolean): number {
    return (this.brush === DRY) !== other ? DRY : WATER;
  }

  /** Up to a cell, or away from it when it has that already. */
  protected override touchCell(at: number, other: boolean): void {
    const { puzzle: { under, above }, sheet: { values } } = this;
    const kind = this.kind(other);
    // Water comes from the bottom, dry layers from the top.
    const [toCell, fromCell] = kind === WATER ? [under[at], above[at]] : [above[at], under[at]];
    const again = values[at] === kind;
    this.begin();
    let changed = false;
    for (const one of again ? fromCell : toCell) if (!again || values[one] === kind) changed = this.set(one, again ? -1 : kind, 0) || changed;
    this.commit(changed);
    if (!changed) return;
    // The keys have no slide: they bring the water up in one press.
    if (this.keys && !again && kind === WATER) this.ctx.did?.('paint');
    this.ctx.did?.(again ? 'clear' : kind === WATER ? 'place' : 'mark');
  }

  /** The level is at the row of the finger. Under the basin, it is empty. */
  protected override slide(stroke: Stroke, x: number, y: number): void {
    const { puzzle: { columns, rows, basin }, board: { top, pitch } } = this;
    let at = this.cellUnder(x, y);
    // Below the last row, the finger has pulled all the water out.
    if (at < 0 && this.seen.y >= top + rows * pitch) at = columns * rows;
    if (at < 0) return;
    if (!stroke.line) {
      if (at === stroke.from) return;
      stroke.line = 'column';
      this.begin();
    }
    if (!this.before || (at === stroke.last && at !== stroke.from)) return;
    stroke.last = at;
    const { values } = this.before;
    const kind = this.kind(false);
    const level = Math.floor(at / columns);
    basin.forEach((own, cell) => {
      if (own !== basin[stroke.from]) return;
      const row = Math.floor(cell / columns);
      const inside = kind === WATER ? row >= level : row <= level;
      this.set(cell, inside ? kind : values[cell] === kind ? -1 : values[cell], 0);
    });
  }
}

export const pondsGame = (game: GridGame<Ponds>): GameModule => gridGame(game, (ctx) => new PondsRound(game, ctx));
