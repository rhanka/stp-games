import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, expect, it, vi } from 'vitest';
import { speak } from '../../../core/i18n';
import { createRecordingRenderer, testTheme } from '../../../core/testing';
import { createPerspectiveCamera } from '../../../gl3d/camera';
import { Scene } from '../../../gl3d/scene';
import { setup, VIEW } from '../../../gl3d/testContext';
import { createRecordingRenderer3D, sceneStats } from '../../../gl3d/testing';
import createCombe from '../parts/combe';
import * as course from './course';
import { createEffects } from './effects';
import { createHand } from './hand';
import { createLand } from './land';
import { drawMap } from './map';
import { createPanorama } from './panorama';
import { DescentRenderer } from './render';
import { DT, start, type Craft } from './rules';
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

it('trims field() by bottom 64 HUD units in upright and flat viewports and locks reduced-motion camera and particles', () => {
  for (const [width, height] of [[390, 844], [844, 390]] as const) {
    const round = createCombe({ options: { vue: '3d', materiel: 'skis' }, random: () => 0 });
    round.fit!({ width, height, wide: width > height, upright: height > width, over: { left: 0, right: 0 } });
    expect(round.field!()).toEqual([0, 0, width, 0, width, height - 64, 0, height - 64]);

    const r2 = createRecordingRenderer({ width, height });
    round.render(r2);
    for (const call of r2.calls.filter((c) => c.method === 'text')) {
      expect(call.args[2] as number).toBeGreaterThan(height * 0.85);
    }

    const r3 = createRecordingRenderer3D({ width, height, reducedMotion: true });
    round.input({ type: 'action', action: 'right', phase: 'down' });
    for (let i = 0; i < 60; i++) round.update(DT);
    const first = [...r3.record(round).camera!.views[0].projection];
    expect(r3.shapes('halo')).toHaveLength(0);
    for (let i = 0; i < 60; i++) round.update(DT);
    const second = [...r3.record(round).camera!.views[0].projection];
    expect(r3.shapes('halo')).toHaveLength(0);
    // Reduced motion locks FOV at 69 deg (constant projection matrix) and 0 deg roll (right vector y = view[4] = 0).
    expect(second).toEqual(first);
    expect(Math.abs(r3.camera!.views[0].view[4])).toBeLessThan(1e-6);
    round.dispose();
  }
});

it('scales spray by surface, triggers wind streaks above 80 km/h, and pauses spray and tracks on rails', () => {
  const countSpray = (s: number, railId: string | null = null) => {
    const effects = createEffects();
    const x = course.centre(s);
    const ride = { ...start('skis'), s, x, y: course.ground(x, s), speed: 25, edge: 0.7, railId };
    for (let i = 0; i < 20; i++) effects.step({ ...ride, tick: i, s: s + i * 0.4 }, false);
    const r = createRecordingRenderer3D();
    const halo = vi.spyOn(r, 'halo');
    r.begin(camera);
    effects.draw(r, { ...ride, s: s + 8 }, s + 4, ride.y + 1.1, x);
    return halo.mock.calls.filter((args) => args[5] !== 'spray').length;
  };
  expect(countSpray(500)).toBeGreaterThan(countSpray(1050) * 5); // powder vs ice at 90 km/h
  expect(countSpray(500, 'rail-1')).toBe(0);

  const countWind = (speedKmh: number) => {
    const effects = createEffects();
    const ride = { ...start('skis'), s: 100, x: course.centre(100), speed: speedKmh / 3.6 };
    const r = createRecordingRenderer3D();
    const halo = vi.spyOn(r, 'halo');
    r.begin(camera);
    effects.draw(r, ride, 96, ride.y + 1.1, ride.x);
    return halo.mock.calls.filter((args) => args[5] === 'spray').length;
  };
  expect(countWind(75)).toBe(0);
  expect(countWind(90)).toBeGreaterThan(0);

  // Tracks pause while on a rail
  const tracks = createTracks();
  const base = start('skis');
  for (let i = 0; i < 10; i++) tracks.step({ ...base, tick: i, s: i * 0.5, railId: 'rail-1' });
  const r = new Scene({ view: VIEW, theme: testTheme, reducedMotion: false });
  r.begin(camera);
  const pose = { position: [0, 0, -5] as const, craft: 'skis' as const, crouch: 0, landing: 0, air: false, edge: 0, heading: 0, pitch: 0, fall: 0 };
  tracks.draw(r, { ...base, tick: 10, s: 5, railId: 'rail-1' }, 2, pose);
  const shadowOnlyTris = sceneStats(r).triangles;
  for (let i = 11; i < 30; i++) tracks.step({ ...base, tick: i, s: i * 0.5, railId: null });
  r.reset();
  r.begin(camera);
  tracks.draw(r, { ...base, tick: 30, s: 15, railId: null }, 12, { ...pose, position: [0, 0, -15] });
  expect(sceneStats(r).triangles).toBeGreaterThan(shadowOnlyTris);
});

