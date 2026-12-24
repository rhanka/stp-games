import { describe, expect, it } from 'vitest';
import { trackOf } from './circuits';
import { createEye, createEyeCamera, followKart } from './eye';
import { createRace, step } from './rules';
import { think } from './rivals';
import type { Kart } from './state';
import './testCircuit';
import { type CircuitId, placeAt } from './track';

const TALL = { width: 360, height: 754 };
const WIDE = { width: 740, height: 360 };
const spot = { x: 0, y: 0, z: 0, wayX: 0, wayZ: -1 };

/** One lap seen from behind. The thumb pulls hard from one side to the other, or drives well, or drives well up to the hole and falls in it. */
function lap(circuit: CircuitId, size: typeof TALL, calm = false, thumb: 'sways' | 'drives' | 'falls' = 'sways') {
  const track = trackOf(circuit);
  const camera = createEyeCamera(size);
  const race = createRace({ circuit, level: 'normal', seed: 2, laps: 1, karts: [{ kart: 'lame', pilot: 'nox' }] });
  const [eye, kart] = [createEye(), race.karts[0]];
  /** Of the machine: its middle and its half, from -1 to 1 on the screen. */
  const seen = ({ s, d, y }: Pick<Kart, 's' | 'd' | 'y'>, half = 1.35) => {
    placeAt(spot, track, s, d);
    const { view, projection } = camera.views[0];
    const [across, deep] = [0, 2].map((axis) => view[axis] * spot.x + view[axis + 4] * (spot.y + y) + view[axis + 8] * spot.z + view[axis + 12]);
    return { middle: (projection[0] * across) / -deep - projection[8], half: (projection[0] * half) / -deep };
  };
  const told = { images: 0, out: 0, lens: 0, wet: 0, late: 0, blind: 0 };
  let back = Infinity;
  while (kart.finish === null && race.time < 120) {
    const turn = Math.floor(Math.max(0, race.time) / 0.75);
    const swayed = { pull: (turn % 2 ? 1 : -1) * (turn % 3 ? 75 : 100), slide: turn % 3 === 0, use: false, held: true };
    const falls = thumb === 'falls';
    const command = thumb !== 'sways' ? { ...think(race, track, 0), use: false } : swayed;
    if (falls && track.fork && Math.abs(kart.s - track.fork.s) < 60) Object.assign(command, { pull: kart.d < track.fork.from + 2 ? 70 : 0, slide: false });
    if (falls && track.fork && kart.s > track.fork.s - 60 && kart.s < track.fork.s) kart.vs = Math.min(kart.vs, 22); // too slow for the hole
    const wet = kart.wet > 0;
    step(race, [command]);
    if (kart.wet > 0) told.wet++;
    back = wet && kart.wet <= 0 ? 0 : back + 1 / 60;
    followKart(eye, track, kart, race.events, 0, 1 / 60);
    camera.look(eye, track, size.width / size.height, calm);
    const { middle, half } = seen(kart);
    const out = Math.abs(middle) + half > 1;
    told.images++;
    told.lens = Math.max(told.lens, Math.abs(camera.views[0].projection[8]));
    if (out) told.out++;
    if (out && back > 0.25 && back < 1) told.late++;
    // The road ahead.
    if (Math.abs(seen({ s: kart.s + 30, d: 0, y: 0 }).middle) > 1) told.blind++;
  }
  return { ...told, camera, eye, track, kart };
}

describe.each(['paris', 'plage', 'jungle', 'ville'] as const)('the lens: %s', (circuit) => {
  it('keeps the machine on a tall screen, whatever the thumb does', () => {
    const { images, out, lens } = lap(circuit, TALL);
    expect(images).toBeGreaterThan(1000);
    expect(lens).toBeGreaterThan(0.1);
    expect(out / images).toBeLessThan(0.02);
  });

  it('leaves the road ahead in the picture of a tall screen, for who drives along it', () => {
    const { images, blind } = lap(circuit, TALL, false, 'drives');
    expect(blind / images).toBeLessThan(0.02);
  });

  it('does not move on a wide screen', () => {
    expect(lap(circuit, WIDE).lens).toBe(0);
  });

  it('goes straight to its place with reduced motion: no image is late', () => {
    expect(lap(circuit, TALL, true).out).toBe(0);
  });

  it('is in the middle again for the podium, as soon as the eye is another one', () => {
    const { camera, eye, track, kart } = lap(circuit, TALL);
    Object.assign(eye, createEye(), { own: 6 });
    followKart(eye, track, { ...kart, d: 0, y: 0, vs: 0, vd: 0, slide: 0, boost: 0, air: false }, [], 0, 0);
    for (let image = 0; image < 3; image++) {
      camera.look(eye, track, TALL.width / TALL.height, false, Math.PI - 0.2, 2.1);
      expect(Math.abs(camera.views[0].projection[8])).toBe(0);
    }
  });
});

describe.each(['plage', 'jungle'] as const)('back from the water: %s', (circuit) => {
  it('has the machine whole again after a quarter of a second on a tall screen', () => {
    const { wet, late } = lap(circuit, TALL, false, 'falls');
    expect(wet).toBeGreaterThan(20);
    expect(late).toBe(0);
  });

  it('does not move the lens of a wide screen', () => {
    const { wet, lens } = lap(circuit, WIDE, false, 'falls');
    expect(wet).toBeGreaterThan(20);
    expect(lens).toBe(0);
  });
});
