import { describe, expect, it } from 'vitest';
import type { GameInstance, Rect, SoundEffect } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, checkTutorial, createInSession, createRecordingRenderer, createTestContext, freshObjects, frenchFaults, press, tap } from '../../core/testing';
import { spokenFaults } from '../../voice/check';
import { approximate } from '../../ergo/approximate';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { FRIENDS } from './art';
import { fullRound, opening, otherOf, SECONDS, sizeFor } from './fullRound';
import module, { tutorialOf } from './index';
import { headOf, resume } from './kept';
import { guestRect as guestIn, outlineOf, placesOf, plateLane as plateIn, rectOf as rectIn, rowLane as rowIn, rowRect as rowRectIn, slotRect, type Target, targetsOf, VIEW } from './layout';
import {
  createRound, cut, FIRST, FOODS, type Fraction, fractionOf, giveAll, GUESTS, HIGHEST, isDone, KNIVES, largest, type Level, LEVELS, type Order, ORDERS, type Page, pageOf, roomOf, serve, shareOf, start, type State, TWICE, undo, WHOLE, write, writingsOf,
} from './rules';
import { gazeOf, isGlad, type Shown } from './scene';
import { en, fr, orderAloud, partOf as wordsOf, said as named } from './texts';
import { layWords } from './view';
import { taskOf, voice } from './voice';

const UPRIGHT = placesOf();
const { buttons: BUTTONS, check: CHECK, knife: knifeRect, number: numberRect, paper: PAPER, side: SIDE_PAPER } = UPRIGHT;
const SLOTS = { top: slotRect(UPRIGHT, 'top'), bottom: slotRect(UPRIGHT, 'bottom') };
const guestRect = (count: number, index: number) => guestIn(UPRIGHT, count, index);
const plateLane = (page: Page, index: number) => plateIn(UPRIGHT, page, index);
const rowLane = (page: Page, index: number) => rowIn(UPRIGHT, page, index);
const rowRect = (page: Page, index: number) => rowRectIn(UPRIGHT, page, index);
const rectOf = (target: Target, page: Page) => rectIn(UPRIGHT, target, page);

const { meta } = module;
type More = { prepared?: string; did?: (action: string) => void; sound?: (effect: SoundEffect) => void };
const create = (options: Record<string, string> = {}, seed = 1, more: More = {}) => module.create(createTestContext({ seed, meta, options, ...more }));
const middle = ({ x, y, width, height }: Rect) => [x + width / 2, y + height / 2] as const;
const touch = (game: GameInstance, rect: Rect) => tap(game, ...middle(rect));
const pointer = (game: GameInstance, phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number) => game.input({ type: 'pointer', phase, x, y });
const drag = (game: GameInstance, from: readonly [number, number], to: readonly [number, number]) => {
  pointer(game, 'down', ...from);
  for (let i = 1; i <= 4; i++) pointer(game, 'move', from[0] + ((to[0] - from[0]) * i) / 4, from[1] + ((to[1] - from[1]) * i) / 4);
  pointer(game, 'up', ...to);
};
const callsOf = (game: GameInstance) => {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return r.calls;
};
const written = (game: GameInstance) => callsOf(game).flatMap(({ method, args }) => (method === 'text' ? [String(args[0]).replace(/\u00a0/g, ' ')] : []));
const round = (level: Level, seed = 1): State => start(createRound(createRandom(seed), level));
/** A round that was left at the start of its second page, or of its third one, which has these goods and these friends. */
function left(level: Level, goods: readonly number[], friends: number, { food = 'tarte', third = false }: { food?: Page['food']; third?: boolean } = {}): { prepared: string; state: State } {
  const { whole, begun } = ORDERS[level];
  const orders: Order[] = [FIRST, third ? whole[0] : [goods, friends], third ? [goods, friends] : (level === 'difficile' ? TWICE.whole : whole)[0], (level === 'difficile' ? TWICE.begun : begun)[0]];
  const pages = orders.map(([lengths, count], at): Page => ({ level, food, goods: lengths, guests: GUESTS.slice(0, count), writings: writingsOf(level, at) }));
  let state = start(pages);
  const words: string[] = [];
  while (state.at < (third ? 2 : 1)) {
    for (const piece of state.board.table) {
      const parts = pageOf(state).guests.length;
      words.push(`c${piece.good}-0-${parts}`);
      state = cut(state, piece, parts)!;
    }
    while (state.board.table.length > 0) {
      const [piece] = state.board.table;
      words.push(`a${piece.good}-${piece.from.toString(36)}`);
      state = (giveAll(state, piece) as { state: State }).state;
    }
    words.push('s');
    state = serve(state).state;
    if (state.step === 'name') {
      const { top, bottom } = fractionOf(shareOf(pageOf(state)));
      words.push(`w${top}-${bottom}`);
      state = write(state, { top, bottom }).state;
    }
  }
  return { prepared: `${headOf(pages)}${words.join(' ')}.`, state };
}
const knife = (level: Level, parts: number) => knifeRect(KNIVES[level].length, KNIVES[level].indexOf(parts));

/** Cuts all the food in pieces of one size, by touch; the rules say the same. */
const cutAll = (game: GameInstance, state: State): State => {
  const page = pageOf(state);
  const size = sizeFor(page);
  let now = state;
  for (let piece = largest(now)!; piece.length > size; piece = largest(now)!) {
    const parts = [...KNIVES[page.level]].reverse().find((one) => (piece.length / size) % one === 0)!;
    now = cut(now, piece, parts)!;
    touch(game, knife(page.level, parts));
  }
  return now;
};
const giveOut = (game: GameInstance, state: State): State => {
  let now = state;
  while (now.board.table.length > 0) {
    now = (giveAll(now, now.board.table[0]) as { state: State }).state;
    touch(game, BUTTONS.all);
  }
  return now;
};
/** Up to the question. */
const share = (game: GameInstance, state: State): State => {
  const page = pageOf(state);
  const now = serve(giveOut(game, cutAll(game, state))).state;
  if (state.at > 0) touch(game, BUTTONS.serve);
  expect(game.status.value).toBe(page.writings ? fr.fair : fr.told(page));
  advance(game, page.writings ? 2 : 3);
  return now;
};
const answer = (game: GameInstance, state: State, fraction: Fraction): State => {
  touch(game, SLOTS.top);
  touch(game, numberRect(fraction.top - 1));
  touch(game, numberRect(fraction.bottom - 1));
  touch(game, CHECK);
  return write(state, fraction).state;
};
const partOf = (state: State): Fraction => fractionOf(shareOf(pageOf(state)));
/** Not the share, nor what a player sees again. */
const wrongOf = (state: State, step = 0): Fraction => {
  const right = partOf(state);
  const all = Array.from({ length: 36 }, (_, i) => ({ top: 1 + (i % 6), bottom: 2 + Math.floor(i / 6) }));
  return all.filter(({ top, bottom }) => top * right.bottom !== bottom * right.top && top * right.top !== bottom * right.bottom)[step];
};
/** Goes about with the arrows until the status says what is wanted: a player who listens. */
const go = (game: GameInstance, words: string) => {
  const random = createRandom(9);
  for (let i = 0; i < 3000; i++) {
    press(game, (['up', 'down', 'left', 'right'] as const)[Math.floor(random() * 4)]);
    if (game.status.value === words) return;
  }
  throw new Error(`never said: ${words}`);
};

