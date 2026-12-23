import { describe, expect, it } from 'vitest';
import { trackOf } from './circuits';
import { between, HALF, placeAt, read, roadAt, sideAt } from './track';

const place = () => ({ x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 });

describe('circuit', () => {
  const track = trackOf('ville');

  it('closes on itself, in whole metres, without a step', () => {
    expect(track.length).toBeGreaterThan(900);
    for (let s = 0; s < track.length; s++) {
      const [a, b] = [placeAt(place(), track, s), placeAt(place(), track, s + 1)];
      expect(Math.hypot(a.x - b.x, a.z - b.z), `at ${s}`).toBeGreaterThan(0.85);
      expect(Math.hypot(a.x - b.x, a.z - b.z), `at ${s}`).toBeLessThan(1.15);
    }
  });

  it('never bends more than a slide can', () => {
    for (let s = 0; s < track.length; s++) expect(1 / Math.abs(track.bend[s]), `at ${s}`).toBeGreaterThan(19);
  });

  it('is a wide road: eight machines side by side', () => {
    expect(Math.min(...track.half)).toBeGreaterThanOrEqual(HALF);
  });

  it('puts the right of the road at positive d', () => {
    const [middle, right] = [placeAt(place(), track, 10), placeAt(place(), track, 10, 3)];
    // In the start line the road goes to -z: its right is +x.
    expect(middle.wayZ).toBeLessThan(-0.9);
    expect(right.x - middle.x).toBeCloseTo(3, 0);
  });

  it('has slopes that a wheel can follow outside the catapult, and ramps that end on a step', () => {
    const [from, to] = track.throws!;
    for (let s = 0; s < track.length; s++) if (!between(s, from - 40, to + 20)) expect(Math.abs(track.slope[s]), `at ${s}`).toBeLessThan(0.4);
    for (const { at, long } of track.circuit.ramps) {
      const end = Math.round(at * track.length) + long - 1;
      expect(roadAt(track, end) - roadAt(track, end + 1)).toBeGreaterThan(1.5);
    }
  });

  it('opens a way inside a bend, and only there', () => {
    const [cut] = track.cuts;
    const middle = (cut.from + cut.to) / 2;
    expect(sideAt(track, middle, cut.side)).toBeGreaterThan(sideAt(track, middle, -cut.side) + 8);
    expect(sideAt(track, cut.from - 5, cut.side)).toBeCloseTo(read(track.half, cut.from - 5) + 0.6);
  });

  it('keeps what one takes on the road', () => {
    for (const { s, d } of [...track.pads, ...track.nuts]) expect(Math.abs(d), `at ${s}`).toBeLessThan(read(track.half, s));
  });
});
