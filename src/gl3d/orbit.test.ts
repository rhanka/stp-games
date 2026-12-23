import { describe, expect, it } from 'vitest';
import { createRandom } from '../core/random';
import { CHANGE, createOrbit, HIGHEST, LOWEST, MOST_BEYOND, type Orbit, type OrbitInit, TURN_DISTANCE } from './orbit';
import { project } from './picking';
import { fitPose, lensFor, type Pose } from './stage';
import type { MutableVec3 } from './types';

const VIEW = { width: 328, height: 428 };
const FREE = { x: 0, y: 40, width: 328, height: 292 };
const STEP = 1 / 60;
const BASE = (54 * Math.PI) / 180;
const degrees = (value: number) => (value * 180) / Math.PI;
const CORNERS: MutableVec3[] = [-4.26, 4.26].flatMap((x) => [-4.26, 4.26].flatMap((z): MutableVec3[] => [[x, 0, z], [x, -0.42, z], [x * 0.9, 1.4, z * 0.9]]));
const FLAT = { scale: 41, x: 164, y: 210 };

const create = (more: Partial<OrbitInit> = {}) =>
  createOrbit({ view: VIEW, free: FREE, points: () => CORNERS, pitch: BASE, converge: 0.75, depth: 8.52, flat: FLAT, ...more });
const free = () => true;
const kept = () => false;
type Phase = 'down' | 'move' | 'up' | 'cancel';
const point = (orbit: Orbit, phase: Phase, x: number, y: number, isFree = free) => orbit.input({ type: 'pointer', phase, x, y }, isFree);
const run = (orbit: Orbit, seconds: number, reducedMotion = false) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) orbit.update(STEP, reducedMotion);
};
/** Seconds before nothing moves. */
const rest = (orbit: Orbit, reducedMotion = false) => {
  for (let i = 0; i < 600; i++) {
    if (orbit.still) return i * STEP;
    orbit.update(STEP, reducedMotion);
  }
  throw new Error('never still');
};
const yaw = (orbit: Orbit) => degrees(orbit.camera.pose.yaw);
const pitch = (orbit: Orbit) => degrees(orbit.camera.pose.pitch);
/** Two fingers that stop before they leave, so that nothing glides. */
const turnBy = (orbit: Orbit, sideways: number, up = 0) => {
  orbit.turn({ phase: 'down', x: 164, y: 400 });
  orbit.turn({ phase: 'move', x: 164 - sideways / 0.5, y: 400 + up / 0.25 });
  orbit.turn({ phase: 'cancel', x: 0, y: 0 });
};

describe('pose', () => {
  it('draws every point where it says, inside its area, as large as possible', () => {
    for (let turn = 0; turn < 360; turn += 15) {
      for (const height of [28, 46, 62, 78]) {
        const orbit = create();
        turnBy(orbit, turn, height - 54);
        const { pose } = orbit.camera;
        const out: MutableVec3 = [0, 0, 0];
        const [xs, ys]: number[][] = [[], []];
        for (const [x, y, z] of CORNERS) {
          const back = x * Math.sin(pose.yaw) + z * Math.cos(pose.yaw);
          const w = 1 - pose.lens * (back * Math.cos(pose.pitch) + y * Math.sin(pose.pitch));
          project(orbit.camera, x, y, z, out); // some of them are on the very edge
          expect(out[0]).toBeCloseTo(pose.x + (pose.scale * (x * Math.cos(pose.yaw) - z * Math.sin(pose.yaw))) / w, 2);
          expect(out[1]).toBeCloseTo(pose.y - (pose.scale * (y * Math.cos(pose.pitch) - back * Math.sin(pose.pitch))) / w, 2);
          xs.push(out[0]);
          ys.push(out[1]);
        }
        const [wide, high] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
        expect(Math.max(wide / FREE.width, high / FREE.height)).toBeCloseTo(1, 3);
        expect(Math.min(wide / FREE.width, high / FREE.height)).toBeLessThanOrEqual(1.0001);
        expect(Math.min(...xs)).toBeGreaterThan(FREE.x - 0.01);
        expect(Math.min(...ys)).toBeGreaterThan(FREE.y - 0.01);
      }
    }
  });

  it('puts the scene on the bottom of its area on demand', () => {
    const pose: Pose = { yaw: 0, pitch: BASE, lens: lensFor(0.75, 8.52, BASE), scale: 0, x: 0, y: 0 };
    const area = { x: 0, y: 0, width: 200, height: 400 };
    fitPose(pose, CORNERS, area, 1);
    const low = pose.y;
    fitPose(pose, CORNERS, area);
    expect(low).toBeGreaterThan(pose.y + 50);
  });
});