/** A tablet, then a phone, both held flat: what the page gives to the box, and what lies over its corners. */
const FLAT = [{ width: 1256, height: 776, over: 104 }, { width: 716, height: 336, over: 164 }, { width: 1000, height: 744, over: 104 }, { width: 616, height: 336, over: 164 }, { width: 544, height: 296, over: 164 }].map(({ width, height, over }) => {
  const pixels = height / 400;
  return { width: width / pixels, height: 400, wide: true, over: { left: over / pixels, right: 56 / pixels }, pixels };
});

describe('a full round', () => {
  it.each(LEVELS)('is won at level %s by touch, in both views, as the script of the browser says', (level) => {
    let longest = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const game = create({ niveau: level, vue: seed % 2 ? '3d' : '2d' }, seed);
      let time = 0;
      for (const { x, y, says, then } of fullRound(seed, level)) {
        tap(game, x * VIEW.width, y * VIEW.height);
        expect(game.status.value).toBe(says);
        time += 0.3; // the browser
        for (let i = 0; then && i < 60 && game.status.value !== then; i++) time += advance(game, 0.1) / 60;
        if (then) expect(game.status.value).toBe(then);
      }
      time += advance(game, 4) / 60;
      expect(game.outcome.value).toEqual({ result: 'won', message: 'Quatre partages réussis, tous du premier coup !' });
      expect(game.score.value).toBe(4);
      longest = Math.max(longest, time);
    }
    if (level === 'moyen') expect(longest).toBeLessThan(SECONDS); // the level that the browser plays
  });

  it.each(LEVELS)('is won at level %s by keyboard alone', (level) => {
    const game = create({ niveau: level }, 4);
    let state = round(level, 4);
    while (!isDone(state)) {
      const page = pageOf(state);
      const size = sizeFor(page);
      for (let piece = largest(state)!; piece.length > size; piece = largest(state)!) {
        const parts = [...KNIVES[level]].reverse().find((one) => (piece.length / size) % one === 0)!;
        go(game, fr.atKnife(parts));
        press(game, 'primary');
        expect(game.status.value).toBe(fr.cut(parts));
        state = cut(state, piece, parts)!;
      }
      while (state.board.table.length > 0) {
        go(game, 'Bouton Un à chacun.');
        press(game, 'primary');
        state = (giveAll(state, state.board.table[0]) as { state: State }).state;
      }
      if (state.at > 0) {
        go(game, 'Bouton Servir.');
        press(game, 'primary');
      }
      expect(game.status.value).toBe(page.writings ? fr.fair : fr.told(page));
      state = serve(state).state;
      advance(game, page.writings ? 2 : 3);
      if (!page.writings) continue;
      const right = partOf(state);
      for (const { top, bottom } of [right, otherOf(right)].slice(0, page.writings)) {
        go(game, fr.atNumber(top));
        press(game, 'primary');
        go(game, fr.atNumber(bottom));
        press(game, 'primary');
        go(game, 'Bouton Vérifier.');
        press(game, 'primary');
        state = write(state, { top, bottom }).state;
      }
      advance(game, 3);
    }
    expect(game.outcome.value?.result).toBe('won');
  });

  it('can be won by dragging each piece to a friend, in any order, and cut in another way', () => {
    // Two tarts for three: halves and sixths are as right as thirds.
    const { prepared, state } = left('moyen', [WHOLE, WHOLE], 3);
    const game = create({ niveau: 'moyen' }, 1, { prepared });
    const page = pageOf(state);
    touch(game, knife('moyen', 2));
    touch(game, knife('moyen', 2));
    const at = (row: number, share_: number): [number, number] => { const { x, y, whole } = rowLane(page, row); return [x + share_ * whole, y]; };
    drag(game, at(0, 0.2), [...middle(guestRect(3, 0))]);
    expect(game.status.value).toBe(fr.gaveTo(page.guests[0]));
    drag(game, at(0, 0.8), [...middle(guestRect(3, 2))]);
    drag(game, at(1, 0.2), [...middle(guestRect(3, 1))]);
    touch(game, knife('moyen', 3));
    for (const [i, where] of [0.55, 0.7, 0.9].entries()) drag(game, at(1, where), [...middle(guestRect(3, i))]);
    touch(game, BUTTONS.serve);
    expect(game.status.value).toBe(fr.fair);
    advance(game, 2);
    for (const value of [4, 6]) touch(game, numberRect(value - 1)); // 4/6 is 2/3
    touch(game, CHECK);
    expect(game.status.value).toBe(fr.named({ top: 4, bottom: 6 }, page));
    expect(game.score.value).toBe(2);
  });

  it('is finished, and not lost, without its stars', () => {
    const game = create({ niveau: 'moyen' }, 2);
    let state = round('moyen', 2);
    while (!isDone(state)) {
      state = share(game, state);
      if (state.at < 3) {
        state = answer(game, state, wrongOf(state));
        expect(game.outcome.value).toBeNull();
      }
      state = answer(game, state, partOf(state));
      advance(game, 3);
    }
    expect(game.outcome.value).toEqual({ result: 'finished', message: 'Quatre partages réussis, dont 1 du premier coup !' });
  });

  it('is the same for the same seed, and tells its page to the capsule', () => {
    const [a, b] = [create({}, 7), create({}, 7)];
    expect(a.status.value).toBe(b.status.value);
    expect(a.status.value).toBe(opening(round('moyen', 7)));
    expect(a.chapter!.value).toEqual({ name: 'Partage', count: '1/4' });
    // The scene shows all that is said, so that no message of the page comes over it.
    expect(a.written!.value).toBe(true);
    expect(written(a)).toContain(fr.guide);
  });
});

