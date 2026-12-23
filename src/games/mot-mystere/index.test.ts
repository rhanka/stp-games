import { describe, expect, it } from 'vitest';
import type { GameInstance, InputEvent } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createEar, createRecordingRenderer, createTestContext, press, STEP, tap } from '../../core/testing';
import { worded } from '../../core/words';
import module, { END_DELAY } from './index';
import { ALPHABET, createRound, MAX_MISTAKES, type Mode, type RoundState } from './rules';
import { fr } from './texts';
import {
  keyIndexAt, keyRect, keyRowCol, moveKeyCursor, moveTrayCursor, slotRect, trayColumns, trayRect, UNDO_RECT, VIEW,
} from './view';
import { energyOf } from '../../shell/catalogue/organise';

const { meta } = module;

type Opts = Record<string, string>;
const create = (seed: number, options: Opts = {}) =>
  module.create(createTestContext({ seed, meta, options: { mode: 'deviner', langue: 'fr', age: 'b57', vue: '2d', ...options } }));

/** The round the game picked: the same seeded generator, the same options. */
const mirror = (seed: number, options: Opts = {}): RoundState =>
  createRound(
    createRandom(seed),
    options.langue === 'en' ? 'en' : 'fr',
    (options.age as RoundState['entry']['band'] | 'tous') ?? 'b57',
    (options.mode as Mode) ?? 'deviner',
  );

/** First seed whose word satisfies a predicate, so tests do not depend on one lucky word. */
function seedWhere(predicate: (state: RoundState) => boolean, options: Opts = {}): number {
  for (let seed = 1; seed <= 400; seed++) {
    if (predicate(mirror(seed, options))) return seed;
  }
  throw new Error('no seed satisfies the predicate');
}

const center = (rect: { x: number; y: number; width: number; height: number }) => ({
  x: rect.x + rect.width / 2,
  y: rect.y + rect.height / 2,
});

const keyIndexOf = (plain: string) => ALPHABET.indexOf(plain.toUpperCase());

function tapKey(game: GameInstance, plain: string): void {
  const { x, y } = center(keyRect(keyIndexOf(plain)));
  tap(game, x, y);
}

/** Moves the keyboard cursor to a key with real key presses, then presses Entrée. */
function typeKey(game: GameInstance, from: number, to: number): number {
  let cursor = from;
  while (cursor !== to) {
    const here = keyRowCol(cursor);
    const there = keyRowCol(to);
    const direction =
      here.row !== there.row ? (there.row > here.row ? 'down' : 'up') : there.col > here.col ? 'right' : 'left';
    press(game, direction);
    cursor = moveKeyCursor(cursor, direction);
  }
  press(game, 'primary');
  return cursor;
}

const traySolution = (state: RoundState): number[] => {
  const used = new Set<number>();
  return [...state.letters].map((letter) => {
    const index = state.tray.findIndex((tile, i) => tile.letter === letter && !used.has(i));
    used.add(index);
    return index;
  });
};

function typeTile(game: GameInstance, from: number, to: number, count: number): number {
  let cursor = from;
  while (cursor !== to) {
    const cols = trayColumns(count);
    const row = Math.floor(cursor / cols);
    const targetRow = Math.floor(to / cols);
    const direction =
      row !== targetRow ? (targetRow > row ? 'down' : 'up') : to > cursor ? 'right' : 'left';
    press(game, direction);
    cursor = moveTrayCursor(cursor, direction, count);
  }
  press(game, 'primary');
  return cursor;
}

const renderedText = (game: GameInstance, reducedMotion = false): string => {
  const r = createRecordingRenderer({ ...meta.view, reducedMotion });
  game.render(r);
  return r.texts().join(' ');
};

const wrongLetters = (state: RoundState): string[] =>
  ALPHABET.map((letter) => letter.toLowerCase()).filter((letter) => !state.plain.includes(letter));

