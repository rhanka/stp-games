import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import {
  advance,
  createEar,
  createRecordingRenderer,
  createTestContext,
  type TestContextInit,
  press,
  tap,
  type RecordingRenderer,
} from '../../core/testing';
import gameModule from './index';
import {
  FACES,
  FINISH_VISIBLE_SECONDS,
  MISMATCH_VISIBLE_SECONDS,
  createDeck,
  getFace,
  layoutBoard,
} from './rules';
import { toCard } from '../../shell/build/card';
import { energyOf } from '../../shell/catalogue/organise';

/** These tests read the 2D drawing. view3d.test.ts plays the same rounds in both views. */
const flatContext = (init: TestContextInit) => createTestContext({ ...init, options: { vue: '2d', ...init.options } });

const faceNames = new Set(FACES.map((face) => face.name));

function centres(cardCount: number): readonly (readonly [number, number])[] {
  return layoutBoard(cardCount, gameModule.meta.view.width, gameModule.meta.view.height).cards.map(
    (rect) => [rect.x + rect.width / 2, rect.y + rect.height / 2] as const,
  );
}

/** Names of the faces currently visible on the board, in card order. */
function visibleFaceNames(game: GameInstance, r: RecordingRenderer): string[] {
  r.reset();
  game.render(r);
  return r.texts().filter((text) => faceNames.has(text));
}

function flip(game: GameInstance, r: RecordingRenderer, centresList: readonly (readonly [number, number])[], index: number): string[] {
  tap(game, centresList[index][0], centresList[index][1]);
  return visibleFaceNames(game, r);
}

/**
 * Deck order for a seed, reproduced through the public pure helper so a test
 * can pick a known mismatch without peeking at instance internals.
 */
function deckFor(seed: number, pairCount: number): string[] {
  return createDeck(createRandom(seed), pairCount);
}

function mismatchIndices(deck: readonly string[]): [number, number, number] {
  const a = 0;
  const b = deck.findIndex((faceId, index) => index > a && faceId !== deck[a]);
  const third = deck.findIndex(
    (faceId, index) => index !== a && index !== b && faceId !== deck[a] && faceId !== deck[b],
  );
  if (b < 0 || third < 0) throw new Error('could not pick mismatch indices');
  return [a, b, third];
}

/** First seed whose 12-card deck contains `faceId`, plus its two indices. */
function seedWithFace(faceId: string): { seed: number; pair: [number, number] } {
  for (let seed = 1; seed <= 80; seed++) {
    const deck = deckFor(seed, 6);
    const first = deck.indexOf(faceId);
    if (first >= 0) return { seed, pair: [first, deck.indexOf(faceId, first + 1)] };
  }
  throw new Error(`no seed found for face ${faceId}`);
}

/** Removes one occurrence of each already-matched face name from a render. */
function pendingNames(allNames: readonly string[], matchedNames: ReadonlyMap<number, string>): string[] {
  const remaining = [...allNames];
  for (const name of matchedNames.values()) {
    const at = remaining.indexOf(name);
    if (at >= 0) remaining.splice(at, 1);
  }
  return remaining;
}