describe('a mistake', () => {
  it('shows two shares that differ side by side, with what is missing hatched, then says what can be done', () => {
    const seed = 1;
    const page = pageOf(round('moyen', seed));
    const game = create({ niveau: 'moyen' }, seed);
    touch(game, knife('moyen', 4));
    for (const friend of [0, 0, 0, 1]) touch(game, guestRect(2, friend));
    advance(game, 1);
    const calm = callsOf(game).filter(({ method }) => method === 'line').length;
    touch(game, BUTTONS.serve);
    const words = fr.unequal(page.guests[0], page.guests[1]);
    expect(game.status.value.startsWith(`${words} `)).toBe(true);
    expect(written(game)).toContain(words);
    // Those who listen hear what both have.
    expect(game.status.value).toContain('3 morceaux');
    expect(game.status.value).toContain('1 morceau, ');
    expect(callsOf(game).filter(({ method }) => method === 'line').length).toBeGreaterThan(calm + 5);
    touch(game, BUTTONS.serve);
    expect(game.status.value).toContain(fr.equal);
    // Put right: the friend gives a piece back, and it goes to the other.
    touch(game, guestRect(2, 0));
    expect(game.status.value).toBe(fr.took(page.guests[0]));
    expect(callsOf(game).filter(({ method }) => method === 'line').length).toBeLessThanOrEqual(calm + 5);
    touch(game, guestRect(2, 1));
    touch(game, BUTTONS.serve);
    expect(game.status.value).toBe(fr.fair);
  });

  it('says what is left, and how to go on', () => {
    const seed = 1;
    const game = create({ niveau: 'moyen' }, seed);
    touch(game, BUTTONS.serve);
    expect(game.status.value).toBe('Il reste un morceau à partager.');
    touch(game, knife('moyen', 3));
    touch(game, BUTTONS.all);
    touch(game, BUTTONS.serve);
    expect(game.status.value).toBe(`Il reste un morceau à partager. ${fr.share}`);
    touch(game, knife('moyen', 2));
    touch(game, BUTTONS.all);
    touch(game, BUTTONS.serve);
    expect(game.status.value).toBe(fr.fair); // thirds and sixths
  });

  it('shows how long the written fraction is, then the parts to count, then their numbers', () => {
    for (const level of ['moyen', 'difficile'] as const) {
      for (let seed = 1; seed <= 8; seed++) {
        const game = create({ niveau: level }, seed);
        let state = share(game, round(level, seed));
        const { food } = pageOf(state);
        const right = partOf(state);
        for (let i = 0; i < 3; i++) {
          const wrong = wrongOf(state, i);
          const short = wrong.top * right.bottom < right.top * wrong.bottom;
          state = answer(game, state, wrong);
          expect(game.status.value).toContain(fr[short ? 'short' : 'long'](wrong, food));
          expect(written(game)).toContain(named(wrong));
          expect(game.status.value.includes(fr.count(food))).toBe(i === 1);
          expect(game.status.value.includes(fr.counted(right, food))).toBe(i === 2);
          // Marks to count: from the second mistake.
          expect(callsOf(game).filter(({ method, args }) => method === 'circle' && args[2] === 3)).toHaveLength(i === 0 ? 0 : right.top);
        }
        // The same numbers again: not a new mistake.
        touch(game, CHECK);
        expect(game.status.value).toBe(fr.again);
        answer(game, state, right);
        expect(game.score.value).toBe(0);
      }
    }
  });

  it('knows numbers that were turned over, and asks for other ones on the second writing', () => {
    const { prepared, state: before } = left('difficile', [WHOLE, WHOLE], 3, { third: true });
    const game = create({ niveau: 'difficile' }, 1, { prepared });
    let state = share(game, before);
    const right = partOf(state);
    const { food } = pageOf(state);
    state = answer(game, state, { top: right.bottom, bottom: right.top });
    expect(game.status.value).toBe(fr.swapped({ top: right.bottom, bottom: right.top }, food));
    state = answer(game, state, right);
    expect(game.status.value).toBe(fr.other(right));
    state = answer(game, state, right);
    expect(game.status.value).toBe(fr.same);
    answer(game, state, otherOf(right));
    expect(game.status.value).toBe(fr.twice(right, otherOf(right)));
  });

  it('never scolds, and refuses with a reason what cannot be done', () => {
    const { prepared, state: { pages: [, page] } } = left('facile', [WHOLE], 4);
    const again = () => create({ niveau: 'facile' }, 1, { prepared });
    const game = again();
    touch(game, BUTTONS.undo);
    expect(game.status.value).toBe(fr.start);
    touch(game, BUTTONS.all);
    expect(game.status.value).toBe('Il manque 3 morceaux de cette taille.');
    touch(game, guestRect(4, 1));
    expect(game.status.value).toBe(fr.gaveTo(page.guests[1]));
    touch(game, knife('facile', 2));
    expect(game.status.value).toBe(fr.empty);
    touch(game, guestRect(4, 0));
    expect(game.status.value).toBe(fr.empty);
    touch(game, guestRect(4, 1));
    for (const parts of [4, 4]) touch(game, knife('facile', parts));
    expect(game.status.value).toBe(fr.cut(4));
    // Sixteenths are not cut again.
    const small = again();
    touch(small, knife('facile', 4));
    touch(small, rowRect(page, 0));
    touch(small, knife('facile', 4));
    touch(small, rowRect(page, 0));
    touch(small, knife('facile', 4));
    expect(small.status.value).toBe(fr.small);
  });

  it('puts every number of a new try over the last one', () => {
    const game = create({ niveau: 'moyen' }, 2);
    let state = share(game, round('moyen', 2));
    state = answer(game, state, wrongOf(state));
    const right = partOf(state);
    touch(game, numberRect(right.top - 1));
    touch(game, numberRect(right.bottom - 1));
    touch(game, CHECK);
    expect(game.status.value).toBe(fr.named(right, pageOf(state)));
  });
});

describe('the next page', () => {
  it('begins with nothing of the last one: no comparison, no number, no piece on its way, no star', () => {
    for (const vue of ['2d', '3d']) {
      for (const early of [false, true]) {
        const game = create({ niveau: 'moyen', vue }, 5);
        let state = share(game, round('moyen', 5));
        state = answer(game, state, wrongOf(state));
        state = answer(game, state, partOf(state));
        advance(game, early ? 0.8 : 3);
        if (early) tap(game, 168, 250);
        expect(game.status.value).toBe(opening(state));
        // The same picture as a round that would begin there, once its time is the same.
        const fresh = written(game);
        advance(game, 2);
        expect(written(game)).toEqual(fresh);
        expect(fresh).toContain(fr.order(pageOf(state)));
        expect(fresh).not.toContain(fr.check);
        const r3 = vue === '3d' ? createRecordingRenderer3D(VIEW).record(game) : null;
        // All the trays are empty: nobody is glad yet.
        if (r3) expect(r3.shapes().length).toBeGreaterThan(100);
        touch(game, BUTTONS.undo);
        expect(game.status.value).toBe(fr.start);
      }
    }
  });

  it('is not touched by a finger that held a piece when a key served', () => {
    const { prepared, state: before } = left('moyen', [WHOLE, WHOLE], 3);
    const game = createInSession(module, { options: { niveau: 'moyen' }, prepared });
    let state = before;
    const page = pageOf(state);
    state = giveOut(game, cutAll(game, state));
    const [x, y] = middle(guestRect(3, 0));
    pointer(game, 'down', x, y);
    go(game, 'Bouton Servir.');
    press(game, 'primary');
    expect(game.status.value).toBe(fr.fair);
    pointer(game, 'move', x, 230);
    pointer(game, 'up', x, 230);
    expect(game.status.value).toBe(fr.fair);
    advance(game, 2);
    expect(game.status.value.startsWith(fr.ask(page.food))).toBe(true);
  });

  it('is not begun by the touch that ended the last one', () => {
    const game = create({ niveau: 'moyen' }, 5);
    let state = share(game, round('moyen', 5));
    state = answer(game, state, partOf(state));
    advance(game, 0.8);
    // On a knife of the page that comes.
    const [x, y] = middle(knife('moyen', 2));
    pointer(game, 'down', x, y);
    pointer(game, 'up', x, y);
    expect(game.status.value).toBe(opening(state));
  });
});

