import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, STEP, tap } from '../../core/testing';
import { createRandom } from '../../core/random';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { boardGeom } from './layout';
import { FREE_LEVEL, type LevelDef, LEVELS } from './levels';
import module from './index';
import {
  adjacent, createRun, goalDone, hasPossibleMove, isRipe, type Placement, type Plan, planSwap, possibleMoves, type RunState, shuffleBoard, type Swap,
} from './rules';
import { fr } from './texts';
import { FRUIT_PICK_Y } from './view3d';

const { meta } = module;
const [SWAP, POP, FALL, SHUFFLE] = [0.16, 0.2, 0.26, 0.3];
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;

interface Seen {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}
type Point = readonly [x: number, y: number];

const placementsOf = (state: RunState): Placement[] =>
  state.fruit.flatMap((f, cell) =>
    f ? [{ id: f.id, cell, type: f.type, special: f.special, ripe: isRipe(state, f) }] : [],
  );

/** Where each fruit is in the picture `t` seconds after the swap, written from the rules alone. */
function picture(state: RunState, start: readonly Placement[], swap: Swap, plan: Plan, end: readonly Placement[], t: number, reduced: boolean): Seen[] {
  const { cols } = state;
  const at = (cell: number): Point => [(cell % cols) + 0.5, Math.floor(cell / cols) + 0.5];
  const rest = (list: readonly Placement[]): Seen[] => list.map((p) => ({ id: p.id, x: at(p.cell)[0], y: at(p.cell)[1] }));
  const between = (from: Point, to: Point, e: number): { x: number; y: number } => ({ x: from[0] + (to[0] - from[0]) * e, y: from[1] + (to[1] - from[1]) * e });
  const easeOut = (raw: number) => 1 - (1 - raw) ** 3;
  if (t < SWAP) {
    if (reduced) return rest(plan.stages[0].placementBefore);
    const other = (cell: number) => (cell === swap.a ? swap.b : cell === swap.b ? swap.a : cell);
    return start.map((p) => ({ id: p.id, ...between(at(p.cell), at(other(p.cell)), easeOut(t / SWAP)) }));
  }
  const stage = Math.floor((t - SWAP) / (POP + FALL));
  const inStage = t - SWAP - stage * (POP + FALL);
  if (stage >= plan.stages.length) {
    const last = new Map(plan.stages[plan.stages.length - 1].placementAfter.map((p) => [p.id, p.cell]));
    if (reduced) return rest(end);
    return end.map((p) => ({ id: p.id, ...between(at(last.get(p.id) as number), at(p.cell), easeOut(Math.min(1, inStage / SHUFFLE))) }));
  }
  const { placementBefore, placementAfter, cleared } = plan.stages[stage];
  if (inStage < POP) {
    // A gathered fruit fades: it is out of the picture for its last instants.
    const gone = reduced || 1 - easeOut(inStage / POP) <= 0.02;
    return rest(placementBefore.filter((p) => !gone || !cleared.includes(p.cell)));
  }
  if (reduced) return rest(placementAfter);
  const before = new Map(placementBefore.map((p) => [p.id, p.cell]));
  const segmentTop = (cell: number): number => (cell >= cols && state.playable[cell - cols] ? segmentTop(cell - cols) : cell);
  return placementAfter.map((p) => {
    const from = before.get(p.id);
    const top = segmentTop(p.cell);
    const fresh = placementAfter.filter((q) => !before.has(q.id) && segmentTop(q.cell) === top);
    const below = fresh.filter((q) => q.cell > p.cell).length;
    const origin: Point = from === undefined ? [at(p.cell)[0], at(top)[1] - 1 - below] : at(from);
    return { id: p.id, ...between(origin, at(p.cell), ((inStage - POP) / FALL) ** 2) };
  });
}

