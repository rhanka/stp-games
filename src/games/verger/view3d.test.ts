import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, tap } from '../../core/testing';
import { createRandom } from '../../core/random';
import type { MutableVec3 } from '../../gl3d/types';
import { pickCell, project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { boardGeom } from './layout';
import { createView3d, FRUIT_PICK_Y, PITCH } from './view3d';
import { LEVELS, levelById } from './levels';
import module from './index';
import { colOf, createRun, planSwap, possibleMoves, rowOf, solveRun, type Swap } from './rules';

const { meta } = module;

function create3d(levelId: number, seed: number): GameInstance {
  return module.create(createTestContext({ seed, meta, options: { niveau: String(levelId), vue: '3d' } }));
}

const scene = (game: GameInstance, reducedMotion = false) =>
  createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);

/** Logical point where a board cell's fruit appears in the 3D view. */
function shownPoint(game: GameInstance, levelId: number, cell: number): [number, number] {
  const level = levelById(levelId);
  const { camera } = scene(game, true);
  const out: MutableVec3 = [0, 0, 0];
  const ok = project(
    camera!,
    colOf(level, cell) - (level.cols - 1) / 2,
    0.3,
    rowOf(level, cell) - (level.rows - 1) / 2,
    out,
  );
  expect(ok).toBe(true);
  return [out[0], out[1]];
}