describe('guessing by touch', () => {
  it('wins a full round by tapping the word letters', () => {
    const seed = seedWhere((state) => new Set(state.plain).size >= 3);
    const state = mirror(seed);
    const game = create(seed);
    const seen: string[] = [];
    const stop = game.status.subscribe((value) => seen.push(value));
    for (const letter of new Set(state.plain)) {
      tapKey(game, letter);
      advance(game, 0.3);
    }
    expect(game.outcome.value).toBeNull();
    advance(game, END_DELAY + 0.5);
    stop();
    expect(game.outcome.value).toMatchObject({ result: 'won' });
    expect(game.outcome.value?.message).toContain(state.entry.clue);
    expect(game.outcome.value?.message).toContain(state.entry.sentence);
    expect(game.score.value).toBeGreaterThan(0);
    const shown = renderedText(game);
    expect(shown).toContain(state.entry.word);
    expect(shown).toContain(state.entry.clue);
    expect(shown).toContain(state.entry.sentence);
    for (const line of seen) expect(line.length, line).toBeLessThanOrEqual(38);
    game.dispose();
  });

  it('loses after eight wrong letters and still shows the word, clue and sentence', () => {
    const seed = seedWhere(() => true);
    const state = mirror(seed);
    const game = create(seed);
    for (const letter of wrongLetters(state).slice(0, 8)) {
      tapKey(game, letter);
      advance(game, 0.2);
    }
    expect(game.status.value).toBe(fr.lostGuess);
    expect(game.outcome.value).toBeNull();
    advance(game, END_DELAY + 0.5);
    expect(game.outcome.value).toMatchObject({ result: 'finished' });
    expect(game.outcome.value?.message).toContain(state.entry.word);
    expect(game.outcome.value?.message).toContain(state.entry.clue);
    expect(game.outcome.value?.message).toContain(state.entry.sentence);
    const shown = renderedText(game);
    expect(shown).toContain(state.entry.word);
    expect(shown).toContain(state.entry.clue);
    expect(shown).toContain(state.entry.sentence);
    game.dispose();
  });

  it('answers a repeated letter without costing a petal', () => {
    const seed = seedWhere(() => true);
    const state = mirror(seed);
    const game = create(seed);
    const wrong = wrongLetters(state)[0];
    tapKey(game, wrong);
    tapKey(game, wrong);
    advance(game, 0.2);
    expect(game.status.value).toBe(fr.already(wrong.toUpperCase()));
    expect(renderedText(game)).toContain('7/8');
    game.dispose();
  });

  it('ignores hover, a cancelled press and a press ending on another key', () => {
    const game = create(3);
    const before = game.status.value;
    const pointer = (phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): InputEvent =>
      ({ type: 'pointer', phase, x, y });
    const a = center(keyRect(0));
    const b = center(keyRect(1));
    game.input(pointer('move', a.x, a.y));
    game.input(pointer('down', a.x, a.y));
    game.input(pointer('cancel', a.x, a.y));
    game.input(pointer('down', a.x, a.y));
    game.input(pointer('up', b.x, b.y));
    advance(game, 0.5);
    expect(game.status.value).toBe(before);
    expect(renderedText(game)).toContain(worded(fr.keysHint));
    game.dispose();
  });

  it('takes a tap between two keys for the key on its left', () => {
    const seed = seedWhere(() => true);
    const state = mirror(seed);
    const game = create(seed);
    const first = keyRect(0);
    tap(game, first.x + first.width + 1, first.y + first.height / 2);
    expect(game.status.value).toBe(state.plain.includes('a') ? fr.found('A') : fr.missed('A', MAX_MISTAKES - 1));
    game.dispose();
  });

  it('shows the whole monument clue in the end panel', () => {
    const options = { age: 'b11' };
    const seed = seedWhere((state) => state.plain === 'monument', options);
    const state = mirror(seed, options);
    const game = create(seed, options);
    for (const letter of new Set(state.plain)) tapKey(game, letter);
    advance(game, END_DELAY + 0.5);
    expect(game.outcome.value).toMatchObject({ result: 'won' });
    expect(renderedText(game)).toContain(state.entry.clue);
    game.dispose();
  });
});

describe('guessing by keyboard', () => {
  it('wins a full round with arrows and Entrée', () => {
    const seed = seedWhere((state) => new Set(state.plain).size >= 3);
    const state = mirror(seed);
    const game = create(seed);
    let cursor = 0;
    for (const letter of new Set(state.plain)) {
      cursor = typeKey(game, cursor, keyIndexOf(letter));
      advance(game, 0.2);
    }
    advance(game, END_DELAY + 0.5);
    expect(game.outcome.value).toMatchObject({ result: 'won' });
    expect(renderedText(game)).toContain(state.entry.word);
    game.dispose();
  });

  it('moves the cursor around the keyboard rows', () => {
    expect(keyIndexAt(2, 8)).toBe(25);
    expect(moveKeyCursor(8, 'down')).toBe(17);
    expect(moveKeyCursor(17, 'down')).toBe(25);
    expect(moveKeyCursor(25, 'right')).toBe(25);
    expect(moveKeyCursor(0, 'left')).toBe(0);
    expect(moveKeyCursor(0, 'up')).toBe(0);
  });
});

