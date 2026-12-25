import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createRecordingRenderer, STEP, testTheme } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D, meshOf } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { CALM, createEye, followKart, LIVELY } from './eye';
import { FIELD_HEIGHT, VIEW } from './layout';
import { type Controls, createRace, EFFECT, type Level, stepRace } from './rules';
import { fr } from './texts';
import { ahead, POSTS, wrap } from './track';
import { TRACK_IDS, type TrackId } from './tracks';
import { createShowcase } from './showcase';
import { driverMesh, SHAPES } from './vehicles';
import { createView3D } from './view3d';

function stage(track: TrackId, level: Level = 'moyen', seed = 1) {
  const race = createRace(createRandom(seed), track, level, 'loir');
  const view = createView3D(race, fr);
  const [lively, calm] = [createEye(race.karts[0]), createEye(race.karts[0])];
  return {
    race, view, lively, calm,
    step(controls: Partial<Controls> = {}) {
      stepRace(race, { steer: 0, drift: false, brake: false, bonus: false, ...controls }, STEP);
      followKart(lively, race, LIVELY, STEP);
      followKart(calm, race, CALM, STEP);
    },
    scene(reducedMotion = false, cheer = 0) {
      return createRecordingRenderer3D({ ...VIEW, reducedMotion }).record({ render3d: (r3) => view.draw(r3, lively, calm, cheer) });
    },
  };
}

describe.each(TRACK_IDS)('3D view on %s', (track) => {
  it('stays within the budget for whole rounds, with both cameras', () => {
    let most = 0;
    for (const seed of [1, 2, 3]) {
      const game = stage(track, 'moyen', seed);
      for (let i = 0; game.race.phase !== 'over'; i++) {
        game.step({ bonus: true });
        if (i % 25 !== 0) continue;
        for (const reducedMotion of [false, true]) {
          const { drawCalls, triangles } = game.scene(reducedMotion).stats();
          expect(drawCalls).toBeLessThan(200);
          most = Math.max(most, triangles);
        }
      }
    }
    expect(most).toBeLessThan(60_000);
    expect(most).toBeGreaterThan(8_000);
  });

  it('keeps the kart at the same place and the road in sight, and turns slowly', () => {
    for (const steer of [0, 1, -1]) {
      const game = stage(track, 'difficile');
      const point: MutableVec3 = [0, 0, 0];
      for (let i = 0; i < 60 / STEP; i++) {
        game.step({ steer, drift: i % 200 > 120 });
        expect(Math.abs(game.lively.turn)).toBeLessThanOrEqual(LIVELY.fastest);
        expect(Math.abs(game.calm.turn)).toBeLessThanOrEqual(CALM.fastest);
        if (i % 60 !== 0) continue;
        for (const reducedMotion of [false, true]) {
          const { camera } = game.scene(reducedMotion);
          const kart = game.race.karts[0];
          expect(project(camera!, kart.x, 0.6, kart.z, point)).toBe(true);
          expect(Math.abs(point[0] - VIEW.width / 2)).toBeLessThan(1);
          expect(point[1]).toBeGreaterThan(FIELD_HEIGHT * 0.5);
          expect(point[1]).toBeLessThan(FIELD_HEIGHT * 0.85);
          // The horizon stays flat: the right axis of the eye has no height.
          expect(camera!.views[0].view[4]).toBeCloseTo(0, 6);
        }
        const { heading } = game.race.track;
        const road = heading[ahead(game.race.track, game.race.karts[0].at, 6)];
        expect(Math.abs(wrap(road - game.lively.yaw))).toBeLessThan(0.75);
        expect(Math.abs(wrap(road - game.calm.yaw))).toBeLessThan(0.6);
      }
    }
  });

  it('never puts the camera inside the scenery or the arch, even with a side held in the hairpins', () => {
    const eye: MutableVec3 = [0, 0, 0];
    let banners = 0;
    for (const steer of [1, -1]) {
      const game = stage(track, 'difficile');
      for (let i = 0; i < 70 / STEP; i++) {
        game.step({ steer });
        if (i % 9 !== 0) continue;
        const scene = game.scene();
        const { view } = scene.camera!.views[0];
        for (let axis = 0; axis < 3; axis++) eye[axis] = -(view[axis * 4] * view[12] + view[axis * 4 + 1] * view[13] + view[axis * 4 + 2] * view[14]);
        // Lanterns and rivals pass under the camera.
        const near = scene.shapes().filter(({ position: [x, y, z] }) => y > 1.8 && y < eye[1] + 0.5 && Math.hypot(x - eye[0], z - eye[2]) < 1
          && game.race.karts.every((kart) => Math.hypot(x - kart.x, z - kart.z) > 2.5));
        expect(near.length).toBe(0);
        const banner = scene.shapes('box').find(({ size }) => size[0] === Math.fround((game.race.track.half + POSTS + 1) * 2));
        if (!banner) continue;
        banners++;
        expect(banner.position[1] - banner.size[1] / 2).toBeGreaterThan(eye[1] + 0.5);
      }
    }
    expect(banners).toBeGreaterThan(0);
  });

  it('closes the road all around the lap', () => {
    const game = stage(track);
    const { track: road, karts } = game.race;
    for (let at = 0; at < road.count; at += 10) {
      Object.assign(game.lively, { x: road.x[at], z: road.z[at], yaw: road.heading[at] });
      Object.assign(karts[0], { x: road.x[at], z: road.z[at], at });
      const point: MutableVec3 = [0, 0, 0];
      const { camera } = game.scene();
      const planks = game.scene().shapes('box').filter(({ size }) => size[0] === Math.fround(road.half * 2));
      for (let metres = 0; metres < 40; metres += 1) {
        const i = ahead(road, at, metres);
        if (!project(camera!, road.x[i], 0, road.z[i], point)) continue;
        const gap = Math.min(...planks.map(({ position }) => Math.hypot(position[0] - road.x[i], position[2] - road.z[i])));
        expect(gap).toBeLessThan(road.spacing * 1.05);
      }
    }
  });
});