describe('the hands', () => {
  it('choose a piece, which the knife then cuts and which then goes to a friend', () => {
    const { prepared, state } = left('moyen', [WHOLE, WHOLE], 6);
    const game = create({ niveau: 'moyen' }, 1, { prepared });
    const page = pageOf(state);
    touch(game, rowRect(page, 1));
    expect(game.status.value.startsWith(fr.chosen)).toBe(true);
    touch(game, knife('moyen', 3));
    go(game, fr.atRow(page.food, 2, fr.seen(page, [0, 1, 2].map((i) => ({ good: 1, from: (i * WHOLE) / 3, length: WHOLE / 3, path: [3] })))));
    go(game, fr.atRow(page.food, 1, fr.seen(page, [{ good: 0, from: 0, length: WHOLE, path: [] }])));
  });

  it('take a step back, one after the other, to the start', () => {
    const { prepared, state: before } = left('moyen', [WHOLE, WHOLE], 3);
    const game = create({ niveau: 'moyen' }, 1, { prepared });
    let state = giveOut(game, cutAll(game, before));
    while (undo(state)) {
      state = undo(state)!;
      touch(game, BUTTONS.undo);
      expect(game.status.value).toBe(fr.undone);
    }
    touch(game, BUTTONS.undo);
    expect(game.status.value).toBe(fr.start);
  });

  it('take a piece back from a tray to the counter, and drop one beside everything without harm', () => {
    const seed = 1;
    const game = create({ niveau: 'moyen' }, seed);
    const page = pageOf(round('moyen', seed));
    touch(game, knife('moyen', 4));
    touch(game, guestRect(2, 0));
    drag(game, [...middle(guestRect(2, 0))], [168, 240]);
    expect(game.status.value).toBe(fr.took(page.guests[0]));
    drag(game, [100, 245], [168, 480]);
    pointer(game, 'down', 100, 245);
    pointer(game, 'move', 100, 100);
    pointer(game, 'cancel', 100, 100);
    go(game, fr.atGuest(page.guests[0], ''));
    expect(game.status.value).toBe(fr.atGuest(page.guests[0], ''));
  });

  it('may hold a piece beyond every edge of the picture', () => {
    const game = create({ niveau: 'moyen' }, 3);
    const { x, y } = rowLane(pageOf(round('moyen', 3)), 0);
    pointer(game, 'down', x + 20, y);
    for (const [a, b] of [[0, y], [VIEW.width, y], [100, 0], [100, VIEW.height], [0, 0], [VIEW.width, VIEW.height]]) {
      pointer(game, 'move', a, b);
      expect(() => createRecordingRenderer3D(VIEW).record(game)).not.toThrow();
    }
  });

  it('hear soft sounds, that say no more than what is seen', () => {
    const heard: SoundEffect[] = [];
    const seed = 1;
    const game = create({ niveau: 'moyen' }, seed, { sound: (effect) => heard.push(effect) });
    let state = round('moyen', seed);
    touch(game, BUTTONS.serve);
    touch(game, knife('moyen', 2));
    touch(game, BUTTONS.undo);
    expect(heard.splice(0)).toEqual(['tap', 'card', 'card']);
    state = share(game, state);
    expect(heard.splice(0)).toEqual(['card', 'move', 'pickup']);
    state = answer(game, state, { top: 1, bottom: 3 });
    expect(heard.splice(0)).toEqual(['tap', 'tap', 'tap', 'tap']);
    answer(game, state, { top: 1, bottom: 2 });
    expect(heard).toEqual(['tap', 'tap', 'tap', 'pickup']);
  });
});

describe('the keyboard and the screen reader', () => {
  it('reach everything from everywhere, and never hear the fraction', () => {
    const ways = ['up', 'down', 'left', 'right'] as const;
    for (const [level, goods, friends, writes, shape] of [['moyen', 2, 3, false, null], ['difficile', 3, 8, false, null], ['difficile', 1, 8, false, FLAT[0]], ['moyen', 3, 2, false, FLAT[1]], ['moyen', 2, 6, true, null], ['moyen', 2, 6, true, FLAT[0]]] as const) {
      const { prepared, state: before } = left(level, Array.from({ length: goods }, () => WHOLE), friends);
      const base = () => {
        const game = create({ niveau: level }, 1, { prepared });
        const now = writes ? share(game, before) : cutAll(game, before);
        if (shape) game.fit!(shape);
        return { game, state: now };
      };
      const { state } = base();
      const page = pageOf(state);
      const seen = new Set<string>();
      const queue: (typeof ways)[number][][] = [['down']];
      while (queue.length) {
        const path = queue.shift()!;
        const { game } = base();
        for (const way of path) press(game, way);
        const here = game.status.value;
        if (seen.has(here)) continue;
        seen.add(here);
        for (const way of ways) queue.push([...path, way]);
      }
      expect(seen.size, [...seen].join(' | ')).toBe(targetsOf(page, writes).length);
      const { top, bottom } = partOf(state);
      for (const text of [...seen, opening(state), fr.ask(page.food)]) expect(text).not.toContain(`${top}/${bottom}`);
    }
  });

  it('take a step back with the second key, in both steps', () => {
    const game = create({ niveau: 'moyen' }, 2);
    touch(game, knife('moyen', 2));
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.undone);
    share(game, round('moyen', 2));
    touch(game, numberRect(0));
    touch(game, numberRect(4));
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.atSlot(false, 0));
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.atSlot(true, 0));
    touch(game, CHECK);
    expect(game.status.value).toBe(fr.both);
  });
});

it('plays the tutorial by touch and by keyboard, in both languages', () => {
  expect(checkTutorial(module)).toEqual([]);
  for (const t of [fr, en]) expect(tutorialOf(t)).toHaveLength(5);
  const done: string[] = [];
  const step = (prepared: string, words: string) => {
    const game = create({}, 1, { prepared, did: (action) => done.push(action) });
    go(game, words);
    press(game, 'primary');
  };
  step('couper', fr.atKnife(2));
  step('donner', 'Bouton Un à chacun.');
  step('servir', 'Bouton Servir.');
  step('ecrire', fr.atNumber(2));
  step('verifier', 'Bouton Vérifier.');
  expect(done).toEqual(['cut', 'give', 'serve', 'number', 'check']);
});

/** Every page that a round can have, with each food. */
const pages: Page[] = LEVELS.flatMap((level) => [FIRST, ...ORDERS[level].whole, ...ORDERS[level].begun, ...(level === 'difficile' ? [...TWICE.whole, ...TWICE.begun] : [])].flatMap(([goods, friends]) => FOODS.map((food) => ({ level, food, goods, guests: GUESTS.slice(0, friends), writings: writingsOf(level, 1) }))));

