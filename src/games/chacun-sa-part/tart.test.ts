// A tart has 24 strawberries, however it is cut: counted on the pictures of the game itself, after every sequence of cuts of the three levels.
import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { TONES } from './art';
import module from './index';
import { headOf } from './kept';
import { guestRect, placesOf, rowLane, VIEW } from './layout';
import { cut, FIRST, give, giveAll, GUESTS, KNIVES, LEAST, type Level, LEVELS, type Order, ORDERS, type Page, pageOf, type Piece, samePiece, serve, shareOf, fractionOf, start, type State, TWICE, WHOLE, write, writingsOf } from './rules';

const UPRIGHT = placesOf();
const word = ({ good, from }: Piece) => `${good}-${from.toString(36)}`;
const run = (level: Level, prepared: string, vue = '2d') => module.create(createTestContext({ meta: module.meta, options: { niveau: level, vue }, prepared }));

interface Kept { readonly state: State; readonly text: string }
/** A round left at its second page, with these tarts: what is kept of it, without the point at the end. */
function opened(level: Level, [goods, friends]: Order): Kept {
  const [whole, begun] = level === 'difficile' ? [TWICE.whole, TWICE.begun] : [ORDERS[level].whole, ORDERS[level].begun];
  const pages = [FIRST, [goods, friends] as Order, whole[0], begun[0]].map(([lengths, count], at): Page => ({ level, food: 'tarte', goods: lengths, guests: GUESTS.slice(0, count), writings: writingsOf(level, at) }));
  let state = cut(start(pages), start(pages).board.table[0], 2)!;
  state = serve((giveAll(state, state.board.table[0]) as { state: State }).state).state;
  let text = `${headOf(pages)}c0-0-2 a0-0 s`;
  if (state.step === 'name') {
    const { top, bottom } = fractionOf(shareOf(pageOf(state)));
    state = write(state, { top, bottom }).state;
    text += ` w${top}-${bottom}`;
  }
  expect(state.at).toBe(1);
  return { state, text };
}
const cutting = ({ state, text }: Kept, piece: Piece, parts: number): Kept | null => {
  const after = cut(state, piece, parts);
  return after && { state: after, text: `${text} c${word(piece)}-${parts}` };
};

interface Seen { readonly x: number; readonly y: number; readonly radius: number; readonly share: number }
/** Every strawberry of the picture: whole, or the share of it that a knife left. */
function berriesIn(game: GameInstance): Seen[] {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return r.calls.flatMap(({ method, args }): Seen[] => {
    if (method === 'circle' && args[3] === TONES.berry) return [{ x: args[0] as number, y: args[1] as number, radius: args[2] as number, share: 1 }];
    if (method !== 'poly' || args[1] !== TONES.berry) return [];
    const points = args[0] as number[];
    const [xs, ys] = [0, 1].map((side) => points.filter((_, i) => i % 2 === side));
    const area = Math.abs(xs.reduce((sum, x, i) => sum + x * ys[(i + 1) % ys.length] - xs[(i + 1) % xs.length] * ys[i], 0)) / 2;
    const radius = (Math.max(...ys) - Math.min(...ys)) / 2;
    const left = Math.min(...xs);
    // Less than half of one does not have its whole height: every one has the same, seen on the others.
    return [{ x: left, y: (Math.max(...ys) + Math.min(...ys)) / 2, radius: NaN, share: area / (Math.PI * SIZE.now ** 2 || radius) }];
  });
}
const SIZE = { now: 1 };
const sum = (berries: readonly Seen[]) => berries.reduce((all, { share }) => all + share, 0);
const settled = (level: Level, { text }: Kept) => {
  const game = run(level, `${text}.`);
  advance(game, 0.5);
  return game;
};

