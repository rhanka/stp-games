import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, HELP_LIMIT, press, STEP, tap, testTheme } from '../../core/testing';
import { worded } from '../../core/words';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import { FIELD_HEIGHT, type Pad, padBox, VIEW } from './layout';
import { createPalette } from './palette';
import { BONUSES, PILOTS } from './rules';
import { en, fr } from './texts';
import { energyOf } from '../../shell/catalogue/organise';

const { meta } = module;
const create = (options: Record<string, string> = {}, seed = 3) => module.create(createTestContext({ seed, meta, options }));
const centre = (pad: Pad) => {
  const { x, y, width, height } = padBox(pad);
  return [x + width / 2, y + height / 2] as const;
};
const pointer = (game: GameInstance, phase: 'down' | 'move' | 'up', x: number, y: number) => game.input({ type: 'pointer', phase, x, y });

/** Plays to the end, and returns every status in order. */
function play(game: GameInstance, each: (step: number) => void): string[] {
  const statuses = [game.status.value];
  for (let step = 0; step < 180 / STEP && !game.outcome.value; step++) {
    each(step);
    game.update(STEP);
    if (game.status.value !== statuses.at(-1)) statuses.push(game.status.value);
  }
  return statuses;
}

const byTouch = (game: GameInstance) => (step: number) => {
  const turn = step % 240;
  if (turn === 0) pointer(game, 'down', 180, 300);
  if (turn > 0 && turn < 40) pointer(game, 'move', 180 + turn, 300);
  if (turn === 40) pointer(game, 'up', 220, 300);
  if (turn === 60) pointer(game, 'down', ...centre('drift'));
  if (turn === 150) pointer(game, 'up', ...centre('drift'));
  if (turn === 160) tap(game, 40, 200);
  if (turn === 200) tap(game, ...centre('bonus'));
};
const byKeyboard = (game: GameInstance) => (step: number) => {
  const turn = step % 300;
  const send = (action: 'left' | 'right' | 'primary', phase: 'down' | 'up') => game.input({ type: 'action', action, phase });
  if (turn === 0) send('left', 'down');
  if (turn === 20) send('left', 'up');
  if (turn === 40) send('primary', 'down');
  if (turn === 130) send('primary', 'up');
  if (turn === 150) send('right', 'down');
  if (turn === 170) send('right', 'up');
  if (turn === 220) press(game, 'secondary');
};

describe('full rounds', () => {
  it.each([['touch', byTouch], ['keyboard', byKeyboard]] as const)('go from the countdown to the podium by %s', (_, inputs) => {
    const game = create();
    const tensions = new Set([game.tension!.value]);
    const drive = inputs(game);
    const statuses = play(game, (step) => { drive(step); tensions.add(game.tension!.value); });
    // The music grows with the laps, and the last one has all of it.
    expect(Math.min(...tensions)).toBe(0);
    expect([...tensions].at(-1)).toBe(1);
    expect(tensions.size).toBeGreaterThan(2);
    expect(statuses[0]).toBe(fr.ready);
    for (const text of [fr.go, fr.lastLap, fr.podium]) expect(statuses).toContain(text);
    expect(statuses.some((text) => Object.values(fr.used).includes(text))).toBe(true);
    expect(statuses.filter((text) => text.length > 38)).toEqual([]);
    expect(game.outcome.value!.message).toMatch(/en 1 min \d\d s/);
    game.dispose();
  });

  it('give the same story in both views, on every track', () => {
    for (const circuit of ['potager', 'plage', 'montagne']) {
      const stories = ['2d', '3d'].map((vue) => {
        const game = create({ vue, circuit, niveau: 'moyen' });
        const inputs = byTouch(game);
        const r = createRecordingRenderer(meta.view);
        const r3 = createRecordingRenderer3D(meta.view);
        const statuses = play(game, (step) => {
          inputs(step);
          if (step % 200 !== 0) return;
          if (vue === '3d') expect(r3.record(game).stats().instances).toBeGreaterThan(0);
          r.reset();
          game.render(r);
          expect(r.calls.some(({ method }) => method === 'clear')).toBe(vue === '2d');
        });
        return [statuses, game.outcome.value];
      });
      expect(stories[1]).toEqual(stories[0]);
      expect(stories[0][1]).not.toBeNull();
    }
  });

  it('never say that the player lost', () => {
    const game = create({ niveau: 'difficile' });
    play(game, () => {});
    expect(game.outcome.value).toMatchObject({ result: 'finished' });
    expect(game.outcome.value!.message).toContain('5e');
  });
});

it('opens in 3D, and in 2D for those who choose it', () => {
  expect(create().render3d).toBeDefined();
  expect(create({ vue: '2d' }).render3d).toBeUndefined();
});