describe('3D scene', () => {
  it('draws each effect, and holds still under reduced motion', () => {
    const effects = { wind: EFFECT.wind, kite: EFFECT.kite, hop: EFFECT.hop / 2, square: 1, dance: 1, dash: 0.5 };
    const count = (game: ReturnType<typeof stage>, still = false) => game.scene(still).stats().instances;
    const height = (game: ReturnType<typeof stage>) => Math.max(...game.scene().shapes('sphere').map(({ position }) => position[1]));
    for (const [effect, value] of Object.entries(effects)) {
      const game = stage('potager');
      const plain = [count(game), height(game)];
      const before = JSON.stringify(game.scene().shapes());
      Object.assign(game.race.karts[0], { [effect]: value });
      expect(JSON.stringify(game.scene().shapes())).not.toBe(before);
      if (effect !== 'square' && effect !== 'hop') expect(count(game)).toBeGreaterThan(plain[0]);
      const still = JSON.stringify(game.scene(true).shapes());
      game.race.clock += 0.13;
      expect(JSON.stringify(game.scene(true).shapes())).toBe(still);
    }
  });

  it('counts the charge of a drift in petals', () => {
    const game = stage('potager');
    const petals = [0.1, 0.6, 1].map((charge) => {
      game.race.karts[0].drift = { hand: 1, charge };
      return game.scene().stats().instances;
    });
    expect(petals[1] - petals[0]).toBe(3);
    expect(petals[2] - petals[1]).toBe(3);
  });

  it('shows the three steps of the podium with their numbers', () => {
    const game = stage('plage', 'facile');
    while (game.race.phase !== 'over') game.step();
    const { camera } = game.scene();
    const point: MutableVec3 = [0, 0, 0];
    for (const kart of game.scene().shapes('sphere')) expect(project(camera!, ...kart.position, point)).toBe(true);
    const r = createRecordingRenderer(VIEW);
    game.view.drawOver(r);
    expect(r.texts()).toEqual([fr.podium, '1', '2', '3']);
    expect(r.calls.some(({ method }) => method === 'clear')).toBe(false);
    expect(JSON.stringify(game.scene(false, 0.5).shapes())).not.toBe(JSON.stringify(game.scene().shapes()));
    expect(JSON.stringify(game.scene(true, 0.5).shapes())).toBe(JSON.stringify(game.scene(true).shapes()));
  });
});

