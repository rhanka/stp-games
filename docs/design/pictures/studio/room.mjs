// The place shared by every scene: the living room of the 3D direction. A walnut table, a lamp, three books, a cup, a window.
import { S, C, E, sdBox, sdBox2, sdTrap, sdCap, len2, len3, smin, smooth, clamp, mix, mixC, lin, setC, fbm, noise } from './core.mjs';
const { abs, min, max, sin, cos, exp, sqrt } = Math;
export const WALNUT = { day: [lin('#a56a3c'), lin('#6a3d22')], night: [lin('#80501f'), lin('#432510')] };
const BRASS = lin('#eba750'), COVERS = [lin('#8c2f3c'), lin('#1f6675'), lin('#93703a')], PAGES = lin('#efe2c6'), CHINA = lin('#f3e9da'), TEA = lin('#7d3c2c');
const seg = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, h = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)); return len2(px - ax - dx * h, py - ay - dy * h); };
const BOOKS = [[0, 0.24, 0.02, 1.98, 1.34], [0.06, 0.7, 0.16, 1.86, 1.27], [0.02, 1.14, -0.32, 1.78, 1.2]]; // x, y of the middle, turn, half width, half depth
/** The things of the table. `at`: { lamp: [x, z], books: [x, z, turn], cup: [x, z] }, `y0` the height of the table, `k` the size. */
export function things(at, y0, k = 1) {
  const near = (px, pz, r) => sqrt(px * px + pz * pz) - r;
  const map = (x, y, z, out) => { // out.d, out.limit; sets S.m
    const Y = (y - y0) / k;
    if (at.lamp) {
      const px = (x - at.lamp[0]) / k, pz = (z - at.lamp[1]) / k, b = near(px, pz, 1.7);
      if (b > 0.4 || Y > 5.8) out.limit = min(out.limit, max(b, Y - 5.4, 0.1) * k);
      else {
        const r = len2(px, pz); let q = min(sdBox2(r, Y - 0.07, 1.14, 0.07, 0.05), smin(sdTrap(r, Y, 0.98, 0.1, 0.13, 0.46), sdCap(px, Y, pz, 0, 0.3, 0, 0, 3.0, 0, 0.1), 0.34)); q = smin(q, len3(px, Y - 1.02, pz) - 0.2, 0.16);
        if (q * k < out.d) { out.d = q * k; S.m = 31; }
        q = seg(r, Y, 1.5, 1.95, 1.04, 4.05) - 0.03; if (q * k < out.d) { out.d = q * k; S.m = 30; }
      }
    }
    if (at.books) {
      const B = k * (at.books[3] ?? 1), Y = (y - y0) / B, px = (x - at.books[0]) / B, pz = (z - at.books[1]) / B, b = near(px, pz, 2.5);
      if (b > 0.4) out.limit = min(out.limit, max(b, 0.1) * B);
      else for (const [i, [bx, by, turn, hx, hz]] of BOOKS.entries()) { const a = (at.books[2] ?? 0) + (at.turns?.[i] ?? turn), u = (px - bx) * cos(a) + pz * sin(a), v = -(px - bx) * sin(a) + pz * cos(a); let q = sdBox(u, Y - by, v, hx, 0.2, hz, 0.03); q = max(q, -sdBox(u - 0.12, Y - by, v, hx, 0.145, hz + 0.2, 0.01)); q = min(q, sdBox(u - 0.02, Y - by, v, hx - 0.09, 0.15, hz - 0.08, 0.01)); if (q * B < out.d) { out.d = q * B; S.m = 32 + i; } }
    }
    if (at.cup) {
      const px = (x - at.cup[0]) / k, pz = (z - at.cup[1]) / k, b = near(px, pz, 1.25);
      if (b > 0.4) out.limit = min(out.limit, max(b, 0.1) * k);
      else {
        const r = len2(px, pz); let q = min(seg(r, Y, 0.1, 0.05, 0.62, 0.06), seg(r, Y, 0.62, 0.06, 1.1, 0.2)) - 0.035;
        q = min(q, max(abs(len2(r, (Y - 0.98) * 0.92) - 0.72) - 0.035, Y - 1.02)); q = min(q, sdBox2(r, Y - 0.17, 0.34, 0.09, 0.03));
        const hx = px * 0.82 + pz * 0.57 - 0.84, hz = -px * 0.57 + pz * 0.82; q = min(q, max(len2(len2(hx, Y - 0.66) - 0.26, hz) - 0.052, -hx - 0.2));
        if (q * k < out.d) { out.d = q * k; S.m = 36; }
        q = sdBox2(r, Y - 0.86, 0.69, 0.02, 0.005); if (q * k < out.d) { out.d = q * k; S.m = 37; }
      }
    }
  };
  /** Material of a thing; false when `m` is not one of them. */
  const shade = (m, x, y, z, nx, ny, nz, night) => {
    if (m < 30) return false; const Y = (y - y0) / k;
    if (m === 30) { const t = clamp((Y - 1.95) / 2.1), px = x - at.lamp[0], pz = z - at.lamp[1], inside = nx * px + nz * pz < 0; const seam = Y < 2.03 || Y > 3.98; setC(seam ? lin('#f4dcae') : lin('#f0dcb8'), 0); C.wrap = 0.6; if (night) { const g = exp(-((t - 0.22) ** 2) / 0.12); C.r *= 0.05; C.g *= 0.05; C.b *= 0.05; if (inside) { C.er = 0.13 + 0.2 * (1 - t); C.eg = 0.075 + 0.11 * (1 - t); C.eb = 0.03 + 0.04 * (1 - t); } else if (seam) { C.er = 3; C.eg = 1.5; C.eb = 0.72; } else { C.er = 2.4 + 0.6 * g; C.eg = 0.28 + 0.3 * g; C.eb = 0.115 + 0.13 * g; } } return true; }
    if (m === 31) { setC(BRASS, night ? 0.4 : 0.6, 0.4); if (night) { C.er = 0.1; C.eg = 0.055; C.eb = 0.012; } return true; }
    if (m <= 34) { const B = k * (at.books[3] ?? 1), Y = (y - y0) / B, i = m - 32, [bx, by, turn, hx, hz] = BOOKS[i], a = (at.books[2] ?? 0) + (at.turns?.[i] ?? turn), px = (x - at.books[0]) / B - bx, pz = (z - at.books[1]) / B, u = px * cos(a) + pz * sin(a), v = -px * sin(a) + pz * cos(a), paper = abs(Y - by) < 0.148 && u > -hx + 0.08; if (paper) { const l = noise(u * 3, Y * 90, v * 3); setC(PAGES.map((q) => q * (0.72 + 0.28 * l)), 0); } else { const g = fbm(x * 6, y * 6, z * 6, 3); const edge = abs(abs(u) - hx + 0.2) < 0.02 || abs(abs(v) - hz + 0.2) < 0.02; setC(COVERS[i].map((q) => q * (0.82 + 0.3 * g)), 0.18); if (edge && ny > 0.8) setC(mixC(COVERS[i], BRASS, 0.55), 0.4, 0); } return true; }
    if (m === 36) { setC(CHINA, 0.5); C.wrap = 0.3; return true; }
    if (m === 37) { setC(TEA, 0.6); return true; }
    return false;
  };
  return { map, shade };
}
/** Walnut planks along x. */
export function walnut(x, z, mood, wood, seed = 4, plank = 2.5) { const [a, b] = WALNUT[mood]; return wood(z, x, a, b, { plank, seed }); }
/** What stands behind the table, out of focus: the wall, the glow of the lamp, the window. `eye` and the depth of the wall place it. */
export function backdrop(mood, eye, { depth = -34, glow = [-9, 6], pane = [7.5, 21.5, 1.5, 19], blur = 0.55, size = 1, discs, wide = 1, dim = 1 } = {}) {
  const night = mood === 'night', [x0, x1, y0, y1] = pane;
  const w1 = night ? lin('#77553a') : lin('#8fa07c'), w2 = night ? lin('#170b0d') : lin('#4c6656');
  const box = (v, a, b) => smooth(a - blur, a + blur, v) * smooth(b + blur, b - blur, v);
  const DISCS = night ? discs ?? [[-1.9, -2.4, 1.02, 0.6], [0.6, -4.9, 0.62, 0.5], [-2.9, -5.9, 0.46, 0.6], [2.1, -7.2, 0.78, 0.5]] : [];
  return (dx, dy, dz) => {
    const t = (depth - eye[2]) / min(dz, -1e-3), X = (eye[0] + dx * t) / size, Y = (eye[1] + dy * t) / size;
    const r = len2((X - glow[0]) * 0.8, Y - glow[1]), g = exp(-(r * r) / ((night ? 130 : 420) * wide * wide)); let c = mixC(w2, w1, clamp(g * (night ? 1 : 0.9)));
    for (const [cx, cy, R, a] of DISCS) { const q = smooth(R + 0.16 * wide, R - 0.16 * wide, len2(X - cx, Y - cy)) * a; c = mixC(c, lin('#d99a55'), q * 0.75); }
    const inside = box(X, x0, x1) * box(Y, y0, y1);
    if (inside > 0) {
      const v = clamp((Y - y0) / (y1 - y0)), sky = night ? mixC(lin('#c9b0b4'), lin('#3f63a0'), smooth(0, 0.85, v)) : mixC(lin('#fff4d8'), lin('#cfe6ee'), smooth(0.1, 0.9, v)); let s = sky.map((q) => q * (night ? 0.95 : 1.55));
      if (!night) { const h = 0.3 + 0.12 * sin(X * 0.7) + 0.05 * sin(X * 1.9 + 1); s = mixC(s, [0.34, 0.5, 0.2], smooth(h + 0.07, h - 0.07, v) * 0.8); }
      const bar = max(smooth(0.42 + blur * 0.4, 0.42 - blur * 0.4, abs(X - (x0 + x1) / 2)), smooth(0.36 + blur * 0.4, 0.36 - blur * 0.4, abs(Y - (y0 + (y1 - y0) * 0.52)))); s = mixC(s, night ? [0.03, 0.022, 0.03] : [0.86, 0.82, 0.72], bar * 0.93);
      c = mixC(c, s, inside);
    }
    if (dim !== 1) c = c.map((q) => q * dim);
    E.r = c[0]; E.g = c[1]; E.b = c[2];
  };
}
/** Where a point of the screen (0..1) meets the plane y = h. */
export function ground(cam, aspect, sx, sy, h = 0) { const u = (sx * 2 - 1 + cam.shift[0]) * aspect * cam.k, v = (1 - sy * 2 + cam.shift[1]) * cam.k, d = [0, 1, 2].map((i) => cam.f[i] + cam.r[i] * u + cam.up[i] * v), t = (h - cam.eye[1]) / d[1]; return [cam.eye[0] + d[0] * t, cam.eye[2] + d[2] * t]; }
/** The same wall drawn on the screen, square to it, as in the reference picture of the 3D direction. Places are fractions of the screen; `aspect` = width / height. */
export function wallpaper(mood, cam, aspect, { glow = [0.29, 0.135], pane = [0.643, 0.978, -0.02, 0.2266], bars = [0.811, 0.109], discs = [[0.4676, 0.0625, 0.04, 0.62], [0.5444, 0.1219, 0.0243, 0.5], [0.4167, 0.1438, 0.0187, 0.52], [0.6, 0.1813, 0.0315, 0.42]], blur = 0.0125 } = {}) {
  const night = mood === 'night', [x0, x1, y0, y1] = pane;
  const w1 = night ? lin('#8e6637') : lin('#9db08c'), w2 = night ? lin('#1f0b10') : lin('#5f7a63');
  const box = (v, a, b, e) => smooth(a - e, a + e, v) * smooth(b + e, b - e, v);
  return (dx, dy, dz) => {
    const zf = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2], a = (dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2]) / zf / cam.k / aspect, b = (dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2]) / zf / cam.k;
    const X = 0.5 + (a - cam.shift[0]) / 2, Y = 0.5 - (b - cam.shift[1]) / 2, h = 1 / aspect;
    const r = len2(X - glow[0], (Y - glow[1]) * h), g = night ? exp(-(r * r * r) / 0.026) : exp(-(r * r) / 0.5);
    let c = mixC(w2, w1, clamp(g));
    if (night) for (const [cx, cy, R, s] of discs) { const q = smooth(R + 0.004, R - 0.004, len2(X - cx, (Y - cy) * h)) * s; c = mixC(c, lin('#9d784a'), q); }
    const inside = box(X, x0, x1, blur) * box(Y * h, y0 * h, y1 * h, blur);
    if (inside > 0) {
      const v = clamp(1 - Y / y1); let s = night ? mixC(lin('#b2a2aa'), lin('#4d6796'), smooth(0.02, 0.95, v)) : mixC(lin('#fff4d8'), lin('#cfe6ee'), smooth(0.1, 0.9, v)).map((q) => q * 1.35);
      if (!night) { const k = 0.3 + 0.1 * sin(X * 26) + 0.04 * sin(X * 71 + 1); s = mixC(s, [0.34, 0.5, 0.2], smooth(k + 0.09, k - 0.09, v) * 0.75); }
      const bar = max(smooth(0.0115, 0.002, abs(X - bars[0])), smooth(0.0115, 0.002, abs((Y - bars[1]) * h))); s = mixC(s, night ? lin('#2a1c2a') : lin('#d9cfb4'), bar * 0.92);
      c = mixC(c, s, inside);
    }
    E.r = c[0]; E.g = c[1]; E.b = c[2];
  };
}
