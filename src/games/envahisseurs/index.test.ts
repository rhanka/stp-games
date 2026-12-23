import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, STEP, tap } from '../../core/testing';
import { createTutorial } from '../../core/tutorial';
import { createControls } from './controls';
import { CHOICES, planOf } from './fullRound';
import module from './index';
import { BUTTON, onButton, VIEW } from './layout';
import { SMALL } from './hud';
import { fr, en } from './texts';
import { energyOf, playedAs } from '../../shell/catalogue/organise';

const { meta } = module;
/** On a phone of 360 x 640, the canvas has 336 x 494 CSS px at most. */
const CSS = Math.min(336 / VIEW.width, 494 / VIEW.height);
const create = (options: Record<string, string> = {}, seed = 3) => module.create(createTestContext({ seed, meta, options }));

describe('controls', () => {
  /** A slide of the finger in `seconds`, by steps of the game. */
  const slide = (from: [number, number], to: [number, number], seconds: number) => {
    let sent = 0;
    const controls = createControls(() => sent++);
    const steps = Math.round(seconds / STEP);
    controls.input({ type: 'pointer', phase: 'down', x: from[0], y: from[1] });
    for (let i = 1; i <= steps; i++) {
      controls.step(STEP);
      controls.input({ type: 'pointer', phase: 'move', x: from[0] + ((to[0] - from[0]) * i) / steps, y: from[1] + ((to[1] - from[1]) * i) / steps });
    }
    controls.input({ type: 'pointer', phase: 'up', x: to[0], y: to[1] });
    return { sent, finger: controls.finger };
  };

  it('brings the cart under the finger, at any height', () => {
    expect(slide([60, 440], [250, 430], 0.5)).toEqual({ sent: 0, finger: 250 });
    expect(slide([60, 100], [200, 120], 0.1)).toEqual({ sent: 0, finger: 200 });
  });

  it('sends the big firework once with a quick slide up, never with a slow or a slanted one', () => {
    expect(slide([100, 440], [110, 340], 0.15).sent).toBe(1);
    expect(slide([100, 440], [110, 140], 0.6).sent).toBe(1);
    expect(slide([100, 440], [105, 380], 1).sent).toBe(0);
    expect(slide([100, 440], [200, 380], 0.15).sent).toBe(0);
    expect(slide([100, 340], [100, 440], 0.15).sent).toBe(0);
  });

  it('works in the middle of a drag, and once more after a rest', () => {
    let sent = 0;
    const controls = createControls(() => sent++);
    const move = (x: number, y: number, seconds: number) => {
      for (let i = 0; i < seconds / STEP; i++) controls.step(STEP);
      controls.input({ type: 'pointer', phase: 'move', x, y });
    };
    controls.input({ type: 'pointer', phase: 'down', x: 60, y: 440 });
    move(200, 440, 0.4);
    move(202, 380, 0.1);
    expect(sent).toBe(1);
    move(202, 440, 0.4);
    move(204, 380, 0.1);
    expect(sent).toBe(2);
  });

  it('has a button that does not move the cart, of 44 CSS px at least', () => {
    expect(Math.min(BUTTON.width, BUTTON.height) * CSS).toBeGreaterThanOrEqual(44);
    let sent = 0;
    const controls = createControls(() => sent++);
    const [x, y] = [BUTTON.x + 20, BUTTON.y + 20];
    expect(onButton(x, y)).toBe(true);
    controls.input({ type: 'pointer', phase: 'down', x, y });
    expect([sent, controls.finger, controls.pressed]).toEqual([1, null, true]);
    controls.input({ type: 'pointer', phase: 'up', x, y });
    expect([sent, controls.finger, controls.pressed]).toEqual([1, null, false]);
  });

  it('lets go at a pause', () => {
    const controls = createControls(() => {});
    controls.input({ type: 'action', action: 'left', phase: 'down' });
    controls.input({ type: 'action', action: 'right', phase: 'down' });
    expect(controls.steer).toBe(1);
    controls.input({ type: 'action', action: 'right', phase: 'up' });
    expect(controls.steer).toBe(-1);
    controls.input({ type: 'action', action: 'left', phase: 'up' });
    controls.input({ type: 'pointer', phase: 'cancel', x: 300, y: 10 });
    expect([controls.steer, controls.finger]).toEqual([0, null]);
  });
});

describe('texts', () => {
  const keys = (value: unknown, path = ''): string[] =>
    (value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).flatMap(([key, one]) => keys(one, `${path}.${key}`)) : [path]);

  it('have the same keys in both languages, and as many rules', () => {
    expect(keys(en)).toEqual(keys(fr));
    expect(en.rules).toHaveLength(fr.rules.length);
  });

  it('keep the limits of the shell: 60 characters for a hint, 100 with the status', () => {
    for (const texts of [fr, en]) {
      const hints = Object.values(texts.hints).flat();
      for (const hint of hints) expect(hint.length).toBeLessThanOrEqual(60);
      const statuses = [
        ...Object.values(texts.waves).map((name) => texts.announce(12, 12, name)), ...Object.values(texts.caught), ...Object.values(texts.giantOut),
        ...Object.values(texts.warnings), ...Object.values(texts.lost).map((text) => `${text} ${texts.lanterns(5)}`),
        texts.near, texts.golden, texts.goldenHit, texts.full, texts.last, texts.clear, texts.winning, texts.losing, texts.notFull(12, 18),
      ];
      for (const status of statuses) expect(status.length + Math.max(...hints.map(({ length }) => length))).toBeLessThanOrEqual(100);
      for (const status of statuses) expect(status.length).toBeLessThanOrEqual(60);
    }
  });
});

