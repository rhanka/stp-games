import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { transformPoint } from '../../gl3d/matrix';
import { FETE, shade } from '../../gl3d/moods';
import { RecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import game, { DESCENTS } from './index';
import { PAINT } from './kit';
import { createRace, type Race, step } from './rules';
import { STREET } from './street';
import { en, fr } from './texts';

const { meta } = game;
const open = (options = {}, seed = 1) => game.create(createTestContext({ meta, seed, options }));
const point = (phase: 'down' | 'move' | 'up', x: number, y = 380) => ({ type: 'pointer', phase, x, y, finger: 0 }) as const;

/** Pixels of an average hand all the way down, one for each step: played before, on the same rules. */
let gestures: number[];
let expected: number;
beforeAll(() => {
  const race: Race = createRace({ level: 'normal', mode: 'descent', seed: 1, cars: [{ car: 'baignoire', driver: 'flaque', hand: 'average' }] });
  gestures = [];
  while (race.cars[0].finish === null) {
    step(race, [null]);
    gestures.push(race.thumbs[0].px);
  }
  expected = race.cars[0].finish;
});

/** Down the street with real pointer events. `after` is called after each step. */
function descend(round: GameInstance, after: () => void = () => {}): void {
  round.input(point('down', 168));
  for (const px of gestures) {
    round.input(point('move', 168 + px));
    round.update(1 / 60);
    after();
  }
}

describe('five descents', () => {
  it('starts at the first touch, goes on with one touch, and tells the five times from the first to the last', () => {
    const round = open();
    advance(round, 2);
    expect(round.status.value).toBe(fr.ready(1, DESCENTS));
    const r = createRecordingRenderer(meta.view);
    const written = () => {
      r.reset();
      round.render(r);
      return r.calls.flatMap((call) => (call.method === 'text' ? [call.args[0]] : []));
    };
    expect(written()).toEqual(['1 / 5', '0,0\u00a0s', fr.touch]);
    for (let i = 1; i <= DESCENTS; i++) {
      expect(round.outcome.value).toBeNull();
      descend(round);
      expect(round.status.value).toMatch(/^Arrivée en \d\d,\d\ss\.$/);
      round.input(point('up', 168));
      // The end of a gesture does not start the next one.
      round.input(point('down', 168));
      round.input(point('up', 168));
      expect(round.status.value).toMatch(/^Arrivée/);
      advance(round, 1);
      expect(written()).toHaveLength(1 + 2 * i + (i < DESCENTS ? 1 : 0));
      if (i === DESCENTS) advance(round, 3);
    }
    const { result, message } = round.outcome.value!;
    expect(result).toBe('finished');
    const times = message.match(/\d+,\d(?=\ss)/g)!.map((time) => Number(time.replace(',', '.')));
    expect(times).toHaveLength(DESCENTS);
    // The hand of the model, through the real pointer: rounding a pull to one percent costs less than a second.
    for (const time of times) expect(Math.abs(time - expected)).toBeLessThan(1);
    expect(written().filter((text) => /\ss$/.test(text))).toHaveLength(DESCENTS);
  });

  it('shows the car afloat under the table after the finish', () => {
    const round = open();
    descend(round);
    advance(round, 2);
    const r3 = new RecordingRenderer3D(meta.view).record(round);
    const [{ projection, view }] = r3.camera!.views;
    const tub = r3.shapes('roundedBox')[0].position;
    const seen: MutableVec3 = [0, 0, 0];
    transformPoint(seen, view, ...tub);
    expect(transformPoint(seen, projection, ...seen)).toBeGreaterThan(0);
    expect(Math.abs(seen[0])).toBeLessThan(0.9);
    const down = 0.5 - seen[1] / 2;
    expect(down).toBeGreaterThan(0.62);
    expect(down).toBeLessThan(0.95);
  });

  it('is played to the end with the keys', () => {
    const round = open({ niveau: 'tranquille' });
    const press = (action: 'left' | 'right' | 'primary', phase: 'down' | 'up') => round.input({ type: 'action', action, phase });
    press('primary', 'down');
    press('primary', 'up');
    let seconds = 0;
    while (!/^Arrivée/.test(round.status.value) && seconds < 120) {
      press(Math.floor(seconds) % 2 ? 'left' : 'right', 'down');
      advance(round, 0.1);
      press(Math.floor(seconds) % 2 ? 'left' : 'right', 'up');
      advance(round, 0.4);
      seconds += 0.5;
    }
    expect(seconds).toBeLessThan(110);
  });

  it('knocks in the hand at the notch and at the golden moment, and works without', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    descend(open());
    vi.unstubAllGlobals();
    expect(new Set(vibrate.mock.calls.map(([time]) => time))).toEqual(new Set([8, 22]));
    descend(open());
  });
});

