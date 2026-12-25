import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, press, STEP, testTheme } from '../../core/testing';
import type { Color } from '../../gl/types';
import type { MutableVec3 } from '../../gl3d/types';
import { pickGround, project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { prepareCover } from '../../shell/catalogue/cover';
import module from './index';
import { cellCentre, FIELD_HEIGHT, HEDGE, HUD_HEIGHT, mazeLayout, padButton, UPRIGHT, VIEW } from './layout';
import { cellIndex, createWorld, isOpen, LEVELS, queueDirection, stepWorld, type LevelId, type Maze, type World } from './rules';
import night from './parts/foret';
import type { Skin } from './skin';
import { drawScene, paletteFor } from './view';
import { createView3D, gardenCamera, HEIGHTS, LIGHT_HEIGHT } from './view3d';

const { meta } = module;
const create = (seed: number, vue: string, niveau = 'facile') =>
  module.create(createTestContext({ seed, meta, options: { vue, niveau } }));
const scene = (game: GameInstance, reducedMotion = false) =>
  createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);

const LEVEL_IDS = Object.keys(LEVELS) as LevelId[];
/** CSS pixels of a unit of the view, on the phone of the browser check. */
const CSS = 329 / VIEW.width;

/** A box seen from above, in cells: the centres of the cells have integer coordinates. */
interface Box { x: number; y: number; width: number; height: number }

/** The hedges drawn have to stand on every shut side of a cell, and leave the same free way on both sides of every centre. */
function expectHedges(maze: Maze, boxes: readonly Box[]): void {
  const covered = (x: number, y: number) =>
    boxes.some((box) => x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height);
  const free = 0.5 - HEDGE / 2 - 0.02;
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      const where = `cell ${col},${row}`;
      for (const [x, y] of [[0, 0], [-free, -free], [free, -free], [-free, free], [free, free]]) {
        expect(covered(col + x, row + y), where).toBe(false);
      }
      for (const [dir, x, y] of [['right', 1, 0], ['down', 0, 1], ['left', -1, 0], ['up', 0, -1]] as const) {
        for (const aside of [-free, 0, free]) {
          expect(covered(col + x / 2 + y * aside, row + y / 2 + x * aside), `${where} ${dir}`).toBe(!isOpen(maze, col, row, dir));
        }
      }
    }
  }
}

const same = (a: Color, b: Color) => a.every((value, i) => Math.abs(value - b[i]) < 1e-5);

/** The hedges of the 2D view. */
function hedges2d(world: World): Box[] {
  const r = createRecordingRenderer(meta.view);
  drawScene(r, world, null);
  const layout = mazeLayout(world.maze.cols, world.maze.rows);
  const first = cellCentre(layout, 0, 0);
  return r.calls.flatMap((call) => {
    if (call.method !== 'rect' || !same(call.args[4], paletteFor(testTheme).hedgeDark)) return [];
    const [x, y, width, height] = call.args;
    return [{ x: (x - first.x) / layout.cell, y: (y - first.y) / layout.cell, width: width / layout.cell, height: height / layout.cell }];
  });
}

/** The hedges of the 3D view, by default of one that was just made. */
function hedges3d(world: World, view = createView3D(world), r3 = createRecordingRenderer3D(meta.view), skin: Skin | null = null): Box[] {
  view.draw(r3);
  return r3.shapes('box').flatMap(({ position, size, color }) => {
    if (!same(color, paletteFor(r3.theme, skin).hedgeDark) || Math.abs(position[1] + size[1] / 2 - HEIGHTS.body) > 1e-5) return [];
    const [x, y] = [position[0] + (world.maze.cols - 1) / 2, position[2] + (world.maze.rows - 1) / 2];
    return [{ x: x - size[0] / 2, y: y - size[2] / 2, width: size[0], height: size[2] }];
  });
}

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

/** Gathers the last light of a wave, then waits for the next garden to open. */
function nextWave(world: World): void {
  if (world.phase === 'ready') queueDirection(world, world.player.heading);
  world.lights.fill(false);
  world.lights[cellIndex(world.maze.cols, Math.round(world.player.x), Math.round(world.player.y))] = true;
  world.lightsLeft = 1;
  stepWorld(world, STEP);
  for (let i = 0; i < 300 && world.phase === 'rest'; i++) stepWorld(world, STEP);
  expect(world.phase).toBe('playing');
}

