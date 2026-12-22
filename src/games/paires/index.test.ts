import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import {
  advance,
  createRecordingRenderer,
  createTestContext,
  press,
  tap,
  type RecordingRenderer,
} from '../../core/testing';
import gameModule from './index';
import { FACES, MISMATCH_VISIBLE_SECONDS, createDeck, layoutBoard } from './rules';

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
    const game = gameModule.create(createTestContext({ seed: 3, meta: gameModule.meta }));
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

  it('moves the keyboard cursor and flips with primary', () => {
    const game = gameModule.create(createTestContext({ seed: 4, meta: gameModule.meta }));
    const r = createRecordingRenderer(gameModule.meta.view);
    const statusBefore = game.status.value;
    press(game, 'right');
    press(game, 'primary');
    expect(visibleFaceNames(game, r)).toHaveLength(1);
    expect(game.status.value).not.toBe(statusBefore);
    expect(game.status.value).toContain('Trouve son jumeau');
  });

  it('keeps two mismatched cards readable, blocks a third, then passes the turn', () => {
    const seed = 21;
    const deck = deckFor(seed, 6);
    const [a, b, third] = mismatchIndices(deck);
    const game = gameModule.create(
      createTestContext({ seed, meta: gameModule.meta, options: { grid: '12', players: '2' } }),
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
    expect(game.status.value).not.toContain('Au tour du joueur 2');

    advance(game, MISMATCH_VISIBLE_SECONDS / 2);
    expect(visibleFaceNames(game, r)).toHaveLength(2);
    advance(game, MISMATCH_VISIBLE_SECONDS);
    expect(visibleFaceNames(game, r)).toEqual([]);
    expect(game.status.value).toBe('Au tour du joueur 2 : retourne une carte.');
  });

  it('links the solo score to completed attempts', () => {
    const seed = 22;
    const [a, b] = mismatchIndices(deckFor(seed, 6));
    const game = gameModule.create(createTestContext({ seed, meta: gameModule.meta }));
    const points = centres(12);
    expect(game.score.value).toBe(0);
    tap(game, points[a][0], points[a][1]);
    expect(game.score.value).toBe(0);
    tap(game, points[b][0], points[b][1]);
    expect(game.score.value).toBe(1);
  });

  it('shows both players and their pairs in two-player mode', () => {
    const game = gameModule.create(
      createTestContext({ seed: 5, meta: gameModule.meta, options: { grid: '16', players: '2' } }),
    );
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    expect(r.texts()).toContain('Joueur 1');
    expect(r.texts()).toContain('Joueur 2');
    expect(r.texts()).toContain('0 paire');
    expect(game.status.value).toContain('joueur 1');
    expect(game.score.value).toBeNull();
  });

  it('drives a full solo round through input and update to a non-null outcome', () => {
    const game = gameModule.create(
      createTestContext({ seed: 11, meta: gameModule.meta, options: { grid: '12', players: '1' } }),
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