describe('layout', () => {
  it('gives everything 44 units, inside the screen, apart from one another', () => {
    for (const page of pages) {
      for (const writes of [false, true]) {
        const areas = targetsOf(page, writes).map((target: Target) => rectOf(target, page));
        for (const [i, a] of areas.entries()) {
          expect(Math.min(a.width, a.height), JSON.stringify(a)).toBeGreaterThanOrEqual(44);
          expect(a.x).toBeGreaterThanOrEqual(3);
          expect(a.x + a.width).toBeLessThanOrEqual(VIEW.width - 3);
          expect(a.y + a.height).toBeLessThanOrEqual(VIEW.height);
          for (const b of areas.slice(i + 1)) expect(Math.max(b.x - a.x - a.width, a.x - b.x - b.width, b.y - a.y - a.height, a.y - b.y - b.height)).toBeGreaterThan(-0.01);
          const paper = writes ? SIDE_PAPER : PAPER;
          expect(a.x >= paper.x + paper.width || a.y >= paper.y + paper.height || a.y + a.height <= paper.y).toBe(true);
        }
      }
      // A tray holds the wholes that a share can need, and stays with its friend.
      page.guests.forEach((_, i) => {
        const lane = plateLane(page, i);
        const at = guestRect(page.guests.length, i);
        expect(lane.x).toBeGreaterThanOrEqual(at.x);
        expect(lane.x + lane.whole * roomOf(page)).toBeLessThanOrEqual(at.x + at.width);
        expect(lane.whole).toBeGreaterThanOrEqual(60);
      });
    }
  });

  it('writes every text in 12 units or more, on its paper, whole, in both languages', () => {
    const r = { measureText: (value: string, size: number, options?: { weight?: string }) => approximate(value, options?.weight === 'bold' ? 'bold' : 'normal').width * size };
    const fits = (order: string | null, says: readonly string[], paper: Rect, letters = UPRIGHT.letters) => {
      const lines = layWords(r, order, says, paper, letters);
      const { size } = lines[0];
      expect(size).toBeGreaterThanOrEqual(letters[1]);
      expect(lines[0].y - size * 0.55, says.join(' ')).toBeGreaterThanOrEqual(paper.y + 4);
      expect(lines.at(-1)!.y + size * 0.55).toBeLessThanOrEqual(paper.y + paper.height - 4);
      for (let i = 1; i < lines.length; i++) expect(lines[i].y - lines[i - 1].y, `${says.join(' ')} ${size}`).toBeGreaterThanOrEqual(size * 1.1);
      for (const { text, bold } of lines) {
        expect(r.measureText(text, size, { weight: bold ? 'bold' : 'normal' }), text).toBeLessThanOrEqual(paper.width - 20);
        expect(text).not.toMatch(/^[:;!?»]|«$/);
      }
      expect(lines.map(({ text }) => text).join(' ').replace(/\s/g, ' ')).toBe([...(order ? [order] : []), ...says].join(' '));
    };
    for (const t of [fr, en]) {
      const short = [t.first, t.guide, ...Object.values(t.helps), t.damaged, t.earlier, t.chosen, t.cut(8), t.gave, t.missing(1), t.missing(7), t.small, t.empty, t.undone, t.start, t.fair, ...GUESTS.flatMap((guest) => [t.gaveTo(guest), t.took(guest), t.full(guest)])];
      for (const page of pages) {
        const order = t.order(page);
        for (const text of short) fits(order, [text], PAPER);
        for (const count of [1, 8]) fits(order, [t.left(count), t.share], PAPER);
      }
      for (const most of GUESTS) for (const least of GUESTS) if (most !== least) for (const page of pages.slice(0, 40)) fits(t.order(page), [t.unequal(most, least), t.equal], PAPER);
      for (const food of FOODS) {
        const [low, high] = [{ top: 2, bottom: 3 }, { top: 12, bottom: 11 }];
        for (const text of [t.short(high, food), t.long(high, food), t.swapped(high, food), t.swapped(low, food), t.both, t.again, t.same, ...pages.filter((page) => page.food === food).map((page) => t.named({ top: 10, bottom: 12 }, page)), t.other(high), t.twice(low, high)]) fits(t.ask(food), [text], SIDE_PAPER);
        for (const text of [t.short(high, food), t.long(high, food), t.swapped(high, food), t.swapped(low, food)]) for (const help of [t.count(food), t.counted({ top: 10, bottom: 12 }, food)]) fits(null, [text, help], SIDE_PAPER);
      }
    }
  });
});

describe('drawing', () => {
  /** The heaviest pages, at every step. */
  const steps = (vue: string, level: Level, { prepared, state: before }: ReturnType<typeof left>) => {
    const game = create({ vue, niveau: level }, 1, { prepared });
    let state = before;
    return { game, all: [
      () => {},
      () => { state = cutAll(game, state); },
      () => { touch(game, guestRect(pageOf(state).guests.length, 0)); advance(game, 0.1); },
      () => { touch(game, BUTTONS.serve); advance(game, 0.1); },
      () => { touch(game, BUTTONS.undo); state = giveOut(game, state); advance(game, 1); },
      () => { touch(game, BUTTONS.serve); state = serve(state).state; advance(game, 0.3); },
      () => { advance(game, 2); },
      ...(pageOf(before).writings ? [
        () => { state = answer(game, state, wrongOf(state)); state = answer(game, state, wrongOf(state, 1)); },
        () => { answer(game, state, partOf(state)); advance(game, 0.5); },
      ] : []),
    ] };
  };

  it('stays in the budget of a scene, and makes nothing new in a frame', () => {
    let [most, calls] = [0, 0];
    for (const level of LEVELS) {
      const orders = [...ORDERS[level].whole, ...ORDERS[level].begun];
      for (const [goods, friends] of orders) for (const food of FOODS) {
        const key = `${goods.join()} ${friends} ${food}`;
        const { game, all } = steps('3d', level, left(level, goods, friends, { food }));
        for (const next of all) {
          next();
          const { triangles, drawCalls } = createRecordingRenderer3D(VIEW).record(game).stats();
          [most, calls] = [Math.max(most, triangles), Math.max(calls, drawCalls)];
          expect(triangles, `${level} ${key}`).toBeLessThan(60_000);
          expect(drawCalls).toBeLessThanOrEqual(40);
        }
      }
      for (const vue of ['3d', '2d']) {
        const { game, all } = steps(vue, level, left(level, ...ORDERS[level].begun[1]));
        for (const next of all) {
          next();
          expect(freshObjects(createRecordingRenderer(VIEW), (r) => game.render(r))).toEqual([]);
          if (vue === '3d') {
            const r3 = createRecordingRenderer3D(VIEW);
            expect(freshObjects(r3, (r) => { r3.reset(); game.render3d!(r); })).toEqual([]);
          }
          for (const { method, args } of callsOf(game)) if (method === 'text') expect(Number(args[3])).toBeGreaterThanOrEqual(12);
        }
      }
    }
    if (process.env.BUDGET) console.log({ most, calls });
  });

  it('draws the smallest pieces of each food, on the counter and on the trays', () => {
    for (const food of FOODS) {
      for (const [level, friends] of [['moyen', 6], ['difficile', 8]] as const) {
        const { prepared, state } = left(level, [WHOLE, WHOLE], friends, { food });
        const page = pageOf(state);
        const { x, y, whole } = rowLane(page, 0);
        for (const vue of ['2d', '3d']) {
          const game = create({ niveau: level, vue }, 1, { prepared });
          const draw = () => { callsOf(game); if (vue === '3d') createRecordingRenderer3D(VIEW).record(game); };
          for (const parts of [4, 6]) {
            tap(game, x + 2, y); // the first piece, each time
            touch(game, knife(level, parts));
            expect(game.status.value).toBe(fr.cut(parts));
            draw();
          }
          for (const at of [0, 1, 2, 5]) {
            tap(game, x + ((at + 0.5) * whole) / 24, y);
            touch(game, guestRect(page.guests.length, at));
            for (let i = 0; i < 5; i++) { advance(game, 0.1); draw(); }
          }
          touch(game, BUTTONS.serve);
          draw();
        }
      }
    }
  });

  it('shows the last picture of every move at once with reduced motion', () => {
    const { game, all } = steps('3d', 'moyen', left('moyen', [WHOLE, WHOLE], 6));
    for (const next of all) {
      next();
      expect(() => createRecordingRenderer3D({ ...VIEW, reducedMotion: true }).record(game)).not.toThrow();
    }
  });

  it('gives each friend two faces, that are not told apart by their colours', () => {
    for (const guest of GUESTS) {
      const [calm, glad] = FRIENDS[guest].map(({ parts }) => parts.map(({ shape, x, y, turn }) => `${shape} ${x} ${y} ${turn}`).join());
      expect(calm).not.toBe(glad);
    }
  });
});