/** Centres of the fruits really drawn, in fractional cells, read from their shadows. */
function drawnCentres(game: GameInstance, level: LevelDef, vue: string, reducedMotion: boolean): Point[] {
  if (vue === '3d') {
    return createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game).shapes('shadow')
      .filter((s) => s.size[0] < 0.9)
      .map((s) => [s.position[0] - 0.05 + level.cols / 2, s.position[2] - 0.04 + level.rows / 2]);
  }
  const geom = boardGeom(level.cols, level.rows);
  const r = createRecordingRenderer({ ...meta.view, reducedMotion });
  game.render(r);
  return r.calls.flatMap((call) => {
    if (call.method !== 'rect' || Math.abs((call.args[5]?.radius ?? 0) - geom.cell * 0.07) > 1e-6) return [];
    return [[(call.args[0] - geom.originX) / geom.cell + 0.3, (call.args[1] - geom.originY) / geom.cell - 0.3] as const];
  });
}

const near = (p: Point, x: number, y: number) => Math.abs(p[0] - x) < 0.01 && Math.abs(p[1] - y) < 0.01;

describe('a press during a chain', () => {
  const checkPresses = (vue: string, levels: readonly LevelDef[], seedMax: number, free: boolean) => {
    const wrong: string[] = [];
    const count = { swaps: 0, taps: 0, dropped: 0, falling: 0, releasedAtRest: 0 };
    for (const level of levels) {
      const geom = boardGeom(level.cols, level.rows);
      for (let seed = 1; seed <= seedMax; seed++) {
        const random = createRandom(seed);
        const dice = createRandom(seed * 1000 + level.id);
        const state = createRun(level, random);
        const start = placementsOf(state);
        const moves = possibleMoves(state);
        const first = moves[Math.floor(dice() * moves.length)];
        const plan = planSwap(state, first, random, true) as Plan;
        if (goalDone(state)) continue;
        let total = SWAP + plan.stages.length * (POP + FALL);
        if (!hasPossibleMove(state)) {
          if (!shuffleBoard(state, random) || goalDone(state)) continue;
          total += SHUFFLE;
        }
        const end = placementsOf(state);

        const game = module.create(
          createTestContext({ seed, meta, options: free ? { mode: 'libre', vue } : { niveau: String(level.id), vue } }),
        );
        const camera = vue === '3d' ? createRecordingRenderer3D(meta.view).record(game).camera : null;
        const screen = (x: number, y: number): Point => {
          if (!camera) return [geom.originX + x * geom.cell, geom.originY + y * geom.cell];
          const out: MutableVec3 = [0, 0, 0];
          project(camera, x - level.cols / 2, FRUIT_PICK_Y, y - level.rows / 2, out);
          return [out[0], out[1]];
        };
        const centre = (cell: number) => screen((cell % level.cols) + 0.5, Math.floor(cell / level.cols) + 0.5);
        tap(game, ...centre(first.a));
        tap(game, ...centre(first.b));

        const steps = Math.floor((dice() * total) / STEP);
        const reduced = seed % 5 === 0;
        advance(game, steps * STEP);
        const seen = picture(state, start, first, plan, end, steps * STEP, reduced);
        const drawn = drawnCentres(game, level, vue, reduced);
        const label = `level ${level.id} seed ${seed} step ${steps}`;
        // The expected picture is the real one, fruit for fruit.
        expect(drawn.length, label).toBe(seen.length);
        expect(seen.filter((f) => !drawn.some((p) => near(p, f.x, f.y))), `${label} ${JSON.stringify(drawn.filter((p) => !seen.some((f) => near(p, f.x, f.y))))}`).toEqual([]);

        const [dx, dy] = DIRS[Math.floor(dice() * 4)];
        const isPlayable = (c: number, r: number) =>
          c >= 0 && r >= 0 && c < level.cols && r < level.rows && state.playable[r * level.cols + c];
        const starts = state.playable.flatMap((ok, cell) =>
          ok && isPlayable((cell % level.cols) + dx, Math.floor(cell / level.cols) + dy) ? [cell] : []);
        const cell = starts[Math.floor(dice() * starts.length)];
        const fx = (cell % level.cols) + 0.5 + (dice() - 0.5) * 0.7;
        const fy = Math.floor(cell / level.cols) + 0.5 + (dice() - 0.5) * 0.7;
        const under = (x: number, y: number): number => {
          const ids = seen.filter((f) => Math.abs(f.x - x) < 0.5 && Math.abs(f.y - y) < 0.5).map((f) => f.id);
          return ids.length === 1 ? ids[0] : -1;
        };
        const where = (id: number) => state.fruit.findIndex((f) => f?.id === id);
        const isTap = dice() < 0.25;
        const aId = under(fx, fy);
        let bId = under(fx + dx, fy + dy);

        const [x, y] = screen(fx, fy);
        const [u, v] = isTap ? [x + 3, y + 3] : screen(fx + dx, fy + dy);
        const held = Math.round((dice() * 0.4) / STEP);
        game.input({ type: 'pointer', phase: 'down', x, y });
        advance(game, (held >> 1) * STEP);
        game.input({ type: 'pointer', phase: 'move', x: u, y: v });
        advance(game, (held - (held >> 1)) * STEP);
        game.input({ type: 'pointer', phase: 'up', x: u, y: v });
        const toRest = Math.ceil(total / STEP + 1e-6) - steps - held;
        if (toRest > 0) advance(game, toRest * STEP);
        if (isTap) {
          // A second tap, at rest, tells which fruit the first one chose.
          const a = where(aId);
          const next = DIRS.map(([c, r]) => [(a % level.cols) + c, Math.floor(a / level.cols) + r] as const).find(([c, r]) => a >= 0 && isPlayable(c, r));
          const target = next ? next[1] * level.cols + next[0] : cell;
          bId = state.fruit[target]?.id ?? -1;
          tap(game, ...centre(target));
        }
        advance(game, 3 * STEP);
        // The fruits on the move, or shaken by a refusal, are the two that were played.
        const after = drawnCentres(game, level, vue, false);
        const played = state.fruit.flatMap((f, at) =>
          f && !after.some((p) => near(p, (at % level.cols) + 0.5, Math.floor(at / level.cols) + 0.5)) ? [f.id] : []);
        const expected = where(aId) >= 0 && where(bId) >= 0 && adjacent(state, where(aId), where(bId)) ? [aId, bId] : [];
        if ([...played].sort().join() !== [...expected].sort().join()) {
          wrong.push(`${label} held ${held} ${isTap ? 'tap' : 'swipe'}: seen ${aId},${bId} expected [${expected}] played [${played}]`);
        }
        if (expected.length === 0) {
          count.dropped++;
          advance(game, 0.3);
          if (free) {
            const r = createRecordingRenderer(meta.view);
            game.render(r);
            if (game.outcome.value || !r.texts().includes(fr.freeMoves)) {
              wrong.push(`${label}: free play changed when nothing was played`);
            }
          } else {
            const r = createRecordingRenderer(meta.view);
            game.render(r);
            if (!r.texts().includes(fr.movesLeft(state.movesLeft))) wrong.push(`${label}: a move was spent on nothing`);
          }
        } else if (isTap) count.taps++;
        else count.swaps++;
        if (seen.some((f) => Math.abs(f.y % 1 - 0.5) > 0.01)) count.falling++;
        if (toRest <= 0) count.releasedAtRest++;
      }
    }
    return { wrong, count };
  };

  it.each(['2d', '3d'])('plays the fruits drawn under the finger, or nothing, in %s', { timeout: 300_000 }, (vue) => {
    const { wrong, count } = checkPresses(vue, LEVELS, 80, false);
    expect(wrong, `${wrong.length} wrong, ${JSON.stringify(count)}`).toEqual([]);
    // The draw covers every case that matters.
    for (const [name, n] of Object.entries(count)) expect(n, `${name} ${JSON.stringify(count)}`).toBeGreaterThan(50);
  });

  it.each(['2d', '3d'])('plays the same presses in free mode, in %s', { timeout: 300_000 }, (vue) => {
    const { wrong, count } = checkPresses(vue, [FREE_LEVEL], 40, true);
    expect(wrong, `${wrong.length} wrong, ${JSON.stringify(count)}`).toEqual([]);
    for (const [name, n] of Object.entries(count)) {
      // A press released at rest is rare on one board; the adventure draw above covers it fully.
      expect(n, `${name} ${JSON.stringify(count)}`).toBeGreaterThan(name === 'releasedAtRest' ? 0 : 2);
    }
  });
});