describe('ordering mode', () => {
  const options = { mode: 'ordonner' };

  it('wins by touch, placing each tile in word order', () => {
    const seed = seedWhere(() => true, options);
    const state = mirror(seed, options);
    const game = create(seed, options);
    for (const tile of traySolution(state)) {
      const { x, y } = center(trayRect(tile, state.tray.length));
      tap(game, x, y);
      advance(game, 0.2);
    }
    advance(game, END_DELAY + 0.5);
    expect(game.outcome.value).toMatchObject({ result: 'won' });
    expect(game.outcome.value?.message).toContain(state.entry.sentence);
    expect(renderedText(game)).toContain(state.entry.sentence);
    game.dispose();
  });

  it('wins by keyboard and removes the last letter with Retour arrière', () => {
    const seed = seedWhere(() => true, options);
    const state = mirror(seed, options);
    const game = create(seed, options);
    const order = traySolution(state);
    let cursor = typeTile(game, 0, order[0], state.tray.length);
    expect(game.status.value).toBe(fr.placed);
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.removed);
    cursor = typeTile(game, cursor, order[0], state.tray.length);
    for (const tile of order.slice(1)) {
      cursor = typeTile(game, cursor, tile, state.tray.length);
      advance(game, 0.1);
    }
    advance(game, END_DELAY + 0.5);
    expect(game.outcome.value).toMatchObject({ result: 'won' });
    game.dispose();
  });

  it('crosses out a full wrong order, then unplaces the first letter by tapping its slot', () => {
    const seed = seedWhere(
      (state) => state.plain.split('').reverse().join('') !== state.plain && new Set(state.plain).size === state.plain.length,
      options,
    );
    const state = mirror(seed, options);
    const game = create(seed, options);
    const reversed = [...traySolution(state)].reverse();
    for (const tile of reversed) {
      const { x, y } = center(trayRect(tile, state.tray.length));
      tap(game, x, y);
    }
    advance(game, 0.2);
    expect(game.status.value).toBe(fr.wrongOrder);
    expect(game.outcome.value).toBeNull();
    const slot = center(slotRect(0, state.letters.length));
    tap(game, slot.x, slot.y);
    expect(game.status.value).toBe(fr.removed);
    game.dispose();
  });

  it('presses the placed tile while its slot is held down', () => {
    const seed = seedWhere(() => true, options);
    const state = mirror(seed, options);
    const game = create(seed, options);
    const [firstTile] = traySolution(state);
    const tileCentre = center(trayRect(firstTile, state.tray.length));
    tap(game, tileCentre.x, tileCentre.y);
    expect(game.status.value).toBe(fr.placed);
    const calls = () => {
      const r = createRecordingRenderer(meta.view);
      game.render(r);
      return JSON.stringify(r.calls);
    };
    const before = calls();
    const slot = center(slotRect(0, state.letters.length));
    const down: InputEvent = { type: 'pointer', phase: 'down', x: slot.x, y: slot.y };
    game.input(down);
    expect(calls()).not.toBe(before);
    const up: InputEvent = { type: 'pointer', phase: 'up', x: slot.x, y: slot.y };
    game.input(up);
    expect(game.status.value).toBe(fr.removed);
    game.dispose();
  });

  it('says it is a real word when the tiles spell another word', () => {
    const seed = seedWhere((state) => state.plain === 'arbre', options);
    const state = mirror(seed, options);
    const game = create(seed, options);
    const used = new Set<number>();
    for (const letter of 'barre') {
      const tile = state.tray.findIndex((item, i) => item.plain === letter && !used.has(i));
      used.add(tile);
      const { x, y } = center(trayRect(tile, state.tray.length));
      tap(game, x, y);
    }
    advance(game, 0.2);
    expect(game.status.value).toBe(fr.wrongWord);
    expect(game.outcome.value).toBeNull();
    game.dispose();
  });

  it('removes the last letter with the on-screen button', () => {
    const seed = seedWhere(() => true, options);
    const state = mirror(seed, options);
    const game = create(seed, options);
    const order = traySolution(state);
    const tile = center(trayRect(order[0], state.tray.length));
    tap(game, tile.x, tile.y);
    expect(game.status.value).toBe(fr.placed);
    const button = center(UNDO_RECT);
    tap(game, button.x, button.y);
    expect(game.status.value).toBe(fr.removed);
    expect(renderedText(game)).toContain(`0/${state.letters.length}`);
    game.dispose();
  });
});