describe('a screen held flat', () => {
  it('gives everything 44 pixels and texts 12, inside the screen, apart from one another and from the pieces of the page', () => {
    for (const shape of FLAT) {
      const at = placesOf(shape);
      const { pixels } = shape;
      expect(at.small * pixels).toBeGreaterThanOrEqual(12);
      for (const letters of [at.letters]) expect(letters[1] * pixels).toBeGreaterThanOrEqual(12);
      for (const page of pages) for (const writes of [false, true]) {
        const areas = targetsOf(page, writes).map((target) => ({ target, ...rectIn(at, target, page) }));
        for (const [i, a] of areas.entries()) {
          const name = `${JSON.stringify(a)} ${page.goods.length} ${page.guests.length}`;
          expect(Math.min(a.width, a.height) * pixels, name).toBeGreaterThanOrEqual(44);
          expect(Math.min(a.x, a.y), name).toBeGreaterThanOrEqual(0);
          expect(a.x + a.width, name).toBeLessThanOrEqual(at.width);
          expect(a.y + a.height, name).toBeLessThanOrEqual(at.height);
          for (const b of areas.slice(i + 1)) expect(Math.max(b.x - a.x - a.width, a.x - b.x - b.width, b.y - a.y - a.height, a.y - b.y - b.height), name).toBeGreaterThan(-0.01);
          const paper = writes ? at.side : at.paper;
          expect(a.x >= paper.x + paper.width, name).toBe(true);
          // The help is in the corner at the right.
          if (a.x + a.width > at.width - 60) expect(a.y, name).toBeGreaterThanOrEqual(shape.over.right);
        }
      }
      // Room under the capsule for the words of the voice, which must not cover the order: four lines of 18 pixels and 12 around them, three lines at 568 x 320.
      // On a device without a voice, two of them say so: the sentence that begins the round has the two others.
      for (const [sentence, ...more] of Object.values(voice.start)) expect([sentence.length < 34, more]).toEqual([true, []]);
      for (const paper of [at.paper, at.side]) {
        expect((paper.y - (shape.over.left * 2) / 3) * pixels).toBeGreaterThanOrEqual(18 * (shape.width * pixels < 600 ? 3 : 4) + 12);
        expect(paper.y + paper.height).toBeLessThanOrEqual(at.height);
      }
      const [x1, , x2] = outlineOf(at);
      expect(x1).toBeGreaterThan(at.paper.x + at.paper.width);
      expect(x2).toBeLessThan(at.buttons.all.x);
    }
  });

  it('plays the same round, touch for touch, and keeps its place when it is turned', () => {
    for (const shape of FLAT) for (const vue of ['3d', '2d']) {
      const game = create({ niveau: 'moyen', vue }, 5);
      const at = placesOf(shape);
      game.fit!(shape);
      touch(game, at.knife(4, 0));
      touch(game, at.buttons.all);
      expect(game.status.value).toBe(fr.fair);
      advance(game, 2);
      game.fit!({ ...VIEW, wide: false, over: { left: 0, right: 0 } });
      touch(game, numberRect(0));
      game.fit!(shape);
      touch(game, at.number(1));
      touch(game, at.check);
      expect(game.score.value).toBe(1);
      const r = createRecordingRenderer({ width: shape.width, height: shape.height });
      expect(() => game.render(r)).not.toThrow();
    }
  });

  it('shows each step of the tutorial where it is now', () => {
    for (const { start: scene, target } of meta.tutorial!) {
      const game = create({}, 1, { prepared: scene!.prepared, did: () => {} });
      expect(game.target3d!(target!)).toEqual(target);
      game.fit!(FLAT[0]);
      const { x, y, width, height } = game.target3d!(target!)!;
      expect(x + width).toBeLessThanOrEqual(FLAT[0].width);
      expect(y + height).toBeLessThanOrEqual(400);
      expect(x).toBeGreaterThan(FLAT[0].width / 2);
    }
  });
});

describe('the first page', () => {
  it('is one tart for two, won in two touches that are shown, at every level', () => {
    for (const level of LEVELS) for (let seed = 1; seed < 20; seed++) {
      const { pages: [page] } = round(level, seed);
      expect([page.food, page.goods, page.guests.length]).toEqual(['tarte', [WHOLE], 2]);
      const game = create({ niveau: level }, seed);
      expect(game.status.value).toContain(fr.guide);
      touch(game, knife(level, 2));
      touch(game, BUTTONS.all);
      expect(game.status.value).toBe(level === 'facile' ? fr.told(page) : fr.fair);
      expect(game.score.value).toBe(level === 'facile' ? 1 : 0);
    }
  });

  it('lights « Un à chacun » only once there is a piece for each friend', () => {
    // What a button cannot do now is drawn pale: its label is not the ink of the others.
    const inkOf = (game: GameInstance, label: string) => JSON.stringify(callsOf(game).find(({ method, args }) => method === 'text' && args[0] === label)!.args[4]);
    const game = create({ niveau: 'moyen' }, 1);
    const pale = inkOf(game, 'Un à chacun');
    expect(pale).toBe(inkOf(game, 'Servir'));
    touch(game, knife('moyen', 2));
    expect(inkOf(game, 'Un à chacun')).not.toBe(pale);
    expect(inkOf(game, 'Servir')).toBe(pale);
  });
});

