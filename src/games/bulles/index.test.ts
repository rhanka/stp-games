import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, press, STEP, tap } from '../../core/testing';
import { createTutorial } from '../../core/tutorial';
import { CHOICES, planRound } from './fullRound';
import module from './index';
import { BASKET, inside, SLING, VIEW } from './layout';
import { LAUNCH } from './rules';
import { createBoatCamera, createLens } from './space';
import { en, fr } from './texts';
import { locateFlat } from './view';
import { energyOf } from '../../shell/catalogue/organise';

const { meta } = module;
const VIEWS = ['2d', '3d'] as const;
const basket = { x: BASKET.x + BASKET.width / 2, y: BASKET.y + BASKET.height / 2 };
const start = (options: Record<string, string> = {}, seed = 3) => module.create(createTestContext({ seed, meta, options }));
const locateIn = (vue: string) => (vue === '3d' ? createLens(createBoatCamera()).locate : locateFlat);
const pointer = (game: GameInstance, phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number) => game.input({ type: 'pointer', phase, x, y });
const texts = (game: GameInstance, reducedMotion = false) => {
  const r = createRecordingRenderer({ ...VIEW, reducedMotion });
  game.render(r);
  return r.calls.flatMap((call) => (call.method === 'text' ? [call.args] : []));
};

describe.each(VIEWS)('touch in %s', (vue) => {
  const locate = locateIn(vue);
  const pair = locate(2, 0.5);

  it('shoots where the finger taps', () => {
    const game = start({ vue });
    tap(game, pair.x, pair.y);
    advance(game, 0.7);
    expect(game.status.value).toBe(fr.freed(0, 3));
    expect(game.score.value).toBe(30);
  });

  it('aims while the finger drags, and shoots when it leaves', () => {
    const game = start({ vue });
    pointer(game, 'down', 300, 200);
    for (let i = 0; i <= 10; i++) pointer(game, 'move', 300 + ((pair.x - 300) * i) / 10, 200 + ((pair.y - 200) * i) / 10);
    advance(game, 1);
    expect(game.score.value).toBe(0);
    pointer(game, 'up', pair.x, pair.y);
    advance(game, 0.7);
    expect(game.score.value).toBe(30);
  });

  it('gives up the shot on the boat, and when the gesture is cancelled', () => {
    const game = start({ vue });
    const before = game.status.value;
    pointer(game, 'down', pair.x, pair.y);
    pointer(game, 'up', SLING.x + 60, VIEW.height - 20);
    pointer(game, 'down', pair.x, pair.y);
    pointer(game, 'cancel', pair.x, pair.y);
    advance(game, 0.5);
    expect(game.status.value).toBe(before);
  });

  it('exchanges the two bubbles by a tap on the basket, and shoots nothing', () => {
    const game = start({ vue });
    tap(game, basket.x, basket.y);
    expect(game.status.value).toBe(fr.swapped);
    const pairOfStars = locate(5, 0.5);
    tap(game, pairOfStars.x, pairOfStars.y);
    advance(game, 0.7);
    expect(game.status.value).toBe(fr.freed(1, 3));
  });

  it('draws the next bubble inside the basket, a target of 44 CSS px', () => {
    expect(Math.min(BASKET.width, BASKET.height) * (336 / VIEW.width)).toBeGreaterThanOrEqual(44);
    expect(BASKET.y + BASKET.height).toBeLessThanOrEqual(VIEW.height);
    const sling = locate(LAUNCH.x, LAUNCH.y);
    expect(inside(BASKET, sling.x - sling.scale / 2, sling.y)).toBe(false);
    // Nothing of the board that a player aims at is under the basket.
    expect(inside(BASKET, locate(0, 9.4).x, locate(0, 9.4).y)).toBe(false);
  });

  it('writes texts of 12 CSS px or more, inside the view', () => {
    const rounds: Record<string, string>[] = [{ vue }, { vue, escale: '3', niveau: 'difficile' }, { vue, partie: 'sansfin' }];
    for (const options of rounds) {
      const game = start(options);
      for (let i = 0; i < 6; i++) {
        for (const [value, x, y, size] of texts(game)) {
          expect(size * (336 / VIEW.width), value).toBeGreaterThanOrEqual(12);
          const half = ([...value].length * size * 0.6) / 2;
          expect(x - half, value).toBeGreaterThanOrEqual(0);
          expect(x + half, value).toBeLessThanOrEqual(VIEW.width);
          expect(y).toBeGreaterThan(0);
        }
        tap(game, 90 + i * 40, 200);
        advance(game, 0.7);
      }
    }
  });
});

describe('keyboard', () => {
  it('aims with the arrows, shoots, and exchanges', () => {
    const game = start();
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.swapped);
    press(game, 'down');
    game.input({ type: 'action', action: 'left', phase: 'down' });
    advance(game, 0.35);
    game.input({ type: 'action', action: 'left', phase: 'up' });
    press(game, 'primary');
    advance(game, 0.7);
    expect(game.status.value).toBe(fr.freed(0, 3));
  });

  it('plays the same round in both views', () => {
    const play = (vue: string) => {
      const game = start({ vue, escale: '3', niveau: 'moyen' }, 11);
      const seen: unknown[] = [];
      for (let i = 0; i < 24 && !game.outcome.value; i++) {
        const way = i % 2 ? 'left' : 'right';
        game.input({ type: 'action', action: way, phase: 'down' });
        advance(game, 0.1 + (i % 5) * 0.11);
        game.input({ type: 'action', action: way, phase: 'up' });
        press(game, i % 4 === 3 ? 'secondary' : 'primary');
        advance(game, 1.2);
        seen.push([game.status.value, game.score.value]);
      }
      return seen;
    };
    expect(play('2d')).toEqual(play('3d'));
  });
});

