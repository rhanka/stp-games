import type { Brush, FlatTable, FlatTools } from '../flat';
import { hex, LIP, sideAt, WIRE_GAUGE } from '../kit';
import { curve } from '../physics';
import table from '../tables/magicien-d-oz';
import type { Place } from '../tables/types';
import { arrived, country, direction, heel, wheat } from './magicien-d-oz.journey';
import { CLAY, crest, FIELD, field, GOLD, INK, MINT, rings, SILVER, TIMBER, WHEAT } from './magicien-d-oz.paint';

const LINEN = hex('ddc7a8');
const FUR = hex('8a603a');
const DARK = hex('38403b');
const VIOLET = hex('795c7a');
const LOAM = hex('956e46');
const GREEN = hex('83a068');
const RIDGE = hex('78926f');
const STRAW = hex('b69256');

function figure(b: Brush, x: number, z: number, s: number, who: number, stride: number) {
  const coat = [CLAY, MINT, SILVER][who];
  for (const d of [-1, 1]) {
    b.line(x + d * 0.16 * s, z - 0.4 * s, x + d * (0.22 + stride) * s, z, 0.13 * s, who === 2 ? SILVER : VIOLET);
    b.line(x + d * 0.18 * s, z, x + d * (0.28 + stride) * s, z + 0.02 * s, 0.1 * s, SILVER);
    b.line(x + d * 0.2 * s, z - 0.73 * s, x + d * (who === 1 ? 0.54 : 0.33) * s, z - (who === 1 ? 0.69 : 0.42) * s, 0.12 * s, coat);
  }
  b.poly([x - 0.33 * s, z - 0.34 * s, x - 0.19 * s, z - 0.78 * s,
    x + 0.19 * s, z - 0.78 * s, x + 0.33 * s, z - 0.34 * s], coat);
  b.disc(x, z - 0.92 * s, 0.19 * s, who === 2 ? SILVER : LINEN);
  const hat = [DARK, GOLD, SILVER][who];
  b.line(x - 0.23 * s, z - 1.01 * s, x + 0.23 * s, z - 1.01 * s, 0.09 * s, hat);
  b.poly([x - 0.16 * s, z - 1.01 * s, x + 0.16 * s, z - 1.01 * s,
    x + (who === 2 ? 0.023 : 0.1) * s, z - 1.17 * s, x - 0.1 * s, z - 1.15 * s], hat);
  for (const d of [-1, 1]) b.disc(x + d * 0.073 * s, z - 0.93 * s, 0.023 * s, INK);
}

function pet(b: Brush, x: number, z: number, s: number, lion: boolean) {
  const color = lion ? WHEAT : DARK;
  b.line(x - 0.48 * s, z - 0.35 * s, x - 0.79 * s, z - 0.59 * s, 0.075 * s, color);
  for (const d of [-1, 1]) b.line(x + d * 0.31 * s, z - 0.41 * s, x + d * 0.36 * s, z - 0.08 * s, 0.13 * s, color);
  b.line(x - 0.43 * s, z - 0.39 * s, x + 0.29 * s, z - 0.42 * s, 0.37 * s, color);
  if (lion) b.disc(x + 0.36 * s, z - 0.55 * s, 0.34 * s, FUR);
  b.disc(x + 0.44 * s, z - 0.57 * s, 0.22 * s, color);
  b.disc(x + 0.4 * s, z - 0.736 * s, 0.091 * s, color);
  b.disc(x + 0.56 * s, z - 0.54 * s, 0.086 * s, LINEN);
  b.disc(x + 0.52 * s, z - 0.62 * s, 0.034 * s, INK);
}