describe('the friends', () => {
  it('smile when they are given a piece, and look at the one who has less', () => {
    const { prepared, state } = left('moyen', [WHOLE, WHOLE, WHOLE], 2);
    const game = create({ niveau: 'moyen', vue: '3d' }, 1, { prepared });
    const shapes = () => JSON.stringify(createRecordingRenderer3D(VIEW).record(game).shapes().slice(0, 4000)).length;
    const calm = shapes();
    touch(game, guestRect(2, 0));
    expect(shapes()).not.toBe(calm);
    expect(gazeOf({ versus: { most: 0, least: 1 }, state, places: UPRIGHT } as Shown, 0)).toBe(1);
    expect(gazeOf({ versus: { most: 1, least: 0 }, state, places: UPRIGHT } as Shown, 1)).toBe(-1);
    expect(gazeOf({ versus: { most: 1, least: 0 }, state, places: UPRIGHT } as Shown, 0)).toBe(0);
    const faces = { phase: 'share', smiles: [4, -Infinity], time: 4.5 } as unknown as Shown;
    expect([isGlad(faces, 0), isGlad(faces, 1), isGlad({ ...faces, time: 6 }, 0)]).toEqual([true, false, false]);
  });
});

describe('a round that was left', () => {
  /** Plays a whole round, and after each touch opens another one from what is kept. */
  it.each(LEVELS)('goes on from where it was, after any touch, at level %s', (level) => {
    for (const seed of [3, 8]) {
      const game = create({ niveau: level }, seed);
      expect(game.saves!.value).toBe('');
      for (const { x, y, then } of fullRound(seed, level)) {
        tap(game, x * VIEW.width, y * VIEW.height);
        const text = game.saves!.value;
        const found = resume(text)!;
        expect(found.earlier).toBe(false);
        const again = create({ niveau: level }, 99, { prepared: text });
        expect(again.saves!.value).toBe(text);
        expect(again.status.value).not.toMatch(/abîmée|un peu plus tôt/);
        if (then) {
          advance(game, 4);
          expect(again.score.value).toBe(game.score.value);
          // The same page, or the same question.
          expect(again.status.value).toBe(then);
        }
      }
    }
  });

  it('says so when it is damaged, and is still one that can be played', () => {
    const { prepared } = left('moyen', [WHOLE, WHOLE], 3);
    for (const text of ['#%!', `#%${prepared.slice(2)}`, '1|', '1||.', '7|tc-01|.', prepared.replace('tc-01', 'tc-00'), prepared.replace('tc-01', 'tcc-01'), prepared.replace(/,[^,]*\|/, '|')]) {
      expect(resume(text), text).toBeNull();
      const game = create({ niveau: 'moyen' }, 4, { prepared: text });
      expect(game.status.value).toContain(fr.damaged);
      expect(written(game).join(' ')).toContain(fr.damaged);
      expect(game.saves!.value).toBe('');
      touch(game, knife('moyen', 2));
      expect(resume(game.saves!.value)?.words).toHaveLength(1);
    }
    for (const text of [`${prepared} #%`, prepared.slice(0, -3), prepared.slice(0, -1), prepared.replace('a0-0', 'a5-0')]) {
      const game = create({ niveau: 'moyen' }, 4, { prepared: text });
      expect(resume(text)?.earlier, text).toBe(true);
      expect(game.status.value, text).toContain(fr.earlier);
    }
  });

  it('never throws, whatever sign is changed', () => {
    const { prepared } = left('difficile', [WHOLE, WHOLE, WHOLE], 8);
    const random = createRandom(6);
    for (let i = 0; i < 1500; i++) {
      const at = Math.floor(random() * prepared.length);
      const text = prepared.slice(0, at) + '0123abcgsuw-|, .#'[Math.floor(random() * 17)] + prepared.slice(at + Math.floor(random() * 3));
      const found = resume(text);
      if (found) expect(found.state.board.plates).toHaveLength(pageOf(found.state).guests.length);
    }
  });
});

describe('the help', () => {
  it('comes to who has stopped, says what can be done, and never the answer', () => {
    const game = create({ niveau: 'moyen' }, 1);
    advance(game, 13);
    expect(game.status.value).not.toBe(fr.helps.cut);
    advance(game, 2);
    expect(game.status.value).toBe(fr.helps.cut);
    expect(written(game).join(' ')).toContain(fr.helps.cut.slice(0, 20));
    touch(game, knife('moyen', 2));
    advance(game, 15);
    expect(game.status.value).toBe(fr.helps.give);
    touch(game, BUTTONS.all);
    advance(game, 20);
    expect(game.status.value).toBe(fr.helps.write);
    for (const t of [fr, en]) for (const text of Object.values(t.helps)) expect(text.length, text).toBeLessThanOrEqual(60);
  });

  it('does not say that there is enough for all when a plate is full', () => {
    const { prepared, state: { pages: [, page] } } = left('facile', [WHOLE, WHOLE, WHOLE], 4);
    const game = create({ niveau: 'facile' }, 1, { prepared });
    touch(game, guestRect(4, 0));
    touch(game, rowRect(page, 1));
    for (const parts of [4, 2, 2, 2, 2]) touch(game, knife('facile', parts));
    advance(game, 15);
    expect(game.status.value).toBe(fr.helps.undo);
    const inkOf = (label: string) => JSON.stringify(callsOf(game).find(({ method, args }) => method === 'text' && args[0] === label)!.args[4]);
    expect(inkOf('Un à chacun')).toBe(inkOf('Servir'));
    touch(game, BUTTONS.all);
    expect(game.status.value).toBe(fr.full(page.guests[0]));
  });

  it.each(LEVELS)('names only what can be done, whatever was done before, at level %s', (level) => {
    const random = createRandom(12);
    const seen = new Set<string>();
    const { whole, begun } = ORDERS[level];
    for (const [goods, friends] of [...whole, ...begun]) for (let round = 0; round < 12; round++) {
      const { prepared, state: { pages: [, page] } } = left(level, goods, friends);
      const game = create({ niveau: level }, 1, { prepared });
      const moves = Math.floor(random() * 9);
      const any = (count: number) => Math.floor(random() * count);
      for (let i = 0; i < moves; i++) {
        const target = [guestRect(friends, any(friends)), rowRect(page, any(goods.length)), knife(level, KNIVES[level][any(KNIVES[level].length)]), BUTTONS.all][any(4)];
        touch(game, target);
      }
      const before = game.saves!.value;
      advance(game, 15);
      const said = Object.entries(fr.helps).find(([, text]) => text === game.status.value)?.[0];
      expect(said, game.status.value).toBeDefined();
      seen.add(said!);
      const works = {
        serve: [BUTTONS.serve], give: [BUTTONS.all], undo: [BUTTONS.undo], write: [],
        cut: KNIVES[level].map((parts) => knife(level, parts)), smaller: KNIVES[level].map((parts) => knife(level, parts)), one: page.guests.map((_, i) => guestRect(friends, i)),
      }[said as keyof typeof fr.helps];
      const count = () => resume(game.saves!.value)!.words.length;
      const words = resume(before)!.words.length;
      // One of these knives or friends; the button itself.
      for (const rect of works) if (count() === words) touch(game, rect);
      expect(count(), `${said} ${before}`).toBeGreaterThan(words);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['give', 'one', 'cut', 'undo']));
  });
});

