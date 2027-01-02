import type { FlatTable, FlatTools } from '../flat';
import { hex, LIP, sideAt, WIRE_GAUGE } from '../kit';
import { arch, smooth } from '../motion';
import { curve } from '../physics';
import type { Place } from '../tables/types';
import table from '../tables/jack-et-le-haricot';
import { ARCS, fold, growth } from './jack-et-le-haricot.journey';
import { BLUE, CLAY, FIELD, field, GOLD, HEDGE, INK, LEAF, LINEN, token } from './jack-et-le-haricot.paint';

export function jackFlat({ traced, placing }: FlatTools): Partial<FlatTable> {
  const place = placing();
  const tokens = [0, 1, 2, 3].map((i) => traced((p) => token(p, i)));
  const skin = hex('cc9365');
  const tunic = hex('694a58');
  const soil = hex('8b744a');
  const roof = hex('944a40');
  const clouds = hex('d7d7eb');
  const shadow = hex('9aa9c3');
  const furrow = hex('b08855');
  const pathColor = hex('c4a170');
  const litStrings = hex('ffe9a5');
  const plankLine = [LEAF[0], LEAF[1], LEAF[2], 0.55] as const;
  const wireTie = [LEAF[0], LEAF[1], LEAF[2], 0.6] as const;
  const sides = [-1, 1];
  const windows = [-5.27, -3.95];
  const horns = [0.5, 0.79];
  const towers = [[-1.62, 1.24], [0.28, 1.58], [1.57, 1.35]] as const;
  const plots = sides.map((side) => [side * 5.48, 0.7, side * 12, -0.44, side * 17, 11, side * 6.2, 9.8]);
  const wall = [-5.7, 0.7, -3.61, 0.7, -3.61, -0.54, -5.7, -0.54];
  const gable = [-5.93, -0.45, -4.61, -1.49, -3.38, -0.45];
  const shirtShape = [-1, 0, -0.68, -0.62, 0.68, -0.62, 1, 0];
  const towerRoof = [-0.37, 0, 0.37, 0, 0, -0.65];
  const castle = [-1.8, 0, -1.8, -1.02, 1.8, -1.02, 1.8, 0];
  const leaf = [0, 0, 0.87, -0.29, 1.31, -0.92, 0.48, -0.65];
  const leftLeaf = leaf.map((point, i) => i % 2 ? point : -point);
  const shirt = (b: Parameters<NonNullable<FlatTable['behind']>>[0], x: number, z: number, size: number) => {
    const h = size * 0.44;
    place(b, x, z, h, size).poly(shirtShape, CLAY);
    for (const d of sides) {
      b.line(x + d * h * 0.69, z - size * 0.56, x + d * h * 1.22, z - size * 0.14, size * 0.13, LINEN);
      b.line(x + d * h * 0.42, z - 0.06, x + d * h * 0.48, z + size * 0.38, size * 0.19, INK);
    }
    b.disc(x, z - size * 0.89, size * 0.31, skin);
    b.line(x - size * 0.27, z - size * 1.05, x + size * 0.25, z - size * 1.05, size * 0.13, HEDGE);
    for (const d of sides) b.disc(x + d * size * 0.12, z - size * 0.89, size * 0.037, INK);
  };
  const rail = table.parts.stalk.path;
  const climb = curve(rail.slice(0, 7), 0.3);
  const open = curve(rail.slice(4), 0.24).filter(([, y]) => y > LIP).slice(15);
  const edges = (points: typeof climb, width: (i: number) => number) => [-1, 1].map((side) =>
    points.map(([x, , z], i): Place => {
      const [nx, nz] = sideAt(points, i);
      return [x + nx * width(i) * side, z + nz * width(i) * side];
    }));
  const [left, right] = edges(climb, (i) => Math.max(0.62, 0.86 - i * 0.06));
  const wires = edges(open, () => WIRE_GAUGE);
  const [inner, outer] = wires;
  const boards = left.slice(1).map((point, i) => [...left[i], ...right[i], ...right[i + 1], ...point]);
  return {
    far: hex('85a9a3'), around: HEDGE, floor: FIELD, ink: INK, frame: CLAY, trim: HEDGE, shoulder: HEDGE,
    wall: FIELD, target: GOLD, bumper: HEDGE, bumperTop: LEAF, sling: CLAY, flipper: CLAY,
    band: GOLD, ramp: HEDGE, wire: LEAF, hole: INK, spot: HEDGE, trail: GOLD, floorSpinners: true,
    ground: traced(field),
    drawRail(b, id) {
      if (id !== 'stalk') return false;
      for (let i = 1; i < climb.length; i++) {
        b.poly(boards[i - 1], HEDGE);
        b.line(...left[i], ...right[i], 0.035, plankLine);
      }
      for (const edge of wires) for (let i = 1; i < edge.length; i++) b.line(...edge[i - 1], ...edge[i], 0.066, LEAF);
      for (let i = 1; i < open.length; i += 5) b.line(...inner[i], ...outer[i], 0.034, wireTie);
      return true;
    },
    behind(b, view) {
      const { wide, step, since, time } = view;
      for (let sideIndex = 0; sideIndex < sides.length; sideIndex++) {
        const side = sides[sideIndex];
        b.poly(plots[sideIndex], soil);
        for (let i = 0; i < 8; i++) {
          const x = side * (5.6 + i * 0.91);
          b.line(x, 0.78 - 0.17 * i, x * 1.39, 10, 0.18, i % 2 ? furrow : CLAY);
        }
        for (let i = 0; i < 9; i++) b.disc(side * (5.76 + 0.41 * i), i * 0.22, 0.32, i % 2 ? LEAF : HEDGE);
      }
      const farmX = wide ? -4.24 : 0;
      const farmZ = wide ? 5.88 : -1.66;
      b.line(farmX - 4.28, farmZ + 0.62, farmX - 5.99, farmZ + 3.04, 0.47, pathColor);
      const cottage = place(b, farmX, farmZ);
      cottage.poly(wall, LINEN);
      cottage.poly(gable, roof);
      b.line(farmX - 5.14, farmZ - 0.95, farmX - 5.14, farmZ - 1.68, 0.24, CLAY);
      b.line(farmX - 4.63, farmZ + 0.58, farmX - 4.63, farmZ - 0.18, 0.37, INK);
      for (const x of windows) b.disc(farmX + x, farmZ + 0.02, 0.19, GOLD);

      const stride = 0.12 * Math.sin(time * 2.1);
      const cow = farmX - 3.8 + stride;
      for (const d of sides) {
        b.line(cow + d * 0.43, farmZ + 1.69, cow + d * 0.45 - stride, farmZ + 2.2, 0.13, INK);
        b.disc(cow + d * 0.29, farmZ + 1.56, 0.34, CLAY);
      }
      b.line(cow - 0.65, farmZ + 1.58, cow + 0.54, farmZ + 1.52, 0.57, CLAY);
      b.disc(cow - 0.25, farmZ + 1.47, 0.21, LINEN);
      b.disc(cow + 0.65, farmZ + 1.41 - stride, 0.28, CLAY);
      b.line(cow + 0.79, farmZ + 1.62 - stride, cow + 1.02, farmZ + 1.58 - stride, 0.2, skin);
      b.disc(cow + 0.79, farmZ + 1.36 - stride, 0.045, INK);
      for (const x of horns) b.line(cow + x, farmZ + 1.25 - stride, cow + x + 0.1, farmZ + 1.08 - stride, 0.068, LINEN);

      const x0 = wide ? -7 : -1.8;
      const root = wide ? 5.4 : -0.6;
      const gone = fold(view);
      const length = (0.62 + 9.7 * (growth(view) - 0.15)) * (wide ? 0.7 : 1);
      const pieces = 18;
      if (gone > 0) {
        b.line(x0, root + 0.08, x0, root - 0.3, 0.46, HEDGE);
        b.disc(x0, root - 0.33, 0.23, LINEN);
      }
      let x = x0 - 0.58 * gone;
      let z = root - 0.2 * gone;
      for (let i = 1; i <= pieces; i++) {
        const u = i / pieces;
        const a = x0 - 0.58 * gone + 0.49 * Math.sin(u * 13) - gone * u * length * 0.8;
        const c = root - 0.2 * gone - u * length * (1 - 0.87 * gone);
        b.line(x, z, a, c, 0.5 - u * 0.23, HEDGE);
        b.line(x + 0.13, z, a + 0.13, c, 0.09 - u * 0.047, LEAF);
        if (i % 3 === 0 && length > 1) {
          place(b, a, c).poly(i % 2 ? leftLeaf : leaf, LEAF);
        }
        x = a;
        z = c;
      }
      shirt(b, x0 + 0.74, root - Math.min(length * 0.44, 3.55) * (1 - gone), 0.68);

      const skyX = wide ? -8.1 : 1.45;
      const skyZ = wide ? 2.75 : -4.75;
      const k = wide ? 0.78 : 1;
      place(b, skyX, skyZ, k).poly(castle, shadow);
      for (const [d, h] of towers) {
        const a = skyX + d * k;
        const top = skyZ - h * k;
        b.line(a, skyZ, a, top, 0.59 * k, LINEN);
        place(b, a, top, k).poly(towerRoof, BLUE);
        b.line(a, top + 0.35 * k, a, top + 0.64 * k, 0.073 * k, INK);
      }
      for (let i = 0; i < 7; i++) b.disc(skyX + (i - 3) * 0.51 * k, skyZ + (i % 2) * 0.17 * k, (0.58 + i % 3 * 0.074) * k, clouds);
      if (step < 2) {
        for (const d of sides) {
          const xx = skyX + d * 0.51 * k;
          b.line(xx, skyZ - 1.38 * k, xx, skyZ - 0.42 * k, 0.56 * k, tunic);
          b.line(xx, skyZ - 0.44 * k, xx + d * 0.23 * k, skyZ - 0.19 * k, 0.53 * k, INK);
        }
      } else {
        for (let i = 0; i < 5; i++) b.line(skyX + (0.77 + i * 0.18) * k, skyZ - 0.3 * k,
          skyX + (0.78 + i * 0.18) * k, skyZ + (0.29 + (i % 2) * 0.1) * k, 0.18 * k, skin);
        if (step === 3) {
          const size = (0.63 + 0.39 * smooth(since / 0.55)) * k;
          const z = skyZ - 0.71 * k;
          b.disc(skyX - 0.19 * k, z - 0.2 * k, 0.97 * size, tunic);
          b.disc(skyX - 0.2 * k, z, 0.78 * size, skin);
          b.line(skyX - 0.68 * size, z + 0.46 * size, skyX + 0.23 * size, z + 0.46 * size, 0.35 * size, tunic);
          for (const d of sides) b.disc(skyX - 0.2 * k + d * 0.28 * size, z - 0.12 * size, 0.077 * size, INK);
        }
      }

      if (step) {
        const a = wide ? 7.25 : 2.69;
        const z = (wide ? 3.4 : -0.53) - 0.22 * arch(since / 0.55);
        if (step === 2) {
          b.disc(a, z, 0.52, LINEN);
          b.disc(a + 0.38, z - 0.35, 0.24, LINEN);
          b.disc(a + 0.35, z - 0.57, 0.094, CLAY);
          b.line(a + 0.53, z - 0.32, a + 0.73, z - 0.24, 0.11, GOLD);
          tokens[2](place(b, a + 0.74, z + 0.3, 0.65));
        } else tokens[step](place(b, a, z, 1.45));
      }
    },
    things(b, view) {
      if (view.on('seed')) tokens[0](place(b, ...table.parts.seed.at));
      if (view.on('purse')) {
        const { at: [x, z], r } = table.parts.purse;
        b.disc(x, z, r + 0.062, GOLD, 0.087);
        tokens[1](place(b, x, z - 1.13, 0.87));
      }
      if (view.on('egg')) tokens[2](place(b, 0.49, 6.27, 0.98));
      if (view.on('harp')) {
        const [[from, z], [to]] = table.parts.harp.p;
        tokens[3](place(b, (from + to) / 2, z, 2.26, 1.36));
        if (view.left('stalk') === 0 && view.left('harp') > 0) {
          for (let i = 0; i < 5; i++) {
            const x = (from + to) / 2 + (-0.29 + 0.13 * i) * 2.26;
            b.line(x, z + 0.5, x, z + (-0.07 - i * 0.082) * 1.36, 0.076, litStrings);
          }
        }
      }
      if (!view.step) return;
      const path = ARCS[view.step - 1];
      for (let i = 1; i < path.length; i++) b.line(...path[i - 1], ...path[i], 0.048, GOLD);
      for (let i = 0; i < view.step; i++) b.line(3.45 + i * 0.15, 13.36, 3.41 + i * 0.15, 14.03, 0.063, GOLD);
    },
  };
}