describe('round', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('the planned round empties five reefs by taps, seed %i', (seed) => {
    const { shots, message } = planRound(seed);
    const game = start({ vue: '3d' }, seed);
    let seconds = 0;
    const wait = (until: () => boolean) => {
      for (let i = 0; i < 240 && !until(); i++) seconds += advance(game, STEP) * STEP;
      expect(until()).toBe(true);
    };
    shots.forEach(({ x, y, swap, score, status, next }, i) => {
      if (swap) tap(game, basket.x, basket.y);
      // A real finger is given in whole pixels.
      const [dx, dy] = [((i + seed) % 3) * 0.5 - 0.5, ((i * 2 + seed) % 3) * 0.5 - 0.5];
      tap(game, x * VIEW.width + dx, y * VIEW.height + dy);
      wait(() => game.score.value === score);
      if (status) wait(() => game.status.value === status);
      if (next) wait(() => game.status.value === next);
    });
    wait(() => game.outcome.value !== null);
    expect(game.outcome.value).toMatchObject({ result: 'won', message });
    // The browser adds the time of each tap: the whole stays far under 40 s.
    expect(seconds).toBeLessThan(20);
    expect(shots.length).toBeLessThan(25);
  });

  it('chooses labels that exist', () => {
    const labels = meta.options!.flatMap(({ choices }) => choices.map(({ label }) => label));
    for (const label of CHOICES) expect(labels.filter((other) => other === label)).toHaveLength(1);
  });

  it('ends as lost once the buoys are used, with a banner before the end panel', () => {
    const game = start({ niveau: 'difficile', escale: '6', vue: '2d' });
    const banners = new Set<string>();
    for (let i = 0; i < 80 && !game.outcome.value; i++) {
      tap(game, i % 2 ? 60 : 300, 380);
      for (let k = 0; k < 6; k++) {
        advance(game, 0.12);
        for (const [text] of texts(game)) if (Object.values(fr.banner).includes(text)) banners.add(text);
      }
    }
    expect(game.outcome.value?.result).toBe('lost');
    expect([...banners]).toEqual([fr.banner.retry, fr.banner.over]);
  });

  it('ends the endless mode with a score', () => {
    const game = start({ partie: 'sansfin', niveau: 'difficile', vue: '2d' });
    for (let i = 0; i < 200 && !game.outcome.value; i++) {
      tap(game, i % 2 ? 175 : 190, 200);
      advance(game, 1);
    }
    expect(game.outcome.value).toMatchObject({ result: 'finished', score: game.score.value });
  });

  it('keeps every status short enough for the tip under it', () => {
    const rounds: Record<string, string>[] = [{ escale: '3' }, { escale: '5', niveau: 'difficile' }, { partie: 'sansfin', niveau: 'difficile' }];
    for (const options of rounds) {
      const game = start(options);
      for (let i = 0; i < 60 && !game.outcome.value; i++) {
        tap(game, 60 + ((i * 53) % 240), 190);
        for (let k = 0; k < 8; k++) {
          advance(game, 0.1);
          expect([...game.status.value].length, game.status.value).toBeLessThanOrEqual(45);
          expect([...(game.hint?.value ?? '')].length).toBeLessThanOrEqual(55);
        }
      }
    }
  });
});

describe('texts', () => {
  it('have the same keys and the same number of lines in both languages', () => {
    const shape = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(shape);
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]));
      return typeof value;
    };
    expect(shape(en)).toEqual(shape(fr));
    for (const tip of [...fr.tips, ...en.tips, fr.endlessTip, en.endlessTip]) expect([...tip].length, tip).toBeLessThanOrEqual(55);
  });
});

describe('tutorial', () => {
  it.each(VIEWS)('is completed by one tap on each target in %s', (vue) => {
    const flat = { ...module, meta: { ...meta, options: meta.options!.map((option) => (option.id === 'vue' ? { ...option, default: vue } : option)) } };
    expect(checkTutorial(flat)).toEqual([]);
  });

  it('is completed with the keyboard', () => {
    /** Seconds of an arrow, then the key. */
    const keys = [[0, 'primary'], [0, 'primary'], [0, 'secondary'], [0.75, 'primary'], [0, 'primary']] as const;
    keys.forEach(([left, key], i) => {
      const tutorial = createTutorial(module)!;
      for (let k = 0; k < i; k++) tutorial.next();
      const run = (seconds: number) => {
        for (let t = 0; t < seconds; t += STEP) tutorial.session.tick(STEP);
      };
      run(0.5);
      if (left > 0) {
        tutorial.session.input({ type: 'action', action: 'left', phase: 'down' });
        run(left);
        tutorial.session.input({ type: 'action', action: 'left', phase: 'up' });
      }
      tutorial.session.input({ type: 'action', action: key, phase: 'down' });
      run(2);
      expect(tutorial.completed.peek(), `step ${i + 1}`).toBe(true);
      tutorial.stop();
    });
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(module.meta)).toBe('calm');
});
