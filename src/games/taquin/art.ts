// Four original layered pictures, clipped analytically to every tile via Sutherland-Hodgman for 2D and 3D.
import type { Color } from '../../gl/types';
import { type Mesh, type Point2, plate } from '../../gl3d/shapes';
import type { PicId } from './rules';

const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
export interface RawShape { readonly pts: readonly number[]; readonly color: Color; buf: number[] }
export interface ClippedShape {
  readonly pts: readonly number[];
  readonly color: Color;
  readonly rect: readonly [number, number, number, number] | null;
  buf: number[];
  mesh?: Mesh;
}

const mk = (pts: readonly number[], c: number): RawShape => ({ pts, color: hex(c), buf: pts.slice() });
const rect = (x: number, y: number, w: number, h: number, c: number): RawShape => mk([x, y, x + w, y, x + w, y + h, x, y + h], c);
const tri = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: number): RawShape => mk([x1, y1, x2, y2, x3, y3], c);
const oval = (cx: number, cy: number, rx: number, ry: number, c: number, sides = 10): RawShape => {
  const pts: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i * Math.PI * 2) / sides;
    pts.push(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
  }
  return mk(pts, c);
};
const star = (cx: number, cy: number, r: number, c: number): RawShape => mk([cx, cy - r, cx + r, cy, cx, cy + r, cx - r, cy], c);

