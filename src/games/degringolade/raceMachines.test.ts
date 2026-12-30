/** The machines in the race: the race's own drawing path keeps each machine within the collision width, in every motion.
 * The geometry is measured from the race draw calls. */
import { describe, expect, it } from 'vitest';
import { testTheme } from '../../core/testing';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { VERTEX_FLOATS } from '../../gl3d/geometry';
import { INSTANCE_FLOATS, MODEL_FLOATS, Scene, trianglesOf } from '../../gl3d/scene';
import { addCircuit } from './circuits';
import { ACTIONS, ARCHITECTURES, MACHINE_IDS } from './kartMachines';
import paris from './parts/paris';
import { createRace } from './rules';
import { createShow, drawKart, type Show } from './show';
import { CHARGE, LEVELS, PILOTS, type Kart, type KartId, type PilotId } from './state';

addCircuit(paris.circuit);

type Pose = Show['poses'][number];

/** The motions a race puts a machine through, as the kart and its pose state them.
 * Flames and halos are light, not bodywork — the old karts' halo was as wide — so no motion here lights them:
 * the width guard measures the machine itself, as the workshop's width measurements do. */
const MOTIONS: readonly [typeof ACTIONS[number], (kart: Kart, pose: Pose) => void][] = [
  ['rest', () => {}],
  ['speed', (kart, pose) => { kart.vs = 30; pose.action = 'speed'; pose.age = 0.5; }],
  ['slide 1', (kart, pose) => { kart.slide = 1; kart.charge = CHARGE[0]; pose.action = 'slide 1'; }],
  ['slide 2', (kart, pose) => { kart.slide = -1; kart.charge = CHARGE[1]; pose.action = 'slide 2'; }],
  ['slide 3', (kart, pose) => { kart.vs = 30; kart.slide = 1; kart.charge = 2.5; pose.action = 'slide 3'; pose.age = 0.3; pose.steer = -0.4; }],
  ['boost', (kart, pose) => { kart.vs = 40; kart.boost = 1; kart.power = 1.3; kart.boosted = 'two'; pose.action = 'boost'; pose.age = 0.19; }],
  ['jump', (kart, pose) => { kart.vs = 30; kart.air = true; kart.vy = 4; kart.y = 0.6; pose.action = 'jump'; pose.age = 0.2; }],
  ['landing', (kart, pose) => { kart.vs = 30; pose.action = 'landing'; pose.age = 0.13; pose.landed = 0.4; }],
  ['hit', (kart, pose) => { kart.vs = 20; kart.stun = 0.5; pose.action = 'hit'; pose.age = 0.23; }],
  ['podium', (_kart, pose) => { pose.action = 'podium'; pose.age = 0.5; }],
];

/** The width of what the race's drawing path puts on the scene, in the machine's own metres, without the race's scale:
 * the total width, as the workshop measures it, against the 2.14 m of the collision. */
function widest(id: KartId, pilot: PilotId, set: (kart: Kart, pose: Pose) => void): { wide: number; triangles: number } {
  const scene = new Scene({ view: { width: 64, height: 64 }, theme: testTheme, reducedMotion: false, level: 'high' });
  scene.begin(createPerspectiveCamera({ width: 64, height: 64 }, { distance: 10 }), {});
  const race = createRace({ circuit: 'paris', level: 'normal', seed: 1, laps: 1, karts: [{ kart: id, pilot }] });
  const show = createShow(race, paris);
  const kart = race.karts[0];
  const pose = show.poses[0];
  set(kart, pose);
  drawKart(scene, kart, pose, 1.7, false, LEVELS.normal.top);
  let [low, high] = [Infinity, -Infinity];
  for (const batch of scene.batches) {
    if (!batch.count) continue;
    const { vertices, indices, first, count } = trianglesOf(batch);
    const stride = batch.model ? MODEL_FLOATS : VERTEX_FLOATS;
    const { data } = batch;
    for (let i = 0; i < batch.count * INSTANCE_FLOATS; i += INSTANCE_FLOATS) {
      const [r0x, r0y, r0z, tx] = data.subarray(i, i + 4);
      const [sx, sy, sz] = data.subarray(i + 12, i + 15);
      for (let j = first; j < first + count; j++) {
        const v = indices[j] * stride;
        const [lx, ly, lz] = [vertices[v] * sx, vertices[v + 1] * sy, vertices[v + 2] * sz];
        const x = r0x * lx + r0y * ly + r0z * lz + tx;
        low = Math.min(low, x);
        high = Math.max(high, x);
      }
    }
  }
  return { wide: high - low, triangles: scene.stats().triangles };
}

