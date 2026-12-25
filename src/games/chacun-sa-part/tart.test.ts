// A tart has 24 strawberries, however it is cut: counted on the pictures of the game itself, after thousands of sequences of cuts, the same ones at each run.
import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, tap } from '../../core/testing';
import { createRandom } from '../../core/random';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { FOOD_TONES, TONES } from './art';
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

interface Seen { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number; readonly area: number }
/** A piece of the picture: its face, and the strawberries on it. */
interface Slice { readonly left: number; readonly top: number; readonly width: number; readonly height: number; readonly berries: Seen[] }
function slicesIn(game: GameInstance): Slice[] {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  const slices: Slice[] = [];
  for (const { method, args } of r.calls) {
    if (method === 'rect' && args[4] === FOOD_TONES.tarte.top) slices.push({ left: args[0], top: args[1], width: args[2], height: args[3], berries: [] });
    if (method === 'circle' && args[3] === TONES.berry) {
      const [x, y, radius] = args;
      slices.at(-1)!.berries.push({ left: x - radius, right: x + radius, top: y - radius, bottom: y + radius, area: Math.PI * radius ** 2 });
    }
    if (method !== 'poly' || args[1] !== TONES.berry) continue;
    const [xs, ys] = [0, 1].map((side) => args[0].filter((_, i) => i % 2 === side));
    const area = Math.abs(xs.reduce((sum, x, i) => sum + x * ys[(i + 1) % ys.length] - xs[(i + 1) % xs.length] * ys[i], 0)) / 2;
    slices.at(-1)!.berries.push({ left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys), area });
  }
  return slices.filter(({ berries }) => berries.length > 0);
}
const berriesIn = (game: GameInstance) => slicesIn(game).flatMap(({ berries }) => berries);
/** What is wrong with these pieces, for strawberries of this area. An empty list: each has its share of them, inside it, and none lies over another one. */
function faultsOf(slices: readonly Slice[], pieces: readonly Piece[], one: number): string[] {
  const faults: string[] = [];
  if (slices.length !== pieces.length) return [`${slices.length} pieces drawn for ${pieces.length}`];
  slices.forEach(({ left, top, width, height, berries }, i) => {
    const count = berries.reduce((sum, { area }) => sum + area / one, 0);
    if (Math.abs(count - pieces[i].length / LEAST) > 0.06) faults.push(`piece ${i} shows ${count.toFixed(2)} for ${(pieces[i].length / LEAST).toFixed(2)}`);
    // A piece is drawn one unit away from its ends.
    for (const berry of berries) if (berry.left < left - 1.01 || berry.right > left + width + 1.01 || berry.top < top || berry.bottom > top + height) faults.push(`a strawberry leaves piece ${i}`);
  });
  const all = slices.flatMap(({ berries }) => berries);
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1e-6 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1e-6) faults.push('two strawberries lie over one another');
  }));
  const sum = all.reduce((total, { area }) => total + area / one, 0);
  const due = pieces.reduce((total, { length }) => total + length, 0) / LEAST;
  if (Math.abs(sum - due) > 0.3) faults.push(`${sum.toFixed(2)} strawberries for ${due}`);
  return faults;
}
const settled = (level: Level, { text }: Kept) => {
  const game = run(level, `${text}.`);
  advance(game, 0.5);
  return game;
};

/** Boards seen at each level: there are too many to see them all. */
const BOARDS = 2500;