describe('the voice', () => {
  it('says the order in letters, and what to do, never the fraction', () => {
    expect(spokenFaults(voice.start)).toEqual([]);
    for (const page of pages) {
      const state = start([page, page]);
      const answer = page.writings ? [partWords(page)] : [];
      for (const phase of ['share', 'fair', 'write', 'named', 'told'] as const) for (const step of ['share', 'name', 'other'] as const) {
        const said = taskOf({ phase, state: { ...state, step } });
        expect(spokenFaults(said)).toEqual([]);
        if (phase === 'write') for (const words of answer) expect(said.fr.join(' ')).not.toContain(words);
      }
    }
    expect(orderAloud({ ...pages[0], food: 'tarte', goods: [WHOLE, WHOLE, WHOLE / 2], guests: GUESTS.slice(0, 5) }, 'fr')).toBe('Deux tartes et la moitié d’une tarte pour cinq amis.');
  });
});
const partWords = (page: Page) => wordsOf(page.food, shareOf(page), 'fr');

describe('the words', () => {
  it('say each share in plain words', () => {
    const say = (food: Page['food'], top: number, bottom: number) => (['fr', 'en'] as const).map((lang) => wordsOf(food, (WHOLE * top) / bottom, lang));
    expect(say('tarte', 1, 2)).toEqual(['une moitié', 'one half']);
    expect(say('pain', 2, 3)).toEqual(['deux tiers', 'two thirds']);
    expect(say('chocolat', 3, 4)).toEqual(['trois quarts', 'three quarters']);
    expect(say('tarte', 3, 2)).toEqual(['une tarte et demie', 'a tart and a half']);
    expect(say('pain', 3, 2)).toEqual(['un pain et demi', 'a loaf and a half']);
    for (const page of pages) for (const lang of ['fr', 'en'] as const) expect(wordsOf(page.food, shareOf(page), lang)).not.toMatch(/undefined|^ | $/);
  });

  it('are short, in good French, and never scold', () => {
    expect(frenchFaults(fr)).toEqual([]);
    for (const { text, keys } of [...fr.tutorial, ...en.tutorial]) for (const one of [text, keys]) expect(one.length, one).toBeLessThanOrEqual(60);
    const all: string[] = [];
    for (const page of pages) {
      const { food } = page;
      for (const guest of GUESTS) all.push(fr.unequal(guest, 'souris'), fr.full(guest), fr.took(guest));
      for (const fraction of [{ top: 1, bottom: 2 }, { top: 3, bottom: 2 }]) all.push(fr.short(fraction, food), fr.long(fraction, food), fr.swapped(fraction, food), fr.counted(fraction, food), fr.named(fraction, page), fr.told(page));
      all.push(fr.order(page), fr.ask(food), fr.count(food));
    }
    const text = all.join('\n');
    expect(text + JSON.stringify([fr, en])).not.toMatch(/faux|erreur|raté|perdu|wrong|mistake|lost/i);
    expect(text).not.toMatch(/\b(de|que) (a|e|i|o|u|un)\b|le ours|le entier|undefined/);
    expect(text).not.toMatch(/un tarte|un tablette|une pain|tarte entier\b|pain entière/);
  });

  it('agree with one, with several, with a loaf and with a tart', () => {
    const page = (food: Page['food'], goods: number[], friends: number): Page => ({ level: 'moyen', food, goods, guests: GUESTS.slice(0, friends), writings: 1 });
    const half = WHOLE / 2;
    expect(fr.order(page('tarte', [WHOLE, half], 6))).toBe('1 tarte et 1/2 tarte pour 6 amis.');
    expect(fr.order(page('pain', [WHOLE, WHOLE, half], 3))).toBe('2 pains et 1/2 pain pour 3 amis.');
    expect(fr.order(page('chocolat', [(WHOLE * 3) / 4], 3))).toBe('3/4 de tablette pour 3 amis.');
    expect(en.order(page('pain', [WHOLE, WHOLE], 3))).toBe('2 loaves for 3 friends.');
    const piece = (good: number, length: number, path: number[], from = 0) => ({ good, from, length, path });
    const loaves = page('pain', [WHOLE, WHOLE], 3);
    expect(fr.seen(loaves, [piece(0, WHOLE, []), piece(1, WHOLE, [])])).toBe('2 pains entiers');
    expect(fr.seen(loaves, [piece(0, WHOLE / 3, [3]), piece(1, WHOLE / 3, [3])])).toBe('2 morceaux, chacun un tiers de pain');
    expect(fr.seen(page('tarte', [half], 3), [piece(0, half / 3, [3])])).toBe('1 morceau, un tiers d’une moitié de tarte');
    expect(fr.seen(page('tarte', [WHOLE], 3), [piece(0, WHOLE, [])])).toBe('une tarte entière');
    expect(fr.seen(page('chocolat', [WHOLE], 3), [piece(0, WHOLE / 6, [2, 3])])).toBe('1 morceau, un tiers d’une moitié de tablette');
    expect(en.seen(loaves, [piece(0, WHOLE / 3, [3]), piece(1, WHOLE / 3, [3])])).toBe('2 pieces, each one third of a loaf');
    expect(en.seen(page('chocolat', [WHOLE], 3), [piece(0, WHOLE / 6, [2, 3])])).toBe('1 piece, one third of one half of a bar');
    const threeQuarters = page('tarte', [(WHOLE * 3) / 4, WHOLE], 3);
    const mixed = [piece(0, WHOLE / 4, [3]), piece(1, WHOLE, [])];
    expect(fr.seen(threeQuarters, mixed)).toBe('1 morceau, un tiers de trois quarts de tarte, et aussi une tarte entière');
    expect(en.seen(threeQuarters, mixed)).toBe('1 piece, one third of three quarters of a tart, and also a whole tart');
    expect(fr.counted({ top: 3, bottom: 4 }, 'pain')).toBe('Un pain entier : 4 cases. Sa part : 3.');
    expect(fr.atNumber(HIGHEST)).toBe('Nombre 12.');
  });

  it('say how the round went', () => {
    expect([0, 1, 3, 4].map((stars) => fr.won(stars, 4))).toEqual([
      'Quatre partages réussis, sans en laisser un seul !', 'Quatre partages réussis, dont 1 du premier coup !', 'Quatre partages réussis, dont 3 du premier coup !', 'Quatre partages réussis, tous du premier coup !',
    ]);
  });
});
