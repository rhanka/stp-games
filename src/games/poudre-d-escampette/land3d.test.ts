import { describe, expect, it } from 'vitest';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { VIEW } from './controls';
import { AHEAD } from './land3d';
import type { Play } from './mode';
import { createRide, REST, robot, step } from './rules';
import { createSlope } from './slope';
import { createScene } from './view3d';

const QUIET: Play = { ghost: null, ball: null, danger: 0, large: '', small: '', news: null, step() {}, score: () => 0, end: () => null };
const WORD = '..b.r.x.i.p.u.m.s.c.f.v...';

describe('the budget of a frame', () => {
  it.each(['noisette', 'nox', 'louis', 'fondue'] as const)('holds with %s, all along a run that has everything', (hero) => {
    const ride = createRide(createSlope({ seed: 5, word: WORD, steep: 0.3, half: 9, sway: 24, gates: true }), hero, 'facile');
    const scene = createScene(ride, 'morning');
    const r3 = createRecordingRenderer3D(VIEW);
    const command = { ...REST };
    let [most, calls] = [0, 0];
    for (let i = 0; i < 60 * 70; i++) {
      robot(ride, command);
      step(ride, command);
      scene.step(ride, 1 / 60, QUIET);
      if (i % 40) continue;
      r3.record({ render3d: (r) => scene.draw(r, ride, QUIET) });
      const { triangles, drawCalls } = r3.stats();
      // The pieces are made outside the recorder.
      most = Math.max(most, triangles + scene.triangles);
      calls = Math.max(calls, drawCalls);
    }
    expect(most).toBeLessThan(75_000);
    expect(calls).toBeLessThanOrEqual(40);
    expect(AHEAD).toBeGreaterThan(5);
  });
});