describe('a tart', () => {
  it.each(LEVELS)('has 24 strawberries of one size after any sequence of cuts, at level %s', (level) => {
    const random = createRandom(24);
    const pick = <T>(all: readonly T[]): T => all[Math.floor(random() * all.length)];
    const orders = [...ORDERS[level].whole, ...ORDERS[level].begun].map((order) => {
      const kept = opened(level, order);
      return { kept, one: Math.max(...berriesIn(settled(level, kept)).map(({ area }) => area)) };
    });
    const seen = new Set<string>();
    while (seen.size < BOARDS) {
      const order = pick(orders);
      let { kept } = order;
      for (let cuts = 0; cuts < 12; cuts++) {
        const after = cutting(kept, pick(kept.state.board.table), pick(KNIVES[level]));
        if (!after) continue;
        kept = after;
        if (seen.has(kept.text)) continue;
        seen.add(kept.text);
        expect(faultsOf(slicesIn(settled(level, kept)), kept.state.board.table, order.one), kept.text).toEqual([]);
      }
    }
  }, 120_000);

  it('keeps them apart where two thin strips of different cuts touch', () => {
    const level = 'difficile';
    let kept = opened(level, [[WHOLE / 2], 4]);
    const one = Math.max(...berriesIn(settled(level, kept)).map(({ area }) => area));
    const at = (from: number) => kept.state.board.table.find((piece) => piece.from === from)!;
    for (const [from, parts] of [[0, 2], [0, 2], [WHOLE / 8, 3], [WHOLE / 4, 5]]) kept = cutting(kept, at(from), parts)!;
    expect(faultsOf(slicesIn(settled(level, kept)), kept.state.board.table, one)).toEqual([]);
  });

  it('keeps them on the plates', () => {
    const level = 'difficile';
    let kept = opened(level, [[WHOLE], 5]);
    for (const parts of [4, 3, 2, 2]) kept = cutting(kept, kept.state.board.table[0], parts) ?? kept;
    kept = cutting(kept, kept.state.board.table.at(-1)!, 4)!;
    const { length } = kept.state.board.table;
    for (let i = 0; i < length; i++) {
      const [piece] = kept.state.board.table;
      kept = { state: give(kept.state, piece, i % 5)!, text: `${kept.text} g${word(piece)}-${i % 5}` };
      const { table, plates } = kept.state.board;
      const slices = slicesIn(settled(level, kept));
      expect(slices).toHaveLength(length);
      // Smaller on a plate than on the counter: one size on each.
      for (const [some, pieces] of [[slices.slice(0, table.length), table], [slices.slice(table.length), plates.flat()]] as const) {
        expect(faultsOf(some, pieces, Math.max(...some.flatMap(({ berries }) => berries.map(({ area }) => area)))), kept.text).toEqual([]);
      }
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
    const uncut = slicesIn(settled(level, column()))[0];
    const before = uncut.berries;
    const after = cutting(column(), column().state.board.table[0], 2)!;
    expect(after.state.board.table.slice(0, 2).map(({ length }) => length)).toEqual([LEAST, LEAST]);
    const [back, front] = slicesIn(settled(level, after));
    // The same strawberries, as large as before, one on each half.
    expect([back.berries.length, front.berries.length]).toEqual([1, 1]);
    [back, front].forEach(({ berries: [now] }, i) => {
      for (const side of ['left', 'right', 'area'] as const) expect(now[side]).toBeCloseTo(before[i][side], 6);
      expect(now.bottom - now.top).toBeCloseTo(before[i].bottom - before[i].top, 6);
      expect(Math.abs(now.top - before[i].top)).toBeLessThan(10);
    });
    // Two equal pieces look equal, there is not more tart than before, nor less, and they do not touch.
    expect((back.height + front.height) / uncut.height).toBeCloseTo(1, 1);
    expect([front.left, front.width, front.height]).toEqual([back.left, back.width, back.height]);
    expect(front.top - back.top - back.height).toBeGreaterThan(rowLane(UPRIGHT, pageOf(after.state), 0).deep * 0.2);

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

  it('stays where it is, as it is, when the other half is given', () => {
    const after = cutting(column(), column().state.board.table[0], 2)!;
    const both = slicesIn(settled(level, after));
    for (const gone of [0, 1]) {
      const left = settled(level, { ...after, text: `${after.text} g${word(after.state.board.table[gone])}-0` });
      const { berries, ...face } = slicesIn(left)[0];
      expect(berries).toHaveLength(1);
      expect(both[1 - gone]).toMatchObject(face);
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
