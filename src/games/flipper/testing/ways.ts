/** What the drawing of a table leaves to the ball: its ways on the floor, and the eye of the player. For tests only. */
import { createRandom } from '../../../core/random';
import { STEP } from '../../../core/testing';
import type { Level } from '../../../gl3d/quality';
import { lensFor } from '../../../gl3d/stage';
import { compile, type Sim } from '../physics';
import { createRound } from '../rules';
import type { Table } from '../tables/types';
import { solidView } from './parts';
import { apart, drawn, onFloor, openScene } from './space';

const open = (table: Table) => {
  const round = createRound(compile(table, 'classic'), 11);
  return { round, sim: round.sim, view: solidView(round) };
};
/** A ball always in play, launched and played at random. */
function roll(sim: Sim, updates: number, see: (i: number) => void) {
  const random = createRandom(5);
  for (let i = 0; i < updates; i++) {
    if (i % 20 === 0) sim.hold(random() < 0.5 ? -1 : 1, random() < 0.5);
    if (sim.balls.length === 0) sim.add();
    if (i % 40 === 0) sim.launch(0.6 + 0.4 * random());
    sim.step();
    see(i);
  }
}

/** What hangs over a ball starts here: it must leave its top free, for a cap of steel would come up through it. */
const OVER = 0.46;
/** Places where a ball that rolls would go through something that is drawn, or under something that is too low. `turns`: where a thing is there to be turned by the ball, `since` seconds after
 * one came out of a rail. */
export function crossed(table: Table, level: Level, turns = (_x: number, _z: number, _since: number) => false) {
  const { view, sim, round } = open(table);
  const near = onFloor(drawn(view, openScene(level)), 0.12, 0.75, 0.4);
  const first = [...sim.on];
  const seen = new Set<string>();
  const wrong: string[] = [];
  let since = Infinity;
  roll(sim, 24_000, () => {
    since = sim.events.some(({ type }) => type === 'arrive') ? 0 : since + STEP;
    for (const { x, z, rail, hole, r } of sim.balls) {
      const key = `${Math.round(x * 5)} ${Math.round(z * 5)}`;
      // The flippers and the ropes of the slings come to the ball.
      if (rail || hole || z > 14 || turns(x, z, since) || seen.has(key) || sim.on.some((on, at) => on !== first[at])) continue;
      seen.add(key);
      for (const t of near(x, z)) {
        const gap = apart(t, x, r, z);
        const over = Math.min(t[1], t[4], t[7]) > OVER;
        if (gap < r - (over ? 0.07 : 0.13)) wrong.push(`${x.toFixed(2)} ${z.toFixed(2)}: ${gap.toFixed(2)}${over ? ' over it' : ''}`);
      }
    }
  });
  return { over: round.over, places: seen.size, wrong };
}

/** Places where the middle of the ball is behind something, and those of them that are at the flippers: there the player must see it. `low`: from the lowest camera of a wide screen. */
export function hidden(table: Table, level: Level, low = false) {
  const { view, sim } = open(table);
  // As the camera of view3d.ts sees them: across, up, and one over the distance, that grows towards the eye.
  const [pitch, turned] = [((low ? 34 : 52) * Math.PI) / 180, 11];
  const lens = lensFor(low ? 0.46 : 0.66, 22, pitch);
  const seen = (x: number, y: number, z: number) => {
    const back = (z - turned) * Math.cos(pitch) + y * Math.sin(pitch);
    const near = 1 / (1 - lens * back);
    return [x * near, (y * Math.cos(pitch) - (z - turned) * Math.sin(pitch)) * near, near];
  };
  const cells = new Map<string, number[][]>();
  for (const t of drawn(view, openScene(level))) {
    const s = [seen(t[0], t[1], t[2]), seen(t[3], t[4], t[5]), seen(t[6], t[7], t[8])];
    const [x0, x1, y0, y1] = [0, 1].flatMap((axis) => [Math.min(...s.map((p) => p[axis])), Math.max(...s.map((p) => p[axis]))]).map(Math.floor);
    if (x1 < -7 || x0 > 7) continue;
    for (let i = Math.max(-7, x0); i <= Math.min(7, x1); i++) for (let j = y0; j <= y1; j++) {
      const list = cells.get(`${i} ${j}`);
      if (list) list.push(s.flat());
      else cells.set(`${i} ${j}`, [s.flat()]);
    }
  }
  const behind = ([x, y, near]: number[]) => (cells.get(`${Math.floor(x)} ${Math.floor(y)}`) ?? []).some(([ax, ay, an, bx, by, bn, cx, cy, cn]) => {
    const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d;
    const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / d;
    return u >= 0 && v >= 0 && u + v <= 1 && an + u * (bn - an) + v * (cn - an) > near;
  });
  const places: { x: number; y: number; z: number; rail: boolean }[] = [];
  for (const { part, pts } of sim.world.rails) if (!part.def.ride) for (const [x, y, z] of pts) places.push({ x, y: y + 0.3, z, rail: true });
  sim.balls.length = 0;
  roll(sim, 12_000, (i) => {
    if (i % 6 === 0) for (const { x, z, r, rail, hole } of sim.balls) if (!rail && !hole) places.push({ x, y: r, z, rail: false });
  });
  const lost: string[] = [];
  let count = 0;
  for (const { x, y, z, rail } of places) {
    // The point of the ball that is nearest to the eye.
    if (!behind(seen(x, y + 0.35 * Math.sin(pitch), z + 0.35 * Math.cos(pitch)))) continue;
    count++;
    if (!rail && z > 16.4 && z < 19.6 && x < 4.2) lost.push(`${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`);
  }
  return { places: places.length, behind: count, lost };
}