describe.each(['2d', '3d'])('answers in %s', (vue) => {
  const open = (options: Record<string, string> = {}) => create({ vue, ...options });
  const drawn = (game: GameInstance, reducedMotion = false) => {
    const r = createRecordingRenderer({ ...meta.view, reducedMotion });
    game.render(r);
    return r;
  };

  it('shows the countdown, the place and the lap, and leaves the help to the shell', () => {
    const game = open();
    expect(drawn(game).texts()).toEqual(expect.arrayContaining(['3', '3e', 'sur 5', 'Tour 1/3', fr.drift, fr.noBonus]));
    expect(game.hint!.value).toBe(worded(fr.hint));
    advance(game, 5);
    expect(game.hint!.value).toBe('');
    expect(drawn(game).texts()).not.toContain(fr.go);
  });

  it('changes the picture as soon as something is touched, even before the start', () => {
    for (const pad of ['left', 'drift', 'bonus', 'right'] as const) {
      const game = open();
      const before = JSON.stringify(drawn(game).calls);
      pointer(game, 'down', ...centre(pad));
      expect(JSON.stringify(drawn(game).calls)).not.toBe(before);
    }
  });

  it('says where to find a bonus when there is none', () => {
    const game = open();
    advance(game, 3.5);
    tap(game, ...centre('bonus'));
    advance(game, STEP);
    expect(game.status.value).toBe(fr.empty);
  });

  it('cheers for a tap on the podium', () => {
    const game = open();
    while (game.status.value !== fr.podium) game.update(STEP);
    const before = JSON.stringify(drawn(game).calls);
    tap(game, 180, 200);
    expect(game.status.value).toBe(fr.hooray);
    advance(game, 0.1);
    expect(JSON.stringify(drawn(game).calls)).not.toBe(before);
    expect(drawn(game).texts()).not.toContain(fr.drift);
  });

  it('writes nothing under 12 CSS px, and keeps the labels inside their buttons', () => {
    const scale = Math.min(336 / VIEW.width, 494 / VIEW.height);
    const game = open({ niveau: 'moyen' });
    for (let i = 0; i < 100 && !game.outcome.value; i++) {
      for (const call of drawn(game).calls) if (call.method === 'text') expect(call.args[3] * scale).toBeGreaterThanOrEqual(12);
      advance(game, 1);
    }
    const r = createRecordingRenderer();
    for (const texts of [fr, en]) {
      const labels = [texts.drift, texts.noBonus, ...BONUSES.map((bonus) => texts.bonuses[bonus][0])];
      for (const label of labels) expect(r.measureText(label, 13, { weight: 'bold' })).toBeLessThan(padBox('bonus').width + 3);
    }
  });

  it('stops the decoration under reduced motion', () => {
    const game = open();
    while (game.status.value !== fr.podium) game.update(STEP);
    const still = JSON.stringify(drawn(game, true).calls);
    advance(game, 0.5);
    expect(JSON.stringify(drawn(game, true).calls)).toBe(still);
  });
});

it('shows karts in front of the lanterns on its picture', () => {
  const { seed, area, play: playCover } = module.cover!;
  const game = create({ vue: '2d' }, seed);
  playCover!({ press: (action) => press(game, action), tap: (x, y) => tap(game, x, y), wait: (seconds) => advance(game, seconds) });
  const r = createRecordingRenderer(meta.view);
  game.render(r);
  const { pilots, sun } = createPalette(testTheme, 'garden');
  /** Discs of this colour entirely inside the picture. */
  const discs = (wanted: readonly number[]) => r.calls.filter((call) => {
    if (call.method !== 'circle' || String(call.args[3]) !== String(wanted)) return false;
    const [x, y, radius] = call.args;
    return x - radius >= area!.x && y - radius >= area!.y && x + radius <= area!.x + area!.size && y + radius <= area!.y + area!.size;
  }).length;
  expect(PILOTS.filter((pilot) => discs(pilots[pilot].skin) > 0).length).toBeGreaterThanOrEqual(4);
  expect(discs(sun)).toBeGreaterThanOrEqual(3);
});

it('has the same texts in both languages, short enough for the status', () => {
  const shape = (value: unknown): unknown =>
    value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)])) : typeof value;
  expect(shape(en)).toEqual(shape(fr));
  for (const texts of [fr, en]) for (const hint of [texts.hint].flat()) expect(hint.length).toBeLessThanOrEqual(HELP_LIMIT);
  for (const texts of [fr, en]) {
    const statuses = [
      ...Object.values(texts.bonuses).map(([, found]) => found), ...Object.values(texts.used), ...Object.values(texts.tricked), texts.ready,
      texts.go, texts.lastLap, texts.empty, texts.straight, texts.dash, texts.fullDash, texts.edge, texts.timeUp, texts.podium, texts.hooray,
      texts.arrived(texts.rank(4)), texts.state(3, 3, texts.rank(4), 5),
    ];
    expect(statuses.filter((text) => text.length > 38)).toEqual([]);
  }
});

it('updates in far less than 4 ms', () => {
  const times: number[] = [];
  for (const niveau of ['facile', 'difficile']) {
    const game = create({ niveau, vue: '3d' });
    const inputs = byTouch(game);
    play(game, (step) => {
      inputs(step);
      const start = performance.now();
      game.update(STEP);
      times.push(performance.now() - start);
    });
  }
  times.sort((a, b) => a - b);
  // The very longest ones are pauses of the machine, not of the game.
  expect(times[Math.floor(times.length * 0.999)]).toBeLessThan(4);
  expect(FIELD_HEIGHT).toBeLessThan(VIEW.height);
});

it('is very lively for the time limits', () => {
  expect(energyOf(module.meta)).toBe('very-lively');
});