describe('a finger', () => {
  it('stays a tap up to the threshold, however long it takes, then turns the view for the whole gesture', () => {
    for (const steps of [1, 40, 400]) {
      const orbit = create();
      expect(point(orbit, 'down', 100, 350)).toBe(false);
      for (let i = 1; i <= steps; i++) {
        expect(point(orbit, 'move', 100 + (TURN_DISTANCE * i) / steps, 350)).toBe(false);
        orbit.update(STEP, false);
      }
      expect([yaw(orbit), orbit.turned]).toEqual([0, false]);
      expect(point(orbit, 'move', 100 + TURN_DISTANCE + 1, 350)).toBe(true);
      expect(yaw(orbit)).toBeCloseTo(-0.5, 6); // no jump: what made it a turn does not count
      expect(point(orbit, 'move', 100, 350)).toBe(true); // back to its start, it is still a turn
      expect(point(orbit, 'up', 100, 350)).toBe(true);
      expect(orbit.turned).toBe(true);
      expect(point(orbit, 'up', 100, 350)).toBe(false);
    }
  });

  it('gives a tap back to the game, and never takes a drag that starts on something useful', () => {
    const orbit = create();
    point(orbit, 'down', 100, 350);
    expect(point(orbit, 'up', 103, 352)).toBe(false);
    expect(point(orbit, 'move', 200, 200)).toBe(false); // a mouse that hovers
    point(orbit, 'down', 100, 350, kept);
    for (const x of [120, 200, 320]) expect(point(orbit, 'move', x, 350, kept)).toBe(false);
    expect(point(orbit, 'up', 320, 350)).toBe(false);
    expect([yaw(orbit), orbit.turned, orbit.moved.value]).toEqual([0, false, false]);
  });

  it('goes on outside the canvas, and stops there when it is cancelled', () => {
    const orbit = create();
    point(orbit, 'down', 164, 350);
    point(orbit, 'move', 180, 350);
    expect(point(orbit, 'move', 500, 700)).toBe(true);
    expect(yaw(orbit)).toBeCloseTo(-(500 - 164 - TURN_DISTANCE) * 0.5, 6);
    orbit.update(STEP, false);
    const left = yaw(orbit);
    expect(point(orbit, 'cancel', 0, 0)).toBe(true);
    run(orbit, 1);
    expect(yaw(orbit)).toBeCloseTo(left, 6); // no glide after a cancel
    expect(orbit.still).toBe(true);
  });

  it('chooses sideways or up and down once, and pulls the far part of the table the other way', () => {
    const across = create();
    point(across, 'down', 100, 350);
    point(across, 'move', 120, 352);
    point(across, 'move', 140, 300);
    expect(pitch(across)).toBeCloseTo(54, 6);
    expect(yaw(across)).toBeLessThan(-15);
    const up = create();
    point(up, 'down', 100, 350);
    point(up, 'move', 100, 362);
    point(up, 'move', 200, 390);
    expect(yaw(up)).toBe(0);
    expect(pitch(up)).toBeCloseTo(54 + 32 * 0.25, 6);
    const far = create();
    point(far, 'down', 100, 50);
    point(far, 'move', 140, 50);
    expect(yaw(far)).toBeCloseTo(16, 6);
  });

  it('gives a little beyond the limits, and comes back in 0.2 s', () => {
    for (const [way, limit] of [[1, HIGHEST], [-1, LOWEST]]) {
      const orbit = create();
      point(orbit, 'down', 100, 210);
      point(orbit, 'move', 100, 210 + way * 20);
      point(orbit, 'move', 100, 210 + way * 2000);
      expect(Math.abs(pitch(orbit) - degrees(limit))).toBeCloseTo(degrees(MOST_BEYOND), 4);
      point(orbit, 'up', 100, 210 + way * 2000);
      expect(rest(orbit)).toBeLessThan(0.22);
      expect(orbit.camera.pose.pitch).toBeCloseTo(limit, 6);
    }
  });
});

