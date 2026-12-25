import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, press, tap, testTheme } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module, { END_DELAY } from './index';
import { ALPHABET, createRound, plainForm, type Mode, type RoundState } from './rules';
import { keyRect, paletteFor, trayRect } from './view';

const { meta } = module;

const create = (seed: number, vue: string, mode: Mode = 'deviner') =>
  module.create(createTestContext({ seed, meta, options: { mode, langue: 'fr', age: 'b57', vue } }));

const mirror = (seed: number, mode: Mode): RoundState =>
  createRound(createRandom(seed), 'fr', 'b57', mode);

const center = (rect: { x: number; y: number; width: number; height: number }) => ({
  x: rect.x + rect.width / 2,
  y: rect.y + rect.height / 2,
});

const scene = (game: GameInstance, reducedMotion = false) =>
  createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);

/** The same requests on both views: guesses, key moves and tray touches must tell the same story. */
function drive(game: GameInstance, mode: Mode): unknown[] {
  const story: unknown[] = [];
  const note = () => story.push(game.status.value, game.score.value, game.outcome.value);
  const word = mirror(7, mode).plain;
  const wrong = ALPHABET.map((letter) => plainForm(letter)).find((letter) => !word.includes(letter))!;
  if (mode === 'deviner') {
    const wrongPoint = center(keyRect(ALPHABET.indexOf(wrong.toUpperCase())));
    tap(game, wrongPoint.x, wrongPoint.y);
    note();
    advance(game, 0.3);
    note();
    for (const letter of new Set(word)) {
      const { x, y } = center(keyRect(ALPHABET.indexOf(letter.toUpperCase())));
      tap(game, x, y);
      note();
      advance(game, 0.3);
      note();
    }
  } else {
    press(game, 'right');
    note();
    press(game, 'down');
    note();
    press(game, 'primary');
    note();
    advance(game, 0.3);
    note();
    press(game, 'secondary');
    note();
    const { x, y } = center(trayRect(0, mirror(7, mode).tray.length));
    tap(game, x, y);
    note();
  }
  advance(game, END_DELAY + 1);
  note();
  return story;
}

describe('3D view', () => {
  it('keeps the rules: the same requests give the same round in both views, in both modes', () => {
    for (const mode of ['deviner', 'ordonner'] as const) {
      const two = drive(create(7, '2d', mode), mode);
      const three = drive(create(7, '3d', mode), mode);
      expect(three).toEqual(two);
    }
  });

  it('draws texts and buttons over the scene without a clear', () => {
    const game = create(2, '3d');
    scene(game);
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    expect(r.calls.some((call) => call.method === 'clear')).toBe(false);
    expect(r.texts().join(' ')).toContain('Indice');
    game.dispose();
  });

  it('renders the scene without changing state and stays in budget', () => {
    const game = create(3, '3d');
    const state = mirror(3, 'deviner');
    const wrong = ALPHABET.map((letter) => plainForm(letter)).find((letter) => !state.plain.includes(letter))!;
    const point = center(keyRect(ALPHABET.indexOf(wrong.toUpperCase())));
    tap(game, point.x, point.y);
    const r3 = createRecordingRenderer3D(meta.view);
    const first = JSON.stringify(r3.record(game).shapes());
    expect(JSON.stringify(r3.record(game).shapes())).toBe(first);
    const stats = r3.stats();
    expect(stats.instances).toBeGreaterThan(0);
    expect(stats.drawCalls).toBeLessThan(200);
    expect(stats.triangles).toBeLessThan(50_000);
    expect(stats.triangles).toBeGreaterThan(0);
    game.dispose();
  });

  it('moves the falling petal in 3D, and shows it settled at once under reduced motion', () => {
    const state = mirror(3, 'deviner');
    const game = create(3, '3d');
    const wrong = ALPHABET.map((letter) => plainForm(letter)).find((letter) => !state.plain.includes(letter))!;
    const { x, y } = center(keyRect(ALPHABET.indexOf(wrong.toUpperCase())));
    tap(game, x, y);
    const shapes = (reducedMotion: boolean) => JSON.stringify(scene(game, reducedMotion).shapes());
    const settled = shapes(true);
    expect(shapes(false)).not.toBe(settled);
    advance(game, 2);
    expect(shapes(true)).toBe(settled);
    expect(shapes(false)).toBe(settled);
    game.dispose();
  });
});

it('mixes its palette once for each theme, not at each frame', () => {
  expect(paletteFor(testTheme)).toBe(paletteFor(testTheme));
  expect(paletteFor({ ...testTheme })).not.toBe(paletteFor(testTheme));
});
