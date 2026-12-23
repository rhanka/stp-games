/** What every game of the family proves of its grids. For tests and for the makers of grids: no game imports it. */
import type { GameContext, GameInstance, GameModule } from '../core/contract';
import { advance, createTestContext, tap } from '../core/testing';
import type { GridGame } from './game';
import { type Layout, UPRIGHT } from './layout';
import { apply, isOne, LEVELS, type Level, type Masks, masksOf, type Puzzle, solve, wholeMasks } from './logic';

export interface Measure { readonly level: Level; readonly grid: number; readonly way: number; readonly text: string; readonly done: boolean; readonly right: boolean; readonly hardest: number; readonly steps: number; readonly used: Readonly<Record<string, number>> }

/** Each grid of the path as it is, and each grid of the days in every way it can be turned. */
export function measure<P extends Puzzle>(game: GridGame<P>): Measure[] {
  return LEVELS.flatMap((level) => {
    const all = [...game.grids[level].map((text, grid) => ({ text, grid, way: 0 })),
      ...(game.days ?? game.grids)[level].flatMap((text, grid) => Array.from({ length: game.ways }, (_, way) => ({ text, grid, way })).slice(game.days ? 0 : 1))];
    return all.map(({ text, grid, way }) => {
      const puzzle = game.read(text, level, way);
      const { done, masks, level: hardest, used } = solve(puzzle, game.rules, startOf(game, puzzle));
      return { level, grid, way, text, done, hardest, used, steps: Object.values(used).reduce((sum, count) => sum + count, 0), right: puzzle.solution.every((value, at) => masks[at] === 1 << value) };
    });
  });
}

const startOf = <P extends Puzzle>(game: GridGame<P>, puzzle: P): Masks => {
  const count = game.values(puzzle);
  return puzzle.given ? masksOf(puzzle, count, puzzle.solution.map((value, at) => (puzzle.given![at] ? value : -1))) : wholeMasks(puzzle, count);
};

/**
 * How many cells a player could find at each moment, on average, and the share of the moments with one cell only. The player always takes one
 * of the easiest, so this is the least that a grid offers.
 */
export function choicesOf<P extends Puzzle>(game: GridGame<P>, puzzle: P): { average: number; forced: number } {
  const masks = startOf(game, puzzle);
  let [moments, sum, forced] = [0, 0, 0];
  while (!masks.every(isOne) && moments < 400) {
    const open = new Set<number>();
    for (const rule of game.rules) {
      const step = rule.find(puzzle, masks);
      step?.cells.forEach(({ at }) => open.add(at));
    }
    const first = game.rules.map((rule) => rule.find(puzzle, masks)).find(Boolean);
    if (!first) break;
    apply(masks, first);
    moments++;
    sum += open.size;
    if (open.size === 1) forced++;
  }
  return { average: sum / moments, forced: forced / moments };
}

export const middleOf = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => [x + width / 2, y + height / 2] as const;

/** Asks for the hint and follows it until the round is over. Returns how many times. */
export function followHints(game: GameInstance, layout: Layout = UPRIGHT, most = 400): number {
  for (let times = 1; times <= most; times++) {
    tap(game, ...middleOf(layout.buttons[1]));
    tap(game, ...middleOf(layout.panelButtons[0]));
    advance(game, 0.05);
    advance(game, 0.05);
    if (game.status.value && game.outcome.value) return times;
    if (isEnding(game)) {
      advance(game, 5);
      return times;
    }
  }
  return Infinity;
}
/** The buttons are gone once the last cell is found: nothing more can be asked. */
const isEnding = (game: GameInstance) => (game as unknown as { sheet: { finish: number } }).sheet.finish >= 0;

export const openGrid = (module: GameModule, options: Record<string, string> = {}, more: Partial<GameContext> = {}): GameInstance =>
  module.create({ ...createTestContext({ meta: module.meta, options: { vue: '2d', ...options } }), ...more });