describe('glide', () => {
  const throwBy = (orbit: Orbit, perStep: number, reducedMotion = false) => {
    point(orbit, 'down', 60, 350);
    for (let i = 1; i <= 12; i++) {
      point(orbit, 'move', 60 + perStep * i, 350);
      orbit.update(STEP, reducedMotion);
    }
    point(orbit, 'up', 60 + perStep * 12, 350);
    return yaw(orbit);
  };

  it('goes on after a finger in movement, more after a fast one, and stops under the next touch', () => {
    const [slow, fast] = [2, 6].map((perStep) => {
      const orbit = create();
      const left = throwBy(orbit, perStep);
      expect(orbit.still).toBe(false);
      expect(rest(orbit)).toBeLessThan(2);
      return left - yaw(orbit);
    });
    expect(slow).toBeGreaterThan(8);
    expect(fast).toBeGreaterThan(2 * slow);
    const orbit = create();
    throwBy(orbit, 6);
    run(orbit, 0.1);
    const caught = yaw(orbit);
    point(orbit, 'down', 100, 350);
    run(orbit, 0.5);
    expect(yaw(orbit)).toBe(caught);
  });

  it('does nothing after a finger that has stopped, or with reduced motion', () => {
    const stopped = create();
    point(stopped, 'down', 60, 350);
    point(stopped, 'move', 160, 350);
    run(stopped, 0.2);
    point(stopped, 'up', 160, 350);
    expect(stopped.still).toBe(true);
    const calm = create();
    calm.update(STEP, true);
    const left = throwBy(calm, 6, true);
    expect(calm.still).toBe(true);
    run(calm, 0.5, true);
    expect(yaw(calm)).toBe(left);
  });

  it('ends on a quarter turn when it ends near one', () => {
    let [quarters, others] = [0, 0];
    for (let start = 0; start < 90; start += 4) {
      const orbit = create();
      turnBy(orbit, start);
      throwBy(orbit, 3);
      rest(orbit);
      const away = Math.abs(yaw(orbit) - 90 * Math.round(yaw(orbit) / 90));
      expect(away < 1e-6 || away > 4.9).toBe(true);
      if (away < 1e-6) quarters++;
      else others++;
    }
    expect(quarters).toBeGreaterThan(1);
    expect(others).toBeGreaterThan(5);
  });
});

describe('base view', () => {
  it('is 0.45 s away by the shortest way, and hides its control', () => {
    for (const turn of [-170, -90, 40, 170, 350, 400, 700]) {
      const orbit = create();
      turnBy(orbit, turn, 12);
      expect(orbit.moved.value).toBe(true);
      const start = yaw(orbit);
      orbit.turn({ key: 'base', phase: 'down' });
      expect(orbit.moved.value).toBe(false);
      let travelled = 0;
      let last = start;
      let seconds = 0;
      while (!orbit.still) {
        orbit.update(STEP, false);
        seconds += STEP;
        if (!orbit.still) {
          travelled += Math.abs(yaw(orbit) - last);
          last = yaw(orbit);
        }
      }
      expect(seconds).toBeCloseTo(0.45, 1);
      expect(travelled).toBeLessThan(180.1);
      expect(orbit.camera.pose).toEqual(create().camera.pose);
      expect(orbit.moved.value).toBe(false);
    }
  });

  it('is offered from 3 degrees away', () => {
    const orbit = create();
    turnBy(orbit, 2.5, 2.5);
    expect(orbit.moved.value).toBe(false);
    turnBy(orbit, 1);
    expect(orbit.moved.value).toBe(true);
  });

  it('is on the side of the player, who gets the board with half a turn', () => {
    const orbit = create();
    turnBy(orbit, 60, 10);
    orbit.face(true);
    let highest = 0;
    let seconds = 0;
    for (; !orbit.still; seconds += STEP) {
      orbit.update(STEP, false);
      highest = Math.max(highest, pitch(orbit));
    }
    expect(seconds).toBeCloseTo(0.7, 1);
    expect(highest).toBeGreaterThan(61);
    expect(orbit.camera.pose).toEqual(create({ back: true }).camera.pose);
    turnBy(orbit, 30);
    orbit.face(true); // already there: what the player has turned stays
    run(orbit, 1);
    expect(yaw(orbit)).toBeCloseTo(210, 6);
    point(orbit, 'down', 100, 350);
    point(orbit, 'move', 130, 350);
    const held = yaw(orbit);
    orbit.face(false); // not under a finger that turns
    run(orbit, 0.2);
    expect([yaw(orbit), orbit.home]).toEqual([held, Math.PI]);
  });
});

