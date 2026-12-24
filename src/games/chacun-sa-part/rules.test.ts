import { describe, expect, it } from 'vitest';
import { createRandom, randomInt } from '../../core/random';
import {
  createRound, cut, evidence, type Fraction, fractionOf, give, giveAll, HIGHEST, isBegun, isDone, isWon, KNIVES, largest, LEAST, type Level, LEVELS, lengthOf, marksOf, ORDERS, type Page, PAGES, pageOf, type Piece, roomOf,
  serve, shareOf, start, type State, takeBack, TWICE, undo, WHOLE, write,
} from './rules';

const round = (level: Level, seed: number): State => start(createRound(createRandom(seed), level));
const pageFor = (goods: readonly number[], friends: number, level: Level = 'moyen', writings: Page['writings'] = 1): Page =>
  ({ level, writings, food: 'tarte', goods, guests: (['lapin', 'renard', 'ours', 'chat', 'souris', 'herisson', 'chouette', 'grenouille'] as const).slice(0, friends) });
const of = (top: number, bottom = 1) => (WHOLE * top) / bottom;
const one = (page: Page): State => start([page, page]);
const total = ({ board }: State) => [...board.table, ...board.plates.flat()].reduce((sum, { length }) => sum + length, 0);
/** Every good is cut into as many parts as there are friends. */
function shareAll(state: State): State {
  let now = state;
  const { goods, guests } = pageOf(state);
  for (const _ of goods) now = cut(now, now.board.table.find(({ path }) => path.length === 0)!, guests.length)!;
  while (now.board.table.length > 0) now = (giveAll(now, largest(now)!) as { state: State }).state;
  return now;
}
const nameAll = (state: State): State => {
  const fraction = fractionOf(shareOf(pageOf(state)));
  if (state.step === 'share') return state;
  let now = write(state, fraction).state;
  if (now.step === 'other') now = write(now, marksOf(now)).state;
  return now;
};

describe('the pages', () => {
  it.each(LEVELS)('of level %s are the same for the same seed, and can all be shared and written, for 500 seeds', (level) => {
    for (let seed = 1; seed <= 500; seed++) {
      const pages = createRound(createRandom(seed), level);
      expect(createRound(createRandom(seed), level)).toEqual(pages);
      expect(pages).toHaveLength(PAGES);
      expect([pages[0].food, pages[0].goods, pages[0].guests.length]).toEqual(['tarte', [WHOLE], 2]);
      expect(pages.map(({ writings }) => writings)).toEqual({ facile: [0, 0, 0, 0], moyen: [1, 1, 1, 1], difficile: [1, 1, 2, 2] }[level]);
      expect(pages.filter(isBegun)).toHaveLength(2);
      let state = start(pages);
      while (!isDone(state)) {
        const page = pageOf(state);
        expect(KNIVES[level]).toContain(page.guests.length);
        expect(new Set(page.guests).size).toBe(page.guests.length);
        const served = serve(shareAll(state));
        expect(served.answer).toEqual({ kind: 'fair', star: page.writings === 0 });
        state = nameAll(served.state);
      }
      expect(state.stars).toBe(PAGES);
      expect(isWon(state)).toBe(true);
    }
  });

  it('ask for fractions that can be written, and written again where a second way is asked for', () => {
    for (const orders of [...Object.values(ORDERS), TWICE]) {
      for (const [goods, friends] of [...orders.whole, ...orders.begun]) {
        const { top, bottom } = fractionOf(shareOf(pageFor(goods, friends)));
        expect(Math.max(top, bottom) * (orders === TWICE ? 2 : 1), `${top}/${bottom}`).toBeLessThanOrEqual(HIGHEST);
        expect(goods.length).toBeLessThanOrEqual(3);
      }
      // Where a good is begun, neither the order nor the parts of the good are the answer.
      for (const [goods, friends] of orders.begun) expect(lengthOf({ top: goods.length, bottom: friends })).not.toBe(shareOf(pageFor(goods, friends)));
    }
  });
});

