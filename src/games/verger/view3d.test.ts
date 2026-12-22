import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, tap } from '../../core/testing';
import { createRandom } from '../../core/random';
import type { MutableVec3 } from '../../gl3d/types';
import { pickCell, project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { LEVELS, levelById } from './levels';
import module from './index';
import { colOf, createRun, planSwap, rowOf, solveRun } from './rules';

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

  it('keeps every cell at least 44 CSS px at 336 x 494, back row included', () => {
    // The shell shows the 360 x 540 logical view at about 336 x 494 CSS px.
    const cssX = 336 / 360;
    const cssY = 494 / 540;
    let smallest = Infinity;
    let where = '';
    for (const level of LEVELS) {
      const game = create3d(level.id, 3);
      const { camera } = scene(game, true);
      const point = (wx: number, y: number, wz: number): [number, number] => {
        const out: MutableVec3 = [0, 0, 0];
        expect(project(camera!, wx, y, wz, out), `level ${level.id} ${wx},${y},${wz} -> ${out}`).toBe(true);
        return [out[0], out[1]];
      };
      for (let cell = 0; cell < level.cols * level.rows; cell++) {
        if (level.shape[rowOf(level, cell)][colOf(level, cell)] === '.') continue;
        const wx = colOf(level, cell) - (level.cols - 1) / 2;
        const wz = rowOf(level, cell) - (level.rows - 1) / 2;
        // Both the ground plane and the picking plane (y = 0.3) must satisfy
        // the contract; the back row is the smallest on the ground plane.
        for (const y of [0, 0.3]) {
        const [tl, tr, bl, br] = [
          point(wx - 0.5, y, wz - 0.5),
          point(wx + 0.5, y, wz - 0.5),
          point(wx - 0.5, y, wz + 0.5),
          point(wx + 0.5, y, wz + 0.5),
        ];
        const w = ((Math.hypot(tr[0] - tl[0], tr[1] - tl[1]) + Math.hypot(br[0] - bl[0], br[1] - bl[1])) / 2) * cssX;
        const h = ((Math.hypot(bl[0] - tl[0], bl[1] - tl[1]) + Math.hypot(br[0] - tr[0], br[1] - tr[1])) / 2) * cssY;
        if (Math.min(w, h) < smallest) {
          smallest = Math.min(w, h);
          where = `level ${level.id} cell ${cell} at y=${y}`;
        }
        }
      }
    }
    expect(smallest, where).toBeGreaterThanOrEqual(44);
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
});