describe('keys', () => {
  it('turn by 15 and 8 degrees for a press, on and on while held, up to the limits', () => {
    const orbit = create();
    orbit.turn({ key: 'left', phase: 'down' });
    orbit.turn({ key: 'left', phase: 'up' });
    rest(orbit);
    expect(yaw(orbit)).toBeCloseTo(15, 6);
    orbit.turn({ key: 'right', phase: 'down' });
    run(orbit, 1);
    orbit.turn({ key: 'right', phase: 'up' });
    rest(orbit);
    expect(yaw(orbit)).toBeCloseTo(-75, 0);
    orbit.turn({ key: 'up', phase: 'down' });
    orbit.turn({ key: 'up', phase: 'up' });
    rest(orbit);
    expect(pitch(orbit)).toBeCloseTo(62, 6);
    orbit.turn({ key: 'up', phase: 'down' });
    run(orbit, 2);
    expect(orbit.camera.pose.pitch).toBeCloseTo(HIGHEST, 6);
  });

  it('jump with reduced motion, without a view in between', () => {
    const orbit = create();
    orbit.update(STEP, true);
    const seen = new Set<string>();
    for (const phase of ['down', 'up'] as const) {
      orbit.turn({ key: 'left', phase });
      orbit.update(STEP, true);
      seen.add(yaw(orbit).toFixed(6));
    }
    expect([...seen]).toEqual(['15.000000']);
    expect(orbit.still).toBe(true);
  });
});