describe('3D view', () => {
  it('stays in budget and leaves the 2D overlay clear-free', () => {
    const game = create3d(1, 11);
    const recorded = scene(game);
    const { drawCalls, triangles, instances } = recorded.stats();
    expect(instances).toBeGreaterThan(0);
    expect(drawCalls).toBeLessThan(200);
    expect(triangles).toBeLessThanOrEqual(50_000);
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    expect(r.calls.some((call) => call.method === 'clear')).toBe(false);
    expect(r.calls.length).toBeGreaterThan(0);
  });

  it('stays within the triangle budget on every level, whatever the deal', () => {
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 12; seed++) {
        expect(scene(create3d(level.id, seed)).stats().triangles, `level ${level.id} seed ${seed}`).toBeLessThanOrEqual(50_000);
      }
    }
  });

  it('picks back every cell it projects', () => {
    const level = levelById(27);
    const game = create3d(27, 4);
    const { camera } = scene(game, true);
    const grid = { columns: level.cols, rows: level.rows, cell: 1, x: -level.cols / 2, z: -level.rows / 2, y: 0.3 };
    for (let cell = 0; cell < level.cols * level.rows; cell++) {
      if (!level.shape.flat().join('').split('')[cell] || level.shape[rowOf(level, cell)][colOf(level, cell)] === '.') continue;
      const [x, y] = shownPoint(game, 27, cell);
      expect(pickCell(camera!, x, y, grid)).toBe(cell);
    }
  });

  it('draws each fruit over its own cell, where the touch lands', () => {
    for (const levelId of [1, 27]) {
      const level = levelById(levelId);
      const game = create3d(levelId, 4);
      const recorded = scene(game, true);
      const { camera } = recorded;
      const parts = [...recorded.shapes('sphere'), ...recorded.shapes('cone')];
      expect(parts.length).toBeGreaterThan(0);
      const grid = { columns: level.cols, rows: level.rows, cell: 1, x: -level.cols / 2, z: -level.rows / 2, y: 0.3 };
      for (let cell = 0; cell < level.cols * level.rows; cell++) {
        if (level.shape[rowOf(level, cell)][colOf(level, cell)] === '.') continue;
        const wx = colOf(level, cell) - (level.cols - 1) / 2;
        const wz = rowOf(level, cell) - (level.rows - 1) / 2;
        let nearest = parts[0];
        let best = Infinity;
        for (const part of parts) {
          const d = Math.hypot(part.position[0] - wx, part.position[2] - wz);
          if (d < best) {
            best = d;
            nearest = part;
          }
        }
        expect(best, `level ${levelId} cell ${cell}`).toBeLessThanOrEqual(0.35);
        const out: MutableVec3 = [0, 0, 0];
        expect(project(camera!, nearest.position[0], nearest.position[1], nearest.position[2], out)).toBe(true);
        expect(pickCell(camera!, out[0], out[1], grid)).toBe(cell);
      }
    }
  });

  it('reads as 3D: the far row is about four fifths of the near row, every cell in frame', () => {
    let minRatio = Infinity;
    let maxRatio = 0;
    for (const level of LEVELS) {
      const game = create3d(level.id, 3);
      const { camera } = scene(game, true);
      const point = (wx: number, y: number, wz: number): [number, number] => {
        const out: MutableVec3 = [0, 0, 0];
        expect(project(camera!, wx, y, wz, out), `level ${level.id} ${wx},${y},${wz} -> ${out}`).toBe(true);
        return [out[0], out[1]];
      };
      let farWidth = 0;
      let farCount = 0;
      let nearWidth = 0;
      let nearCount = 0;
      for (let cell = 0; cell < level.cols * level.rows; cell++) {
        if (level.shape[rowOf(level, cell)][colOf(level, cell)] === '.') continue;
        const wx = colOf(level, cell) - (level.cols - 1) / 2;
        const wz = rowOf(level, cell) - (level.rows - 1) / 2;
        // Ground corners and fruit tops alike stay inside the camera.
        for (const y of [0, 0.95]) {
          point(wx - 0.5, y, wz - 0.5);
          point(wx + 0.5, y, wz - 0.5);
          point(wx - 0.5, y, wz + 0.5);
          point(wx + 0.5, y, wz + 0.5);
        }
        const [l, r] = [point(wx - 0.5, 0.3, wz), point(wx + 0.5, 0.3, wz)];
        const w = Math.hypot(r[0] - l[0], r[1] - l[1]);
        if (rowOf(level, cell) === 0) {
          farWidth += w;
          farCount++;
        } else if (rowOf(level, cell) === level.rows - 1) {
          nearWidth += w;
          nearCount++;
        }
      }
      const ratio = farWidth / farCount / (nearWidth / nearCount);
      minRatio = Math.min(minRatio, ratio);
      maxRatio = Math.max(maxRatio, ratio);
    }
    expect(minRatio, `far/near smallest ${minRatio}`).toBeGreaterThanOrEqual(0.72);
    expect(maxRatio, `far/near largest ${maxRatio}`).toBeLessThanOrEqual(0.88);
  });

  it('keeps the far row large enough to aim at on a phone', () => {
    const cssPerUnit = 494 / 540; // the shell's scale, see layout.ts
    for (const level of LEVELS) {
      const { camera } = scene(create3d(level.id, 3), true);
      const at = (x: number, z: number): MutableVec3 => {
        const out: MutableVec3 = [0, 0, 0];
        project(camera!, x, FRUIT_PICK_Y, z, out);
        return out;
      };
      const far = -level.rows / 2;
      const width = (at(0.5, far + 0.5)[0] - at(-0.5, far + 0.5)[0]) * cssPerUnit;
      const height = (at(0, far + 1)[1] - at(0, far)[1]) * cssPerUnit;
      expect(width, `level ${level.id} width`).toBeGreaterThanOrEqual(34);
      expect(height, `level ${level.id} height`).toBeGreaterThanOrEqual(27.5);
    }
  });

  it('keeps the seeds on the strawberry and the groove on the plum', () => {
    const level = levelById(1);
    const run = createRun(level, createRandom(4));
    const parts = (type: number) => {
      const view = createView3d({
        state: () => run,
        display: () => [{ id: 1, type, special: 'none', x: level.cols / 2, y: level.rows / 2, scale: 1, alpha: 1, ripe: false }],
        geom: () => boardGeom(level.cols, level.rows),
        selected: () => new Set(),
        cursor: () => -1,
        hint: () => new Set(),
        pressed: () => -1,
        crates: () => run.crate.map(() => 0),
      });
      const recorded = createRecordingRenderer3D(meta.view).record({ render3d: (r3) => view.draw(r3) });
      return (['sphere', 'cone', 'box', 'roundedBox', 'cylinder'] as const)
        .flatMap((kind) => recorded.shapes(kind))
        .filter((s) => s.position[1] > 0.1 && Math.hypot(s.position[0], s.position[2]) < 0.6);
    };
    const berry = parts(3);
    const body = berry.find((s) => s.shape === 'cone')!;
    const seeds = berry.filter((s) => s.shape === 'box' && s.size[0] < 0.1);
    expect(seeds.length).toBeGreaterThanOrEqual(3);
    for (const seed of seeds) {
      const offset = seed.position.map((v, i) => v - body.position[i]);
      const along = offset.reduce((sum, v, i) => sum + v * body.up[i], 0);
      const fromAxis = Math.hypot(...offset.map((v, i) => v - along * body.up[i]));
      const skin = (body.size[0] / 2) * (0.5 - along / body.size[1]);
      expect(Math.abs(fromAxis - skin), 'the seed sits on the skin').toBeLessThan(0.01);
    }
    // The groove is the plum's own oval, a hair larger and much thinner: no straight stick.
    const plum = parts(2);
    expect(plum.every((s) => s.shape === 'sphere')).toBe(true);
    const [skin, groove] = plum.filter((s) => Math.hypot(s.position[0], s.position[2]) < 0.01);
    expect(groove.position).toEqual(skin.position);
    expect(groove.up[1] / skin.up[1]).toBeGreaterThan(1);
    expect(groove.up[1] / skin.up[1]).toBeLessThan(1.1);
  });

  it('plays a round by tapping the projected fruits', { timeout: 120_000 }, () => {
    const levelId = 6;
    const random = createRandom(11);
    const mirrorState = createRun(levelById(levelId), random);
    const { won, swaps } = solveRun(mirrorState, random);
    expect(won).toBe(true);
    expect(swaps.length).toBeGreaterThan(2);
    const game = create3d(levelId, 11);
    for (const swap of swaps) {
      const [ax, ay] = shownPoint(game, levelId, swap.a);
      const [bx, by] = shownPoint(game, levelId, swap.b);
      tap(game, ax, ay);
      tap(game, bx, by);
      advance(game, 7);
      if (game.outcome.value) break;
    }
    advance(game, 2);
    expect(game.outcome.value?.result).toBe('won');
    expect(game.score.value).toBe(mirrorState.score);
  });

  it('marks the cell a drag is aiming at, before release', () => {
    const levelId = 1;
    const level = levelById(levelId);
    const game = create3d(levelId, 11);
    const a = 1 * level.cols + 1;
    const b = a + 1;
    const [ax, ay] = shownPoint(game, levelId, a);
    const [bx, by] = shownPoint(game, levelId, b);
    game.input({ type: 'pointer', phase: 'down', x: ax, y: ay });
    game.input({ type: 'pointer', phase: 'move', x: bx, y: by });
    const wx = colOf(level, b) - (level.cols - 1) / 2;
    const wz = rowOf(level, b) - (level.rows - 1) / 2;
    const marks = scene(game, true)
      .shapes('roundedBox')
      .filter(
        (s) =>
          Math.abs(s.position[0] - wx) < 0.02 && Math.abs(s.position[1] - 0.21) < 0.02 && Math.abs(s.position[2] - wz) < 0.02,
      );
    expect(marks.length, `wx=${wx} wz=${wz}`).toBeGreaterThan(0);
  });

  it('shows the end of an animation at once under reduced motion', () => {
    const levelId = 6;
    const random = createRandom(11);
    const mirrorState = createRun(levelById(levelId), random);
    const { swaps } = solveRun(mirrorState, random);
    const game = create3d(levelId, 11);
    const first = swaps[0];
    // The mirrored first plan tells us when its last fall starts.
    const planRandom = createRandom(11);
    const planState = createRun(levelById(levelId), planRandom);
    const plan = planSwap(planState, first, planRandom) as NonNullable<ReturnType<typeof planSwap>>;
    const lastFallStart = 0.16 + plan.stages.length * 0.2 + (plan.stages.length - 1) * 0.26;
    const [ax, ay] = shownPoint(game, levelId, first.a);
    const [bx, by] = shownPoint(game, levelId, first.b);
    tap(game, ax, ay);
    tap(game, bx, by);
    advance(game, lastFallStart + 0.05);
    const positions = (reducedMotion: boolean) =>
      scene(game, reducedMotion)
        .shapes('sphere')
        .map((s) => s.position.map((v) => Math.round(v * 1000)).join(','))
        .sort();
    const duringFall = positions(true);
    // Once the fall ends, normal motion rests on exactly those positions.
    advance(game, 0.3);
    expect(positions(false)).toEqual(duringFall);
  });

  it('picks back every projected cell through the view, fruit volume included', () => {
    for (const levelId of [1, 16, 27]) {
      const level = levelById(levelId);
      const run = createRun(level, createRandom(4));
      const view = createView3d({
        state: () => run,
        display: () => [],
        geom: () => boardGeom(level.cols, level.rows),
        selected: () => new Set(),
        cursor: () => -1,
        hint: () => new Set(),
        pressed: () => -1,
      });
      const projectAt = (wx: number, wz: number): [number, number] => {
        const out: MutableVec3 = [0, 0, 0];
        expect(project(view.camera, wx, FRUIT_PICK_Y, wz, out)).toBe(true);
        return [out[0], out[1]];
      };
      for (let cell = 0; cell < level.cols * level.rows; cell++) {
        if (level.shape[rowOf(level, cell)][colOf(level, cell)] === '.') continue;
        const wx = colOf(level, cell) - (level.cols - 1) / 2;
        const wz = rowOf(level, cell) - (level.rows - 1) / 2;
        const [x, y] = projectAt(wx, wz);
        expect(view.cellAtPoint(x, y), `level ${levelId} cell ${cell}`).toBe(cell);
      }
      // A touch just past the board edge is helped onto the nearest fruit.
      const row = Math.floor(level.rows / 2);
      const edgeCell = row * level.cols;
      if (level.shape[row][0] !== '.') {
        const wz = row - (level.rows - 1) / 2;
        const [x, y] = projectAt(-level.cols / 2 + 0.5 - 0.64, wz);
        expect(view.cellAtPoint(x, y), `level ${levelId} edge assist`).toBe(edgeCell);
      }
    }
  });

  it('changes crates when the harvest lands, not at the start of the swap, and marks ripe fruit in 3D', () => {
    const findFirstSwap = (
      levelId: number,
      pick: (plan: NonNullable<ReturnType<typeof planSwap>>, layersBefore: readonly number[]) => number,
    ): { seed: number; swap: Swap; cell: number } | null => {
      for (let seed = 1; seed <= 30; seed++) {
        const probeRandom = createRandom(seed);
        const probe = createRun(levelById(levelId), probeRandom);
        for (const move of possibleMoves(probe)) {
          const random = createRandom(seed);
          const state = createRun(levelById(levelId), random);
          const layersBefore = [...state.crate];
          const plan = planSwap(state, move, random, true);
          if (!plan) continue;
          const cell = pick(plan, layersBefore);
          if (cell >= 0) return { seed, swap: move, cell };
        }
      }
      return null;
    };
    const playSwap = (levelId: number, seed: number, swap: Swap) => {
      const game = create3d(levelId, seed);
      const [ax, ay] = shownPoint(game, levelId, swap.a);
      const [bx, by] = shownPoint(game, levelId, swap.b);
      tap(game, ax, ay);
      tap(game, bx, by);
      return game;
    };
    const centreOf = (levelId: number, cell: number) => {
      const level = levelById(levelId);
      return [colOf(level, cell) - (level.cols - 1) / 2, rowOf(level, cell) - (level.rows - 1) / 2] as const;
    };

    const crateCase = findFirstSwap(3, (plan, layersBefore) =>
      plan.stages[0].cratesBrokenAt.find((cell) => layersBefore[cell] === 1) ?? -1,
    );
    expect(crateCase, 'a swap freeing a one-layer crate should exist').not.toBeNull();
    const crateGame = playSwap(3, crateCase!.seed, crateCase!.swap);
    const [cwx, cwz] = centreOf(3, crateCase!.cell);
    const rimBoxes = (game: GameInstance) =>
      scene(game, true)
        .shapes('box')
        .filter(
          (s) =>
            Math.abs(s.position[0] - cwx) <= 0.5 &&
            Math.abs(s.position[2] - cwz) <= 0.5 &&
            s.size[0] >= 0.9 &&
            s.position[1] > 0.03 &&
            s.position[1] < 0.7,
        );
    advance(crateGame, 0.08); // the swap is running, the harvest is not gathered yet
    expect(rimBoxes(crateGame).length, 'crate still standing during the swap').toBeGreaterThan(0);
    advance(crateGame, 0.35); // harvest gathered: the crate is gone
    expect(rimBoxes(crateGame).length, 'crate gone once the harvest lands').toBe(0);

    // Ripe marks: on a ripening level, aged fruits carry the small gold box
    // above their volume; fresh fruits do not.
    const ripeLevel = levelById(4);
    const ripeRun = createRun(ripeLevel, createRandom(4));
    ripeRun.fruit.forEach((f, cell) => {
      if (f && cell % 3 === 0) f.born = -99;
    });
    const ripeCells = ripeRun.fruit.flatMap((f, cell) => (f && f.born < 0 ? [cell] : []));
    expect(ripeCells.length).toBeGreaterThan(0);
    const ripeView = createView3d({
      state: () => ripeRun,
      display: () =>
        ripeRun.fruit.flatMap((f, cell) =>
          f
            ? [{
                id: f.id,
                type: f.type,
                special: f.special,
                x: colOf(ripeRun, cell) + 0.5,
                y: rowOf(ripeRun, cell) + 0.5,
                scale: 1,
                alpha: 1,
                ripe: f.born < 0,
              }]
            : [],
        ),
      geom: () => boardGeom(ripeRun.cols, ripeRun.rows),
      selected: () => new Set(),
      cursor: () => -1,
      hint: () => new Set(),
      pressed: () => -1,
      crates: () => ripeRun.crate.map(() => 0),
    });
    const recorded = createRecordingRenderer3D(meta.view).record({ render3d: (r3) => ripeView.draw(r3) });
    const marks = recorded
      .shapes('roundedBox')
      .filter((s) => s.position[1] > 0.7 && s.size[0] < 0.3 && s.size[1] < 0.1);
    expect(marks.length).toBe(ripeCells.length);
    for (const cell of ripeCells) {
      const wx = colOf(ripeRun, cell) - (ripeRun.cols - 1) / 2;
      const wz = rowOf(ripeRun, cell) - (ripeRun.rows - 1) / 2;
      expect(marks.some((s) => Math.hypot(s.position[0] - (wx + 0.3), s.position[2] - (wz + 0.14)) < 0.15)).toBe(true);
    }
  });

  it('gives each of the six fruits a different silhouette, grey included', () => {
    const signatures = new Map<number, string>();
    for (let type = 0; type < 6; type++) {
      const level = LEVELS.find((l) => l.fruitTypes.includes(type)) as (typeof LEVELS)[number];
      const game = create3d(level.id, 3);
      const recorded = scene(game, true);
      const mirror = createRun(levelById(level.id), createRandom(3));
      const cell = mirror.fruit.findIndex((f) => f?.type === type);
      expect(cell, `fruit type ${type} is dealt somewhere`).toBeGreaterThanOrEqual(0);
      const wx = colOf(level, cell) - (level.cols - 1) / 2;
      const wz = rowOf(level, cell) - (level.rows - 1) / 2;
      const parts = (['sphere', 'cone', 'cylinder', 'box'] as const).flatMap((kind) => recorded.shapes(kind));
      // The fruit's own parts only: no slab or crate timber (wide, low), no marks.
      const mine = parts.filter(
        (part) =>
          Math.hypot(part.position[0] - wx, part.position[2] - wz) <= 0.45 &&
          part.position[1] > 0.05 &&
          part.size[0] <= 0.8 &&
          part.size[1] <= 0.85 &&
          part.size[2] <= 0.8,
      );
      expect(mine.length, `fruit type ${type} has parts`).toBeGreaterThan(0);
      const bounds = [Infinity, Infinity, Infinity];
      const top = [-Infinity, -Infinity, -Infinity];
      for (const part of mine) {
        for (let axis = 0; axis < 3; axis++) {
          bounds[axis] = Math.min(bounds[axis], part.position[axis] - part.size[axis] / 2);
          top[axis] = Math.max(top[axis], part.position[axis] + part.size[axis] / 2);
        }
      }
      const w = top[0] - bounds[0];
      const h = top[1] - bounds[1];
      const d = top[2] - bounds[2];
      // Screen height at the camera's pitch folds height and depth together;
      // the part count separates near twins (apple and plum) as grey would.
      const screenH = h * Math.cos(PITCH) + d * Math.sin(PITCH);
      signatures.set(type, `${Math.round(w * 20)}/${Math.round(screenH * 20)}/${mine.length}`);
    }
    expect(new Set(signatures.values()).size, [...signatures.entries()].map(([t, s]) => `${t}:${s}`).join(' ')).toBe(6);
  });
});
