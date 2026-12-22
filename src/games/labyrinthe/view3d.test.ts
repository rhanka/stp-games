import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, press, STEP, testTheme } from '../../core/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import { cellCentre, FIELD_HEIGHT, mazeLayout, padButton, VIEW } from './layout';
import { cellIndex, createWorld, hedgeTiles, queueDirection, stepWorld } from './rules';
import { drawScene, paletteFor } from './view';
import { createView3D } from './view3d';

const { meta } = module;
const create = (seed: number, vue: string, niveau = 'facile') =>
  module.create(createTestContext({ seed, meta, options: { vue, niveau } }));
const scene = (game: GameInstance, reducedMotion = false) =>
  createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);

/** Turning in turn, now and then: the same round on every view. */
function play(game: GameInstance, seconds: number, each: () => void): void {
  const dirs = ['right', 'up', 'left', 'down'] as const;
  let steps = 0;
  for (let i = 0; i < Math.round(seconds / STEP) && !game.outcome.value; i++) {
    if (steps++ % 90 === 0) press(game, dirs[Math.floor(steps / 90) % dirs.length]);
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
      expect(rounds[1].story.length).toBeGreaterThan(1000);
      expect(rounds[1]).toEqual(rounds[0]);
    }
  });

  it('draws the hedges of each wave, waves 2 and 3 against the rules walls', () => {
    const world = createWorld(createRandom(1), 'facile');
    const view = createView3D(world);
    const hedgeBoxes = (): string[] => {
      const r3 = createRecordingRenderer3D(meta.view);
      view.draw(r3);
      return r3
        .shapes('box')
        .filter((s) => Math.abs(s.position[1] - 0.26) < 1e-6 && Math.abs(s.size[0] - 0.5) < 1e-6 && Math.abs(s.size[1] - 0.52) < 1e-6)
        .map((s) => `${s.position[0]},${s.position[2]}`)
        .sort();
    };
    const expectHedges = (): void => {
      const tiles = hedgeTiles(world.maze);
      const expected: string[] = [];
      for (let ty = 0; ty < tiles.height; ty++) {
        for (let tx = 0; tx < tiles.width; tx++) {
          if (tiles.hedge[ty * tiles.width + tx]) expected.push(`${(tx - world.maze.cols) * 0.5},${(ty - world.maze.rows) * 0.5}`);
        }
      }
      expect(hedgeBoxes()).toEqual(expected.sort());
    };
    const finishWave = (): void => {
      if (world.phase === 'ready') queueDirection(world, world.player.heading);
      world.lights.fill(false);
      const cell = cellIndex(world.maze.cols, Math.round(world.player.x), Math.round(world.player.y));
      world.lights[cell] = true;
      world.lightsLeft = 1;
      for (const moth of world.moths) {
        moth.state = 'nest';
        moth.releaseAt = 9999;
      }
      stepWorld(world, STEP);
      for (let i = 0; i < 300 && world.phase === 'rest'; i++) stepWorld(world, STEP);
      expect(world.phase).toBe('playing');
    };
    expectHedges();
    finishWave();
    expect(world.wave).toBe(2);
    expectHedges();
    finishWave();
    expect(world.wave).toBe(3);
    expectHedges();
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

  it('cuts the animation down under reduced motion, even as time passes', () => {
    const game = create(1, '3d');
    // Still in the ready phase: time passes, nothing walks, only animation could move.
    const still = JSON.stringify(scene(game, true).shapes());
    advance(game, 0.37);
    expect(JSON.stringify(scene(game, true).shapes())).toBe(still);
    expect(JSON.stringify(scene(game, false).shapes())).not.toBe(still);
  });

  it('has a 3D scene only in the 3D view', () => {
    expect(create(1, '3d').render3d).toBeTypeOf('function');
    expect(create(1, '2d').render3d).toBeUndefined();
    expect(create(1, '3d').render3d).toBeTypeOf('function');
  });
});