describe('the picture', () => {
  it('stays under 8,000 triangles and 10 draw calls, all the way down', () => {
    const round = open();
    const r3 = new RecordingRenderer3D(meta.view);
    let [triangles, drawCalls, i] = [0, 0, 0];
    const look = () => {
      const stats = r3.record(round).stats();
      triangles = Math.max(triangles, stats.triangles);
      drawCalls = Math.max(drawCalls, stats.drawCalls);
    };
    look();
    descend(round, () => void (i++ % 10 === 0 && look()));
    for (let more = 0; more < 20; more++) {
      advance(round, 0.1);
      look();
    }
    console.info(`degringolade: ${triangles} triangles and ${drawCalls} draw calls at most`);
    expect(triangles).toBeLessThanOrEqual(8000);
    expect(drawCalls).toBeLessThanOrEqual(10);
  });

  it('turns the wheels and the ring to gold together', () => {
    const round = open();
    const r = createRecordingRenderer(meta.view);
    const r3 = new RecordingRenderer3D(meta.view);
    let golden = 0;
    descend(round, () => {
      r.reset();
      round.render(r);
      const knob = r.calls.findLast((call) => call.method === 'circle' && call.args[2] === 23 && !call.args[4]?.stroke);
      const ring = knob?.method === 'circle' && knob.args[3] === PAINT.gold;
      if (!ring && golden > 0) return;
      const wheels = r3.record(round).shapes('mesh').filter(({ size }) => size[0] < 1);
      expect(wheels).toHaveLength(4);
      if (ring) golden++;
      expect(wheels.every(({ color }) => Math.abs(color[0] - (ring ? PAINT.gold : PAINT.ink)[0]) < 0.01 || !ring)).toBe(true);
    });
    expect(golden).toBeGreaterThan(5);
  });

  it('does not move the body of the car, nor throws sparks, for reduced motion', () => {
    const round = open();
    descend(round);
    const count = (reducedMotion: boolean) => new RecordingRenderer3D({ ...meta.view, reducedMotion }).record(round).stats().instances;
    expect(count(true)).toBeLessThanOrEqual(count(false));
  });

  it('tells the road, its seams, its sides and the car apart, in the light and in the shade', () => {
    for (const lit of [1, 0]) {
      const seen = (color: (typeof PAINT)['road']) => shade(FETE, [0, 1, 0], color, { lit, air: lit ? 1 : 0.8, material: 'matte' });
      expect(contrast(seen(PAINT.road), seen(PAINT.seam))).toBeGreaterThan(1.15);
      expect(contrast(seen(PAINT.road), seen(PAINT.red))).toBeGreaterThan(1.6);
      expect(contrast(seen(PAINT.cream), seen(PAINT.red))).toBeGreaterThan(2);
      expect(contrast(seen(PAINT.road), seen(PAINT.ink))).toBeGreaterThan(4.5);
    }
  });

  it('writes in the colours of the theme, on a ground of the theme, in letters of 14 or more', () => {
    for (const theme of [testTheme, darkTestTheme]) {
      const round = open();
      descend(round);
      advance(round, 1);
      for (const state of [open(), round]) {
        const r = Object.assign(createRecordingRenderer(meta.view), { theme });
        state.render(r);
        const texts = r.calls.flatMap((call) => (call.method === 'text' ? [call.args] : []));
        expect(texts.length).toBeGreaterThan(2);
        for (const [text, , , size, ink] of texts) {
          expect(size).toBeGreaterThanOrEqual(14);
          const ground = ink === theme.accentText ? theme.accent : theme.raised;
          expect(contrast(ink, ground), text).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});

it('has the same texts in both languages, short enough', () => {
  const shape = (value: unknown): unknown =>
    Array.isArray(value) ? value.length : typeof value === 'object' && value ? Object.entries(value).map(([key, inner]) => [key, shape(inner)]) : typeof value;
  expect(shape(en)).toEqual(shape(fr));
  for (const { hints } of [fr, en]) for (const hint of Object.values(hints)) expect(hint.length).toBeLessThanOrEqual(60);
  expect(STREET.length).toBeCloseTo(1461, 0);
});
