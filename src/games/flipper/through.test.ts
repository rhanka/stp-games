/** « The ball goes through »: neither in the rules nor in the picture, on every table that can be played. */
import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import { INSTANCE_FLOATS } from '../../gl3d/scene';
import { BALLS } from './kit';
import { ARC, type Ball, compile, DISC, distance, GATE, type Sim } from './physics';
import { createRound } from './rules';
import { READY } from './tables/ready';
import { TABLES } from './tables';
import { solidView } from './testing/parts';
import { openScene, placed } from './testing/space';

const tables = Object.entries(TABLES).filter(([, { id }]) => READY.some(({ value }) => value === id));

/** A player who strikes when the ball is over a flipper. */
function player(sim: Sim, seed: number) {
  const random = createRandom(seed);
  const held = [0, 0];
  return (i: number) => {
    if (i % 30 === 0) sim.launch(0.4 + 0.6 * random());
    const [ball] = sim.balls;
    for (const n of [0, 1] as const) {
      const { x, z, side } = sim.flippers[n];
      if (held[n] > 0) {
        if (--held[n] === 0) sim.hold(side, false);
      } else if (ball && !ball.rail && Math.hypot(ball.x - x + side * 1.4, ball.z - z - 0.4) < 1.1 && random() < 0.35) {
        sim.hold(side, true);
        held[n] = 14;
      }
    }
  };
}

it('knows the tables that can be played', () => expect(tables.length).toBe(READY.length));

describe.each(tables)('%s', (_name, table) => {
  it('draws no flipper inside the ball, nor on its other side, at any moment between two steps', () => {
    const round = createRound(compile(table, 'classic'), 4);
    const { sim } = round;
    const view = solidView(round);
    const scene = openScene('plain');
    const play = player(sim, 7);
    let [shots, most] = [0, 0];
    for (let i = 0; i < 9000 && shots < 250; i++) {
      round.save = 9;
      play(i);
      view.before();
      round.update();
      view.see();
      view.update(STEP);
      const [ball] = sim.balls;
      if (!ball || ball.rail || ball.hole) continue;
      const f = sim.flippers.find(({ x, z, w, floor }) => w > 1 && floor === ball.floor && Math.hypot(ball.x - x, ball.z - z) < 3.2);
      if (!f) continue;
      shots++;
      for (const share of [0, 0.5, 0.95]) {
        view.between(share * STEP);
        const paddles = placed(view, scene);
        const batch = scene.batches.find(({ mesh, translucent, count }) => BALLS.some((one) => one === mesh) && !translucent && count > 0)!;
        const [bx, bz] = [batch.data[3], batch.data[11]];
        const m = paddles[`flipper ${f.len}`].find((one) => Math.hypot(one[3] - f.x, one[11] - f.z) < 0.01)!;
        const [px, pz] = [bx - f.x, bz - f.z];
        const along = px * m[0] + pz * m[8];
        const across = pz * m[0] - px * m[8];
        const t = Math.min(1, Math.max(0, along / f.len));
        most = Math.max(most, ball.r + f.base + (f.tip - f.base) * t - Math.hypot(across, along - t * f.len));
        const real = (ball.z - f.z) * f.ux - (ball.x - f.x) * f.uz;
        const beyond = (ball.x - f.x) * f.ux + (ball.z - f.z) * f.uz;
        if (along > 0 && along < f.len && beyond > 0 && beyond < f.len) expect(across * real, `side at ${i}`).toBeGreaterThan(0);
      }
    }
    expect(shots).toBeGreaterThan(30);
    expect(most).toBeLessThan(0.05);
  });

  it('lets no ball cross a wall, an arc, a post or a flap in the rules', () => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const world = compile(table, (['calm', 'classic', 'quick'] as const)[seed % 3]);
      const round = createRound(world, seed);
      const { sim } = round;
      const play = player(sim, seed);
      for (let i = 0; i < 7200; i++) {
        round.save = 9;
        play(i);
        const [last] = sim.balls;
        const from: Ball | undefined = last && { ...last };
        round.update();
        const [ball] = sim.balls;
        if (!ball || ball !== last || ball.rail || from.rail || ball.hole || from.hole || ball.floor !== from.floor) continue;
        for (const s of world.solids) {
          if (s.floor !== ball.floor || s.k === GATE || (s.part && !sim.on[s.part.index])) continue;
          // The middle of the ball never comes on what it bounces on: it cannot pass to the other side. An end of an arc is judged by the walls beside it.
          if (s.k === ARC && !facing(s, ball)) continue;
          const gap = distance(s, ball.x, ball.z) + (s.k === DISC ? 0 : s.r * +(s.k !== ARC));
          if (gap < ball.r / 2) wrong.push(`${s.part?.id ?? s.k} ${ball.x.toFixed(2)} ${ball.z.toFixed(2)}: ${gap.toFixed(2)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

/** In front of an arc, and not at its very end. */
function facing({ cx, cz, r, sx, sz, ex, ez }: { cx: number; cz: number; r: number; sx: number; sz: number; ex: number; ez: number }, { x, z }: Ball) {
  const [nx, nz] = [x - cx, z - cz];
  return sx * nz - sz * nx <= -0.4 * r && ex * nz - ez * nx >= 0.4 * r;
}
