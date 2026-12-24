/** « The ball goes through »: neither in the rules nor in the picture, on every table that can be played. */
import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import { keepOut } from './cabinet';
import { BALLS } from './kit';
import { ARC, type Ball, compile, createSim, DISC, distance, GATE, type Sim } from './physics';
import { createRound } from './rules';
import { READY } from './tables/ready';
import { TABLES } from './tables';
import norseMyths from './tables/norse-myths';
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

it('meets a ball head-on just beyond the tip of the hammer, whose tip is wider than its axle', () => {
  const sim = createSim(compile(norseMyths, 'classic'));
  const f = sim.flippers[2];
  expect(f.tip).toBeGreaterThan(f.base);
  const ball = sim.add();
  const far = f.len + f.tip + ball.r - 0.02;
  Object.assign(ball, { x: f.x + f.ux * far, z: f.z + f.uz * far });
  const at = { x: ball.x, z: ball.z };
  keepOut([f], ball, at, 0);
  expect(Math.hypot(at.x - f.x - f.ux * f.len, at.z - f.z - f.uz * f.len)).toBeCloseTo(f.tip + ball.r, 6);
});

it('leaves a ball alone beside a flipper of an upper floor, which is not drawn', () => {
  const sim = createSim(compile(norseMyths, 'classic'));
  const [low] = sim.flippers;
  const ball = sim.add({ x: low.x + low.ux, z: low.z + low.uz });
  for (const [floor, of] of [[0, 0], [1, 1], [0, 1], [1, 0]]) {
    const at = { x: ball.x, z: ball.z };
    keepOut([{ ...low, floor: of }], { ...ball, floor }, at, 0);
    // Only the two of the lowest floor meet.
    expect(at.x !== ball.x || at.z !== ball.z, `ball on ${floor}, flipper on ${of}`).toBe(floor === 0 && of === 0);
  }
});

describe.each(tables)('%s', (_name, table) => {
  const drawn = compile(table, 'classic').flippers.flatMap(({ floor }, n) => (floor ? [] : [n]));
  it.each(drawn.flatMap((n) => (['rising', 'held', 'falling'] as const).map((motion) => [n, motion] as const)))('draws flipper %i, %s, beside the ball and on its right side, from its axle to its tip, at any moment between two steps', (n, motion) => {
    const round = createRound(compile(table, 'classic'), 4);
    const { sim } = round;
    const view = solidView(round);
    const scene = openScene('plain');
    const f = sim.flippers[n];
    /** Rests, or is held up. */
    const settle = () => {
      sim.balls.length = 0;
      sim.hold(f.side, motion !== 'rising');
      for (let i = 0; i < 40; i++) sim.step();
    };
    const met = { axle: 0, middle: 0, tip: 0 };
    let most = -9;
    for (const where of [0.08, 0.3, 0.6, 0.85, 0.97]) for (const over of [-1, 1]) for (const fast of [0, 14]) {
      settle();
      // On its surface, or a little before it: over it is towards the far end.
      const gap = f.base + (f.tip - f.base) * where + 0.36 + (fast ? 0.15 : 0.01);
      const up = f.ux > 0 ? -over : over;
      const [nx, nz] = [-f.uz * up, f.ux * up];
      const ball = sim.add({ x: f.x + f.ux * f.len * where + nx * gap, z: f.z + f.uz * f.len * where + nz * gap, vx: -nx * fast, vz: -nz * fast });
      sim.hold(f.side, motion !== 'falling');
      for (let i = 0; i < 9; i++) {
        view.before();
        sim.step();
        if (!sim.balls.includes(ball) || ball.rail || ball.hole) break;
        for (const share of [0, 0.5, 0.95]) {
          view.between(share * STEP);
          const paddles = placed(view, scene);
          const batch = scene.batches.find(({ mesh, translucent, count }) => BALLS.some((one) => one === mesh) && !translucent && count > 0)!;
          const m = paddles[`flipper ${f.len}`].find((one) => Math.hypot(one[3] - f.x, one[11] - f.z) < 0.01)!;
          const [px, pz] = [batch.data[3] - f.x, batch.data[11] - f.z];
          const along = px * m[0] + pz * m[8];
          const across = pz * m[0] - px * m[8];
          const t = Math.min(1, Math.max(0, along / f.len));
          const inside = ball.r + f.base + (f.tip - f.base) * t - Math.hypot(across, along - t * f.len);
          most = Math.max(most, inside);
          const real = (ball.z - f.z) * f.ux - (ball.x - f.x) * f.uz;
          const beyond = (ball.x - f.x) * f.ux + (ball.z - f.z) * f.uz;
          if (along < 0 || along > f.len || beyond < 0 || beyond > f.len) continue;
          if (inside > -0.3) met[t < 0.2 ? 'axle' : t > 0.8 ? 'tip' : 'middle']++;
          expect(across * real, `side at ${where} ${over} ${fast}, step ${i}`).toBeGreaterThan(0);
        }
      }
    }
    expect(Math.min(met.axle, met.middle, met.tip), JSON.stringify(met)).toBeGreaterThan(5);
    expect(most).toBeLessThan(0.01);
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

  it('has a body at both ends of every arc: a ball that is shot at them never comes on them', () => {
    const world = compile(table, 'classic');
    const wrong: string[] = [];
    for (const arc of world.solids) {
      if (arc.k !== ARC || arc.floor) continue;
      if (Math.hypot(arc.sx - arc.ex, arc.sz - arc.ez) < 1e-6) continue; // a whole circle
      for (const [ax, az] of [[arc.sx, arc.sz], [arc.ex, arc.ez]]) {
        const [x, z] = [arc.cx + ax * arc.r, arc.cz + az * arc.r];
        for (let turn = 0; turn < 24; turn++) for (const speed of [4, 14, 30]) {
          const { sim } = createRound(world, 1);
          const [dx, dz] = [Math.cos((turn * Math.PI) / 12), Math.sin((turn * Math.PI) / 12)];
          const [bx, bz] = [x + dx * 0.8, z + dz * 0.8];
          if (world.solids.some((s) => !s.floor && s.k !== GATE && distance(s, bx, bz) < 0.36)) continue;
          const ball = sim.add({ x: bx, z: bz, vx: -dx * speed, vz: -dz * speed });
          for (let i = 0; i < 30; i++) {
            sim.step();
            if (!sim.balls.includes(ball) || ball.rail || ball.hole) break;
            const gap = Math.hypot(ball.x - x, ball.z - z);
            if (gap < ball.r * 0.8) wrong.push(`${x.toFixed(2)} ${z.toFixed(2)} from ${turn * 15}°, ${speed}: ${gap.toFixed(2)}`);
          }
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