it('draws red radishes and scarves with a blue sprint', () => {
  for (const track of ['potager', 'montagne'] as const) {
    const { race, lively, calm } = stage(track);
    const view = createView3D(race, fr, 'bleu');
    const scene = createRecordingRenderer3D(VIEW).record({ render3d: r => view.draw(r, lively, calm, 0) });
    const parts = track === 'potager'
      ? scene.shapes('sphere').filter(s => s.size[0] === Math.fround(1.9))
      : scene.shapes('roundedBox').filter(s => s.size[0] === Math.fround(.95) && s.size[1] === Math.fround(.18));
    expect(parts.length).toBeGreaterThan(0);
    for (const part of parts) expect([...part.color]).toEqual(testTheme.vivid[2].map(Math.fround));
  }
});

it('draws the driver in every kart of the race and podium, and leaves the garage turntable empty', () => {
  const { torso, head } = driverMesh();
  const driverMeshes = new Set([...torso, ...head].map(([, mesh]) => mesh));
  const visorMesh = head.find(([role]) => role === 'dark')![1];
  expect(driverMeshes.size).toBeGreaterThan(0);

  const game = stage('potager');
  const shapes = game.scene().shapes();
  const raceDrivers = shapes.filter((s) => driverMeshes.has(meshOf(s)!));
  // A kart behind the eye is not drawn at all; every other one has its driver.
  const near = (kart: { x: number; z: number }) => ({ position: [x, , z] }: { position: readonly number[] }) => Math.hypot(x - kart.x, z - kart.z) < 0.6;
  const drawn = game.race.karts.filter((kart) => shapes.some((s) => !driverMeshes.has(meshOf(s)!) && near(kart)(s)));
  expect(drawn).toContain(game.race.karts[0]);
  expect(drawn.length).toBeGreaterThanOrEqual(4);
  expect(raceDrivers.length).toBe(drawn.length * driverMeshes.size);
  for (const kart of drawn) {
    const seated = raceDrivers.filter(near(kart));
    expect(seated.length).toBe(driverMeshes.size);
  }

  const kart = game.race.karts[0];
  const visorSide = () => {
    const yaw = kart.heading - (kart.drift ? kart.drift.hand * 0.3 : 0);
    const visor = game.scene().shapes().find((s) => meshOf(s) === visorMesh && near(kart)(s))!;
    return (visor.position[0] - kart.x) * Math.cos(yaw) - (visor.position[2] - kart.z) * Math.sin(yaw);
  };
  kart.steer = 0;
  expect(visorSide()).toBeCloseTo(0, 4);
  kart.steer = -1;
  expect(visorSide()).toBeLessThan(-0.01);
  kart.steer = 1;
  expect(visorSide()).toBeGreaterThan(0.01);
  kart.drift = { hand: -1, charge: 0.5 };
  expect(visorSide()).toBeLessThan(-0.01);
  kart.steer = -1;
  kart.drift = { hand: 1, charge: 0.5 };
  expect(visorSide()).toBeGreaterThan(0.01);
  kart.drift = null;

  while (game.race.phase !== 'over') game.step();
  const podiumDrivers = game.scene().shapes().filter((s) => driverMeshes.has(meshOf(s)!));
  expect(podiumDrivers.length).toBe(game.race.karts.length * driverMeshes.size);

  const garage = createShowcase();
  for (const pilote of SHAPES) {
    const turntable = createRecordingRenderer3D(VIEW).record({
      render3d: (r) => garage.draw3d(r, { pilote, couleur: 'rouge' }, 0.4),
    });
    expect(turntable.shapes().length).toBeGreaterThan(0);
    expect(turntable.shapes().some((s) => driverMeshes.has(meshOf(s)!))).toBe(false);
  }
});
