import type { FlatTable, FlatTools } from '../flat';
import { hex, LIP, sideAt, WIRE_GAUGE } from '../kit';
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
  const shirt = (b: Parameters<NonNullable<FlatTable['behind']>>[0], x: number, z: number, size: number, giant: boolean) => {
    const h = size * (giant ? 0.59 : 0.44);
    b.poly([x - h, z, x - h * 0.68, z - size * 0.62, x + h * 0.68, z - size * 0.62, x + h, z], giant ? tunic : CLAY);
    for (const d of [-1, 1]) {
      b.line(x + d * h * 0.69, z - size * 0.56, x + d * h * 1.22, z - size * 0.14, size * 0.13, LINEN);
      b.line(x + d * h * 0.42, z - 0.06, x + d * h * 0.48, z + size * 0.38, size * 0.19, INK);
    }
    b.disc(x, z - size * 0.89, size * 0.31, skin);
    b.line(x - size * 0.27, z - size * 1.05, x + size * 0.25, z - size * 1.05, size * 0.13, giant ? INK : HEDGE);
    for (const d of [-1, 1]) b.disc(x + d * size * 0.12, z - size * 0.89, size * 0.037, INK);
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
  const [inner, outer] = edges(open, () => WIRE_GAUGE);
  return {
    far: hex('85a9a3'), around: HEDGE, floor: FIELD, ink: INK, frame: CLAY, trim: HEDGE, shoulder: HEDGE,
    wall: FIELD, target: GOLD, bumper: HEDGE, bumperTop: LEAF, sling: CLAY, flipper: CLAY,
    band: GOLD, ramp: HEDGE, wire: LEAF, hole: INK, spot: HEDGE, trail: GOLD, floorSpinners: true,
    ground: traced(field),
    drawRail(b, id) {
      if (id !== 'stalk') return false;
      for (let i = 1; i < climb.length; i++) {
        b.poly([...left[i - 1], ...right[i - 1], ...right[i], ...left[i]], HEDGE);
        b.line(...left[i], ...right[i], 0.035, b.withAlpha(LEAF, 0.55));
      }
      for (const edge of [inner, outer]) for (let i = 1; i < edge.length; i++) b.line(...edge[i - 1], ...edge[i], 0.066, LEAF);
      for (let i = 1; i < open.length; i += 5) b.line(...inner[i], ...outer[i], 0.034, b.withAlpha(LEAF, 0.6));
      return true;
    },
    behind(b, view) {
      for (const [x, z, width] of [[-9.4, -0.4, 11], [1.4, -0.77, 9], [10, -0.25, 13]] as const) {
        b.poly([x - width, 1.42, x - width * 0.28, z, x + width * 0.16, z + 0.09, x + width, 1.42], LEAF);
      }
      // In a wide view the house and the farm flank the cabinet, with room for the full figures.
      const houseX = view.wide ? 6.3 : 0;
      const houseZ = view.wide ? 4.1 : -0.8;
      b.line(houseX + 0.6, houseZ + 0.25, houseX + 4.18, houseZ + 0.25, 0.47, LINEN);
      b.line(houseX + 0.38, houseZ - 1.24, houseX + 4.35, houseZ - 1.24, 0.3, BLUE);
      for (const x of [0.64, 4.1]) b.line(houseX + x, houseZ + 0.41, houseX + x, houseZ - 1.13, 0.28, LINEN);
      shirt(b, houseX + 1.59, houseZ - 0.02, 0.88, true);
      if (view.step === 2) {
        b.disc(houseX + 3.02, houseZ + 0.01, 0.36, LINEN);
        b.disc(houseX + 3.29, houseZ - 0.29, 0.19, LINEN);
        b.disc(houseX + 3.26, houseZ - 0.47, 0.083, CLAY);
        b.line(houseX + 3.42, houseZ - 0.28, houseX + 3.58, houseZ - 0.21, 0.093, GOLD);
      } else if (view.step) tokens[view.step](place(b, houseX + 3.03, houseZ - 0.16, 1.09));
      const farmX = view.wide ? -4.2 : 0;
      const farmZ = view.wide ? 3.7 : -1.72;
      const base = farmZ + 1.29;
      const tip = base - 2.34 * growth(view);
      const dx = 1.16 * fold(view);
      b.line(farmX - 2.47, base, farmX - 2.46 - dx, tip, 0.18, HEDGE);
      for (let i = 1; i <= view.step; i++) {
        const z = base + (tip - base) * i / 3;
        const x = farmX - 2.48 - dx * i / 3;
        b.poly([x, z, x - 0.48, z - 0.18, x - 0.63, z - 0.58, x - 0.24, z - 0.38], LEAF);
      }
      b.line(farmX - 4.03, farmZ + 2.02, farmX - 4.03, farmZ + 2.35, 0.14, INK);
      b.line(farmX - 3.35, farmZ + 1.83, farmX - 3.35, farmZ + 2.19, 0.14, INK);
      b.line(farmX - 4.56, farmZ + 1.94, farmX - 3.29, farmZ + 1.75, 0.54, CLAY);
      b.disc(farmX - 4.1, farmZ + 1.86, 0.19, LINEN);
      b.disc(farmX - 3.23, farmZ + 1.61, 0.28, CLAY);
      b.line(farmX - 3.01, farmZ + 1.6, farmX - 2.9, farmZ + 1.68, 0.15, skin);
      b.disc(farmX - 3.12, farmZ + 1.51, 0.045, INK);
      shirt(b, farmX - 1.78, base - 0.68 * growth(view), 0.58, false);
    },
    things(b, view) {
      if (view.on('seed')) tokens[0](place(b, ...table.parts.seed.at));
      if (view.on('purse')) b.disc(...table.parts.purse.at, table.parts.purse.r + 0.062, GOLD, 0.087);
      if (view.on('egg')) tokens[2](place(b, 0.56, 6.85, 0.55, 0.55, -0.37));
      if (view.on('harp')) {
        const [[from, z], [to]] = table.parts.harp.p;
        b.line(from, z, to, z, 0.066, GOLD);
        for (let i = 0; i < 10; i++) {
          const x = from + 0.15 + i * 0.23;
          b.line(x, z, x, z + 0.26 + view.hit('harp') * 0.11, 0.041, LINEN);
        }
      }
      if (!view.step) return;
      const path = ARCS[view.step - 1];
      for (let i = 1; i < path.length; i++) b.line(...path[i - 1], ...path[i], 0.048, GOLD);
      for (let i = 0; i < view.step; i++) b.line(3.45 + i * 0.15, 13.36, 3.41 + i * 0.15, 14.03, 0.063, GOLD);
    },
  };
}