describe('sharing', () => {
  it('never loses a crumb, and goes back exactly, for any series of cuts and gifts', () => {
    const random = createRandom(4);
    for (let i = 0; i < 400; i++) {
      const level = LEVELS[i % LEVELS.length];
      let state = round(level, i);
      const seen: State[] = [];
      for (let k = 0; k < 25; k++) {
        const { table, plates } = state.board;
        const piece = table[randomInt(random, Math.max(1, table.length))] as Piece | undefined;
        const kind = randomInt(random, 4);
        const all = piece && kind === 2 ? giveAll(state, piece) : null;
        const next = !piece || kind === 3 ? takeBack(state, randomInt(random, plates.length))
          : kind === 0 ? cut(state, piece, KNIVES[level][randomInt(random, KNIVES[level].length)]) : kind === 1 ? give(state, piece, randomInt(random, plates.length)) : all && 'state' in all ? all.state : null;
        if (!next) continue;
        seen.push(state);
        state = next;
        expect(total(state)).toBe(pageOf(state).goods.reduce((sum, length) => sum + length, 0));
        for (const { length } of [...state.board.table, ...state.board.plates.flat()]) {
          expect(Number.isInteger(length)).toBe(true);
          expect(length).toBeGreaterThanOrEqual(LEAST);
        }
        for (const plate of state.board.plates) expect(plate.reduce((sum, { length }) => sum + length, 0)).toBeLessThanOrEqual(roomOf(pageOf(state)) * WHOLE);
      }
      while (seen.length > 0) {
        state = undo(state)!;
        expect(state.board).toEqual(seen.pop()!.board);
      }
      expect(undo(state)).toBeNull();
    }
  });

  it('accepts a share cut in any way, and tells what is left or who has more', () => {
    // Three tarts for four friends: a half and a quarter, or three quarters.
    let state = one(pageFor([of(1), of(1), of(1)], 4));
    expect(serve(state).answer).toEqual({ kind: 'left', count: 3 });
    for (let i = 0; i < 2; i++) state = cut(state, largest(state)!, 2)!;
    state = cut(state, largest(state)!, 4)!;
    state = (giveAll(state, state.board.table[0]) as { state: State }).state;
    expect(giveAll(state, { ...state.board.table[0], length: of(1, 2) })).toEqual({ missing: 4 });
    const quarters = giveAll(state, state.board.table[0]) as { state: State };
    expect(serve(quarters.state).answer).toEqual({ kind: 'fair', star: false });

    let mixed = one(pageFor([of(1), of(1), of(1)], 4));
    mixed = cut(cut(cut(mixed, mixed.board.table[0], 2)!, mixed.board.table[1], 4)!, mixed.board.table[2], 4)!;
    const [first, second, ...rest] = mixed.board.table;
    mixed = give(give(mixed, first, 0)!, second, 1)!;
    [0, 1, 2, 2, 2, 3, 3, 3].forEach((friend, i) => (mixed = give(mixed, rest[i], friend)!));
    expect(serve(mixed).answer).toEqual({ kind: 'fair', star: false });

    let uneven = one(pageFor([of(1), of(1, 2)], 2));
    uneven = give(give(uneven, uneven.board.table[0], 1)!, uneven.board.table[1], 0)!;
    const { state: after, answer } = serve(uneven);
    expect(answer).toEqual({ kind: 'unequal', most: 1, least: 0 });
    expect(after.pageMisses).toBe(1);
    expect(give(one(pageFor([of(1), of(1)], 4)), { good: 0, from: 0, length: of(1), path: [] }, 0)).not.toBeNull();
    // A plate holds what a share needs, in wholes.
    expect(give(after, { good: 0, from: 0, length: of(1), path: [] }, 1)).toBeNull();
  });

  it('refuses only what would be too small', () => {
    const state = one(pageFor([of(1, 4)], 2));
    expect(cut(state, state.board.table[0], 8)).toBeNull();
    expect(cut(state, state.board.table[0], 6)!.board.table).toHaveLength(6);
  });

  it('ends the page where nothing is written, with a star for the first try', () => {
    const page = pageFor([of(1), of(1)], 4, 'facile', 0);
    const { state, answer } = serve(shareAll(one(page)));
    expect(answer).toEqual({ kind: 'fair', star: true });
    expect([state.at, state.step, state.stars, state.past.length]).toEqual([1, 'share', 1, 0]);
    expect(state.board.table).toHaveLength(2);
    const late = serve(shareAll(serve(one(page)).state));
    expect(late.answer).toEqual({ kind: 'fair', star: false });
    expect(late.state.stars).toBe(0);
  });
});