export const PICTURES: Readonly<Record<PicId, readonly RawShape[]>> = {
  // 45 convex shapes: layered sunset sky, sun path on waves, gulls, sailboat, rocks, beam, cottage, striped lighthouse and buoy.
  phare: [
    rect(0, 0, 1, 0.18, 0x2c6ba0), rect(0, 0.18, 1, 0.16, 0x5493c4),
    rect(0, 0.34, 1, 0.13, 0x8dc2d9), rect(0, 0.47, 1, 0.11, 0xf2c994),
    oval(0.80, 0.25, 0.14, 0.14, 0xf7b259, 12), oval(0.80, 0.25, 0.085, 0.085, 0xffe680, 12),
    oval(0.14, 0.15, 0.11, 0.045, 0xfff8eb), oval(0.24, 0.17, 0.085, 0.036, 0xf2e3cc),
    oval(0.60, 0.12, 0.10, 0.038, 0xfff3dc), oval(0.88, 0.35, 0.065, 0.026, 0xffe4b3, 8),
    tri(0.06, 0.30, 0.115, 0.27, 0.11, 0.29, 0x223042), tri(0.115, 0.27, 0.17, 0.295, 0.115, 0.29, 0x223042),
    tri(0.64, 0.34, 0.69, 0.315, 0.69, 0.33, 0x2b3c52), tri(0.69, 0.315, 0.74, 0.34, 0.69, 0.33, 0x2b3c52),
    rect(0, 0.58, 1, 0.13, 0x2e7ba8), rect(0, 0.71, 1, 0.14, 0x1e5c8a), rect(0, 0.85, 1, 0.15, 0x134266),
    rect(0.73, 0.60, 0.14, 0.032, 0xf7cf72), rect(0.70, 0.73, 0.20, 0.038, 0xffdf80), rect(0.66, 0.88, 0.26, 0.042, 0xffe999),
    rect(0.03, 0.67, 0.22, 0.025, 0x9ed4eb), rect(0.12, 0.82, 0.25, 0.028, 0x7cbfe0),
    rect(0.42, 0.90, 0.20, 0.028, 0x7cbfe0), tri(0.06, 0.96, 0.14, 0.92, 0.22, 0.96, 0xc7e6f5),
    mk([0.81, 0.60, 0.94, 0.60, 0.91, 0.64, 0.83, 0.64], 0x7d3a24), tri(0.86, 0.59, 0.86, 0.48, 0.93, 0.59, 0xfaf3e3),
    mk([0.0, 0.64, 0.15, 0.53, 0.42, 0.53, 0.64, 0.66, 0.64, 0.78, 0.0, 0.78], 0x454347),
    mk([0.06, 0.60, 0.22, 0.51, 0.44, 0.51, 0.57, 0.62, 0.06, 0.62], 0x6b6764),
    mk([0.14, 0.58, 0.28, 0.51, 0.41, 0.51, 0.48, 0.58], 0x5c8046),
    mk([0.0, 0.22, 0.43, 0.15, 0.43, 0.21, 0.0, 0.36], 0xfff0a3),
    rect(0.18, 0.45, 0.16, 0.11, 0xf2e8d5), mk([0.16, 0.45, 0.26, 0.39, 0.35, 0.45], 0xb83c32),
    rect(0.22, 0.49, 0.045, 0.045, 0xffd166),
    mk([0.39, 0.56, 0.42, 0.22, 0.56, 0.22, 0.59, 0.56], 0xf7f1e3),
    mk([0.51, 0.56, 0.51, 0.22, 0.56, 0.22, 0.59, 0.56], 0xd9cebc),
    mk([0.402, 0.47, 0.411, 0.39, 0.569, 0.39, 0.578, 0.47], 0xd94136),
    mk([0.415, 0.32, 0.42, 0.25, 0.56, 0.25, 0.565, 0.32], 0xd94136),
    rect(0.465, 0.49, 0.05, 0.07, 0x3b261b), rect(0.472, 0.34, 0.036, 0.04, 0x263242),
    rect(0.395, 0.205, 0.19, 0.024, 0x262d38), rect(0.43, 0.135, 0.12, 0.072, 0xffe478),
    tri(0.41, 0.14, 0.49, 0.065, 0.57, 0.14, 0xb83329), rect(0.483, 0.035, 0.014, 0.035, 0x262d38),
    mk([0.08, 0.78, 0.11, 0.71, 0.15, 0.71, 0.18, 0.78], 0xd94b3d), tri(0.11, 0.71, 0.13, 0.65, 0.15, 0.71, 0xffe066),
  ],
  // 42 convex shapes: sky bands, sun, clouds, distant balloon, layered hills, houses, trees, center balloon and flowers.
  ballon: [
    rect(0, 0, 1, 0.16, 0x3b86c4), rect(0, 0.16, 1, 0.17, 0x67addc),
    rect(0, 0.33, 1, 0.16, 0x9cd0eb), rect(0, 0.49, 1, 0.14, 0xf2dcb4),
    oval(0.15, 0.16, 0.12, 0.12, 0xfcd06b, 12), oval(0.15, 0.16, 0.075, 0.075, 0xfff0a3, 12),
    oval(0.84, 0.14, 0.11, 0.042, 0xffffff), oval(0.16, 0.40, 0.10, 0.035, 0xfff6e5), oval(0.82, 0.38, 0.095, 0.035, 0xfff6e5),
    oval(0.80, 0.26, 0.038, 0.045, 0x2a9d8f), rect(0.79, 0.315, 0.02, 0.018, 0x6b411f),
    tri(0.22, 0.29, 0.265, 0.265, 0.26, 0.285, 0x2f3b4a), tri(0.265, 0.265, 0.31, 0.29, 0.265, 0.285, 0x2f3b4a),
    mk([0.0, 0.62, 0.16, 0.56, 0.34, 0.59, 0.54, 0.71, 0.54, 1.0, 0.0, 1.0], 0x6ca368),
    mk([0.46, 0.73, 0.68, 0.60, 0.88, 0.57, 1.0, 0.61, 1.0, 1.0, 0.46, 1.0], 0x4d8751),
    mk([0.0, 0.71, 0.50, 0.78, 0.50, 1.0, 0.0, 1.0], 0x3c7342),
    mk([0.42, 0.78, 1.0, 0.69, 1.0, 1.0, 0.42, 1.0], 0x2f5e36),
    rect(0.08, 0.69, 0.12, 0.09, 0xf2e8d5), tri(0.06, 0.69, 0.14, 0.62, 0.22, 0.69, 0xb84033), rect(0.12, 0.72, 0.035, 0.04, 0xffd166),
    rect(0.76, 0.72, 0.11, 0.09, 0xede0c8), tri(0.74, 0.72, 0.815, 0.65, 0.89, 0.72, 0xa83b2e), rect(0.80, 0.75, 0.035, 0.038, 0xffd166),
    rect(0.25, 0.77, 0.025, 0.08, 0x613b21), tri(0.21, 0.78, 0.262, 0.65, 0.315, 0.78, 0x26542c),
    oval(0.07, 0.90, 0.065, 0.075, 0x25522c),
    rect(0.66, 0.81, 0.026, 0.08, 0x613b21), oval(0.673, 0.78, 0.055, 0.065, 0x285c2f),
    rect(0.455, 0.50, 0.014, 0.12, 0x5c381f), rect(0.531, 0.50, 0.014, 0.12, 0x5c381f),
    rect(0.44, 0.61, 0.12, 0.095, 0x8f5932), rect(0.432, 0.60, 0.136, 0.02, 0x5c361a), rect(0.445, 0.655, 0.11, 0.014, 0xba7c48),
    tri(0.48, 0.54, 0.50, 0.49, 0.52, 0.54, 0xffcf54),
    oval(0.50, 0.29, 0.22, 0.23, 0xd94336, 14),
    mk([0.41, 0.09, 0.59, 0.09, 0.63, 0.29, 0.56, 0.51, 0.44, 0.51, 0.37, 0.29], 0xf2bd39),
    mk([0.46, 0.07, 0.54, 0.07, 0.555, 0.29, 0.525, 0.51, 0.475, 0.51, 0.445, 0.29], 0x269185),
    rect(0.285, 0.28, 0.43, 0.036, 0xfcf2da),
    mk([0.63, 0.16, 0.69, 0.23, 0.69, 0.36, 0.63, 0.43], 0xa82d23),
    rect(0.43, 0.495, 0.14, 0.032, 0x8f2820),
    oval(0.24, 0.90, 0.025, 0.025, 0xf7d046, 8), oval(0.36, 0.93, 0.022, 0.022, 0xf26b5b, 8),
  ],
  // 42 convex shapes: sky bands, sun, cloud, butterfly, fence, apple tree, lawn, gravel path, flowers, watering can and wheelbarrow.
  jardin: [
    rect(0, 0, 1, 0.15, 0x4ea3d9), rect(0, 0.15, 1, 0.14, 0x80c4ed), rect(0, 0.29, 1, 0.13, 0xc7e8fa),
    oval(0.14, 0.13, 0.08, 0.08, 0xffe066, 12), oval(0.56, 0.13, 0.11, 0.04, 0xffffff), oval(0.65, 0.15, 0.07, 0.03, 0xe8f4fa),
    rect(0, 0.39, 1, 0.032, 0x916036), rect(0, 0.49, 1, 0.032, 0x7d502b),
    rect(0.06, 0.33, 0.075, 0.24, 0xb07c4b), rect(0.26, 0.34, 0.075, 0.23, 0xa87444),
    rect(0.46, 0.33, 0.075, 0.24, 0xb58252), rect(0.66, 0.34, 0.075, 0.23, 0xa37041), rect(0.86, 0.33, 0.075, 0.24, 0xb07c4b),
    rect(0.80, 0.38, 0.07, 0.24, 0x6b4123),
    oval(0.83, 0.28, 0.17, 0.16, 0x2d692e, 12), oval(0.77, 0.25, 0.10, 0.095, 0x458c42),
    oval(0.78, 0.31, 0.024, 0.024, 0xd93f32, 8), oval(0.88, 0.23, 0.024, 0.024, 0xd93f32, 8),
    rect(0, 0.55, 1, 0.15, 0x5ca34b), rect(0, 0.70, 1, 0.15, 0x45853b), rect(0, 0.85, 1, 0.15, 0x33662d),
    mk([0.0, 0.80, 0.58, 0.74, 0.88, 0.85, 0.42, 0.96, 0.0, 0.94], 0xc9b38b),
    oval(0.11, 0.56, 0.11, 0.085, 0x2f6e33),
    oval(0.08, 0.54, 0.032, 0.032, 0xf7c93e, 8), oval(0.17, 0.57, 0.028, 0.028, 0xe86154, 8),
    rect(0.07, 0.88, 0.015, 0.08, 0x245929), oval(0.077, 0.87, 0.028, 0.028, 0xf25c78, 8),
    rect(0.75, 0.67, 0.11, 0.09, 0x3d8299), mk([0.85, 0.72, 0.93, 0.66, 0.94, 0.68, 0.86, 0.75], 0x3d8299),
    mk([0.24, 0.52, 0.34, 0.41, 0.52, 0.42, 0.62, 0.52], 0x5c3c24),
    oval(0.41, 0.44, 0.06, 0.048, 0xe87b2c), oval(0.51, 0.43, 0.042, 0.035, 0xf2c938, 8),
    rect(0.52, 0.54, 0.24, 0.032, 0x633a1e), rect(0.52, 0.65, 0.036, 0.16, 0x5c351a),
    mk([0.19, 0.50, 0.64, 0.50, 0.57, 0.69, 0.28, 0.69], 0xc93e32),
    mk([0.26, 0.62, 0.59, 0.62, 0.57, 0.69, 0.28, 0.69], 0x992a22),
    rect(0.18, 0.49, 0.47, 0.025, 0xe0594c),
    oval(0.26, 0.75, 0.095, 0.095, 0x262a33, 12), oval(0.26, 0.75, 0.055, 0.055, 0xc7ccd6), oval(0.26, 0.75, 0.025, 0.025, 0x8f4134, 8),
    oval(0.37, 0.26, 0.028, 0.02, 0xf28f3b, 8), oval(0.39, 0.25, 0.024, 0.018, 0xf7b84b, 8),
  ],
  // 45 convex shapes: night sky bands, moon halo, stars, mountains, smoke trail, track sleepers, signal, beam, locomotive and carriage.
  train: [
    rect(0, 0, 1, 0.16, 0x101833), rect(0, 0.16, 1, 0.15, 0x1a264d),
    rect(0, 0.31, 1, 0.15, 0x263663), rect(0, 0.46, 1, 0.15, 0x354875),
    oval(0.80, 0.18, 0.13, 0.13, 0x4b5c8c, 12), oval(0.80, 0.18, 0.082, 0.082, 0xfff1b0, 12),
    star(0.09, 0.10, 0.022, 0xfff6d6), star(0.34, 0.09, 0.018, 0xfff6d6),
    star(0.58, 0.10, 0.020, 0xfff6d6), star(0.91, 0.35, 0.018, 0xfff6d6),
    tri(0.0, 0.68, 0.22, 0.40, 0.46, 0.68, 0x222f52),
    tri(0.32, 0.68, 0.62, 0.38, 0.90, 0.68, 0x293861),
    tri(0.72, 0.68, 0.95, 0.45, 1.0, 0.68, 0x1e2947),
    oval(0.24, 0.28, 0.055, 0.04, 0xd4dcf0), oval(0.32, 0.22, 0.065, 0.048, 0xbec9e3),
    oval(0.43, 0.17, 0.075, 0.05, 0x9aa8cc), oval(0.55, 0.14, 0.068, 0.042, 0x7c8cb5),
    rect(0, 0.68, 1, 0.32, 0x1e2421), rect(0, 0.70, 1, 0.11, 0x453d39), rect(0, 0.73, 1, 0.028, 0xa8b2c4),
    rect(0.08, 0.80, 0.09, 0.045, 0x5c3d28), rect(0.32, 0.80, 0.09, 0.045, 0x5c3d28),
    rect(0.56, 0.80, 0.09, 0.045, 0x5c3d28), rect(0.80, 0.80, 0.09, 0.045, 0x5c3d28),
    rect(0.06, 0.50, 0.018, 0.22, 0x1f2533), oval(0.069, 0.51, 0.028, 0.028, 0x62d98e, 8),
    mk([0.0, 0.58, 0.16, 0.51, 0.16, 0.57, 0.0, 0.67], 0xffeaa0),
    mk([0.19, 0.34, 0.25, 0.34, 0.26, 0.45, 0.18, 0.45], 0x222838),
    rect(0.16, 0.45, 0.24, 0.20, 0xc23c34), rect(0.16, 0.47, 0.24, 0.04, 0xe0584f),
    rect(0.26, 0.45, 0.022, 0.20, 0xdca83d), oval(0.155, 0.54, 0.032, 0.032, 0xfff5bd, 8),
    rect(0.38, 0.36, 0.17, 0.30, 0x263147), rect(0.36, 0.34, 0.21, 0.032, 0x8f2c26), rect(0.415, 0.40, 0.10, 0.09, 0xffd66b),
    rect(0.55, 0.63, 0.045, 0.025, 0x1a1f2b),
    rect(0.59, 0.42, 0.33, 0.24, 0x2a7d80), rect(0.58, 0.40, 0.35, 0.028, 0x1c4f52),
    rect(0.64, 0.46, 0.09, 0.085, 0xffd66b), rect(0.79, 0.46, 0.09, 0.085, 0xffd66b),
    oval(0.22, 0.68, 0.052, 0.052, 0xd4a238), oval(0.34, 0.675, 0.064, 0.064, 0xd4a238),
    oval(0.67, 0.68, 0.052, 0.052, 0xd4a238), oval(0.84, 0.68, 0.052, 0.052, 0xd4a238),
    rect(0.22, 0.672, 0.24, 0.018, 0x8f99ad),
  ],
};