describe('2D details shared with the 3D view', () => {
  it('does not spread pop rings under reduced motion, in either view', () => {
    const world = createWorld(createRandom(1), 'facile');
    const layout = mazeLayout(world.maze.cols, world.maze.rows);
    const centre = cellCentre(layout, 2, 2);
    const radius2d = (reduced: boolean, t: number): number => {
      world.pops = [{ x: 2, y: 2, t, kind: 'light' }];
      const r = createRecordingRenderer({ ...meta.view, reducedMotion: reduced });
      drawScene(r, world, null);
      const ring = r.calls.find(
        (call) =>
          call.method === 'circle' &&
          Math.abs(call.args[0] - centre.x) < 1e-9 &&
          Math.abs(call.args[1] - centre.y) < 1e-9 &&
          call.args[4]?.stroke === 2.5,
      );
      if (!ring || ring.method !== 'circle') throw new Error('no pop ring drawn');
      return ring.args[2];
    };
    expect(radius2d(true, 0.05)).toBe(radius2d(true, 0.45));
    expect(radius2d(false, 0.05)).not.toBe(radius2d(false, 0.45));

    const view = createView3D(world);
    const radius3d = (reduced: boolean, t: number): number => {
      world.pops = [{ x: 2, y: 2, t, kind: 'bonus' }];
      const r3 = createRecordingRenderer3D({ ...meta.view, reducedMotion: reduced });
      view.draw(r3);
      const ring = r3.shapes('cylinder').find((s) => Math.abs(s.position[1] - 0.04) < 1e-6 && Math.abs(s.size[1] - 0.03) < 1e-6);
      if (!ring) throw new Error('no 3D pop ring drawn');
      return ring.size[0];
    };
    expect(radius3d(true, 0.05)).toBe(radius3d(true, 0.45));
    expect(radius3d(false, 0.05)).not.toBe(radius3d(false, 0.45));
  });

  it('draws light sparkles from convex pieces only', () => {
    const world = createWorld(createRandom(1), 'facile');
    const layout = mazeLayout(world.maze.cols, world.maze.rows);
    const actors = [...world.moths.map((m) => cellCentre(layout, m.x, m.y)), cellCentre(layout, world.player.x, world.player.y)];
    let centre: { x: number; y: number } | null = null;
    for (let cell = 0; cell < world.lights.length && !centre; cell++) {
      if (!world.lights[cell] || world.bonuses[cell]) continue;
      const c = cellCentre(layout, cell % world.maze.cols, Math.floor(cell / world.maze.cols));
      if (actors.every((a) => Math.hypot(a.x - c.x, a.y - c.y) > layout.cell * 1.5)) centre = c;
    }
    if (!centre) throw new Error('no isolated light');
    const r = createRecordingRenderer({ ...meta.view, reducedMotion: true });
    drawScene(r, world, null);
    const near = r.calls.filter(
      (call) =>
        call.method === 'poly' &&
        call.args[0].every((v, i) => Math.abs(v - (i % 2 === 0 ? centre!.x : centre!.y)) <= layout.cell * 0.6),
    );
    // One diamond through the hollows plus one triangle per point, never one
    // eight-point polygon whose hollows the fan would fill.
    expect(near.length).toBeGreaterThanOrEqual(5);
    for (const call of near) {
      if (call.method === 'poly') expect(call.args[0].length).toBeLessThanOrEqual(8);
    }
  });

  it('keeps every moth wing clearly apart from the lights and the hedges, in both themes', () => {
    const distance = (a: readonly number[], b: readonly number[]): number =>
      Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const theme of [testTheme, { ...testTheme, dark: !testTheme.dark }]) {
      const p = paletteFor(theme);
      // Rosalie is lilac, never the yellow of a light; Mira is teal, never the green of a hedge.
      expect(distance(p.mothWing.roamer, p.glow), 'roamer vs light').toBeGreaterThan(0.25);
      for (const hedge of p.hedge) {
        expect(distance(p.mothWing.lurker, hedge), 'lurker vs hedge').toBeGreaterThan(0.18);
      }
      expect(distance(p.mothWing.lurker, p.hedgeDark), 'lurker vs hedgeDark').toBeGreaterThan(0.15);
      // No two moths share a wing colour either.
      const kinds = ['keeper', 'tracker', 'roamer', 'lurker'] as const;
      for (let i = 0; i < kinds.length; i++) {
        for (let j = i + 1; j < kinds.length; j++) {
          expect(distance(p.mothWing[kinds[i]], p.mothWing[kinds[j]]), `${kinds[i]} vs ${kinds[j]}`).toBeGreaterThan(0.15);
        }
      }
    }
  });

  it('mixes the palette once per theme', () => {
    expect(paletteFor(testTheme)).toBe(paletteFor(testTheme));
    expect(paletteFor({ ...testTheme })).not.toBe(paletteFor(testTheme));
  });

  it('keeps every 2D text at least 12 CSS px at the real scale', () => {
    const game = create(1, '2d');
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    expect(r.texts()).toContain('z');
    const scale = Math.min(336 / VIEW.width, 494 / VIEW.height);
    for (const call of r.calls) {
      if (call.method === 'text') expect(call.args[3] * scale).toBeGreaterThanOrEqual(12);
    }
    game.dispose();
  });
});
