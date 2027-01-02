import type { FlatTable, FlatTools } from '../flat';
import { hex, LIP, sideAt, WIRE_GAUGE } from '../kit';
import { curve } from '../physics';
import table from '../tables/momotaro';
import type { Place } from '../tables/types';
import { CHEST, CUPS, gateDown, home, leafOpen, PEACH, peachOpen, RELEASES } from './momotaro.journey';
import { BAMBOO, BLUE, BLUSH, child, CREAM, DEEP, emblem, GOLD, INK, JADE, LEAF, PEEL, peach, RIM, river, WOOD } from './momotaro.paint';

export function momotaroFlat({ traced, placing }: FlatTools): Partial<FlatTable> {
  const place = placing();
  const ground = traced(river);
  const peachMark = traced((p) => peach(p, 0, 0, 0.7));
  const childMark = traced((p) => child(p, 0, 0, 0.78));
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
  return {    far: hex('81a5a2'), around: DEEP, floor: BLUE, ink: INK,
    frame: WOOD, trim: RIM, shoulder: JADE, wall: RIM, target: PEEL, drop: PEEL, door: WOOD,
    bumper: PEEL, bumperTop: CREAM, sling: JADE, flipper: PEEL, band: GOLD, ramp: WOOD, wire: GOLD,
    hole: INK, spot: BLUSH, trail: GOLD,
    ground,
    drawRail(b, id) {
      if (id !== 'road') return false;
      const plank = b.withAlpha(WOOD, 0.6);
      for (let i = 1; i < climb.length; i++) {
        b.poly([...left[i - 1], ...right[i - 1], ...right[i], ...left[i]], plank);
        b.line(...left[i], ...right[i], 0.033, GOLD);
      }
      for (const edge of wire) for (let i = 1; i < edge.length; i++) b.line(...edge[i - 1], ...edge[i], 0.056, GOLD);
      for (let i = 1; i < open.length; i += 5) b.line(...wire[0][i], ...wire[1][i], 0.028, b.withAlpha(GOLD, 0.48));
      return true;
    },
    behind(b, view) {
      // These silhouettes lie beyond the back edge of the machine.
      for (const [x, z, width] of [[-8, -0.48, 12], [-2.8, 0.2, 5.4], [2.35, -0.31, 6.1], [8.8, -0.42, 9]] as const) {
        b.poly([x - width, 1.85, x - width * 0.19, z, x + width * 0.23, z + 0.22, x + width, 1.85], hex('6d9281'));
      }
      for (const [x, z] of [[-4.15, 2.41], [4.1, 2.42]] as const) {
        b.disc(x, z, 1.03, JADE);
        b.disc(x - 0.13, z - 0.11, 0.78, LEAF);
      }
      for (let i = 0; i < 7; i++) {
        const x = -5.8 + 0.24 * i;
        const tip = 0.26 + 0.21 * (i % 3);
        b.line(x - 0.25, 2.22, x + 0.18, tip, 0.09, BAMBOO);
        for (const s of [-1, 1]) b.poly([x + 0.06, tip + 0.42, x + s * 0.53, tip + 0.05, x + s * 0.38, tip + 0.39], LEAF);
      }
      const split = peachOpen(view);
      if (split === 0) peachMark(place(b, -4.07, 1.76, 0.78));
      else {
        b.disc(-4.44 - 0.25 * split, 1.85, 0.49, PEEL);
        b.disc(-3.72 + 0.25 * split, 1.85, 0.41, BLUSH);
        childMark(place(b, -4.05, 1.63, 0.78 * split));
      }
      const down = gateDown(view);
      for (const x of [3.44, 4.88]) b.line(x, 0.65, x, 2.13, 0.22, RIM);
      b.line(3.18, 0.58, 5.15, 0.58, 0.23, BLUE);
      if (down < 1) {
        const y = 2.08 - (1 - down) * 1.32;
        b.poly([3.44, y, 4.88, y, 4.88, 2.1, 3.44, 2.1], WOOD);
        b.line(3.44, y + 0.06, 4.88, y + 0.06, 0.08, GOLD);
      }
      if (view.step === 3) {
        b.poly([3.49, 1.46, 4.83, 1.46, 4.83, 2.06, 3.49, 2.06], WOOD);
        b.line(3.52, 1.45, 4.8, 1.45, 0.13, GOLD);
        const gathered = home(view);
        if (gathered > 0) for (let i = 0; i < animals.length; i++) animals[i](place(b, 4.16 + (i - 1) * (0.49 + 0.4 * (1 - gathered)), 1.05, gathered * 0.52));
      }
      CUPS.forEach(({ id }, i) => {
        const x = -4.0 + i * 0.25;
        const open = leafOpen(view, id);
        b.poly([x, 1.31, x + 0.14, 1.15 - open * 0.19, x + 0.39 + 0.09 * open, 1.03 - open * 0.16, x + 0.31, 1.17], b.mix(LEAF, GOLD, open));
      });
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