describe('Paires instance', () => {
  it('renders the board, the score line and a revealed face name', () => {
    const game = gameModule.create(flatContext({ seed: 3, meta: gameModule.meta }));
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    expect(r.calls.length).toBeGreaterThan(0);
    expect(r.texts()).toContain('Essais : 0 · Paires : 0/6');
    expect(visibleFaceNames(game, r)).toEqual([]);

    const points = centres(12);
    const names = flip(game, r, points, 0);
    expect(names).toHaveLength(1);
    expect(faceNames.has(names[0])).toBe(true);

    const reduced = createRecordingRenderer({ ...gameModule.meta.view, reducedMotion: true });
    game.render(reduced);
    expect(reduced.texts().filter((text) => faceNames.has(text))).toEqual(names);
  });

  it('moves the keyboard cursor to the card it opens', () => {
    const seed = 4;
    const deck = deckFor(seed, 6);
    const game = gameModule.create(flatContext({ seed, meta: gameModule.meta }));
    const r = createRecordingRenderer(gameModule.meta.view);
    press(game, 'right');
    press(game, 'primary');
    expect(visibleFaceNames(game, r)).toEqual([getFace(deck[1]).name]);
    expect(game.status.value).toContain('Trouve la même carte.');
    press(game, 'right');
    press(game, 'primary');
    expect(visibleFaceNames(game, r)).toEqual([getFace(deck[1]).name, getFace(deck[2]).name]);

    // Down from the first card of a 3-column board lands on its fourth card.
    const other = gameModule.create(flatContext({ seed, meta: gameModule.meta }));
    press(other, 'down');
    press(other, 'primary');
    expect(visibleFaceNames(other, r)).toEqual([getFace(deck[3]).name]);
  });

  it('keeps two mismatched cards readable, blocks a third, then passes the turn', () => {
    const seed = 21;
    const deck = deckFor(seed, 6);
    const [a, b, third] = mismatchIndices(deck);
    const game = gameModule.create(
      flatContext({ seed, meta: gameModule.meta, options: { grid: '12', players: '2' } }),
    );
    const r = createRecordingRenderer(gameModule.meta.view);
    const points = centres(12);

    const firstNames = flip(game, r, points, a);
    expect(firstNames).toHaveLength(1);
    const bothNames = flip(game, r, points, b);
    expect(bothNames).toHaveLength(2);
    expect(new Set(bothNames).size).toBe(2);

    // A third card cannot be opened while the mismatch is on show.
    const afterThird = flip(game, r, points, third);
    expect(afterThird).toEqual(bothNames);
    expect(game.status.value).not.toContain('Joueur 2, retourne une carte.');

    // Two seconds is an absolute floor: a beginner must still read both names.
    advance(game, 2);
    expect(visibleFaceNames(game, r)).toHaveLength(2);
    advance(game, MISMATCH_VISIBLE_SECONDS);
    expect(visibleFaceNames(game, r)).toEqual([]);
    expect(game.status.value).toBe('Joueur 2, retourne une carte.');
  });

  it('links the solo score to completed attempts', () => {
    const seed = 22;
    const [a, b] = mismatchIndices(deckFor(seed, 6));
    const game = gameModule.create(flatContext({ seed, meta: gameModule.meta }));
    const points = centres(12);
    expect(game.score.value).toBe(0);
    tap(game, points[a][0], points[a][1]);
    expect(game.score.value).toBe(0);
    tap(game, points[b][0], points[b][1]);
    expect(game.score.value).toBe(1);
  });

  it('shows both players and their pairs in two-player mode', () => {
    const game = gameModule.create(
      flatContext({ seed: 5, meta: gameModule.meta, options: { grid: '16', players: '2' } }),
    );
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    expect(r.texts()).toContain('Joueur 1');
    expect(r.texts()).toContain('Joueur 2');
    expect(r.texts()).toContain('0 paire');
    expect(game.status.value).toContain('Joueur 1');
    expect(game.score.value).toBeNull();
  });

  it('draws the card borders under the face name, never over it', () => {
    const seed = 3;
    const deck = deckFor(seed, 6);
    const faceId = deck[0];
    const mate = deck.indexOf(faceId, 1);
    const game = gameModule.create(flatContext({ seed, meta: gameModule.meta }));
    const r = createRecordingRenderer(gameModule.meta.view);
    const points = centres(12);
    const sameColor = (a: readonly number[], b: readonly number[]) => a.join(',') === b.join(',');

    tap(game, points[0][0], points[0][1]);
    r.reset();
    game.render(r);
    const pendingBorder = r.calls.findIndex(
      (call) => call.method === 'rect' && call.args[5]?.stroke === 3 && sameColor(call.args[4], r.theme.info),
    );
    const pendingText = r.calls.findIndex((call) => call.method === 'text' && call.args[0] === getFace(faceId).name);
    expect(pendingBorder).toBeGreaterThanOrEqual(0);
    expect(pendingText).toBeGreaterThan(pendingBorder);

    tap(game, points[mate][0], points[mate][1]);
    r.reset();
    game.render(r);
    const matchedBorder = r.calls.findIndex(
      (call) => call.method === 'rect' && call.args[5]?.stroke === 4 && sameColor(call.args[4], r.theme.success),
    );
    const matchedText = r.calls.findIndex((call) => call.method === 'text' && call.args[0] === getFace(faceId).name);
    expect(matchedBorder).toBeGreaterThanOrEqual(0);
    expect(matchedText).toBeGreaterThan(matchedBorder);

    // The word also sits high enough that its descenders clear the border.
    const rect = layoutBoard(12, gameModule.meta.view.width, gameModule.meta.view.height).cards[0];
    const textCall = r.calls[matchedText];
    expect(textCall.method).toBe('text');
    if (textCall.method === 'text') {
      expect(textCall.args[2]).toBeLessThanOrEqual(rect.y + rect.height - 8);
    }
  });

  it("announces the étoile pair with the right elision", () => {
    const { seed, pair } = seedWithFace('etoile');
    const game = gameModule.create(flatContext({ seed, meta: gameModule.meta }));
    const points = centres(12);
    tap(game, points[pair[0]][0], points[pair[0]][1]);
    tap(game, points[pair[1]][0], points[pair[1]][1]);
    expect(game.status.value).toContain('de l’étoile');
    expect(game.status.value).not.toContain('la étoile');
  });

  it('sets the outcome only after the last pair has been shown', () => {
    const seed = 5;
    const deck = deckFor(seed, 6);
    const game = gameModule.create(flatContext({ seed, meta: gameModule.meta }));
    const r = createRecordingRenderer(gameModule.meta.view);
    const points = centres(12);
    const byFace = new Map<string, number[]>();
    deck.forEach((faceId, index) => byFace.set(faceId, [...(byFace.get(faceId) ?? []), index]));
    for (const indices of byFace.values()) {
      tap(game, points[indices[0]][0], points[indices[0]][1]);
      tap(game, points[indices[1]][0], points[indices[1]][1]);
    }
    expect(game.outcome.value).toBeNull();
    expect(visibleFaceNames(game, r)).toHaveLength(12);
    advance(game, FINISH_VISIBLE_SECONDS + 0.1);
    expect(game.outcome.value).not.toBeNull();
  });

  it('marks the active player in the header and the status after a first flip', () => {
    const game = gameModule.create(
      flatContext({ seed: 6, meta: gameModule.meta, options: { grid: '12', players: '2' } }),
    );
    const r = createRecordingRenderer(gameModule.meta.view);
    const points = centres(12);
    tap(game, points[0][0], points[0][1]);
    expect(game.status.value).toContain('Joueur 1');
    r.reset();
    game.render(r);
    const strokes = r.calls.flatMap((call) =>
      call.method === 'rect' && call.args[1] === 8 && call.args[3] === 44 && call.args[5]?.stroke !== undefined
        ? [call.args[5].stroke]
        : [],
    );
    expect(strokes).toContain(4);
    expect(strokes).toContain(2);
  });

  it('keeps every status text on one short line, for every face', () => {
    for (const face of FACES) {
      const { seed, pair } = seedWithFace(face.id);
      const points = centres(12);

      const solo = gameModule.create(flatContext({ seed, meta: gameModule.meta }));
      expect(solo.status.value.length).toBeLessThanOrEqual(38);
      tap(solo, points[pair[0]][0], points[pair[0]][1]);
      expect(solo.status.value.length).toBeLessThanOrEqual(38);
      tap(solo, points[pair[1]][0], points[pair[1]][1]);
      expect(solo.status.value).toContain('Bravo, paire');
      expect(solo.status.value.length).toBeLessThanOrEqual(38);

      const duo = gameModule.create(
        flatContext({ seed, meta: gameModule.meta, options: { grid: '12', players: '2' } }),
      );
      tap(duo, points[pair[0]][0], points[pair[0]][1]);
      expect(duo.status.value.length).toBeLessThanOrEqual(38);
      tap(duo, points[pair[1]][0], points[pair[1]][1]);
      expect(duo.status.value.length).toBeLessThanOrEqual(38);

      const deck = deckFor(seed, 6);
      const other = deck.findIndex((faceId, index) => faceId !== face.id && index !== pair[0] && index !== pair[1]);
      const mixed = gameModule.create(flatContext({ seed, meta: gameModule.meta }));
      tap(mixed, points[pair[0]][0], points[pair[0]][1]);
      tap(mixed, points[other][0], points[other][1]);
      expect(mixed.status.value).toContain('Pas pareil');
      expect(mixed.status.value.length).toBeLessThanOrEqual(38);
    }
  });

  it('drives a full solo round through input and update to a non-null outcome', () => {
    const game = gameModule.create(
      flatContext({ seed: 11, meta: gameModule.meta, options: { grid: '12', players: '1' } }),
    );
    const r = createRecordingRenderer(gameModule.meta.view);
    const points = centres(12);
    const known = new Map<number, string>();
    const matched = new Set<number>();
    const matchedNames = new Map<number, string>();
    let attempts = 0;

    const attempt = (first: number, second: number) => {
      const firstNames = pendingNames(flip(game, r, points, first), matchedNames);
      expect(firstNames).toHaveLength(1);
      const firstName = firstNames[0];
      known.set(first, firstName);

      const bothNames = pendingNames(flip(game, r, points, second), matchedNames);
      attempts += 1;
      if (bothNames.length === 2 && bothNames[0] === bothNames[1]) {
        expect(bothNames[0]).toBe(firstName);
        matched.add(first);
        matched.add(second);
        matchedNames.set(first, firstName);
        matchedNames.set(second, firstName);
        known.delete(first);
        known.delete(second);
      } else {
        const secondName = bothNames.find((name) => name !== firstName) ?? bothNames[1];
        expect(secondName).toBeDefined();
        known.set(second, secondName);
        advance(game, MISMATCH_VISIBLE_SECONDS + 0.5);
      }
      // Cross the reveal animation window between attempts.
      advance(game, 0.3);
    };

    while (!game.outcome.value && attempts < 80) {
      let pair: [number, number] | null = null;
      const byName = new Map<string, number>();
      for (const [index, name] of known) {
        const other = byName.get(name);
        if (other !== undefined) {
          pair = [other, index];
          break;
        }
        byName.set(name, index);
      }
      const unknown = points
        .map((_, index) => index)
        .filter((index) => !matched.has(index) && !known.has(index));
      if (pair) {
        attempt(pair[0], pair[1]);
      } else if (known.size > 0 && unknown.length > 0) {
        const first = known.keys().next().value as number;
        attempt(first, unknown[0]);
      } else if (unknown.length >= 2) {
        attempt(unknown[0], unknown[1]);
      } else {
        throw new Error('full-round driver is stuck');
      }
    }

    expect(matched.size).toBe(12);
    expect(attempts).toBeGreaterThanOrEqual(6);
    const outcome = game.outcome.value;
    expect(outcome).not.toBeNull();
    expect(outcome?.result).toBe('won');
    expect(outcome?.score).toBe(attempts);
    expect(game.score.value).toBe(attempts);
    expect(outcome?.message).toContain(`${attempts} essai`);
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(toCard(gameModule).meta)).toBe('calm');
});

it('tells the shell who plays, only when there are two players', () => {
  const alone = gameModule.create(flatContext({ seed: 5, meta: gameModule.meta, options: { grid: '12', players: '1' } }));
  expect(alone.turn).toBeUndefined();
  const game = gameModule.create(flatContext({ seed: 5, meta: gameModule.meta, options: { grid: '12', players: '2' } }));
  expect([game.turn!.value, game.robot]).toEqual([0, undefined]);
  const [a, b] = mismatchIndices(deckFor(5, 6));
  for (const index of [a, b]) tap(game, ...centres(12)[index]);
  advance(game, MISMATCH_VISIBLE_SECONDS + 1);
  expect(game.turn!.value).toBe(1);
});

it('gives the same sound to every card that turns, and a chime to a pair', () => {
  const ear = createEar();
  const deck = deckFor(5, 6);
  const game = gameModule.create(flatContext({ seed: 5, meta: gameModule.meta, sound: ear.sound }));
  const touch = (index: number) => ear.of(() => tap(game, ...centres(12)[index]));
  const twin = deck.indexOf(deck[0], 1);
  const other = deck.findIndex((face) => face !== deck[0]);
  expect(touch(0)).toEqual(['card']);
  expect(touch(0), 'already seen').toEqual([]);
  expect(touch(other), 'not the same').toEqual(['card']);
  expect(touch(twin), 'too early').toEqual([]);
  expect(ear.of(() => { advance(game, MISMATCH_VISIBLE_SECONDS + 1); }), 'both turn back').toEqual(['card']);
  touch(0);
  expect(touch(twin), 'a pair').toEqual(['pickup']);
  expect(ear.of(() => { advance(game, 5); })).toEqual([]);
});