describe('3D view', () => {
  it.each([['garden', null], ['night forest', night]])('shows each wave of the %s on the view and the screen that a round keeps, then after another theme and another frame', (_, skin) => {
    const r3 = createRecordingRenderer3D(meta.view);
    const gardens = () => r3.batches.filter(({ shape, count }) => shape === 'still' && count > 0);
    // The second round has the renderer of the first, as when a player starts again.
    for (const seed of [1, 2]) {
      const world = createWorld(createRandom(seed), 'moyen');
      const view = createView3D(world, skin);
      for (let wave = 1; wave <= 3; wave++) {
        expect(world.wave).toBe(wave);
        expectHedges(world.maze, hedges3d(world, view, r3, skin));
        const kept = gardens();
        expectHedges(world.maze, hedges3d(world, view, r3, skin));
        expect(gardens().every((batch, i) => batch === kept[i])).toBe(true);
        if (wave < 3) nextWave(world);
      }
      // The trees of the night have the same colours in both themes: only their garden is made again.
      for (const [change, stay] of [[() => { r3.theme = darkTestTheme; }, skin ? 1 : 0], [() => view.fit(UPRIGHT), 0], [() => { r3.theme = testTheme; }, skin ? 1 : 0]] as const) {
        const before = gardens();
        change();
        expectHedges(world.maze, hedges3d(world, view, r3, skin));
        expect(gardens().filter((batch) => before.includes(batch))).toHaveLength(stay);
      }
    }
  });

  it('keeps the rules: the same requests give the same round in both views', () => {
    for (const seed of [1, 2, 3, 4]) {
      const rounds = ['2d', '3d'].map((vue) => {
        const game = create(seed, vue);
        // The first picture, on a device that is known: nobody has to wait.
        if (vue === '3d') createRecordingRenderer3D(VIEW).record(game);
        const story: unknown[] = [];
        play(game, 120, () => story.push(game.status.value, game.score.value));
        return { story, outcome: game.outcome.value };
      });
      expect(rounds[1].story.length).toBeGreaterThan(1000);
      expect(rounds[1]).toEqual(rounds[0]);
    }
  });

  it('draws the hedges of the rules in both views, wave after wave, with every corridor centred on its cells', () => {
    const world = createWorld(createRandom(1), 'moyen');
    for (let wave = 1; wave <= 3; wave++) {
      expect(world.wave).toBe(wave);
      expectHedges(world.maze, hedges2d(world));
      expectHedges(world.maze, hedges3d(world));
      if (wave === 3) break;
      nextWave(world);
    }
    for (const level of ['facile', 'difficile'] as const) {
      const other = createWorld(createRandom(3), level);
      expectHedges(other.maze, hedges2d(other));
      expectHedges(other.maze, hedges3d(other));
    }
  });

  it.each(LEVEL_IDS)('shows the whole garden of %s from a low camera, in perspective', (level) => {
    const { cols, rows } = LEVELS[level];
    const camera = gardenCamera(cols, rows);
    const shown = (x: number, y: number, z: number): MutableVec3 => {
      const out: MutableVec3 = [0, 0, 0];
      expect(project(camera, x, y, z, out)).toBe(true);
      return out;
    };
    const [x, z] = [(cols + HEDGE) / 2, (rows + HEDGE) / 2];
    for (const side of [-x, x]) {
      for (const depth of [-z, z]) {
        for (const height of [HEIGHTS.path, HEIGHTS.leaves]) {
          const [px, py] = shown(side, height, depth);
          expect(px).toBeGreaterThanOrEqual(0);
          expect(px).toBeLessThanOrEqual(VIEW.width);
          expect(py).toBeGreaterThanOrEqual(HUD_HEIGHT);
          expect(py).toBeLessThanOrEqual(FIELD_HEIGHT);
        }
      }
    }
    // The far end is narrower and higher on the screen: a flat map would show the same width everywhere. The eye went from 50 to 62 degrees for a
    // larger garden on a phone, where a child has to find small insects: these two floors are what still looks like volumes there.
    const across = (depth: number) => shown(x, 0, depth)[0] - shown(-x, 0, depth)[0];
    expect(across(z) / across(-z)).toBeGreaterThan(1.25);
    expect(shown(0, 0, -z)[1]).toBeLessThan(shown(0, 0, z)[1]);
    // The front of a hedge shows a good part of what its top does.
    const front = shown(0, HEIGHTS.path, 0)[1] - shown(0, HEIGHTS.leaves, 0)[1];
    const top = shown(0, HEIGHTS.leaves, HEDGE)[1] - shown(0, HEIGHTS.leaves, 0)[1];
    // At 62 degrees it is 0.68 of it: still a wall, and not a line on the ground.
    expect(front / top).toBeGreaterThan(0.65);
  });

  it.each(LEVEL_IDS)('hides no light and no moth of %s behind a hedge, and keeps them large enough', (level) => {
    const { cols, rows } = LEVELS[level];
    const camera = gardenCamera(cols, rows);
    const [at, over, aside]: MutableVec3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let row = 0; row < rows; row++) {
      const z = row - (rows - 1) / 2;
      for (const x of [-(cols - 1) / 2, 0, (cols - 1) / 2]) {
        // The heart of a light; moths fly higher. The ray to the eye has to be over the leaves before the hedge in front.
        project(camera, x, LIGHT_HEIGHT, z, at);
        expect(pickGround(camera, at[0], at[1], over, HEIGHTS.leaves)).toBe(true);
        expect(over[2] - z).toBeLessThan(0.5 - HEDGE / 2);
        project(camera, x + 0.34, LIGHT_HEIGHT, z, aside);
        expect((aside[0] - at[0]) * CSS).toBeGreaterThan(5);
      }
    }
  });

  it('never lays two surfaces of different colours at the same height', () => {
    for (const level of LEVEL_IDS) {
      const world = createWorld(createRandom(2), level);
      const r3 = createRecordingRenderer3D(meta.view);
      createView3D(world).draw(r3);
      const flat = r3.shapes('box')
        .filter(({ up, color }) => up[1] > 0.999 && color[3] === 1)
        .map(({ position: [x, y, z], size: [width, height, depth], color }) => ({
          left: x - width / 2, right: x + width / 2, back: z - depth / 2, front: z + depth / 2, top: y + height / 2, color,
        }))
        .sort((a, b) => a.top - b.top);
      expect(flat.length).toBeGreaterThan(50);
      const clashes: string[] = [];
      for (let i = 0; i < flat.length; i++) {
        for (let j = i + 1; j < flat.length && flat[j].top - flat[i].top < 0.005; j++) {
          const [a, b] = [flat[i], flat[j]];
          const apart = a.right < b.left + 1e-4 || b.right < a.left + 1e-4 || a.front < b.back + 1e-4 || b.front < a.back + 1e-4;
          if (!apart && !same(a.color, b.color)) clashes.push(`${level}: ${a.top.toFixed(3)} and ${b.top.toFixed(3)}`);
        }
      }
      expect(clashes).toEqual([]);
    }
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

  it('draws the HUD and the pads over the scene, without a clear', () => {
    const game = create(2, '3d');
    const r = createRecordingRenderer(meta.view);
    scene(game);
    game.render(r);
    expect(r.calls.some(({ method }) => method === 'clear')).toBe(false);
    expect(r.texts()).toContain('Vague 1/2');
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
  it('keeps the whole garden and its outer hedge inside the frame', () => {
    for (const level of LEVEL_IDS) {
      const world = createWorld(createRandom(1), level);
      const layout = mazeLayout(world.maze.cols, world.maze.rows);
      for (const { x, y, width, height } of hedges2d(world)) {
        const corner = cellCentre(layout, x, y);
        const opposite = cellCentre(layout, x + width, y + height);
        expect(corner.x).toBeGreaterThanOrEqual(0);
        expect(corner.y).toBeGreaterThanOrEqual(HUD_HEIGHT - 1e-6);
        expect(opposite.x).toBeLessThanOrEqual(VIEW.width);
        expect(opposite.y).toBeLessThanOrEqual(FIELD_HEIGHT);
      }
    }
  });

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

describe('picture of the catalogue', () => {
  it('shows the firefly and a whole moth, and cuts no other one', () => {
    const { game, area } = prepareCover(module);
    expect(game.outcome.value).toBeNull();
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    expect(area.x).toBeGreaterThanOrEqual(0);
    expect(area.y).toBeGreaterThanOrEqual(HUD_HEIGHT);
    expect(area.x + area.size).toBeLessThanOrEqual(VIEW.width);
    expect(area.y + area.size).toBeLessThanOrEqual(FIELD_HEIGHT);
    /** Whether what is drawn in these colours is wholly in the frame, wholly out of it, or cut. */
    const seen = (colors: readonly Color[]): 'in' | 'out' | 'cut' => {
      const [xs, ys]: number[][] = [[], []];
      for (const call of r.calls) {
        if (call.method === 'poly' && colors.some((color) => same(color, call.args[1]))) {
          if (call.args[0].every((value, i) => i % 2 === 0 || value < HUD_HEIGHT)) continue; // one of the lives
          call.args[0].forEach((value, i) => (i % 2 === 0 ? xs : ys).push(value));
        } else if (call.method === 'circle' && colors.some((color) => same(color, call.args[3]))) {
          const [x, y, radius] = call.args;
          if (y + radius < HUD_HEIGHT) continue; // one of the lives
          xs.push(x - radius, x + radius);
          ys.push(y - radius, y + radius);
        }
      }
      expect(xs.length).toBeGreaterThan(0);
      const inside = Math.min(...xs) >= area.x && Math.max(...xs) <= area.x + area.size
        && Math.min(...ys) >= area.y && Math.max(...ys) <= area.y + area.size;
      const outside = Math.min(...xs) > area.x + area.size || Math.max(...xs) < area.x
        || Math.min(...ys) > area.y + area.size || Math.max(...ys) < area.y;
      return inside ? 'in' : outside ? 'out' : 'cut';
    };
    const p = paletteFor(testTheme);
    expect(seen([p.fireflyBody, p.fireflyFace, p.fireflyDark])).toBe('in');
    const moths = (['roamer', 'keeper'] as const).map((kind) => seen([p.mothWing[kind], p.mothBody[kind], p.mothWingDark[kind]]));
    expect(moths).toContain('in');
    expect(moths).not.toContain('cut');
  });
});