describe('round timing and motion', () => {
  it('sets the outcome only after the end animation', () => {
    const seed = seedWhere(() => true);
    const state = mirror(seed);
    const game = create(seed);
    for (const letter of new Set(state.plain)) tapKey(game, letter);
    expect(game.outcome.value).toBeNull();
    advance(game, END_DELAY - 2 * STEP);
    expect(game.outcome.value).toBeNull();
    advance(game, 4 * STEP);
    expect(game.outcome.value).not.toBeNull();
    game.dispose();
  });

  it('shows the settled petal at once under reduced motion', () => {
    const seed = seedWhere(() => true);
    const state = mirror(seed);
    const game = create(seed);
    tapKey(game, wrongLetters(state)[0]);
    const still = (reducedMotion: boolean) => {
      const r = createRecordingRenderer({ ...meta.view, reducedMotion });
      game.render(r);
      return JSON.stringify(r.calls);
    };
    const atOnce = still(true);
    expect(still(false)).not.toBe(atOnce);
    advance(game, 2);
    expect(still(true)).toBe(atOnce);
    expect(still(false)).toBe(atOnce);
    game.dispose();
  });

  it('renders without changing state, in both motion modes', () => {
    const game = create(5, { mode: 'ordonner' });
    for (const reducedMotion of [false, true]) {
      const r = createRecordingRenderer({ ...meta.view, reducedMotion });
      game.render(r);
      const first = JSON.stringify(r.calls);
      r.reset();
      game.render(r);
      expect(JSON.stringify(r.calls)).toBe(first);
      expect(r.calls[0].method).toBe('clear');
    }
    game.dispose();
  });
});

describe('sizes', () => {
  it('keeps keys, slots, tray tiles and the undo button at least 44 CSS px high at 360 x 640', () => {
    const scale = Math.min(336 / VIEW.width, 494 / VIEW.height);
    for (let index = 0; index < ALPHABET.length; index++) {
      expect(keyRect(index).height * scale).toBeGreaterThanOrEqual(44);
    }
    for (let count = 3; count <= 10; count++) {
      for (let index = 0; index < count; index++) {
        expect(trayRect(index, count).height * scale).toBeGreaterThanOrEqual(44);
      }
      expect(slotRect(0, count).height * scale).toBeGreaterThanOrEqual(44);
    }
    expect(UNDO_RECT.height * scale).toBeGreaterThanOrEqual(44);
  });

  it('draws no text below 13 logical units', () => {
    const seed = seedWhere(() => true);
    const state = mirror(seed);
    const game = create(seed);
    for (const letter of wrongLetters(state).slice(0, 2)) tapKey(game, letter);
    for (const letter of new Set(state.plain)) tapKey(game, letter);
    advance(game, END_DELAY + 0.5);
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    for (const call of r.calls) {
      if (call.method === 'text') expect(call.args[3], call.args[0]).toBeGreaterThanOrEqual(13);
    }
    game.dispose();
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(module.meta)).toBe('calm');
});

it('gives one sound to a letter: found, away, or already tried', () => {
  const ear = createEar();
  const state = mirror(1);
  const game = module.create(createTestContext({ seed: 1, meta, options: { mode: 'deviner', vue: '2d' }, sound: ear.sound }));
  const guess = (plain: string) => ear.of(() => {
    tapKey(game, plain);
    advance(game, 0.5);
  });
  const letters = [...new Set(state.plain)];
  const away = ALPHABET.map((letter) => letter.toLowerCase()).filter((letter) => !letters.includes(letter));
  expect(guess(away[0]), 'a petal falls').toEqual(['card']);
  expect(guess(away[0]), 'already tried').toEqual(['tap']);
  for (const letter of letters) expect(guess(letter)).toEqual(['pickup']);
  expect(ear.of(() => { advance(game, 3); })).toEqual([]);
  expect(game.outcome.value?.result).toBe('won');
});

it('gives one sound to a tile that is placed or taken back, and says a wrong order in a neutral way', () => {
  const options = { mode: 'ordonner', vue: '2d' };
  const seed = seedWhere((state) => new Set(state.letters).size === state.letters.length, options);
  const ear = createEar();
  const game = module.create(createTestContext({ seed, meta, options, sound: ear.sound }));
  const order = traySolution(mirror(seed, options));
  const count = order.length;
  const place = (tile: number) => ear.of(() => tap(game, ...(Object.values(center(trayRect(tile, count))) as [number, number])));
  const back = () => ear.of(() => press(game, 'secondary'));
  expect(back(), 'nothing to take back').toEqual(['tap']);
  const wrong = [order[1], order[0], ...order.slice(2)];
  wrong.forEach((tile, i) => expect(place(tile)).toEqual([i === count - 1 ? 'tap' : 'move']));
  wrong.forEach(() => expect(back()).toEqual(['card']));
  order.forEach((tile, i) => expect(place(tile)).toEqual([i === count - 1 ? 'pickup' : 'move']));
});
