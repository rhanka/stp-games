/**
 * Draws a theme: a file of data (JSON) that holds a palette, a light, and the figures of each camp as lists of parts. Nothing here knows a game, and a
 * theme holds no code. A part is `[shape, name of a colour, ...numbers]`; a shape whose name ends with 2 is drawn on both sides of x = 0.
 * A figure stands on the origin and looks towards +z; one unit is one square of a board.
 */
import { hex } from '../gl/color';
import type { Color } from '../gl/types';
import { type Point2, plateFaces } from './faces';
import type { Material } from './materials';
import type { Mood } from './moods';
import type { Mesh } from './shapes';
import { soup } from './surfaces';
import type { Lamp, Renderer3D } from './types';

type V = readonly [x: number, y: number, z: number];
export type Part = readonly [shape: string, color: string, ...(number | readonly number[])[]];
export interface Tint { readonly color: string; readonly matter?: string; readonly glow?: number }
export type PaletteData = Readonly<Record<string, Tint>>;
export interface FigureData {
  readonly yaw?: number;
  readonly scale?: number;
  /** Leans forward by an angle around a point of the foot, `y` and `z`, then moves along z. */
  readonly lean?: readonly number[];
  readonly parts: readonly Part[];
}
export interface CampData {
  readonly base: readonly Part[];
  readonly palette: PaletteData;
  /** The line around a figure, and the figures that have it: all of them, or these ones. */
  readonly rim?: { readonly color: string; readonly only?: readonly string[] };
}
type Named = { readonly name: string; readonly strength: number };
export interface ThemeData {
  readonly palette: PaletteData;
  /** `lamp`: the one of the seat, when it is lit. */
  readonly light: { readonly mood: unknown; readonly lamp: unknown };
}
interface Paint { readonly color: Color; readonly matter: Material; readonly glow: number }
export type Paints = Readonly<Record<string, Paint>>;

const colorOf = ({ color }: Tint) => hex(parseInt(color.slice(1), 16));
export const paintsOf = (palette: PaletteData): Paints =>
  Object.fromEntries(Object.entries(palette).map(([name, tint]) => [name, { color: colorOf(tint), matter: (tint.matter ?? 'satin') as Material, glow: tint.glow ?? 0 }]));

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
/** The light of a theme: each colour is a name of its palette and a strength. */
export function lightOf({ palette, light }: ThemeData): { mood: Partial<Mood>; lamp: Lamp } {
  const read = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(read);
    if (!value || typeof value !== 'object') return value;
    if ('name' in value) return colorOf(palette[(value as Named).name]).slice(0, 3).map((part) => linear(part) * (value as Named).strength);
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, read(inner)]));
  };
  return read(light) as ReturnType<typeof lightOf>;
}

// Meshes -----------------------------------------------------------------------------------------------------------

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};
const middleOf = (points: readonly V[]) => [0, 1, 2].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length) as unknown as V;

/** Seen from its inside only and without light: what stands out of the figure in front of it is the line around it. */
function hull(points: number[], indices: number[]): Mesh {
  const turned = indices.flatMap((_, i) => (i % 3 ? [] : [indices[i], indices[i + 2], indices[i + 1]]));
  return soup(points, points.map((_, i) => (i % 3 === 1 ? -1 : 0)), turned);
}

/** A skin over rings of as many points. `soft`: round, else each face is flat. */
function skin(rings: readonly (readonly V[])[], soft: boolean, line: boolean): Mesh {
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const middles = rings.map(middleOf);
  const count = rings[0].length;
  const face = (corners: readonly V[], from: V, round?: readonly V[]) => {
    const flat = cross(sub(corners[1], corners[0]), sub(corners[2], corners[0]));
    if (Math.hypot(...flat) < 1e-9) return;
    const order = dot(flat, sub(middleOf(corners), from)) >= 0 ? [0, 1, 2] : [0, 2, 1];
    const out = unit(order[1] === 1 ? flat : [-flat[0], -flat[1], -flat[2]]);
    for (const i of order) {
      indices.push(points.length / 3);
      points.push(...corners[i]);
      normals.push(...(round?.[i] ?? out));
    }
  };
  const roundAt = (ring: number, i: number): V => {
    const along = sub(rings[Math.min(rings.length - 1, ring + 1)][i], rings[Math.max(0, ring - 1)][i]);
    const out = sub(rings[ring][i], middles[ring]);
    const normal = unit(cross(along, sub(rings[ring][(i + 1) % count], rings[ring][(i + count - 1) % count])));
    if (Math.hypot(...normal) < 0.5) return [0, ring ? 1 : -1, 0];
    return dot(normal, out) < 0 ? [-normal[0], -normal[1], -normal[2]] : normal;
  };
  for (let ring = 1; ring < rings.length; ring++) {
    const from = middleOf([middles[ring - 1], middles[ring]]);
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      const corners = [[ring - 1, i], [ring - 1, next], [ring, next], [ring, i]] as const;
      for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
        const three = [corners[a], corners[b], corners[c]];
        face(three.map(([k, at]) => rings[k][at]), from, soft ? three.map(([k, at]) => roundAt(k, at)) : undefined);
      }
    }
  }
  for (const end of [0, rings.length - 1]) {
    for (let i = 0; i < count; i++) face([middles[end], rings[end][i], rings[end][(i + 1) % count]], middles[end ? end - 1 : 1]);
  }
  return line ? hull(points, indices) : soup(points, normals, indices);
}

