/** The look for grown-ups: the same round, the same touches, and what it may cost. */
import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { STEP, advance, tap, createTestContext, darkTestTheme, testTheme } from '../../core/testing';
import type { Theme } from '../../gl/types';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { createDeal } from './deals';
import module from './index';
import { placeWide } from '../../shell/placeBoard';
import { CARD, planOf, WIDE } from './layout';
import lampe from './parts/lampe';
import { type Card, cardsAt, COLUMNS, deal, DECK, hiddenCount, isWon, type Move, placedCount, play, type State } from './rules';
import { solve } from './solver';
import { createGame, createView3D, type SolitaireGame } from './testing/seen';
import type { Scene } from './view';

const { meta } = module;
const create = (skin: unknown, seed = 11) => createGame({ ...createTestContext({ seed, meta, options: { donne: 'gagnable' } }), skin });

function viewOf(state: State, more: Partial<Scene> = {}) {
  const shown: Scene = {
    state, placements: [], flights: new Map(), lifted: null, picked: [], targets: [], aimed: null, stockAimed: false, cursor: null, shake: null, buttons: [], won: null, ...more,
  };
  const view = createView3D({ scene: () => shown, held: () => null, showsHelp: false }, lampe);
  for (let i = 0; i < 180; i++) view.update(STEP, false);
  return view;
}
const record = (state: State, theme: Theme = testTheme, more: Partial<Scene> = {}) => {
  const view = viewOf(state, more);
  return new RecordingRenderer3D({ ...meta.view, theme }).record({ render3d: (r3) => view.draw(r3) });
};
function* positions(): Generator<State> {
  for (const [seed, count] of [[1, 1], [2, 3]] as const) {
    let state = createDeal(createRandom(seed), 'gagnable', count);
    yield state;
    for (const move of solve(state, 3000)!) yield (state = play(state, move)!);
  }
}

function playByTouch(game: SolitaireGame, state: State, move: Move): void {
  const { layout } = game.solid.inside.room;
  if (move.type !== 'move') {
    const at = game.seen(layout.STOCK.x + 24, layout.STOCK.y + 33);
    return tap(game, at.x, at.y);
  }
  const [home, end] = [layout.positionOf(state, move.from), layout.landingOf(state, move.to, cardsAt(state, move.from)[0])];
  const from = game.seen(home.x + 20, home.y + 5);
  const [a, b] = [game.seen(home.x + 24, home.y + 33), game.seen(end.x + 24, end.y + 33)];
  const to = { x: from.x + b.x - a.x, y: from.y + b.y - a.y };
  game.input({ type: 'pointer', phase: 'down', ...from });
  for (const t of [0.3, 0.7, 1]) game.input({ type: 'pointer', phase: 'move', x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  game.input({ type: 'pointer', phase: 'up', ...to });
}

describe('Tapis et lampe', () => {
  it('is proposed at 15 and over, and is no other game', () => {
    const [plain, real] = [create(undefined), create(lampe)];
    let state = createDeal(createRandom(11), 'gagnable', 1);
    for (const move of solve(state, 3000)!) {
      for (const game of [plain, real]) {
        advance(game, 2);
        playByTouch(game, state, move);
      }
      state = play(state, move)!;
      expect(real.score.value).toBe(placedCount(state));
      expect(real.status.value).toBe(plain.status.value);
    }
    for (const game of [plain, real]) advance(game, 3);
    expect(real.outcome.value).toEqual(plain.outcome.value);
    expect(real.outcome.value?.result).toBe('won');
    expect(meta.options!.find(({ id }) => id === 'decor')!.choices.map(({ value, ages }) => [value, ages])).toEqual([['classique', undefined], ['lampe', ['15']]]);
  });

  it('stays light in every position', () => {
    let [calls, moving, all, i] = [0, 0, 0, 0];
    let last!: State;
    const count = (stats: { drawCalls: number; triangles: number; still: number }) => {
      calls = Math.max(calls, stats.drawCalls);
      moving = Math.max(moving, stats.triangles - stats.still);
      all = Math.max(all, stats.triangles);
    };
    for (const state of positions()) {
      if (isWon(state)) last = state;
      if (i++ % 7 === 0 || hiddenCount(state) === 0) count(record(state).stats());
    }
    count(record(last, testTheme, { won: 1 }).stats());
    if (process.env.COST) throw new Error(JSON.stringify({ calls, moving, all }));
    expect(calls).toBeLessThanOrEqual(40);
    expect(moving).toBeLessThanOrEqual(60_000);
    expect(all).toBeLessThanOrEqual(100_000);
  });

  it.each([[1280, 800], [1280, 720], [1024, 768]])('takes at least 45 %% of a stage of %i x %i', (width, height) => {
    const { shape, scale } = placeWide({ width: width - 24, height: height - 24 }, WIDE.height, { width: 100, height: 140 });
    const view = viewOf(deal(DECK, 1));
    view.fit(shape, planOf(shape, scale), scale);
    const outline = view.field();
    let twice = 0;
    for (let i = 0; i < 8; i += 2) twice += outline[i] * outline[(i + 3) % 8] - outline[(i + 2) % 8] * outline[i + 1];
    expect(Math.abs(twice) / 2 / (shape.width * shape.height)).toBeGreaterThanOrEqual(0.45);
  });

  it('gives 44 px to each column on a phone of 360 x 640, and keeps the longest one over the buttons', () => {
    const run = Array.from({ length: 12 }, (_, i) => 51 - i);
    const state: State = { ...deal(DECK, 1), columns: [{ down: [0, 1, 2, 3, 4, 5], up: run }, ...Array.from({ length: 6 }, () => ({ down: [], up: [] }))], stock: [], waste: [] };
    const view = viewOf(state);
    const scale = 336 / 360;
    const r3 = new RecordingRenderer3D({ ...meta.view });
    Object.defineProperty(r3, 'free', { value: { x: -12 / scale, y: 0, width: 360 / scale, height: 540 } });
    view.draw(r3);
    const { layout } = view.inside.room;
    for (const y of [layout.STOCK.y, 82, 82 + CARD.height]) for (let i = 0; i < COLUMNS - 1; i++) {
      expect((view.seen(layout.columnX(i + 1) + 1, y + 1).x - view.seen(layout.columnX(i) + 1, y + 1).x) * scale).toBeGreaterThanOrEqual(43.9);
    }
    const [one, next] = [0, 1].map((i) => view.seen(layout.columnX(0) + 24, layout.upY(state.columns[0], i) + 2).y);
    expect((next - one) * scale).toBeGreaterThanOrEqual(14);
    expect(view.seen(layout.columnX(0) + 24, layout.upY(state.columns[0], 11) + CARD.height - 1).y).toBeLessThan(435);
  });

  it('is the same for two rounds that only differ by hidden cards, by day and in the evening', () => {
    const state = deal(DECK, 1);
    const swap = (cards: readonly Card[]) => [...cards].reverse();
    const other: State = { ...state, stock: swap(state.stock), columns: state.columns.map(({ down, up }) => ({ down: swap(down), up })) };
    for (const theme of [testTheme, darkTestTheme]) expect(JSON.stringify(record(other, theme).shapes())).toBe(JSON.stringify(record(state, theme).shapes()));
  });
});
