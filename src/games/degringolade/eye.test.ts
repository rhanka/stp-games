import { beforeAll, describe, expect, it } from 'vitest';
import { transformPoint } from '../../gl3d/matrix';
import type { MutableVec3 } from '../../gl3d/types';
import { VIEW } from './controls';
import { createEye, createEyeCamera, EYE, type Eye, FIELD, followCar, TURN } from './eye';
import { type Car, createRace, DT, type Race, step } from './rules';
import { HALF, type Place, placeAt, STREET } from './street';

const place: Place = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
const WIDTH = 1.64;

/** Where a point of the street lies on the screen: 0 to 1 from the left and from the top. */
function onScreen(eye: Eye, s: number, d: number, y = 0, calm = false): { x: number; y: number; ahead: boolean } {
  const camera = createEyeCamera(VIEW);
  camera.look(eye, calm);
  const [{ projection, view }] = camera.views;
  const { x, y: height, z } = placeAt(place, s, d, y);
  const seen: MutableVec3 = [0, 0, 0];
  transformPoint(seen, view, x, height, z);
  const w = transformPoint(seen, projection, seen[0], seen[1], seen[2]);
  return { x: seen[0] / 2 + 0.5, y: 0.5 - seen[1] / 2, ahead: w > 0 };
}

interface Look { eye: Eye; car: Car }
/** One look every tenth of a second, over a whole descent of an average hand. */
const looks: Look[] = [];
let race: Race;
beforeAll(() => {
  race = createRace({ level: 'normal', mode: 'descent', seed: 4, cars: [{ car: 'baignoire', driver: 'flaque', hand: 'average' }] });
  const [car] = race.cars;
  const eye = createEye(car);
  for (let i = 0; car.finish === null; i++) {
    step(race, [null]);
    const before = eye.heading;
    followCar(eye, car, DT);
    expect(Math.abs(eye.heading - before)).toBeLessThanOrEqual(TURN * DT + 1e-9);
    if (i % 6 === 0) looks.push({ eye: { ...eye }, car: { ...car } });
  }
  expect(looks.length).toBeGreaterThan(400);
});

describe('the camera', () => {
  it('shows our car on 20 to 26 % of the width at the calm speed, on the ground', () => {
    const car = createRace({ level: 'normal', mode: 'descent', seed: 1, cars: [{ car: 'baignoire', driver: 'flaque' }] }).cars[0];
    const eye = createEye(car);
    const share = onScreen(eye, car.s - 1.2, WIDTH / 2, 0.6).x - onScreen(eye, car.s - 1.2, -WIDTH / 2, 0.6).x;
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.26);
  });

  it('keeps the whole car in the picture, all the way down', () => {
    for (const { eye, car } of looks) {
      for (const side of [-1, 1]) {
        const { x, y } = onScreen(eye, car.s, car.d + side * 0.9, car.y);
        expect(x).toBeGreaterThan(0.02);
        expect(x).toBeLessThan(0.98);
        expect(y).toBeGreaterThan(0.35);
        expect(y).toBeLessThan(0.95);
      }
    }
  });

  it('shows the whole road 5 m ahead, from the middle of a straight', () => {
    const straight = looks.filter(({ car }) => STREET.at(car.s).bend === 0 && STREET.at(car.s - 15).bend === 0 && STREET.at(car.s + 12).bend === 0 && Math.abs(car.d) < 2);
    expect(straight.length).toBeGreaterThan(40);
    for (const { eye, car } of straight) {
      expect(onScreen(eye, car.s + 5, -HALF, 0, true).x).toBeGreaterThan(0);
      expect(onScreen(eye, car.s + 5, HALF, 0, true).x).toBeLessThan(1);
    }
  });

  it('always shows where the street goes, a second ahead', () => {
    const lost = looks.filter(({ eye, car }) => {
      const { x, ahead } = onScreen(eye, car.s + car.vs, 0);
      return !ahead || x < -0.1 || x > 1.1;
    });
    expect(lost.length / looks.length).toBeLessThan(0.03);
  });

  it('opens in a golden kick only, and neither opens nor leans for reduced motion', () => {
    const kicked = looks.filter(({ car }) => car.boost > 1.2 && car.flame > 0);
    expect(kicked.length).toBeGreaterThan(0);
    expect(Math.max(...looks.map(({ eye }) => eye.field))).toBeGreaterThan(FIELD.calm + (FIELD.kick - FIELD.calm) * 0.8);
    expect(looks[0].eye.field).toBeCloseTo(FIELD.calm, 3);
    const { eye } = kicked[0];
    const camera = createEyeCamera(VIEW);
    camera.look(eye, true);
    const calm = [...camera.views[0].projection];
    camera.look({ ...eye, field: FIELD.calm, lean: 0.05, shake: 1, back: EYE.back + 1 }, true);
    expect([...camera.views[0].projection]).toEqual(calm);
    expect(camera.views[0].view[4]).toBeCloseTo(0, 6); // level
  });
});
