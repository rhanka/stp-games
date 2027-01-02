import type { FlatTable, FlatTools } from '../flat';
import { hex, LIP, sideAt, WIRE_GAUGE } from '../kit';
import { curve } from '../physics';
import table from '../tables/momotaro';
import type { Place } from '../tables/types';
import { CHEST, CUPS, friendPose, type FriendPose, gateDown, PARTY, PEACH, peachOpen, RELEASES, treasureX } from './momotaro.journey';
import { BAMBOO, BLUE, BLUSH, CREAM, DEEP, emblem, GOLD, INK, portrait, JADE, LEAF, PEEL, peach, RIM, river, WOOD } from './momotaro.paint';

export function momotaroFlat({ traced, placing }: FlatTools): Partial<FlatTable> {
  const place = placing();
  const ground = traced(river);
  const peachMark = traced((p) => peach(p, 0, 0, 0.7));
  const friends = PARTY.map((_, i) => traced((p) => portrait(p, i)));
  const pose: FriendPose = { x: 0, z: 0, direction: 0, gait: 0 };
  const animals = CUPS.map((_, i) => traced((p) => emblem(p, i, 0, 0, 0.49)));
  const path = table.parts.road.path;
  const climb = curve(path.slice(0, 7), 0.3);
  const open = curve(path.slice(4), 0.24).filter(([, y]) => y > LIP).slice(15);
  const edges = (points: typeof climb, width: (i: number) => number) => [-1, 1].map((side) =>
    points.map(([x, , z], i): Place => {
      const [nx, nz] = sideAt(points, i);
      return [x + nx * width(i) * side, z + nz * width(i) * side];
    }));
  const [left, right] = edges(climb, (i) => Math.max(0.55, 0.86 - i * 0.07));
  const wire = edges(open, () => WIRE_GAUGE);
  return {
    far: hex('9cb7b7'), around: DEEP, floor: BLUE, ink: INK,
    frame: WOOD, trim: RIM, shoulder: JADE, wall: RIM, target: PEEL, drop: PEEL, door: WOOD,
    bumper: PEEL, bumperTop: CREAM, sling: JADE, flipper: PEEL, band: GOLD, ramp: WOOD, wire: GOLD,
    hole: INK, spot: BLUSH, trail: GOLD,
    ground,
    drawRail(b, id) {
      if (id !== 'road') return false;
      for (let i = 1; i < climb.length; i++) {
        b.poly([...left[i - 1], ...right[i - 1], ...right[i], ...left[i]], WOOD);
        b.line(...left[i], ...right[i], 0.033, GOLD);
      }
      for (const edge of wire) for (let i = 1; i < edge.length; i++) b.line(...edge[i - 1], ...edge[i], 0.056, GOLD);
      for (let i = 1; i < open.length; i += 5) b.line(...wire[0][i], ...wire[1][i], 0.028, b.withAlpha(GOLD, 0.48));
      return true;
    },
    behind(b, view) {
      const x = view.wide ? -12 : 0;
      const z = view.wide ? 2.1 : -2.5;
      const scale = view.wide ? 1.17 : 1;
      const wash = hex('719d9f');
      const coast = hex('6c8780');
      b.poly([-60, z - 0.34, 60, z - 0.34, 60, z + 3.7, -60, z + 3.7], wash);
      b.poly([-60, z + 0.02, -11, z - 0.99, -6, z - 0.21, -0.5, z + 0.29,
        5, z - 0.26, 11.7, z - 0.73, 60, z - 0.35, 60, z + 0.58, -60, z + 0.58], coast);
      const brush = place(b, x, z, scale);
      // The carved landscape is above the cabinet in portrait and beside it in landscape.
      const at = (a: number, d: number, size: number, wide = size) => place(b, x + a * scale, z + d * scale, wide * scale, size * scale);
      brush.poly([-5.43, 2.5, -5.07, 1.58, -3.22, 1.21, -1.04, 1.58, -0.88, 2.54, -2.86, 2.83], JADE);
      brush.poly([1.42, 2.6, 1.55, 1.6, 3.88, 1.28, 5.5, 1.55, 5.24, 2.53, 3.39, 2.88], JADE);
      brush.poly([-2.06, 1.66, 3.17, 1.66, 3.17, 2.16, -2.06, 2.16], RIM);
      for (let i = 0; i < 6; i++) {
        const t = -5.5 + 0.24 * i;
        const tip = 0.14 + 0.22 * (i % 3);
        brush.poly([t - 0.09, 2.21, t + 0.02, 2.21, t + 0.29, tip, t + 0.2, tip], BAMBOO);
        for (const side of [-1, 1]) brush.poly([t + 0.14, tip + 0.55, t + side * 0.48, tip + 0.19, t + side * 0.38, tip + 0.53], LEAF);
      }
      const down = gateDown(view);
      brush.poly([2.92, 0.32, 5.2, 0.32, 5.26, 0.56, 2.86, 0.56], BLUE);
      for (const t of [2.97, 4.93]) brush.poly([t, 0.53, t + 0.18, 0.53, t + 0.18, 1.87, t, 1.87], RIM);
      if (down < 1) {
        const y = 1.74 - (1 - down) * 1.05;
        brush.poly([3.15, y, 4.93, y, 4.93, 1.75, 3.15, 1.75], WOOD);
      }
      const split = peachOpen(view);
      if (split === 0) peachMark(at(-3.7, 1.62, 0.78));
      else {
        b.disc(x + (-3.95 - 0.25 * split) * scale, z + 1.65 * scale, 0.5 * scale, PEEL);
        b.disc(x + (-3.22 + 0.26 * split) * scale, z + 1.61 * scale, 0.43 * scale, BLUSH);
      }
      if (view.step === 3) {
        const t = treasureX(view);
        place(b, x, z, scale).poly([t - 0.62, 0.82, t + 0.62, 0.82, t + 0.62, 1.4, t - 0.62, 1.4], WOOD);
        b.line(x + (t - 0.6) * scale, z + 0.83 * scale, x + (t + 0.6) * scale, z + 0.83 * scale, 0.11 * scale, GOLD);
        for (const d of [-1, 1]) b.disc(x + (t + d * 0.44) * scale, z + 1.45 * scale, 0.15 * scale, RIM);
      }
      for (let i = 0; i < friends.length; i++) {
        if (!friendPose(view, i, pose)) continue;
        const feet = 2.05 + 0.28 * (pose.z + 2.45) - (pose.gait === 1 ? 0.05 : 0);
        friends[i](at(pose.x * 1.11, feet, 1.02, pose.direction < 0 ? -0.94 : 0.94));
      }
      if (view.wide && view.step === 1) {
        const i = CUPS.findIndex(({ id }) => view.left(id) > 0);
        if (i >= 0) {
          b.disc(6.8, 3.2, 0.62, JADE);
          b.disc(6.8, 3.2, 0.62, GOLD, 0.066);
          animals[i](place(b, 6.8, 3.2, 0.94));
        }
      }
    },
    things(b, view) {
      if (view.on('peach')) peachMark(place(b, ...PEACH));
      if (view.step === 1) {
        const next = CUPS.find(({ id }) => view.left(id) > 0)?.id;
        CUPS.forEach(({ id, at: [x, z], r }, i) => {
          if (!view.on(id)) return;
          b.disc(x, z, r + 0.054, id === next ? GOLD : RIM, 0.072);
          b.disc(x, z - 0.91, 0.35, JADE);
          animals[i](place(b, x, z - 0.91, 0.63));
          for (const [[a, c], [u, v]] of RELEASES[i]) b.line(a, c, u, v, 0.046, GOLD);
        });
      }
      if (view.on('chest')) b.disc(...CHEST, 0.744, GOLD, 0.08);
    },
  };
}
