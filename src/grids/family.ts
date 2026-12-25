/** The tests that every game of the family passes. A game calls `testFamily` in its own test file. */
import { describe, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { advance, checkTutorial, createRecordingRenderer, freshObjects, press, tap } from '../core/testing';
import { createRecordingRenderer3D } from '../gl3d/testing';
import { placeWide } from '../shell/placeBoard';
import type { GridGame, Sheet } from './game';
import { boardOf, cellRect, layoutFor, stoneOf, UPRIGHT, VIEW } from './layout';
import { LEVELS, type Puzzle, valueOf } from './logic';
import { hintWidth, linesOfText } from './panel';
import { texts } from './texts';
import { choicesOf, followHints, measure, middleOf, openGrid } from './testing';

/** A letter of a sentence, in shares of its size: a little more than the fonts of the page. */
const LETTER = 0.51;

export function testFamily<P extends Puzzle>(game: GridGame<P>, module: GameModule, { hints }: { hints: readonly string[] }): void {
  const measures = measure(game);

  describe('its grids', () => {
    it('have one answer, found without a guess, at the level that is written on them', () => {
      expect(measures.filter(({ done, right }) => !done || !right)).toEqual([]);
      // The easy ones are the small ones: they may ask for as much as the medium ones, line by line.
      expect(measures.filter(({ level, hardest }) => (level === 'facile' ? hardest > 1 : hardest !== LEVELS.indexOf(level))).map(({ level, grid, hardest }) => `${level} ${grid}: ${hardest}`)).toEqual([]);
    });

    it('are all different', () => {
      for (const level of LEVELS) {
        const all = [...game.grids[level], ...(game.days?.[level] ?? [])];
        expect(new Set(all.map((text) => JSON.stringify(game.read(text, level, 0)))).size).toBe(all.length);
      }
    });

    it('leave choices: at least two cells at a time, and few moments with one only', () => {
      const all = LEVELS.flatMap((level) => game.grids[level].map((text) => choicesOf(game, game.read(text, level, 0))));
      const mean = (of: (one: typeof all[number]) => number) => all.reduce((sum, one) => sum + of(one), 0) / all.length;
      expect(mean(({ average }) => average)).toBeGreaterThan(2);
      expect(mean(({ forced }) => forced)).toBeLessThan(0.5);
    });
  });

  /** Something in the first cell. */
  const write = (round: ReturnType<typeof openGrid>) => {
    // Where a row is a try, the first key goes from the cell to the brushes.
    if ('turns' in game) press(round, 'primary');
    press(round, 'primary');
  };

  describe('its round', () => {
    it.each(LEVELS)('ends when the hints are followed: %s', (niveau) => {
      const round = openGrid(module, { niveau });
      if (game.explainOnly) {
        const { sheet } = round as unknown as { sheet: Sheet<P> };
        for (let i = 0; i < 200 && sheet.finish < 0; i++) {
          const before = sheet.values.slice();
          tap(round, ...middleOf(UPRIGHT.buttons[1]));
          const hint = sheet.hint!;
          expect(hint.text).toBeTruthy();
          tap(round, ...middleOf(UPRIGHT.panelButtons[0]));
          expect(sheet.values).toEqual(before);
          expect(sheet.hint).toBeNull();
          for (const { at, mask } of hint.cells) {
            const value = valueOf(mask);
            tap(round, ...middleOf(UPRIGHT.brushes(2)[game.marks ? 1 - value : value]));
            tap(round, ...middleOf(cellRect(sheet.board, at)));
          }
        }
        advance(round, 5);
      } else expect(followHints(round)).toBeLessThan(200);
      expect(round.outcome.value?.result).toBe('won');
      expect(round.outcome.value!.message.length).toBeGreaterThan(8);
    });

    it('always answers who asks for a hint, whatever is left to find', () => {
      type Inside = { sheet: Sheet<P>; helped: boolean };
      for (const niveau of LEVELS) {
        const start = openGrid(module, { niveau }) as unknown as Inside;
        const { solution, given } = start.sheet.puzzle;
        // Where rows are tries, only the row under way is in hand.
        if (given) continue;
        for (let missing = 0; missing < solution.length; missing++) {
          const round = openGrid(module, { niveau });
          const { sheet } = round as unknown as Inside;
          solution.forEach((value, at) => { sheet.values[at] = at === missing ? -1 : value; });
          if (Array.from({ length: game.parts(sheet.puzzle) }, (_, part) => game.isRight(sheet.puzzle, sheet.values, part)).every(Boolean)) continue;
          expect((round as unknown as Inside).helped).toBe(false);
          tap(round, ...middleOf(UPRIGHT.buttons[1]));
          expect(sheet.hint?.cells.some(({ at }) => at === missing), `${niveau}, cell ${missing}`).toBe(true);
          expect(sheet.hint!.text).not.toBe('');
          expect((round as unknown as Inside).helped).toBe(true);
        }
      }
    });

    it('has a tutorial that can be played, in both views', () => {
      expect(checkTutorial(module)).toEqual([]);
    });

    it('explains each deduction in two lines at the most upright, and in the column of a flat screen', () => {
      const measured = { measureText: (value: string, size: number) => [...value].length * size * LETTER };
      const over = { left: 100, right: 180 };
      for (const text of [...hints, texts.left]) {
        expect(linesOfText(measured, text, UPRIGHT.hintSize, hintWidth(UPRIGHT)).length, text).toBeLessThanOrEqual(2);
        for (const width of [618, 744, 830]) {
          const layout = layoutFor({ width, height: VIEW.height, wide: true, over });
          const lines = linesOfText(measured, text, layout.hintSize, hintWidth(layout)).length;
          expect(lines * layout.hintSize * 1.27 + 12, `${text} on ${width}`).toBeLessThan(layout.panelButtons[0].y - layout.panel.y);
        }
      }
    });

    it('has buttons of 44 px and letters of 12 px on a phone held flat, clear of the pieces of the page', () => {
      const measured = { measureText: (value: string, size: number) => [...value].length * size * LETTER };
      const heightOf = (text: string, size: number, width: number) => linesOfText(measured, text, size, width).length * size * 1.27 + 6;
      const counts = new Set(LEVELS.map((level) => game.values(game.read(game.grids[level][0], level, 0))).map((values) => (game.marks || values === 2 ? 2 : values + 1)));
      for (const [across, tall] of [[568, 320], [640, 360], [740, 360], [844, 390]]) for (const lesson of [false, true]) for (const count of counts) {
        // The buttons of a view that turns, one under the other: src/shell/ViewControls.tsx.
        const { shape, scale } = placeWide({ width: across - 24, height: tall - 24 - (lesson ? 60 : 0) }, VIEW.height, { width: 100, height: 228 }, !lesson);
        const words = count > 2 ? [] : game.marks ? [...game.texts.brushes].reverse() : game.texts.brushes;
        const layout = layoutFor(shape, words, count);
        const { buttons, panel, panelButtons, path, letter } = layout;
        const brushes = layout.brushes(count);
        const name = `${across} x ${tall}${lesson ? ', lesson' : ''}, ${count} brushes`;
        expect(brushes).toHaveLength(count);
        const apart = [...brushes, ...buttons];
        apart.forEach((a, k) => apart.slice(k + 1).forEach((b) => expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01, name).toBe(true)));
        expect(letter * scale, name).toBeGreaterThanOrEqual(12);
        expect(layout.hintSize * scale, name).toBeGreaterThanOrEqual(12);
        // A lesson has no path.
        const stones = lesson ? [] : Array.from({ length: Math.max(...LEVELS.map((level) => game.grids[level].length)) }, (_, k) => stoneOf(path, k));
        const touched = [...buttons, ...panelButtons, ...brushes, ...stones, path.close];
        for (const { width, height } of touched) expect(Math.min(width, height) * scale, name).toBeGreaterThanOrEqual(44);
        const page = [{ width: Math.min(272, across / 2 - 0.29 * tall) / scale, height: shape.over.left * (2 / 3), left: true }, { width: 100 / scale, height: shape.over.right, left: false }];
        for (const box of [...buttons, ...panelButtons, ...brushes, panel, path.close, path.note!]) {
          expect(box.x >= 0 && box.y + box.height <= shape.height, name).toBe(true);
          expect(box.y >= page[0].height - 0.01 || box.x >= page[0].width, name).toBe(true);
        }
        for (const box of [...touched, panel]) expect(box.x + box.width, name).toBeLessThanOrEqual(shape.width - page[1].width);
        for (const { y, height } of stones) expect(y + height).toBeLessThanOrEqual(shape.height);
        // The tray is between the two sides.
        expect(layout.scene.x).toBeGreaterThan(Math.max(...[...buttons, ...brushes].map(({ x, width }) => x + width)));
        expect(layout.scene.x + layout.scene.width).toBeLessThanOrEqual(shape.width - page[1].width);
        words.forEach((_, k) => expect(measured.measureText(words[k], letter) * 1.12 + 2.3 * letter, name).toBeLessThan(brushes[k].width));
        for (const text of [texts.gift(1), texts.gift(4), texts.allGifts]) expect(heightOf(text, path.line[0], path.note!.width - 16)).toBeLessThan(path.note!.height);
        for (const text of hints) expect(heightOf(text, layout.hintSize, hintWidth(layout)), `${name}: ${text}`).toBeLessThan(panel.height);
      }
    });

    it('takes a move back, and says when there is none', () => {
      const round = openGrid(module);
      const undo = () => tap(round, ...middleOf(UPRIGHT.buttons[0]));
      const drawn = () => {
        const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
        round.render(r);
        return JSON.stringify(r.calls);
      };
      const first = drawn();
      undo();
      write(round);
      advance(round, 2);
      expect(drawn()).not.toBe(first);
      undo();
      advance(round, 2);
      expect(drawn()).toBe(first);
    });

    it('draws a frame without making objects for the renderer, in both views', () => {
      for (const vue of ['2d', '3d']) {
        const round = openGrid(module, { vue });
        write(round);
        advance(round, 3);
        expect(freshObjects(createRecordingRenderer(VIEW), (r) => round.render(r)).filter((made) => !made.startsWith('poly'))).toEqual([]);
        if (vue === '3d') expect(createRecordingRenderer3D(VIEW).record(round).stats().triangles).toBeGreaterThan(1000);
      }
    });

    it('stays within the budget of a scene, at every level, with all its gifts and at the end', () => {
      for (const niveau of LEVELS) {
        const round = openGrid(module, { niveau, vue: '3d' });
        const { sheet } = round as unknown as { sheet: { gifts: number; trophy: P | null; puzzle: P } };
        sheet.gifts = game.texts.gifts.length;
        sheet.trophy = sheet.puzzle;
        const cost = () => createRecordingRenderer3D(VIEW).record(round).stats();
        const costs = [cost()];
        const { solution } = sheet.puzzle;
        (round as unknown as { write(values: readonly number[]): void }).write(solution);
        costs.push(cost());
        for (const { drawCalls, triangles } of costs) {
          expect(drawCalls).toBeLessThanOrEqual(40);
          expect(triangles).toBeLessThanOrEqual(60_000);
        }
      }
    });

    it('has cells that a finger can hold on a phone 360 px wide', () => {
      const scale = 336 / VIEW.width;
      for (const level of LEVELS) {
        const board = game.board(game.read(game.grids[level][0], level, 0));
        expect(cellRect(board, 0).width * scale, level).toBeGreaterThanOrEqual(24);
      }
      expect(boardOf(5, 5).pitch).toBeGreaterThan(44);
    });
  });
}