export function ozFlat({ traced, placing }: FlatTools): Partial<FlatTable> {
  const place = placing();
  const marks = [-1, 0, 1].map((sign) => traced((p) => rings(p, sign)));
  const icons = [0, 1, 2, 3].map((i) => traced((p) => crest(p, i)));
  const boards = [0, 1, 2].map((palette) => traced((p) => field(p, palette)));
  const rail = table.parts.road.path;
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
    far: hex('9eaeaf'), around: WHEAT, floor: FIELD, ink: INK, frame: TIMBER, trim: GOLD,
    shoulder: FIELD, wall: TIMBER, target: SILVER, bumper: FIELD, bumperTop: SILVER, sling: SILVER, flipper: WHEAT,
    band: TIMBER, ramp: GOLD, wire: GOLD, hole: INK, spot: FIELD, zone: FIELD, trail: GOLD,
    ground(b, view) { boards[view ? country(view) : 0](b); },
    drawRail(b, id) {
      if (id !== 'road') return false;
      const grout = b.withAlpha(FUR, 0.62);
      for (let i = 1; i < climb.length; i++) {
        b.poly([...left[i - 1], ...right[i - 1], ...right[i], ...left[i]], GOLD);
        b.line(...left[i], ...right[i], 0.044, grout);
        const fraction = i % 2 ? 0.36 : 0.64;
        const seam = (row: number): Place => [left[row][0] + (right[row][0] - left[row][0]) * fraction,
          left[row][1] + (right[row][1] - left[row][1]) * fraction];
        b.line(...seam(i - 1), ...seam(i), 0.041, grout);
      }
      for (const edge of [inner, outer]) for (let i = 1; i < open.length; i++) b.line(...edge[i - 1], ...edge[i], 0.066, GOLD);
      for (let i = 1; i < open.length; i += 5) b.line(...inner[i], ...outer[i], 0.034, grout);
      return true;
    },
    behind(b, view) {
      const { wide, step, time, told } = view;
      const back = arrived(told);
      const z = wide ? 7.36 : -1.13;
      const x = wide ? -10.25 : -2.85;
      const land = country(view);
      const earth = [STRAW, hex('819dad'), GREEN][land];
      const scale = wide ? 1.5 : 1;
      for (const side of [-1, 1]) {
        if (wide) {
          b.poly([side * 5.5, 5.3, side * 9, 4.6, side * 14.2, 4.85, side * 22, 4.67, side * 32, 6.1, side * 5.5, 6.1], RIDGE);
          b.poly([side * 6.2, 6.1, side * 15, 5.7, side * 24, 15.8, side * 8.3, 16.9], earth);
        } else b.poly([side * 5.15, 1.1, side * 11, -0.8, side * 15, 10.5, side * 5.7, 11.3], earth);
        for (let i = 0; i < 9; i++) {
          const left = side * (5.72 + i * 0.68);
          b.line(left, wide ? 6.2 - 0.046 * i : 1.32 - i * 0.22,
            left * 1.42, wide ? 16 : 10.2, 0.17, i % 2 ? LOAM : land ? RIDGE : WHEAT);
        }
      }
      b.poly([x - 1.17 * scale, z, x + 1.17 * scale, z, x + 1.17 * scale, z - 1.08 * scale,
        x - 1.17 * scale, z - 1.08 * scale], LINEN);
      b.poly([x - 1.34 * scale, z - 1.02 * scale, x + 1.33 * scale, z - 1.02 * scale, x, z - 1.98 * scale], FUR);
      b.line(x + 0.07 * scale, z - 0.03, x + 0.07 * scale, z - 0.68 * scale, 0.38 * scale, INK);
      for (const d of [-1, 1]) b.line(x + d * 0.64 * scale, z - 0.48 * scale, x + d * 0.64 * scale, z - 0.79 * scale, 0.34 * scale, GOLD);
      const right = wide ? 9.45 : 2.8;
      if (step === 0) {
        const hx = wide ? right + 0.65 : 2.35;
        const foot = wide ? z + 0.25 : z - 0.52;
        const height = wide ? 4.5 : 4.7;
        b.line(hx - 0.63, foot, hx + 0.6, foot - 0.14, 0.28, STRAW);
        for (let i = 0; i < 22; i++) {
          const t = i / 21;
          const centre = hx - 0.85 * t * t + Math.sin(t * 14 + time * 4) * 0.22 * t;
          const radius = 0.14 + 1.54 * t ** 1.45;
          b.line(centre - radius, foot - height * t, centre + radius, foot - height * t - 0.14 * t,
            0.27, i % 3 ? SILVER : hex('7c899d'));
        }
      }
      const girl = x + (wide ? 2.31 : 1.92) - 0.38 * back;
      const stride = 0.09 * Math.sin(time * 2);
      figure(b, girl, z + 0.65, 1.31 * scale, 0, stride);
      pet(b, girl + (wide ? 1.35 : 1.03), z + 0.71, 0.71 * scale, false);
      if (step >= 2 && back < 1) {
        const walk = step === 3 ? -0.57 : 0;
        figure(b, right + 0.81 * scale, z + 0.5 + walk, 1.34 * scale, 1, stride);
        figure(b, right - 0.39 * scale, z + 0.41 + walk, 1.34 * scale, 2, -stride);
        pet(b, right - 1.55 * scale, z + 0.43 + walk, 1.05 * scale, true);
      }
      if (step === 3 && back < 1) for (let i = 0; i < 5; i++) {
        const a = right + (i - 2) * 0.58 * scale;
        const h = (0.81 + (2 - Math.abs(i - 2)) * 0.51) * scale;
        b.line(a, z - 2, a, z - 2 - h, 0.43 * scale, MINT);
        b.poly([a - 0.29 * scale, z - 2 - h, a + 0.29 * scale, z - 2 - h, a, z - 2.51 - h], FIELD);
      }
      if (step === 1 || (told >= 0 && back < 1)) {
        const close = heel(told);
        const shoeX = wide ? right : told >= 0 ? 3.48 : 1.12;
        const shoeZ = wide ? z - 1.32 : told >= 0 ? z + 0.12 : z - 2.36;
        for (const d of [-1, 1]) {
          const a = shoeX + d * (wide ? 1.12 : 0.94) * (1 - 0.3 * close);
          b.line(a + 0.19, shoeZ - 0.73, a - 0.35, shoeZ + 0.69, 0.84, hex('65798e'));
          b.disc(a - 0.3, shoeZ + 0.55, 0.45, SILVER);
          b.line(a + 0.24, shoeZ - 0.84, a - 0.29, shoeZ + 0.52, 0.73, SILVER);
          b.line(a + 0.22, shoeZ - 0.81, a + 0.08, shoeZ - 0.37, 0.45, INK);
          b.line(a - 0.26, shoeZ - 0.09, a + 0.35, shoeZ + 0.13, 0.11, hex('f5f9ff'));
        }
      }
    },
    things(b, v) {
      marks[direction(v) + 1](b);
      for (let i = 0; i < wheat(v.told); i++) b.line(-4.1, 9.2 + i * 1.79, 3.95, 9.4 + i * 1.79, 0.19, WHEAT);
      if (v.on('home')) icons[3](place(b, 1.35, 4.58, 0.7));
    },
  };
}
