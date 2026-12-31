import { afterEach, expect, it, vi } from 'vitest';
import { speak } from '../../../core/i18n';
import { createRecordingRenderer, testTheme } from '../../../core/testing';
import { createPerspectiveCamera } from '../../../gl3d/camera';
import { Scene } from '../../../gl3d/scene';
import { setup, VIEW } from '../../../gl3d/testContext';
import { createRecordingRenderer3D } from '../../../gl3d/testing';
import createCombe from '../parts/combe';
import * as course from './course';
import { createHand } from './hand';
import { createLand } from './land';
import { drawMap } from './map';
import { createPanorama } from './panorama';
import { DescentRenderer } from './render';
import { DT, start } from './rules';
import { createTracks } from './tracks';
import * as views from './view';

afterEach(() => {
  speak('fr');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const camera = createPerspectiveCamera(VIEW, { distance: 10, area: { x: 0, y: 0, width: 100, height: 200 } });

it('streams terrain in slices with a steady live GPU buffer count downhill and on three replays', () => {
  const { renderer, calls } = setup(true);
  let live = 0;
  let expected: number | undefined;
  for (let round = 0; round < 4; round++) {
    const land = createLand();
    land.prime(0);
    for (let s = 0; s <= course.LENGTH; s += .8) {
      land.prepare(s, round % 2 === 1);
      renderer.frame(() => {}, r => {
        r.begin(camera);
        land.draw(r, s);
      });
      const created = calls.filter(call => call.name === 'createBuffer').length;
      live += created - calls.filter(call => call.name === 'deleteBuffer').length;
      if (s === 0) expected ??= live;
      expect(live).toBe(expected);
      if (s > 0) expect(created).toBe(0);
      calls.length = 0;
    }
  }
  renderer.dispose();
  expect(calls.filter(call => call.name === 'deleteBuffer')).toHaveLength(expected!);
}, 30_000);

it('spreads a strip across calls and retains a coarser mesh at low quality', () => {
  const land = createLand();
  const r = new Scene({ view: VIEW, theme: testTheme, reducedMotion: false });
  land.prime(0);
  const draw = () => {
    r.begin(camera);
    land.draw(r, 0);
    return r.batches.reduce((total, batch) => total + (batch.model?.indices.length ?? 0), 0);
  };
  const initial = draw();
  for (let i = 0; i < 15; i++) land.prepare(0, true);
  expect(draw()).toBe(initial);
  land.prepare(0, false);
  expect(draw()).toBe(initial);
  for (let i = 0; i < 30; i++) land.prepare(0, false);
  expect(draw()).toBeGreaterThan(initial);
  for (let i = 0; i < 30; i++) land.prepare(0, true);
  expect(draw()).toBe(initial);
});

it('projects old grooves only once', () => {
  const ground = vi.spyOn(course, 'ground');
  const tracks = createTracks();
  const r = createRecordingRenderer3D();
  const ride = start('skis');
  for (let tick = 0; tick < 75; tick++) tracks.step({ ...ride, tick, s: tick });
  const pose = { position: [0, 0, -75] as const, craft: 'skis' as const, crouch: 0, landing: 0, air: false, edge: 0, heading: 0, pitch: 0, fall: 0 };
  ground.mockClear();
  r.begin(camera);
  tracks.draw(r, { ...ride, tick: 75, s: 75 }, 72, pose);
  expect(ground.mock.calls.length).toBeLessThan(220); // Only the current shadow is projected.
  ground.mockClear();
  tracks.draw(r, { ...ride, tick: 75, s: 75 }, 72, pose);
  expect(ground).not.toHaveBeenCalled();
});

it('crouches while steering with the thumb and never pops after a cancellation followed by hover', () => {
  const hand = createHand();
  const input = (phase: 'down' | 'move' | 'up' | 'cancel', x: number) =>
    hand.input({ type: 'pointer', phase, x, y: 0 }, 1);
  input('down', 0);
  input('move', 60);
  expect(hand.read()).toMatchObject({ steer: expect.any(Number), crouch: true, pop: false });
  input('up', 60);
  expect(hand.read().pop).toBe(true);
  input('down', 0);
  hand.read();
  input('cancel', 0);
  input('move', 1);
  expect(hand.read()).toEqual({ steer: 0, crouch: false, pop: false });
});

it('silences contact sounds in the air and in falls, and all loops on pause, finish and disposal', () => {
  const hold = vi.fn();
  const round = createCombe({ options: { vue: '2d' }, random: () => 0, hold });
  round.input({ type: 'action', phase: 'down', action: 'down' });
  for (let i = 0; i < 24; i++) round.update(DT);
  expect(hold).toHaveBeenCalledWith('rolling', expect.any(Number), expect.any(Number));
  round.input({ type: 'action', phase: 'up', action: 'down' });
  hold.mockClear();
  round.update(DT);
  expect(hold.mock.calls.slice(-2).map(([id, gain]) => [id, gain])).toEqual([['rolling', 0], ['tyres', 0]]);
  const silent = () => expect(hold.mock.calls.slice(-3)).toEqual([['wind', 0], ['rolling', 0], ['tyres', 0]]);
  round.pause?.();
  silent();
  expect(round.saves).toBeUndefined();
  speak('en');
  for (let i = 0; i < 10_000 && !round.outcome.value; i++) {
    round.update(DT);
    if (round.status.value === 'Debout dans un instant') expect(hold.mock.calls.at(-1)?.slice(0, 2)).toEqual(['tyres', 0]);
  }
  expect(round.outcome.value?.message).toMatch(/\d+\.\d\s+s/);
  silent();
  hold.mockClear();
  round.dispose();
  silent();
});

it('ignores obsolete saved Combe positions and starts with the chosen equipment', () => {
  const old = 'combe/1/' + JSON.stringify({ ...start('board'), s: 1200, tick: 3600 });
  const fresh = createCombe({ options: { vue: '2d', materiel: 'skis' }, random: () => 0 });
  const loaded = createCombe({ options: { vue: '2d', materiel: 'skis' }, prepared: old, random: () => 0 });
  const a = createRecordingRenderer();
  const b = createRecordingRenderer();
  fresh.render(a);
  loaded.render(b);
  expect(b.calls).toEqual(a.calls);
  expect(b.texts()).toEqual(['40', 'km/h']);
  const [speed, unit] = b.calls.filter(call => call.method === 'text');
  expect(speed.args[1]).toBeLessThan(unit.args[1]);
  expect(speed.args[5]).toMatchObject({ align: 'right' });
  expect(unit.args[5]).toMatchObject({ align: 'left' });
});

it('keeps camera and pose time fixed on repeated paints of one physics step', () => {
  const draw = vi.fn();
  vi.spyOn(views, 'createView').mockReturnValue({ draw, startAssets() {}, reset() {}, step() {}, dispose() {} });
  const round = createCombe({ options: {}, random: () => 0 });
  const r = createRecordingRenderer3D();
  round.render3d!(r);
  round.update(DT);
  round.render3d!(r);
  round.render3d!(r);
  round.pause?.();
  round.render3d!(r);
  expect(draw.mock.calls.map(([, , dt]) => dt)).toEqual([0, DT, 0, 0]);
});

it('shows snow across the slope as well as the corridor, jump and arrival in 2D', () => {
  const r = createRecordingRenderer();
  const ride = { ...start('skis'), s: 545, x: course.centre(545) + 19 };
  drawMap(r, ride, 800, 600);
  expect(r.calls.filter(call => call.method === 'line').length).toBeGreaterThan(50);
  expect(r.calls.filter(call => call.method === 'poly').length).toBeGreaterThan(10);
  const finish = createRecordingRenderer();
  drawMap(finish, { ...ride, s: course.LENGTH - 10 }, 800, 600);
  expect(finish.calls.some(call => call.method === 'poly' && JSON.stringify(call.args).includes('[0.97,0.98,1,1]'))).toBe(true);
});

it('links the alpine shader with wrapped grain gradients and one terrain material page', () => {
  const { sources, renderer } = setup(true, undefined, undefined, VIEW, DescentRenderer);
  const shader = [...sources.values()].join('\n');
  expect(shader).toContain('highp vec2 p = vWorld.xz');
  expect(shader).toContain('textureGrad(grain, fract(uv), dFdx(uv), dFdy(uv))');
  expect(shader).toContain('pow(max(photo.rgb, vec3(1e-6))');
  expect(shader).toContain('mix(fogged, stone, vStone)');
  renderer.dispose();
});

it('retries a failed panorama layer and aborts and closes both decoded images on disposal', async () => {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const signals: AbortSignal[] = [];
  const fetch = vi.fn(async (_url: string, { signal }: { signal: AbortSignal }) => {
    signals.push(signal);
    return new Response('photo', { status: signals.length === 1 ? 503 : 200 });
  });
  vi.stubGlobal('fetch', fetch);
  const close = vi.fn();
  const bitmap = vi.fn(async () => ({ close }));
  vi.stubGlobal('createImageBitmap', bitmap);
  const panorama = createPanorama();
  panorama.start();
  await vi.waitFor(() => expect(bitmap).toHaveBeenCalledTimes(1));
  panorama.start();
  expect(fetch).toHaveBeenCalledTimes(2);
  now = 2501;
  panorama.start();
  await vi.waitFor(() => expect(bitmap).toHaveBeenCalledTimes(2));
  panorama.dispose();
  expect(close).toHaveBeenCalledTimes(2);
  expect(signals.every(signal => signal.aborted)).toBe(true);
});