describe('2D and 3D', () => {
  const corners = (orbit: Orbit) => [[-4, -4], [4, -4], [-4, 4], [1, 2]].map(([x, z]) => {
    const out: MutableVec3 = [0, 0, 0];
    project(orbit.camera, x, 0, z, out);
    return [x, z, out[0], out[1]];
  });

  it('falls exactly on the drawing after half a second, from any view, for both players', () => {
    for (const back of [false, true]) {
      for (const turn of [0, 45, -140, 500]) {
        const orbit = create({ back });
        turnBy(orbit, turn, 10);
        const way = back ? -1 : 1;
        const before = { ...orbit.camera.pose };
        orbit.show('2d');
        expect([orbit.shown.value, orbit.still]).toEqual(['3d', false]);
        orbit.update(STEP, false);
        expect(orbit.shown.value).toBe('both');
        expect(rest(orbit)).toBeCloseTo(CHANGE, 1);
        expect([orbit.shown.value, orbit.depth, orbit.ink, orbit.moved.value]).toEqual(['2d', 0, 1, false]);
        for (const [x, z, shownX, shownY] of corners(orbit)) {
          expect(Math.abs(shownX - (164 + way * x * 41))).toBeLessThan(0.01);
          expect(Math.abs(shownY - (210 + way * z * 41))).toBeLessThan(0.01);
        }
        orbit.show('3d');
        rest(orbit);
        expect([orbit.shown.value, orbit.depth, orbit.ink]).toEqual(['3d', 1, 0]);
        expect(orbit.camera.pose).toEqual(before);
      }
    }
  });

  it('changes without a jump, lays the pieces down, then brings the drawing', () => {
    const orbit = create();
    turnBy(orbit, 120);
    orbit.show('2d');
    let last = corners(orbit);
    let [depth, ink] = [1, 0];
    while (!orbit.still) {
      orbit.update(STEP, false);
      const now = corners(orbit);
      now.forEach(([, , x, y], i) => expect(Math.hypot(x - last[i][2], y - last[i][3])).toBeLessThan(60));
      last = now;
      expect(orbit.depth).toBeLessThanOrEqual(depth);
      expect(orbit.ink).toBeGreaterThanOrEqual(ink);
      if (orbit.ink > 0.5) expect(orbit.depth).toBe(0); // no standing piece under the drawing
      [depth, ink] = [orbit.depth, orbit.ink];
    }
  });

  it('ends at once under a touch, turns back half way on demand, and is at once in place with reduced motion', () => {
    const orbit = create();
    orbit.show('2d');
    run(orbit, 0.2);
    expect(point(orbit, 'down', 100, 350)).toBe(false);
    expect(orbit.shown.value).toBe('2d');
    for (const x of [120, 200]) expect(point(orbit, 'move', x, 350)).toBe(false); // nothing turns in 2D
    orbit.turn({ phase: 'down', x: 100, y: 100 });
    orbit.turn({ phase: 'move', x: 200, y: 100 });
    orbit.turn({ key: 'left', phase: 'down' });
    run(orbit, 0.2);
    orbit.show('3d', true);
    expect([orbit.shown.value, yaw(orbit)]).toEqual(['3d', 0]);

    orbit.turn({ key: 'switch', phase: 'down' });
    run(orbit, 0.2);
    orbit.turn({ key: 'switch', phase: 'down' });
    expect(rest(orbit)).toBeCloseTo(0.2, 1);
    expect(orbit.shown.value).toBe('3d');

    orbit.show('2d');
    orbit.update(STEP, true);
    expect(orbit.shown.value).toBe('2d');
  });

  it('gives the board to the other player at once while it is flat', () => {
    const orbit = create();
    orbit.show('2d', true);
    orbit.face(true);
    expect([orbit.still, yaw(orbit)]).toEqual([true, 180]);
  });

  it('is not there without a drawing to go to', () => {
    const orbit = create({ flat: undefined });
    orbit.turn({ key: 'switch', phase: 'down' });
    run(orbit, 0.6);
    expect(orbit.shown.value).toBe('3d');
  });
});

describe('any gestures', () => {
  it('stay within the limits for a minute, without a jump of the view by itself', () => {
    const orbit = create({ arrives: true });
    const random = createRandom(7);
    const anyPhase = () => (['down', 'move', 'move', 'move', 'up', 'cancel'] as const)[Math.floor(random() * 6)];
    const keys = ['left', 'right', 'up', 'down', 'base', 'switch'] as const;
    for (let step = 0; step < 3600; step++) {
      const [x, y] = [random() * 500 - 80, random() * 600 - 80];
      if (random() < 0.3) point(orbit, anyPhase(), x, y);
      if (random() < 0.1) orbit.turn({ phase: anyPhase(), x, y });
      if (random() < 0.05) orbit.turn({ key: keys[Math.floor(random() * 6)], phase: random() < 0.5 ? 'down' : 'up' });
      if (random() < 0.02) orbit.face(random() < 0.5);
      const before = { ...orbit.camera.pose };
      orbit.update(STEP, step > 3000);
      const { pose } = orbit.camera;
      for (const value of Object.values(pose)) expect(Number.isFinite(value)).toBe(true);
      if (orbit.shown.value === '3d' && step > 60) {
        expect(pose.pitch).toBeGreaterThanOrEqual(LOWEST - MOST_BEYOND - 1e-9);
        expect(pose.pitch).toBeLessThanOrEqual(HIGHEST + MOST_BEYOND + 1e-9);
      }
      if (step <= 3000) expect(Math.abs(degrees(pose.pitch - before.pitch))).toBeLessThan(12);
    }
    orbit.turn({ phase: 'cancel', x: 0, y: 0 });
    point(orbit, 'cancel', 0, 0);
    for (const key of keys.slice(0, 4)) orbit.turn({ key, phase: 'up' });
    rest(orbit);
  });
});