/** An outline of x and y with its thickness, or `wide` larger on all sides as the line around it. */
function slab(given: readonly Point2[], depth: number, wide: number): Mesh {
  const { outline, triangles } = plateFaces(given, depth, depth / 4);
  const count = outline.length;
  const half = depth / 2 + wide;
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const outOf = (i: number) => {
    const [a, b] = [outline[i % count], outline[(i + 1) % count]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
  };
  const edge = outline.map(([x, y], i) => {
    const [a, b] = [outOf(i + count - 1), outOf(i)];
    // A point is no longer than twice the line.
    const reach = (wide / 2) * Math.min(2, 1 / Math.max(0.3, (1 + a[0] * b[0] + a[1] * b[1]) / 2));
    return [x + reach * (a[0] + b[0]), y + reach * (a[1] + b[1])];
  });
  for (const side of [1, -1]) {
    const base = points.length / 3;
    for (const [x, y] of edge) {
      points.push(x, y, side * half);
      normals.push(0, 0, side);
    }
    for (const [a, b, c] of triangles) indices.push(base + a, base + (side > 0 ? b : c), base + (side > 0 ? c : b));
  }
  for (let i = 0; i < count; i++) {
    const base = points.length / 3;
    const [a, b] = [edge[i], edge[(i + 1) % count]];
    for (const [[x, y], z] of [[a, -half], [b, -half], [b, half], [a, half]] as const) {
      points.push(x, y, z);
      normals.push(...outOf(i), 0);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return wide ? hull(points, indices) : soup(points, normals, indices);
}

const circle = (sides: number, turn: number, side: number, x: number, y: number, z: number, wide: number, deep: number): V[] =>
  Array.from({ length: sides }, (_, i) => {
    const angle = turn + (i * 2 * Math.PI) / sides;
    return [side * (x + wide * Math.cos(angle)), y, z + deep * Math.sin(angle)];
  });
/** Rings across a line of points `[x, y, z, radius]`. */
function tube(line: readonly (readonly number[])[], sides: number, side: number, wide: number): V[][] {
  let across: V = [0, 0, 1];
  const last = line.length - 1;
  return line.map(([x, y, z, radius], i) => {
    const way = unit(sub(line[Math.min(last, i + 1)] as unknown as V, line[Math.max(0, i - 1)] as unknown as V));
    if (Math.abs(dot(across, way)) > 0.9) across = [1, 0, 0];
    const right = unit(cross(way, across));
    const up = cross(way, right);
    const out = i === 0 ? -wide : i === last ? wide : 0;
    return Array.from({ length: sides }, (_, k): V => {
      const angle = (k * 2 * Math.PI) / sides;
      const [c, s] = [(radius + wide * 1.15) * Math.cos(angle), (radius + wide * 1.15) * Math.sin(angle)];
      return [side * (x + way[0] * out + c * right[0] + s * up[0]), y + way[1] * out + c * right[1] + s * up[1], z + way[2] * out + c * right[2] + s * up[2]];
    });
  });
}
const pairs = (numbers: readonly number[], side: number) => numbers.flatMap((x, i): Point2[] => (i % 2 ? [] : [[side * x, numbers[i + 1]]]));
const areaOf = (outline: readonly Point2[]) => Math.abs(outline.reduce((sum, [x, y], i) => {
  const [u, v] = outline[(i + 1) % outline.length];
  return sum + x * v - y * u;
}, 0)) / 2;
/** Rings of a ball: height and radius. */
const BALL = [[-1, 0.01], [-0.62, 0.78], [0, 1], [0.62, 0.78], [1, 0.01]] as const;
const GEM = [BALL[0], BALL[2], BALL[4]] as const;
/** What is smaller than this has no line of its own: a radius, then an area. */
const [SMALL_ROUND, SMALL_FLAT] = [0.026, 0.02];
const LINE_GLOW = 0.51;

/** Draws parts, or only the line around the large ones, `wide` metres. Meant for `Renderer3D.still`: it makes its meshes each time. */
export function drawParts(r3: Renderer3D, parts: readonly Part[], paints: Paints, wide = 0, line?: Paint): void {
  parts.forEach(([shape, name, ...rest], index) => {
    const both = shape.endsWith('2');
    const kind = both ? shape.slice(0, -1) : shape;
    const paint = line ?? paints[name];
    const numbers = rest as number[];
    const lists = rest as number[][];
    for (const side of both ? [1, -1] : [1]) {
      const put = (mesh: Mesh) => r3.mesh(mesh, 0, 0, 0, paint.color);
      const pose = (x: number, y: number, z: number, turnX = 0, turnY = 0, turnZ = 0) => {
        r3.translate(side * x, y, z);
        r3.rotateY(side * turnY);
        r3.rotateX(turnX);
        r3.rotateZ(side * turnZ);
      };
      r3.push();
      r3.material(paint.matter, index);
      // What shines casts no shadow: else the line would darken the figure inside it.
      const glow = line ? Math.max(LINE_GLOW, paint.glow) : paint.glow;
      if (glow) r3.glow(glow);
      if (kind === 'loft') {
        const [sides, turn] = numbers;
        const rows = lists.slice(2);
        if (!line || Math.max(...rows.map((row) => row[3])) >= SMALL_ROUND * 1.9) {
          put(skin(rows.map(([y, x, z, width, deep], i) =>
            circle(line ? Math.min(sides, 10) : sides, turn, side, x, y + (i === rows.length - 1 ? wide : i ? 0 : -wide), z, width + wide, deep + wide)), sides > 6, !!line));
        }
      } else if (kind === 'limb') {
        const thick = Math.max(...lists.map((point) => point[3]));
        if (!line || thick >= SMALL_ROUND) put(skin(tube(lists, line ? 5 : thick < 0.022 ? 4 : 7, side, wide), true, !!line));
      } else if (kind === 'plate') {
        const [[x, y, z], turns, , ...flat] = rest as [number[], number[], number, ...number[]];
        const outline = pairs(flat, side);
        if (!line || areaOf(outline) >= SMALL_FLAT) {
          pose(x, y, z, turns[0], turns[1], turns[2]);
          put(slab(outline, numbers[2], wide));
        }
      } else if (!line) {
        const [x, y, z, a, b = a, c = a, ...turns] = numbers;
        if (kind === 'ball') {
          const sides = Math.max(a, b, c) < 0.05 ? 6 : 10;
          put(skin((sides > 6 ? BALL : GEM).map(([height, radius]) => circle(sides, 0, side, x, y + b * height, z, a * radius, c * radius)), sides > 6, false));
        } else if (kind === 'cone') {
          pose(x, y, z, numbers[5], 0, numbers[6]);
          put(skin([circle(5, 0, 1, 0, 0, 0, a, a), circle(5, 0, 1, 0, b, 0, 0.001, 0.001)], false, false));
        } else if (kind === 'box') {
          pose(x, y, z, ...(turns.slice(0, 3) as [number, number, number]));
          r3.box(0, 0, 0, a, b, c, paint.color, 0);
        } else throw new Error(`No shape ${shape}`);
      }
      r3.pop();
    }
  });
}

/** One figure on its foot. `wide`: of the line around it, in metres. The foot draws its own line, a disc under it. */
export function drawFigure(r3: Renderer3D, { base, rim }: CampData, paints: Paints, name: string, { parts, yaw = 0, scale = 1, lean }: FigureData, wide: number): void {
  const line = rim && (!rim.only || rim.only.includes(name)) ? paints[rim.color] : undefined;
  drawParts(r3, base, paints);
  r3.rotateY(yaw);
  r3.scale(scale);
  if (lean) {
    const [angle, y, z, shift] = lean;
    r3.translate(0, y, z + shift);
    r3.rotateX(angle);
    r3.translate(0, -y, -z);
  }
  drawParts(r3, parts, paints);
  if (line) drawParts(r3, parts, paints, wide / scale, line);
}
