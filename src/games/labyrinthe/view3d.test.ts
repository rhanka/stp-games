import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, STEP } from '../../core/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import { FIELD_HEIGHT, padButton, VIEW } from './layout';

const { meta } = module;
const create = (seed: number, vue: string, niveau = 'facile') =>
  module.create(createTestContext({ seed, meta, options: { vue, niveau } }));
const scene = (game: GameInstance, reducedMotion = false) =>
  createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);

/** Parked facing right, re-asked now and then: the same round on every view. */
function play(game: GameInstance, seconds: number, each: () => void): void {
  let steps = 0;
  for (let i = 0; i < Math.round(seconds / STEP) && !game.outcome.value; i++) {
    if (steps++ % 90 === 0) press(game, 'right');
    game.update(STEP);
    each();
  }
}

describe('3D view', () => {
  it('keeps the rules: the same requests give the same round in both views', () => {
    for (const seed of [1, 2, 3, 4]) {
      const rounds = ['2d', '3d'].map((vue) => {
        const game = create(seed, vue);
        const story: unknown[] = [];
        play(game, 120, () => story.push(game.status.value, game.score.value));
        return { story, outcome: game.outcome.value };
      });
      expect(rounds[1].outcome).not.toBeNull();
      expect(rounds[1]).toEqual(rounds[0]);
    }
  });

  it('shows the whole maze, top of the maze at the top of the screen', () => {
    const game = create(1, '3d');
    const { camera } = scene(game, true);
    expect(camera).toBeDefined();
    const shown = (x: number, y: number, z: number): MutableVec3 => {
      const out: MutableVec3 = [0, 0, 0];
      expect(project(camera!, x, y, z, out)).toBe(true);
      return out;
    };
    // Facile is 9 x 13: corners of the maze, in metres centred on the origin.
    for (const [x, z] of [[-4.5, -6.5], [4.5, -6.5], [-4.5, 6.5], [4.5, 6.5]] as const) {
      const p = shown(x, 0, z);
      expect(p[0]).toBeGreaterThanOrEqual(0);
      expect(p[0]).toBeLessThanOrEqual(VIEW.width);
      expect(p[1]).toBeGreaterThanOrEqual(0);
      expect(p[1]).toBeLessThanOrEqual(FIELD_HEIGHT);
    }
    expect(shown(0, 0, -6)[1]).toBeLessThan(shown(0, 0, 6)[1]);
    expect(shown(-4, 0, 0)[0]).toBeLessThan(shown(4, 0, 0)[0]);
  });

  it('stays within the budget during whole rounds, at every level', () => {
    let most = 0;
    for (const niveau of ['facile', 'moyen', 'difficile']) {
      for (let seed = 1; seed <= 3; seed++) {
        const game = create(seed, '3d', niveau);
        const r3 = createRecordingRenderer3D(meta.view);
        let frame = 0;
        play(game, 45, () => {
          if (frame++ % 15 !== 0) return;
          const { drawCalls, triangles, instances } = r3.record(game).stats();
          expect(drawCalls).toBeLessThan(200);
          expect(instances).toBeGreaterThan(0);
          most = Math.max(most, triangles);
        });
      }
    }
    expect(most).toBeLessThan(50_000);
    expect(most).toBeGreaterThan(5_000);
  });

  it('draws the firefly, the moths, the lights and a moon flower', () => {
    const game = create(2, '3d', 'difficile');
    const r3 = scene(game);
    for (const shape of ['box', 'cone', 'sphere', 'cylinder', 'shadow'] as const) {
      expect(r3.shapes(shape).length, shape).toBeGreaterThan(0);
    }
    expect(r3.shapes('sphere').length).toBeGreaterThan(30);
  });

  it('draws the hint, the HUD and the pads over the scene, without a clear', () => {
    const game = create(2, '3d');
    const r = createRecordingRenderer(meta.view);
    scene(game);
    game.render(r);
    expect(r.calls.some(({ method }) => method === 'clear')).toBe(false);
    expect(r.texts()).toContain('Glisse ou flèche pour partir');
    expect(r.texts()).toContain('Vague 1/3');
    // Text stays legible and pads stay tappable at the real 360 x 640 scale (about 0.915).
    const scale = Math.min(336 / VIEW.width, 494 / VIEW.height);
    for (const call of r.calls) {
      if (call.method === 'text') expect(call.args[3] * scale).toBeGreaterThanOrEqual(12);
    }
    const button = padButton('up');
    expect(button.height * scale).toBeGreaterThanOrEqual(44);
    expect(button.width * scale).toBeGreaterThanOrEqual(44);
  });

  it('cuts the animation down under reduced motion', () => {
    const game = create(1, '3d');
    press(game, 'right');
    advance(game, 6);
    const still = JSON.stringify(scene(game, true).shapes());
    expect(JSON.stringify(scene(game, true).shapes())).toBe(still);
    expect(JSON.stringify(scene(game, false).shapes())).not.toBe(still);
  });

  it('has a 3D scene only in the 3D view', () => {
    expect(create(1, '3d').render3d).toBeTypeOf('function');
    expect(create(1, '2d').render3d).toBeUndefined();
    expect(create(1, '3d').render3d).toBeTypeOf('function');
  });
});