it.each<Craft>(['skis', 'board'])('keeps the Bowl within binding draw-call and triangle budgets at medium and low quality on %s', (craft) => {
  const carTris = (detail: 'near' | 'far') => {
    const file = resolve(import.meta.dirname, `assets/sacha-${craft === 'skis' ? 'ski' : 'board'}-${detail}.car`);
    const buf = gunzipSync(readFileSync(file));
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    return dv.getUint32(12, true) / 3;
  };
  const nearRiderTris = carTris('near');
  const farRiderTris = carTris('far');
  expect(nearRiderTris).toBeLessThanOrEqual(16_000);
  expect(farRiderTris).toBeLessThanOrEqual(7_000);

  for (const [level, riderTris, maxTris] of [
    ['medium', nearRiderTris, 65_000],
    ['low', farRiderTris, 22_000],
  ] as const) {
    const round = createCombe({ options: { vue: '3d', materiel: craft }, random: () => 0 });
    round.fit!({ width: 390, height: 844, wide: false, upright: true, over: { left: 0, right: 0 } });
    const scene = new Scene({ view: { width: 390, height: 844 }, theme: testTheme, reducedMotion: false, level });
    // Let initial strips refine to full detail for the active quality level before sampling across the descent.
    for (let i = 0; i < 40; i++) {
      scene.reset();
      round.render3d!(scene);
    }
    let peakCalls = 0;
    let peakTris = 0;
    for (let sample = 0; sample < 60 && !round.outcome.value; sample++) {
      for (let t = 0; t < 90; t++) {
        round.update(DT);
        if (t % 10 === 0) {
          scene.reset();
          round.render3d!(scene);
        }
      }
      scene.reset();
      round.render3d!(scene);
      const { drawCalls, triangles } = sceneStats(scene);
      // Subtract the procedural fallback rider and add the real streamed .car mesh triangles.
      const nonStillTris = triangles - scene.batches.reduce((sum, b) => sum + (b.model && b.count ? (b.count * b.model.indices.length) / 3 : 0), 0);
      const totalWithRider = triangles - nonStillTris + riderTris;
      peakCalls = Math.max(peakCalls, drawCalls);
      peakTris = Math.max(peakTris, totalWithRider);
      expect(drawCalls, `${craft} ${level} sample ${sample}`).toBeLessThanOrEqual(24);
      expect(totalWithRider, `${craft} ${level} sample ${sample}`).toBeLessThanOrEqual(maxTris);
    }
    expect(peakCalls).toBeGreaterThan(0);
    expect(peakTris).toBeGreaterThan(riderTris);
    round.dispose();
  }
});

it('keeps rail, mogul, park and bosses modules out of the Combe import graph', () => {
  const root = resolve(import.meta.dirname, '..');
  const seen = new Set<string>();
  const queue = [resolve(root, 'parts/combe.ts')];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const code = readFileSync(file, 'utf8');
    for (const [, spec] of code.matchAll(/^\s*import\s+(?!type\b).*?from\s+['"]([^'"]+)['"]/gm)) {
      if (!spec.startsWith('.')) continue;
      const base = resolve(dirname(file), spec);
      const next = [`${base}.ts`, base].find((p) => existsSync(p) && p.startsWith(root));
      if (next && !seen.has(next)) queue.push(next);
    }
  }
  const rels = [...seen].map((p) => relative(root, p).replaceAll('\\', '/')).sort();
  for (const excluded of [
    'descent/parkRules.ts', 'descent/parkCourse.ts', 'descent/parkDecor.ts', 'descent/parkPart.ts',
    'descent/mogulsRules.ts', 'descent/mogulsCourse.ts', 'descent/bossesPart.ts',
    'stories/park.ts', 'stories/bosses.ts',
  ]) {
    expect(rels, excluded).not.toContain(excluded);
  }
  // No rail/mogul stepping, per-kind scoring, or night-park drawing remains in Combe's shared modules.
  for (const file of ['descent/rules.ts', 'descent/tricks.ts', 'descent/score.ts', 'descent/hud.ts', 'descent/map.ts', 'descent/view.ts', 'descent/snowShader.ts']) {
    const code = readFileSync(resolve(root, file), 'utf8');
    for (const token of ['railBase', 'railHeightAt', 'nightColors', 'mogulBonus', 'mogulDrag', "kind === 'park'", "kind === 'bosses'", 'nightAmb']) {
      expect(code, `${file} should not contain ${token}`).not.toContain(token);
    }
  }
});
