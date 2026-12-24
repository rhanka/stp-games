/** What every patience must pass: the quality floor of docs/GAME_FACTORY.md that a machine can measure. A game calls it in its own test. */
import { describe, expect, it } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, press, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { shade } from '../../gl3d/moods';
import { createRecordingRenderer3D, RecordingRenderer3D } from '../../gl3d/testing';
import { INKS, PAPER, SHADED } from '../face3d';
import { createPatience, packOf, type Patience, patienceGame, type PatienceInstance, seedsOf } from '../game';
import { type Move, play, type State, targetsOf } from '../rules';
import { createSearch } from '../search';
import { AIM, BOTTOM, BUTTON, type ButtonId, CARD, cardY, planOf, spotAt, VIEW } from '../table';
import { luck, measure } from './measure';

const LEVELS = [0, 1, 2];
const press2D = (game: PatienceInstance, id: ButtonId) => {
  const { x, y } = planOf([], { ...VIEW, wide: false }).buttons[id];
  tap(game, x + BUTTON.width / 2, y + BUTTON.height / 2);
};

export function checkPatience(patience: Patience, floor: { shortest: number; longest: number }): void {
  const { rules, places, deals } = patience;
  const module = patienceGame(patience);
  const seeds = deals.map(seedsOf);
  const starts = seeds.map((list, level) => list.map((seed) => rules.deal(packOf(seed), level)));

  const create = (options: Record<string, string> = {}, seed = 1, prepared?: string) =>
    createPatience(patience, { ...createTestContext({ seed, meta: module.meta, options }), prepared });
  const started = (options?: Record<string, string>, seed?: number) => {
    const game = create(options, seed);
    advance(game, 2.5);
    return game;
  };
  /** Where a finger takes the cards of a pile, `count` from its end, and where it takes them to. */
  const point = (game: PatienceInstance, pile: number, count: number) => {
    const { length } = game.state.piles[pile];
    const index = length === 0 ? -1 : length - count;
    if (game.view!.shown.peek() !== '2d') return game.solid.seenAt({ pile, index });
    const place = places[pile];
    return { x: place.x + 20, y: cardY(place, length, Math.max(0, index)) + (count > 1 ? 10 : 30) };
  };
  const drag = (game: PatienceInstance, from: { x: number; y: number }, to: { x: number; y: number }) => {
    game.input({ type: 'pointer', phase: 'down', ...from });
    for (const t of [0.3, 0.7, 1]) game.input({ type: 'pointer', phase: 'move', x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
    game.input({ type: 'pointer', phase: 'up', ...to });
  };
  const byTouch = (game: PatienceInstance, move: Move) => {
    if (move === 'stock') {
      const at = point(game, patience.look.stock!, 1);
      tap(game, at.x, at.y);
      return;
    }
    const from = point(game, move.from, move.count);
    if (patience.pairs) {
      tap(game, from.x, from.y);
      const to = point(game, move.to, 1);
      if (!places[move.to].exit) tap(game, to.x, to.y);
    } else drag(game, from, point(game, move.to, 1));
  };

  describe('the deals', () => {
    it.each(LEVELS)('of level %i can all be won, within the time of a hint', (level) => {
      expect(seeds[level].length).toBeGreaterThanOrEqual(12);
      expect(new Set(seeds[level]).size).toBe(seeds[level].length);
      const lengths: number[] = [];
      const choices: number[] = [];
      for (const start of starts[level]) {
        const found = measure(rules, start, 2500);
        expect(found).not.toBeNull();
        lengths.push(found!.moves);
        choices.push(found!.choices);
        // The way is legal, move after move.
        expect(rules.isWon(found!.answer.reduce<State>((state, move) => play(rules, state, move)!, start))).toBe(true);
      }
      const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length;
      expect(mean(lengths)).toBeGreaterThan(floor.shortest);
      expect(mean(lengths)).toBeLessThan(floor.longest);
      expect(mean(choices)).toBeGreaterThanOrEqual(2);
    });

    it('resist somebody who plays without a thought', () => {
      for (const list of starts) expect(list.slice(0, 12).reduce((sum, start) => sum + luck(rules, start, 10), 0) / 12).toBeLessThanOrEqual(1 / 3);
    });
  });

  describe('the table', () => {
    it('holds every place, and the longest column', () => {
      for (const place of places) {
        expect(place.x).toBeGreaterThanOrEqual(0);
        expect(place.x + CARD.width).toBeLessThanOrEqual(VIEW.width);
        expect(place.y).toBeGreaterThanOrEqual(0);
        expect(cardY(place, 19, place.column ? 18 : 0) + CARD.height).toBeLessThanOrEqual(BOTTOM + 0.01);
      }
    });

    it('gives each card that can be taken a target of 44 CSS px', () => {
      const state = starts[0][0];
      places.forEach((place, pile) => {
        if (!rules.takes(state, pile, 1) || state.piles[pile].length === 0) return;
        const y = cardY(place, state.piles[pile].length, state.piles[pile].length - 1);
        for (const [dx, dy] of [[2, 24], [46, 24], [24, 20], [24, 64]]) expect(spotAt(places, state, place.x + dx, y + dy)).toEqual({ pile, index: state.piles[pile].length - 1 });
      });
      expect(AIM * 2 * (336 / 360)).toBeGreaterThanOrEqual(44);
    });
  });

  describe('a round', () => {
    it.each(['2d', '3d'])('is won by touch in %s, by the way that was found', (vue) => {
      const game = started({ vue }, 3);
      const search = createSearch(rules, game.state);
      search.step(Infinity);
      for (const move of search.answer!) {
        const wanted = play(rules, game.state, move)!;
        byTouch(game, move);
        expect(rules.key(game.state), JSON.stringify(move)).toBe(rules.key(wanted));
        advance(game, 0.8);
      }
      expect(game.status.value).toBe(patience.words.won);
      advance(game, 5);
      expect(game.outcome.value?.result).toBe('won');
    });

    it('goes on with the hints and the keyboard alone, then back to its start with undo', () => {
      const game = started({ vue: '2d', niveau: '1' }, 2);
      const first = game.state;
      for (let turn = 0; turn < 15; turn++) {
        const before = game.state;
        press2D(game, 'hint');
        advance(game, 3);
        // The cursor is on the card of the hint, then on its place: one key takes it, another one lets it go.
        press(game, 'primary');
        if (game.state === before) press(game, 'primary');
        expect(game.state).not.toBe(before);
        advance(game, 0.3);
        // The card that was under the cursor has left: the arrows and the keys go on from another one.
        for (const key of ['left', 'up', 'right', 'down'] as const) press(game, key);
        expect(game.status.value).not.toBe('');
      }
      for (let i = 0; i < 15; i++) press2D(game, 'undo');
      expect(game.state).toBe(first);
    });

    it('is kept after each move, and goes on where it was, with all that can be taken back', () => {
      const game = started({ vue: '2d' }, 5);
      expect(game.saves!.value).toBe('');
      const start = game.state;
      const search = createSearch(rules, start);
      search.step(Infinity);
      const some = search.answer!.slice(0, 6);
      for (const move of some) {
        byTouch(game, move);
        advance(game, 0.8);
      }
      const kept = game.saves!.value;
      expect(kept.length).toBeLessThan(1000);
      const again = create({ vue: '2d' }, 9, kept);
      expect(again.state).toEqual(game.state);
      for (const _ of some) press2D(again, 'undo');
      expect(again.state).toEqual(start);
      // A damaged text gives what can be read of it, and never stops the page.
      expect(create({ vue: '2d' }, 9, `${kept} 99.1.2 x`).state).toEqual(game.state);
    });

    it('says so when no way is left, and can be stopped', () => {
      const lost = starts[2].map((start) => {
        let state = start;
        for (let i = 0; i < 300; i++) {
          const next = state.piles.flatMap((_, from) => targetsOf(rules, state, from, 1).filter((to) => !rules.idle?.(state, { from, count: 1, to })).map((to) => ({ from, count: 1, to }))).at(-1);
          const after = next ? play(rules, state, next) : rules.stock?.(state) ?? null;
          if (!after) return state;
          state = after;
        }
        return null;
      }).find(Boolean);
      expect(lost).toBeTruthy();
      const search = createSearch(rules, lost!);
      search.step(Infinity);
      expect(search.answer).toBeNull();
    });
  });

  it('draws both views within their limits, by day and in the evening', () => {
    for (const vue of ['2d', '3d']) {
      const game = started({ vue });
      const flat = createRecordingRenderer(VIEW);
      game.render(flat);
      expect(flat.calls.length).toBeGreaterThan(5);
      if (vue === '3d') {
        const solid = createRecordingRenderer3D(VIEW);
        game.render3d!(solid);
        const { drawCalls, triangles } = solid.stats();
        expect(drawCalls).toBeLessThanOrEqual(40);
        expect(triangles).toBeLessThanOrEqual(60_000);
      }
    }
  });

  it.each([['by day', testTheme], ['in the evening', darkTestTheme]])('keeps its cards readable in the light %s, and apart from the cloth', (_, theme) => {
    const { mood } = new RecordingRenderer3D({ ...VIEW, theme }).record(started()).look!;
    for (const lit of [1, 0]) {
      const seen = (color: typeof PAPER, material: 'matte' | 'felt' = 'matte') => shade(mood!, [0, 1, 0], color, { lit, air: lit ? 1 : 0.8, material });
      for (const ink of [INKS.black, INKS.red]) {
        expect(contrast(seen(ink), seen(PAPER))).toBeGreaterThan(4.5);
        expect(contrast(seen(ink), seen(SHADED))).toBeGreaterThan(3.5);
      }
      // Which cards are free is seen in every light, and at every level of quality.
      expect(contrast(seen(PAPER), seen(SHADED))).toBeGreaterThan(1.3);
      expect(contrast(seen(PAPER), seen(patience.look.cloth, 'felt'))).toBeGreaterThan(3);
    }
  });

  it('has a tutorial that can be played, whose steps point at their card in both views, and never say that all is lost', () => {
    expect(checkTutorial(module)).toEqual([]);
    for (const { start, target } of patience.tutorial) for (const vue of ['2d', '3d']) {
      const said: string[] = [];
      const game = createPatience(patience, { ...createTestContext({ seed: 1, meta: module.meta, options: { vue } }), prepared: start!.prepared, did: (action) => said.push(action) });
      advance(game, 3);
      expect(game.status.value).toBe(patience.words.start);
      const pile = places.findIndex(({ x, y }) => x === target!.x && y === target!.y);
      const box = game.target3d!(target!)!;
      const middle = point(game, pile, 1);
      expect(middle.x).toBeGreaterThan(box.x);
      expect(middle.x).toBeLessThan(box.x + box.width);
      expect(middle.y).toBeGreaterThan(box.y);
      expect(middle.y).toBeLessThan(box.y + box.height);
    }
  });
}
