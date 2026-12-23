import { describe, expect, it } from 'vitest';
import { testTheme } from '../core/testing';
import { createPerspectiveCamera } from '../gl3d/camera';
import type { Level } from '../gl3d/quality';
import { Scene } from '../gl3d/scene';
import { type City, createCity, drawCity, SHARE } from './city';
import { canWrite } from './letters';
import { pathOf } from './path';
import { PARIS } from './places/paris';
import { CYBERPUNK } from './themes/cyberpunk';

const path = pathOf(PARIS.knots);
const camera = createPerspectiveCamera({ width: 1280, height: 720 }, { distance: 10 });
const sightAt = (s: number) => ({ x: path.x[s] - path.wayX[s] * 6, z: path.z[s] - path.wayZ[s] * 6, lookX: path.wayX[s], lookZ: path.wayZ[s], wide: 1.1 });

/** One frame at each place, once everything that it asks for is made. */
function* drive(city: City, level: Level, step: number) {
  const scene = new Scene({ view: { width: 1280, height: 720 }, theme: testTheme, reducedMotion: false, level });
  for (let s = 0; s < path.length; s += step) {
    for (let i = 0; i < 8; i++) {
      scene.begin(camera);
      drawCity(scene, city, sightAt(s), s, true);
    }
    yield { s, ...scene.stats() };
  }
}

describe('Paris', () => {
  it('is a circuit that one can race on', () => {
    expect(path.length).toBeGreaterThan(1900);
    let [least, straight] = [Infinity, 0];
    for (let i = 0; i < path.length; i++) {
      const [a, b] = [(i + path.length - 5) % path.length, (i + 5) % path.length];
      const turn = Math.asin(Math.min(1, Math.abs(path.wayX[a] * path.wayZ[b] - path.wayZ[a] * path.wayX[b])));
      least = Math.min(least, 10 / Math.max(turn, 1e-6));
      if (turn < 0.05) straight++;
    }
    // A game softens the line of its track a little more: the tightest bend is then of 20.5 metres.
    expect(least).toBeGreaterThan(19);
    expect(straight / path.length).toBeLessThan(0.8);
  });

  it('has no wall on its road', () => {
    for (const { ring, sides } of PARIS.plots) sides.forEach((kind, i) => {
      if (kind === 0) return;
      const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
      for (let k = 0; k <= 8; k++) {
        const [x, z] = [a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8];
        let least = Infinity;
        for (let s = 0; s < path.length; s += 2) least = Math.min(least, Math.hypot(path.x[s] - x, path.z[s] - z) - path.half[s]);
        expect(least).toBeGreaterThan(2);
      }
    });
  });

  it('says where its data come from, and that they were changed', () => {
    expect(PARIS.credit).toMatch(/IGN.*BD TOPO.*2026.*Licence Ouverte 2\.0.*modifiées/);
  });
});

describe('a city', () => {
  it.each(['high', 'medium', 'low'] as const)('holds its share of a frame at every place of the lap: %s', (level) => {
    const city = createCity(PARIS, CYBERPUNK, path);
    for (const { triangles, drawCalls } of drive(city, level, 45)) {
      expect(triangles).toBeLessThanOrEqual(SHARE[level]);
      expect(drawCalls).toBeLessThanOrEqual(25);
    }
  }, 60_000);

  it('makes the same models each time', () => {
    const [a, b] = [0, 1].map(() => createCity(PARIS, CYBERPUNK, path).build(3, 2).model);
    expect(a.vertices).toEqual(b.vertices);
    expect(a.indices).toEqual(b.indices);
    for (let i = 0; i < a.vertices.length; i += 10) expect(Number.isFinite(a.vertices[i] + a.vertices[i + 1] + a.vertices[i + 2])).toBe(true);
  });

  it('leaves the road to a game that has its own', () => {
    const [with_, without] = [true, false].map((road) => createCity(PARIS, CYBERPUNK, path, { road }).build(3, 1).model.indices.length);
    expect(without).toBeLessThan(with_);
  });

  it('refuses the track of another place', () => {
    expect(() => createCity(PARIS, CYBERPUNK, pathOf(PARIS.knots.map(([x, y, z, half]) => [x * 2, y, z * 2, half] as const)))).toThrow('the circuit is not the one');
  });
});

describe('a theme', () => {
  it('has signs in both languages, with letters that exist', () => {
    const { fr, en } = CYBERPUNK.signs.words;
    expect(fr.length).toBe(en.length);
    for (const word of [...fr, ...en]) expect(canWrite(word), word).toBe(true);
  });
});