describe('writing', () => {
  const named = (goods: readonly number[], friends: number, writings: Page['writings'] = 1) => serve(shareAll(one(pageFor(goods, friends, 'difficile', writings)))).state;
  const said = (state: State, top: number, bottom: number) => write(state, { top, bottom }).answer.verdict;

  it('accepts every equal fraction, and tells which way the others are wrong', () => {
    const state = named([of(1), of(1), of(1)], 4);
    expect([said(state, 3, 4), said(state, 6, 8), said(state, 9, 12)]).toEqual(['right', 'right', 'right']);
    expect([said(state, 3, 5), said(state, 4, 5), said(state, 4, 3), said(state, 1, 4)]).toEqual(['short', 'long', 'swapped', 'short']);
    const half = named([of(1), of(1, 2)], 3);
    expect([said(half, 1, 2), said(half, 3, 6), said(half, 2, 3), said(half, 1, 3), said(half, 2, 1)]).toEqual(['right', 'right', 'long', 'short', 'swapped']);
  });

  it('gives the star of a page to the first try of both steps, and never counts the same mistake twice', () => {
    const state = named([of(1, 2)], 3);
    const wrong = write(state, { top: 1, bottom: 3 });
    expect(wrong.answer.verdict).toBe('long');
    const again = write(wrong.state, { top: 1, bottom: 3 });
    expect(again.answer.verdict).toBe('again');
    expect(again.state).toBe(wrong.state);
    expect(write(wrong.state, { top: 1, bottom: 6 }).answer).toEqual({ verdict: 'right', star: false });
    expect(write(state, { top: 2, bottom: 12 }).answer).toEqual({ verdict: 'right', star: true });
    const late = serve(shareAll(serve(one(pageFor([of(1)], 2))).state)).state;
    expect(write(late, { top: 1, bottom: 2 }).answer.star).toBe(false);
  });

  it('asks for a second writing with other numbers at the last level', () => {
    const { state } = write(named([of(1), of(1), of(1)], 4, 2), { top: 6, bottom: 8 });
    expect(state.step).toBe('other');
    expect(said(state, 6, 8)).toBe('same');
    expect(said(state, 7, 9)).toBe('long');
    expect([said(state, 3, 4), said(state, 9, 12)]).toEqual(['right', 'right']);
    expect(marksOf(state)).toEqual({ top: 3, bottom: 4 });
  });

  it('has marks that are always a right answer, and another one than the first', () => {
    for (const [goods, friends] of [...TWICE.whole, ...TWICE.begun]) {
      const state = named(goods, friends, 2);
      expect(write(state, marksOf(state)).answer.verdict).toBe('right');
      for (let bottom = 1; bottom <= HIGHEST; bottom++) {
        const top = (shareOf(pageOf(state)) * bottom) / WHOLE;
        if (!Number.isInteger(top) || top > HIGHEST) continue;
        const next = write(state, { top, bottom }).state;
        expect(write(next, marksOf(next)).answer.verdict, `${top}/${bottom}`).toBe('right');
      }
    }
  });
});

it('proves a skill only where it was needed', () => {
  // Whole goods: the name can be copied from the order.
  const whole = nameAll(serve(shareAll(one(pageFor([of(1), of(1), of(1)], 4)))).state);
  expect(evidence(whole)).toEqual([{ skill: 'skill_fair_shares', tries: 1, firstTry: 1 }]);
  const begun = serve(shareAll(one(pageFor([of(1, 2)], 3, 'difficile', 2)))).state;
  const { state } = write(begun, { top: 1, bottom: 3 });
  expect(evidence(nameAll(state))).toEqual([
    { skill: 'skill_fair_shares', tries: 1, firstTry: 1 }, { skill: 'skill_fraction_name', tries: 2, firstTry: 0 }, { skill: 'skill_equal_fractions', tries: 1, firstTry: 1 },
  ]);
});

// The robots ----------------------------------------------------------------------------------------------------------