describe('game', () => {
  it('opens in 3D, and gives way to the choice of the player', () => {
    expect(create().render3d).toBeDefined();
    expect(create({ vue: '2d' }).render3d).toBeUndefined();
  });

  it('is driven with the keyboard alone, with the big firework on Space', () => {
    const game = create({ vue: '2d' });
    game.input({ type: 'action', action: 'right', phase: 'down' });
    advance(game, 0.3);
    game.input({ type: 'action', action: 'right', phase: 'up' });
    advance(game, 3);
    press(game, 'primary');
    game.update(STEP);
    expect(game.status.value).toMatch(/^Bouquet pas encore prêt : \d+ sur 12\.$/);
  });

  it('writes with 12 CSS px at least, inside the canvas, in both views and all phases', () => {
    expect(SMALL * CSS).toBeGreaterThanOrEqual(12);
    for (const vue of ['2d', '3d']) {
      const game = create({ vue, nuit: 'courte' });
      const r = createRecordingRenderer(VIEW);
      for (let i = 0; i < 40 && !game.outcome.value; i++) {
        tap(game, 40 + ((i * 83) % 256), 300);
        advance(game, 1);
        r.reset();
        game.render(r);
        for (const call of r.calls) {
          if (call.method !== 'text') continue;
          const [text, x, , size, , options] = call.args;
          expect(size * CSS).toBeGreaterThanOrEqual(12);
          const half = r.measureText(text, size, options) / 2;
          if (options?.align !== 'left') expect([x - half >= 0, x + half <= VIEW.width]).toEqual([true, true]);
        }
      }
    }
  });

  it('ends with a message and the score, and the tutorial never does', () => {
    const game = create({ niveau: 'difficile', vue: '2d' }, 4);
    advance(game, 240);
    expect(game.outcome.value).toMatchObject({ result: 'lost', score: game.score.value });
    const lesson = module.create(createTestContext({ meta, prepared: 'esquive' }));
    advance(lesson, 40);
    expect(lesson.outcome.value).toBeNull();
  });
});

describe('tutorial', () => {
  it('is completed with the keyboard alone', () => {
    const tutorial = createTutorial(module)!;
    const { session } = tutorial;
    /** Arrow to hold, for how many seconds, for each step. */
    const gestures = [['right', 0.4], ['left', 0.4], ['right', 0.4], ['primary', 0], ['left', 0.4]] as const;
    for (const [step, [action, seconds]] of gestures.entries()) {
      expect(tutorial.index.value).toBe(step);
      session.input({ type: 'action', action, phase: 'down' });
      for (let t = 0; t < seconds; t += STEP) session.tick(STEP);
      session.input({ type: 'action', action, phase: 'up' });
      for (let t = 0; t < 4 && !tutorial.completed.value; t += STEP) session.tick(STEP);
      expect(tutorial.completed.value, `step ${step + 1}`).toBe(true);
      tutorial.next();
    }
    tutorial.stop();
  });

  it('blows again for a player who was not ready', () => {
    const deeds: string[] = [];
    const game = module.create(createTestContext({ meta, prepared: 'esquive', did: (deed) => deeds.push(deed) }));
    advance(game, 5);
    expect(deeds).not.toContain('dodge');
    tap(game, 260, 400);
    advance(game, 5);
    expect(deeds).toContain('dodge');
  });
});

describe('full round of the browser test', () => {
  /** What the browser does, with its own delay for each tap. */
  const play = (game: GameInstance, taps: ReturnType<typeof planOf>['taps'], delay: (index: number) => number) => {
    let next = 0;
    let wait = -1;
    let seconds = 0;
    for (; seconds < 90 && !game.outcome.value; seconds += STEP) {
      if (wait < 0 && next < taps.length && game.status.value === taps[next].status) wait = delay(next);
      if (wait >= 0) {
        wait -= STEP;
        if (wait < 0) {
          tap(game, taps[next].x * VIEW.width, taps[next].y * VIEW.height);
          next++;
        }
      }
      game.update(STEP);
    }
    return { tapped: next, seconds, outcome: game.outcome.value };
  };
  const options = { nuit: 'courte', niveau: 'difficile', vue: '3d' };
  const open = (seed: number) => create(options, seed);

  it('gives the same score whatever the delay of the browser, for any seed', () => {
    expect(CHOICES).toEqual([meta.options![0].choices[0].label, meta.options![1].choices[2].label, '3D']);
    for (const seed of [1, 77, 1234567, 4022250974]) {
      const plan = planOf(seed);
      expect(plan.waves).toBeGreaterThan(0);
      expect(plan.seconds).toBeLessThan(40);
      for (const delay of [() => 0, () => 0.7, (i: number) => (i === 0 ? 2.4 : 1.8)]) {
        const { tapped, seconds, outcome } = play(open(seed), plan.taps, delay);
        expect(tapped).toBe(plan.taps.length);
        expect(outcome).toEqual({ result: plan.won ? 'won' : 'lost', score: plan.score, message: plan.message });
        expect(seconds).toBeCloseTo(plan.seconds, 0);
      }
    }
  });

  it('fails when the taps do not reach the cart', () => {
    const plan = planOf(77);
    const { outcome } = play(open(77), plan.taps.map((one) => ({ ...one, x: 1 - one.x * 0.5 })), () => 0);
    expect(outcome?.score).not.toBe(plan.score);
  });
});

it('is lively for the time limits', () => {
  expect(energyOf(module.meta)).toBe('lively');
  // Without an end, the night is more so.
  expect(energyOf(playedAs(module.meta, { nuit: 'fete' }))).toBe('lively');
  expect(energyOf(playedAs(module.meta, { nuit: 'sansfin' }))).toBe('very-lively');
});
