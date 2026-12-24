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
function lap(circuit: CircuitId, size: typeof TALL, calm = false, thumb: 'sways' | 'drives' | 'falls' = 'sways', turned?: typeof TALL) {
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
  const told = { images: 0, out: 0, lens: 0, wet: 0, late: 0, blind: 0, turnedOut: 0, turnedLens: 0 };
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
    const shown = turned && told.images >= 900 ? turned : size;
    if (turned && told.images === 900) camera.fit(shown);
    camera.look(eye, track, shown.width / shown.height, calm);
    const { middle, half } = seen(kart);
    const out = Math.abs(middle) + half > 1;
    told.images++;
    told.lens = Math.max(told.lens, Math.abs(camera.views[0].projection[8]));
    if (out) told.out++;
    if (told.images > 900) [told.turnedOut, told.turnedLens] = [told.turnedOut + (out ? 1 : 0), Math.max(told.turnedLens, Math.abs(camera.views[0].projection[8]))];
    if (out && back > 0.25 && back < 1) told.late++;
    // The road ahead.
    if (Math.abs(seen({ s: kart.s + 30, d: 0, y: 0 }).middle) > 1) told.blind++;
  }
  return { ...told, camera, eye, track, kart };
}

describe.each(['paris', 'paris1900', 'plage', 'jungle', 'ville'] as const)('the lens: %s', (circuit) => {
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
    const { camera, eye, track, kart, lens } = lap(circuit, TALL);
    expect(lens).toBeGreaterThan(0.1);
    // The race ends with the machine at the edge: the lens is on its side.
    for (let image = 0; image < 60; image++) {
      followKart(eye, track, { ...kart, d: 6, slide: 1 }, [], 0, 1 / 60);
      Object.assign(eye, { d: 0, heading: 0 });
      camera.look(eye, track, TALL.width / TALL.height, false);
    }
    expect(Math.abs(camera.views[0].projection[8])).toBeGreaterThan(0.1);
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

describe('the lens of a screen of any shape', () => {
  // From a tall phone to a wide one, by the shapes of tablets and of a window.
  it.each([[360, 750], [360, 640], [412, 620], [600, 800], [800, 800], [900, 760], [1000, 780], [1024, 768], [1280, 800], [738, 360]])('keeps the machine, and leaves the lens still where it is wide: %i x %i', (width, height) => {
    const { images, out, lens } = lap('paris', { width, height });
    expect(out / images).toBeLessThan(0.02);
    if (width / height >= 1.3) expect(lens).toBe(0);
  });

  it('follows a tablet that one turns in the middle of a race, both ways', () => {
    const [TABLET, FLAT] = [{ width: 800, height: 1232 }, { width: 1280, height: 752 }];
    const flat = lap('paris', TABLET, false, 'sways', FLAT);
    expect(flat.turnedLens).toBeLessThan(0.001); // it comes back to the middle, smoothly
    expect(flat.turnedOut).toBe(0);
    const tall = lap('paris', FLAT, false, 'sways', TABLET);
    expect(tall.turnedOut / tall.images).toBeLessThan(0.02);
  });
});