describe('the machines in the race', () => {
  for (const id of MACHINE_IDS) {
    it(`draws ${id} with its own wheels and within the collision width, in every motion`, () => {
      const pilot: PilotId = 'nox';
      for (const [name, set] of MOTIONS) {
        // Wheels straight: the bodywork keeps the 2.14 m the design gave the collision.
        const straight = widest(id, pilot, (kart, pose) => { set(kart, pose); pose.steer = 0; });
        expect(straight.triangles, `${id} in ${name} draws something`).toBeGreaterThan(0);
        expect(straight.wide, `${id} in ${name}, wheels straight, stays within 2.14 m`).toBeLessThanOrEqual(2.14);
        // Wheels steered: a turned wheel swings out, as the old karts' did too, but never past the 2.5 m the rules collide (BODY 1.25 a side).
        const steered = widest(id, pilot, (kart, pose) => { set(kart, pose); pose.steer = -0.5; });
        expect(steered.wide, `${id} in ${name}, wheels steered, stays within the 2.5 m the rules collide`).toBeLessThanOrEqual(2.5);
      }
      expect(ARCHITECTURES[id].wheels.length, `${id} has its own wheel plan`).toBeGreaterThan(0);
    });
  }
});

it('holds each reduced-motion pose while the race clock moves', () => {
  const scene = new Scene({ view: { width: 64, height: 64 }, theme: testTheme, reducedMotion: true, level: 'plain' });
  const camera = createPerspectiveCamera(scene, { distance: 10 });
  for (const id of MACHINE_IDS) {
    const race = createRace({ circuit: 'paris', level: 'normal', seed: 1, karts: [{ kart: id, pilot: 'moka' }] });
    const kart = race.karts[0];
    for (const [action, set] of MOTIONS) {
      const pose = createShow(race, paris).poses[0];
      set(kart, pose);
      const frame = (at: number) => {
        scene.begin(camera);
        pose.age = at;
        pose.spin = pose.drum = pose.sway = at * 3;
        drawKart(scene, kart, pose, at, true, LEVELS.normal.top, true);
        return scene.batches.filter(({ count }) => count)
          .map(({ data, count }) => data.slice(0, count * INSTANCE_FLOATS));
      };
      expect(frame(0.7), `${id}, ${action}`).toEqual(frame(0.15));
    }
  }
});

const BUDGETS = { high: 35_000, medium: 20_000, low: 15_000, plain: 15_000 };

describe('eight race machines', () => {
  for (const level of ['high', 'medium', 'low', 'plain'] as const) {
    it(`fits the ${level} budget across the grid and machine motions`, () => {
      const scene = new Scene({ view: { width: 640, height: 360 }, theme: testTheme, reducedMotion: false, level });
      const camera = createPerspectiveCamera(scene, { distance: 14 });
      const peak = { triangles: 0, drawCalls: 0 };
      const detailedWheels = level === 'high' ? [6, 8] : level === 'medium' ? [1] : [0];
      for (const detailed of detailedWheels) for (const calm of [false, true]) {
        scene.reducedMotion = calm;
        for (let player = 0; player < MACHINE_IDS.length; player++) {
          const grid = [...MACHINE_IDS, ...MACHINE_IDS].map((kart, i) => ({
            kart: i === 0 ? MACHINE_IDS[player] : kart,
            pilot: PILOTS[i % PILOTS.length],
          }));
          for (const [action, set] of MOTIONS) {
            const race = createRace({ circuit: 'paris', level: 'normal', seed: 1, karts: grid });
            const show = createShow(race, paris);
            scene.begin(camera);
            race.karts.forEach((kart, i) => {
              const pose = show.poses[i];
              set(kart, pose);
              if (action === 'boost') pose.flame = 1;
              scene.push();
              scene.translate(i % 2 * 3 - 1.5, 0, -Math.floor(i / 2) * 4);
              scene.halo(0, 0.06, 0.2, 3, [0, 0, 0, 0.3], true);
              drawKart(scene, kart, pose, 1.7, calm, LEVELS.normal.top, i >= detailed);
              scene.pop();
            });
            const stats = scene.stats();
            peak.triangles = Math.max(peak.triangles, stats.triangles);
            peak.drawCalls = Math.max(peak.drawCalls, stats.drawCalls);
          }
        }
      }
      console.log(level, peak);
      expect(peak.triangles).toBeLessThanOrEqual(BUDGETS[level]);
      // On high, the glass porthole and both wheel meshes can be visible in the same frame.
      expect(peak.drawCalls).toBeLessThanOrEqual(level === 'high' ? 16 : 15);
    });
  }
});