function clipEdge(pts: readonly number[], inside: (x: number, y: number) => boolean,
  hit: (ax: number, ay: number, bx: number, by: number) => readonly [number, number]): number[] {
  const out: number[] = [], m = pts.length;
  for (let i = 0; i < m; i += 2) {
    const ax = pts[i], ay = pts[i + 1], j = (i + 2) % m, bx = pts[j], by = pts[j + 1];
    const ia = inside(ax, ay), ib = inside(bx, by);
    if (ib) { if (!ia) { const p = hit(ax, ay, bx, by); out.push(p[0], p[1]); } out.push(bx, by); }
    else if (ia) { const p = hit(ax, ay, bx, by); out.push(p[0], p[1]); }
  }
  return out;
}

function clipBox(raw: readonly number[], u0: number, v0: number, u1: number, v1: number): number[] {
  let p = clipEdge(raw, x => x >= u0, (ax, ay, bx, by) => [u0, ay + ((by - ay) * (u0 - ax)) / (bx - ax)]);
  p = clipEdge(p, x => x <= u1, (ax, ay, bx, by) => [u1, ay + ((by - ay) * (u1 - ax)) / (bx - ax)]);
  p = clipEdge(p, (_, y) => y >= v0, (ax, ay, bx, by) => [ax + ((bx - ax) * (v0 - ay)) / (by - ay), v0]);
  return clipEdge(p, (_, y) => y <= v1, (ax, ay, bx, by) => [ax + ((bx - ax) * (v1 - ay)) / (by - ay), v1]);
}

