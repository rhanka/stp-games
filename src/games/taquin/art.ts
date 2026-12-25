// Four original flat-shape pictures, clipped analytically to every tile via Sutherland-Hodgman for 2D and 3D.
import type { Color } from '../../gl/types';
import { type Mesh, type Point2, plate } from '../../gl3d/shapes';
import type { PicId } from './rules';

const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
export interface RawShape { readonly pts: readonly number[]; readonly color: Color; buf: number[] }
export interface ClippedShape { readonly pts: readonly number[]; readonly color: Color; readonly rect: readonly [number, number, number, number] | null; buf: number[]; mesh?: Mesh }

const mk = (pts: readonly number[], c: number): RawShape => ({ pts, color: hex(c), buf: pts.slice() });
const rect = (x: number, y: number, w: number, h: number, c: number): RawShape => mk([x, y, x + w, y, x + w, y + h, x, y + h], c);
const disc = (cx: number, cy: number, r: number, c: number, sides = 12): RawShape => {
  const pts: number[] = [];
  for (let i = 0; i < sides; i++) { const a = (i * Math.PI * 2) / sides; pts.push(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  return mk(pts, c);
};

export const PICTURES: Readonly<Record<PicId, readonly RawShape[]>> = {
  phare: [
    rect(0, 0, 1, 1, 0x78b4e3), disc(0.78, 0.22, 0.11, 0xffd15c), disc(0.22, 0.2, 0.08, 0xf7f9fc),
    rect(0, 0.64, 1, 0.36, 0x236499), rect(0.08, 0.75, 0.3, 0.035, 0x65a8db), rect(0.54, 0.84, 0.34, 0.035, 0x65a8db),
    mk([0, 0.68, 0.16, 0.56, 0.46, 0.56, 0.6, 0.72, 0, 0.72], 0x57524f),
    mk([0.24, 0.58, 0.28, 0.24, 0.4, 0.24, 0.44, 0.58], 0xf5efe2),
    mk([0.256, 0.44, 0.268, 0.34, 0.412, 0.34, 0.424, 0.44], 0xd64538),
    rect(0.315, 0.49, 0.05, 0.09, 0x8c2d25), rect(0.26, 0.23, 0.16, 0.025, 0x2b303a),
    rect(0.29, 0.16, 0.1, 0.08, 0xffe07d), mk([0.25, 0.17, 0.34, 0.07, 0.43, 0.17], 0x2b303a),
  ],
  ballon: [
    rect(0, 0, 1, 1, 0x8ac7f0), disc(0.2, 0.2, 0.1, 0xffe066), disc(0.8, 0.24, 0.09, 0xfffdf5),
    disc(0.22, 1.05, 0.58, 0x5d965c), disc(0.8, 1.06, 0.55, 0x3b7341),
    rect(0.455, 0.54, 0.014, 0.16, 0x5c381f), rect(0.531, 0.54, 0.014, 0.16, 0x5c381f), rect(0.44, 0.69, 0.12, 0.1, 0x8c5730),
    disc(0.5, 0.34, 0.23, 0xe04e39),
    mk([0.42, 0.13, 0.58, 0.13, 0.61, 0.34, 0.55, 0.54, 0.45, 0.54, 0.39, 0.34], 0xf2bd39),
    rect(0.46, 0.13, 0.08, 0.41, 0x2a9d8f), rect(0.44, 0.53, 0.12, 0.04, 0x9e3528),
  ],
  jardin: [
    rect(0, 0, 1, 1, 0x96d1f2), rect(0, 0.46, 1, 0.04, 0x8a5b32),
    rect(0.08, 0.35, 0.12, 0.23, 0xa67444), rect(0.44, 0.35, 0.12, 0.23, 0xa67444), rect(0.8, 0.35, 0.12, 0.23, 0xa67444),
    rect(0, 0.56, 1, 0.44, 0x4b8f42), disc(0.8, 0.52, 0.18, 0x2f6b2e),
    disc(0.76, 0.46, 0.055, 0xf2c230), disc(0.88, 0.54, 0.05, 0xe86f51),
    disc(0.26, 0.73, 0.105, 0x2e333b), disc(0.26, 0.73, 0.04, 0xd9c8a9),
    mk([0.24, 0.5, 0.36, 0.39, 0.54, 0.41, 0.62, 0.5], 0x5c3c24),
    mk([0.2, 0.48, 0.66, 0.48, 0.58, 0.68, 0.3, 0.68], 0xc94136),
    rect(0.56, 0.5, 0.26, 0.04, 0x7a4926), rect(0.54, 0.64, 0.04, 0.16, 0x7a4926),
  ],
  train: [
    rect(0, 0, 1, 1, 0x1c274a), disc(0.78, 0.2, 0.11, 0xffeaa0),
    rect(0.16, 0.16, 0.04, 0.04, 0xfff6d6), rect(0.46, 0.12, 0.035, 0.035, 0xfff6d6),
    mk([0, 0.68, 0.32, 0.46, 0.7, 0.52, 1, 0.68, 1, 0.72, 0, 0.72], 0x2d3b66),
    rect(0, 0.7, 1, 0.3, 0x3d3533), rect(0, 0.73, 1, 0.04, 0x9ba2b0),
    disc(0.22, 0.28, 0.07, 0xd9e1f2), disc(0.3, 0.2, 0.055, 0xd9e1f2),
    rect(0.18, 0.34, 0.08, 0.14, 0x262c3d), rect(0.12, 0.46, 0.3, 0.2, 0xb83a32),
    rect(0.34, 0.36, 0.16, 0.3, 0x262c3d), rect(0.37, 0.4, 0.1, 0.09, 0xffd66b),
    disc(0.11, 0.54, 0.045, 0xfff2a6), rect(0.55, 0.42, 0.34, 0.24, 0x2d7a7d),
    rect(0.6, 0.46, 0.09, 0.08, 0xffd66b), rect(0.75, 0.46, 0.09, 0.08, 0xffd66b),
    disc(0.2, 0.68, 0.068, 0xd4a238), disc(0.4, 0.68, 0.068, 0xd4a238), disc(0.72, 0.68, 0.068, 0xd4a238),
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