describe('a tart', () => {
  it.each(LEVELS)('has 24 strawberries of one size after every sequence of cuts, at level %s', (level) => {
    const seen = new Set<string>();
    let boards = 0;
    let cutOnes = 0;
    for (const order of [...ORDERS[level].whole, ...ORDERS[level].begun]) {
      const first = opened(level, order);
      const total = (24 * order[0].reduce((all, length) => all + length, 0)) / WHOLE;
      const visit = (kept: Kept, path: string, which: (made: readonly Piece[]) => Piece, piece: Piece) => {
        const game = settled(level, kept);
        const wholes = berriesIn(game).filter(({ radius }) => radius > 0);
        SIZE.now = wholes[0].radius;
        const berries = berriesIn(game);
        boards++;
        cutOnes += berries.length - wholes.length;
        expect(sum(berries), `${order[0].join()} ${path}`).toBeCloseTo(total, 0);
        expect(Math.abs(sum(berries) - total), `${order[0].join()} ${path}`).toBeLessThan(0.3);
        expect(Math.max(...wholes.map(({ radius }) => radius)) - Math.min(...wholes.map(({ radius }) => radius)), path).toBeLessThan(1e-6);
        // None lies over another one.
        for (const a of wholes) for (const b of wholes) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), `${order[0].join()} ${path}`).toBeGreaterThan(1.8 * a.radius);
        for (const parts of KNIVES[level]) {
          const after = cutting(kept, piece, parts);
          if (!after) continue;
          const made = after.state.board.table.filter(({ good, path: cuts }) => good === piece.good && cuts.length === piece.path.length + 1 && cuts.at(-1) === parts);
          visit(after, `${path}${parts}`, which, which(made));
        }
      };
      // The first piece each time, then the last one: what a piece shows depends on its place in the cut only.
      for (const [name, which] of [['first', (made: readonly Piece[]) => made[0]], ['last', (made: readonly Piece[]) => made.at(-1)!]] as const) {
        const key = `${order[0].join()} ${name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const { table } = first.state.board;
        visit(first, `${name} `, which, which(table));
      }
    }
    expect(boards).toBeGreaterThan(50);
    if (level !== 'facile') expect(cutOnes).toBeGreaterThan(0);
  });

  it('keeps them on the plates, when two shares are compared, and while the share is written', () => {
    const level = 'difficile';
    let kept = opened(level, [[WHOLE], 5]);
    for (const parts of [4, 3, 2, 2]) kept = cutting(kept, kept.state.board.table[0], parts) ?? kept;
    kept = cutting(kept, kept.state.board.table.at(-1)!, 4)!;
    const count = (now: Kept, more = '') => {
      const game = settled(level, { ...now, text: now.text + more });
      const whole = berriesIn(game).find(({ radius }) => radius > 0)!;
      SIZE.now = whole.radius;
      return berriesIn(game);
    };
    for (let i = 0; kept.state.board.table.length > 0; i++) {
      const [piece] = kept.state.board.table;
      const state = give(kept.state, piece, i % 5);
      if (!state) break;
      kept = { state, text: `${kept.text} g${word(piece)}-${i % 5}` };
      // A plate is smaller than the counter: a cut one counts here for what it is there.
      const berries = count(kept);
      expect(berries.filter(({ share }) => share > 0.99).length + berries.filter(({ radius }) => Number.isNaN(radius)).length, kept.text).toBeGreaterThanOrEqual(23);
    }
  });

  it('has as many in 3D as in 2D', () => {
    for (const [level, cuts] of [['facile', [4, 3, 2]], ['moyen', [2, 6, 2]], ['moyen', [3, 3, 2]], ['difficile', [5, 4]], ['difficile', [8, 3]], ['difficile', [2, 8]]] as const) {
      let kept = opened(level, ORDERS[level].whole[0]);
      for (const parts of cuts) kept = cutting(kept, kept.state.board.table[0], parts)!;
      const game = run(level, `${kept.text}.`, '3d');
      advance(game, 0.5);
      const solid = createRecordingRenderer3D(VIEW).record(game).shapes('mesh').filter(({ color }) => color.every((value, i) => Math.abs(value - TONES.berry[i]) < 1e-5));
      expect(solid).toHaveLength(berriesIn(settled(level, kept)).length);
    }
  });
});

describe('a piece of two strawberries', () => {
  const level = 'facile';
  const column = (): Kept => {
    let kept = opened(level, [[WHOLE], 4]);
    for (const parts of [4, 3]) kept = cutting(kept, kept.state.board.table[0], parts)!;
    return kept;
  };

  it('is cut in two halves of one strawberry each, one behind the other, that a finger tells apart', () => {
    const before = berriesIn(settled(level, column()));
    const after = cutting(column(), column().state.board.table[0], 2)!;
    expect(after.state.board.table.slice(0, 2).map(({ length }) => length)).toEqual([LEAST, LEAST]);
    const now = berriesIn(settled(level, after));
    // Every strawberry is where it was, as large as it was.
    const places = (all: readonly Seen[]) => all.map(({ x, y, radius }) => [x, y, radius].map((value) => value.toFixed(3)).join()).sort();
    expect(places(now)).toEqual(places(before));

    const { x, y, whole, deep } = rowLane(UPRIGHT, pageOf(after.state), 0);
    for (const [at, half] of [[y - deep * 0.3, 0], [y + deep * 0.3, 1]] as const) {
      const game = settled(level, after);
      tap(game, x + whole / 24, at);
      const { x: left, y: top, width, height } = guestRect(UPRIGHT, 4, 2);
      tap(game, left + width / 2, top + height / 2);
      expect(game.saves!.value).toContain(` g${word(after.state.board.table[half])}-2.`);
      expect(samePiece(after.state.board.table[0], after.state.board.table[1])).toBe(false);
    }
  });

  it('is also carried by the finger, each half alone', () => {
    const after = cutting(column(), column().state.board.table[0], 2)!;
    const { x, y, whole, deep } = rowLane(UPRIGHT, pageOf(after.state), 0);
    const { x: left, y: top, width, height } = guestRect(UPRIGHT, 4, 1);
    const game = settled(level, after);
    const pointer = (phase: 'down' | 'move' | 'up', px: number, py: number) => game.input({ type: 'pointer', phase, x: px, y: py });
    pointer('down', x + whole / 24, y + deep * 0.3);
    pointer('move', x + whole / 24, y - 40);
    pointer('move', left + width / 2, top + height / 2);
    pointer('up', left + width / 2, top + height / 2);
    expect(game.saves!.value).toContain(` g${word(after.state.board.table[1])}-1.`);
  });
});