function cleanLocal(raw: readonly number[], u0: number, v0: number, s: number): { pts: number[]; rect: readonly [number, number, number, number] | null } | null {
  const out: number[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    const x = (raw[i] - u0) / s, y = (raw[i + 1] - v0) / s, n = out.length;
    if (n >= 2 && Math.hypot(x - out[n - 2], y - out[n - 1]) < 1e-4) continue;
    out.push(x, y);
  }
  if (out.length >= 4 && Math.hypot(out[0] - out[out.length - 2], out[1] - out[out.length - 1]) < 1e-4) out.length -= 2;
  if (out.length < 6) return null;
  let area = 0, minX = 1, maxX = 0, minY = 1, maxY = 0;
  for (let i = 0; i < out.length; i += 2) {
    const j = (i + 2) % out.length;
    area += out[i] * out[j + 1] - out[j] * out[i + 1];
    if (out[i] < minX) minX = out[i]; if (out[i] > maxX) maxX = out[i];
    if (out[i + 1] < minY) minY = out[i + 1]; if (out[i + 1] > maxY) maxY = out[i + 1];
  }
  if (Math.abs(area) < 1e-4) return null;
  const isRect = out.length === 8 && Math.abs(Math.abs(area) - 2 * (maxX - minX) * (maxY - minY)) < 1e-4;
  return { pts: out, rect: isRect ? [minX, minY, maxX - minX, maxY - minY] : null };
}