const pick = <T>(random: () => number, list: readonly T[]): T => list[randomInt(random, list.length)];
type Robot = (state: State, random: () => number) => { served: State; writes: (step: State) => Fraction };

/** Any piece, any knife, any friend, until it feels like serving; then any two numbers. */
const chance: Robot = (state, random) => {
  let now = state;
  for (let i = 0; i < 40 && random() > 0.06; i++) {
    const { table, plates } = now.board;
    if (table.length === 0) break;
    const piece = pick(random, table);
    const all = giveAll(now, piece);
    const kind = randomInt(random, 3);
    now = (kind === 0 ? cut(now, piece, pick(random, KNIVES[pageOf(now).level])) : kind === 1 ? give(now, piece, randomInt(random, plates.length)) : 'state' in all ? all.state : null) ?? now;
  }
  return { served: now, writes: () => ({ top: 1 + randomInt(random, HIGHEST), bottom: 1 + randomInt(random, HIGHEST) }) };
};
/** Shares well by trying, cut after cut. Knows that a loaf cut in four makes quarters, and counts: so many pieces, "in" the last knife. */
const namesOnly: Robot = (state, random) => {
  let now = state;
  for (let i = 0; i < 400 && now.board.table.length > 0; i++) {
    const piece = largest(now)!;
    const all = giveAll(now, piece);
    now = 'state' in all ? all.state : cut(now, piece, pick(random, KNIVES[pageOf(now).level])) ?? undo(now) ?? now;
  }
  const plate = now.board.plates[0];
  const seen = { top: plate.length, bottom: plate.at(-1)?.path.at(-1) ?? 1 };
  // Another writing: it has no idea of the size, and adds the same number above and below.
  return { served: now, writes: (step) => (step.step === 'other' ? { top: step.named!.top + 1, bottom: step.named!.bottom + 1 } : seen) };
};
/** Reads the numbers of the order: "3 pour 4". */
const order: Robot = (state) => {
  const { goods, guests } = pageOf(state);
  return { served: shareAll(state), writes: () => ({ top: goods.length, bottom: guests.length }) };
};
/** Knows, and is mistaken on one page out of five, at one of its steps. */
const usuallyRight: Robot = (state, random) => {
  const slip = random() < 0.2 ? pick(random, ['share', 'name'] as const) : null;
  const right = (step: State) => (step.step === 'other' ? marksOf(step) : fractionOf(shareOf(pageOf(step))));
  return { served: slip === 'share' ? state : shareAll(state), writes: (step) => (slip === 'name' && step.step === 'name' ? { ...right(step), bottom: right(step).bottom + 1 } : right(step)) };
};

const ROUNDS = 2000;
/** What each robot wins, in per cent. After a mistake the page has no star any more: it is finished well. */
function wins(robot: Robot, level: Level): number {
  let won = 0;
  for (let seed = 1; seed <= ROUNDS; seed++) {
    const random = createRandom(seed * 7919 + 1);
    let state = round(level, seed);
    while (!isDone(state)) {
      const { served, writes } = robot(state, random);
      const first = serve(served);
      let now = first.answer.kind === 'fair' ? first.state : serve(shareAll({ ...first.state, board: state.board, past: [] })).state;
      const { at } = now;
      while (now.at === at && now.step !== 'share') {
        const { step } = now;
        now = write(now, writes(now)).state;
        if (now.at === at && now.step === step) now = nameAll(now);
      }
      state = now;
    }
    if (isWon(state)) won++;
  }
  return (100 * won) / ROUNDS;
}

it('is not won by chance, nor with names alone, nor by reading the order, but by who understands', { timeout: 60_000 }, () => {
  const table = LEVELS.map((level) => ({ level, chance: wins(chance, level), names: wins(namesOnly, level), order: wins(order, level), usually: wins(usuallyRight, level) }));
  if (process.env.ROBOTS) console.log(JSON.stringify(table, null, 1));
  for (const { level, chance: a, names, order: b, usually } of table) {
    expect(a).toBeLessThan(0.5);
    expect(usually).toBeGreaterThan(75);
    // Nothing is written at the easy level: who shares well, by any way, has done all that it asks for.
    if (level === 'facile') continue;
    expect(names).toBeLessThan(5);
    expect(b).toBe(0);
  }
});
