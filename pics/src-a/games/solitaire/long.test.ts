/** The longest columns on the smallest screen held flat: six hidden cards and a run of twelve, or a whole run. Each card is read, and taken where it is seen. */
import { describe, expect, it, vi } from 'vitest';
import { advance, createRecordingRenderer, createTestContext } from '../../core/testing';
import { placeWide } from '../../shell/placeBoard';
import lampe from './parts/lampe';
import type { State } from './rules';

const { long } = vi.hoisted(() => ({ long: { state: null as unknown } }));
vi.mock('./deals', () => ({ createDeal: () => long.state }));

const { default: module } = await import('./index');
const { AIM, CARD, FLAT, planOf, SOLID, WIDE } = await import('./layout');
const { createGame } = await import('./testing/seen');
const { cardOf, DECK, hiddenCount } = await import('./rules');

const { shape, scale } = placeWide({ width: 568 - 24, height: 320 - 24 }, WIDE.height, { width: 100, height: 232 }, true, WIDE.paper);
const plan = planOf(shape, scale);
/** The button 2D / 3D: the last 52 px of the column, with the edge under it. */
const SWITCH = { x: shape.width - 100 / scale, y: (56 + 180) / scale };

/** A run from the king down, on the last column or on the first one. The others are kings, so that the run has no other place. */
function longest(index: number, down: number, up: number): State {
  const run = Array.from({ length: up }, (_, i) => cardOf(i % 2 ? 1 : 0, 13 - i));
  const rest = DECK.filter((card) => !run.includes(card));
  const columns = Array.from({ length: 7 }, (_, i) => (i === index ? { down: rest.slice(0, down), up: run } : { down: [], up: [rest[down + i]] }));
  return { columns, stock: rest.slice(down + 7), waste: [], foundations: [0, 0, 0, 0], drawCount: 1 } as unknown as State;
}
const start = (vue: string, state: State) => {
  long.state = state;
  const game = createGame({ ...createTestContext({ seed: 1, meta: module.meta, options: { vue: vue === '2d' ? '2d' : '3d' } }), skin: vue === 'lampe' ? lampe : undefined });
  game.fit!(shape);
  const r = () => Object.assign(createRecordingRenderer(shape), { pixels: scale });
  game.render(r());
  advance(game, 3);
  return { game, draw: () => { const shown = r(); game.render(shown); return shown.calls; } };
};

describe.each([[6, 6, 13], [6, 6, 12], [6, 0, 13], [0, 6, 13], [0, 6, 12], [0, 0, 13]])('column %i, %i hidden and %i shown', (index, down, up) => {
  const state = longest(index, down, up);
  const column = state.columns[index];

  it.each(['2d', '3d', 'lampe'])('leaves the rank and the suit of each card in %s, clear of the button of the view', (vue) => {
    const { game, draw } = start(vue, state);
    const layout = vue === '2d' ? plan.layout : game.solid.inside.room.layout;
    const x = layout.columnX(index) + 3;
    const tops = column.up.map((_, i) => layout.upY(column, i, index));
    // Of the top of a card, what its rank and its suit take, less the edge of the next one: cards.ts, cards3d.ts.
    const [ink, least] = vue === '2d' ? [17.8, 12.9] : vue === 'lampe' ? [20.6, 11] : [22.3, 12];
    tops.forEach((y, i) => {
      if (i > 0) expect(y - tops[i - 1], String(i)).toBeGreaterThanOrEqual(ink);
      const [from, to] = [game.seen(x, y + 0.5), game.seen(x, y + ink)];
      expect((to.y - from.y) * scale, String(i)).toBeGreaterThanOrEqual(least);
      if (from.x + CARD.width * 0.8 > SWITCH.x) expect(to.y, String(i)).toBeLessThanOrEqual(SWITCH.y + 0.5);
    });
    if (vue === '2d') {
      // The rank and the suit have the same middle, and the suit is 14.6 high. The next card throws a shade 1.5 over its edge.
      const words = draw().filter(({ method, args }) => method === 'text' && Math.abs((args[1] as number) - x - 2.5) < 0.5).map(({ args }) => args[2] as number).filter((y) => y > tops[0]);
      expect(words).toHaveLength(up);
      words.slice(0, -1).forEach((y, i) => expect(y + 7.3, String(i)).toBeLessThanOrEqual(tops[i + 1] - 1.5 + 0.35));
    }
    expect(game.seen(x, tops[up - 1] + CARD.height - 1).y).toBeLessThanOrEqual(shape.height);
    // A card let go on what is seen of the last one is for this column.
    const seen = game.seen(x + 21, tops[up - 1] + 9);
    if (index === 6) expect(seen.y).toBeLessThan(SWITCH.y);
    const { x: overX, y: overY } = vue === '2d' ? seen : game.solid.touch(seen.x, seen.y);
    expect(layout.aimedTarget({ pile: 'waste' }, [{ pile: 'column', index }], overX, overY)).toEqual({ pile: 'column', index });
  });

  it.each(['2d', '3d', 'lampe'])('gives the finger the card that it touches in %s', (vue) => {
    const { game } = start(vue, state);
    const layout = vue === '2d' ? plan.layout : game.solid.inside.room.layout;
    const step = layout.stepsOf(column, index).up;
    for (let i = 0; i < up; i++) for (const part of [0.15, 0.45, 0.75]) {
      const at = game.seen(layout.columnX(index) + 20, layout.upY(column, i, index) + part * step);
      const { x, y } = vue === '2d' ? at : game.solid.touch(at.x, at.y);
      const from = layout.sourceAt(state, x, y) as { index: number; count: number };
      expect(from.index).toBe(index);
      // Where a strip has the reach of a finger, its neighbour may answer for it when it has a place to go, as upright.
      expect(Math.abs(from.count - (up - i)), `${i} ${part}`).toBeLessThanOrEqual(step < AIM ? 0 : 1);
    }
  });
});

it('opens a run in the hand, in both views', () => {
  const state = longest(6, 6, 12);
  expect(hiddenCount(state)).toBe(6);
  for (const vue of ['2d', '3d', 'lampe']) {
    const { game, draw } = start(vue, state);
    const layout = vue === '2d' ? plan.layout : game.solid.inside.room.layout;
    const at = game.seen(layout.columnX(6) + 20, layout.upY(state.columns[6], 0, 6) + 6);
    game.input({ type: 'pointer', phase: 'down', ...at });
    for (const t of [0.5, 1]) game.input({ type: 'pointer', phase: 'move', x: at.x - 90 * t, y: at.y - 10 * t });
    advance(game, 1);
    if (vue === '2d') {
      const words = draw().filter(({ method, args }) => method === 'text' && Math.abs((args[1] as number) - (layout.columnX(6) + 5.5 - 90)) < 0.5).map(({ args }) => args[2] as number);
      expect(words).toHaveLength(12);
      words.slice(1).forEach((y, i) => expect(y - words[i]).toBeCloseTo(FLAT.open, 5));
    } else {
      const { cards } = game.solid.inside;
      state.columns[6].up.slice(1).forEach((card, i) => expect(cards[card].goal.z - cards[state.columns[6].up[i]].goal.z).toBeCloseTo((vue === 'lampe' ? lampe.upright.open : SOLID.open) / 48, 5));
    }
  }
});