const tileCache = new Map<string, readonly (readonly ClippedShape[])[]>();
export function tileArt(pic: PicId, n: number): readonly (readonly ClippedShape[])[] {
  const key = `${pic}:${n}`;
  let list = tileCache.get(key);
  if (list) return list;
  const s = 1 / n, shapes = PICTURES[pic], all: ClippedShape[][] = [[]];
  for (let v = 1; v < n * n; v++) {
    const r = Math.floor((v - 1) / n), c = (v - 1) % n, u0 = c * s, v0 = r * s, items: ClippedShape[] = [];
    for (const sh of shapes) {
      const clipped = cleanLocal(clipBox(sh.pts, u0, v0, u0 + s, v0 + s), u0, v0, s);
      if (clipped) items.push({ pts: clipped.pts, color: sh.color, rect: clipped.rect, buf: clipped.pts.slice() });
    }
    all.push(items);
  }
  tileCache.set(key, (list = all));
  return list;
}

/** Lazily builds the 3D plate mesh for a non-rectangular clipped polygon (never called per frame once cached). */
export function ensureMesh(shape: ClippedShape, tileSize: number): Mesh {
  if (shape.mesh) return shape.mesh;
  const pts: Point2[] = [];
  for (let i = 0; i < shape.pts.length; i += 2) pts.push([(shape.pts[i] - 0.5) * tileSize, (0.5 - shape.pts[i + 1]) * tileSize]);
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; area += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
  if (area < 0) pts.reverse();
  return (shape.mesh = plate(pts, 0.004, 0));
}
