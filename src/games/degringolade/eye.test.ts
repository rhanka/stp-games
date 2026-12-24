import { expect, it } from 'vitest';
import { trackOf } from './circuits';
import { createEye, createEyeCamera, followKart } from './eye';
import { createRace, step } from './rules';
import './testCircuit';
import { placeAt } from './track';

/** A phone held upright is narrow: a thumb that pulls hard from one side to the other must not send the machine out of the picture. */
it('keeps the whole machine on a tall screen, whatever the thumb does', () => {
  const track = trackOf('ville');
  const size = { width: 360, height: 754 };
  const camera = createEyeCamera(size);
  const race = createRace({ circuit: 'ville', level: 'normal', seed: 2, laps: 1, karts: [{ kart: 'lame', pilot: 'nox' }] });
  const [eye, kart, spot] = [createEye(), race.karts[0], { x: 0, y: 0, z: 0, wayX: 0, wayZ: -1 }];
  let [images, out] = [0, 0];
  while (kart.finish === null && race.time < 90) {
    const turn = Math.floor(Math.max(0, race.time) / 0.75);
    step(race, [{ pull: (turn % 2 ? 1 : -1) * (turn % 3 ? 75 : 100), slide: turn % 3 === 0, use: false, held: true }]);
    followKart(eye, track, kart, race.events, 0, 1 / 60);
    camera.look(eye, track, size.width / size.height, false);
    placeAt(spot, track, kart.s, kart.d);
    const { view, projection } = camera.views[0];
    const [across, deep] = [0, 2].map((axis) => view[axis] * spot.x + view[axis + 4] * spot.y + view[axis + 8] * spot.z + view[axis + 12]);
    const middle = (projection[0] * across) / -deep - projection[8];
    images++;
    if (Math.abs(middle) + (projection[0] * 1.35) / -deep > 1) out++;
  }
  expect(images).toBeGreaterThan(1000);
  expect(out / images).toBeLessThan(0.02);
});
