/**
 * Software renderer of the key pictures, one thread, no dependency: groups and shapes of gl3d, one key light with soft shadows, sky and bounce,
 * rim, gloss, haze. It only serves the pictures of this directory: nothing of it goes into the game.
 */
import { writeFileSync } from 'node:fs'; import { deflateSync } from 'node:zlib'; import { spawnSync } from 'node:child_process';
const PI = Math.PI;
export const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => (v / 255) ** 2.2); };
export const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// gloss, power, metal, sheen, pattern, amount, glow
export const MAT = { matte: [0, 1, 0, 0, 0, 0], enamel: [0.6, 160, 0, 0, 0, 0], shiny: [0.9, 300, 0, 0, 0, 0], wood: [0.12, 40, 0, 0, 1, 0.3], varnish: [0.5, 170, 0, 0, 1, 0.22], brass: [1, 120, 1, 0, 0, 0], cloth: [0, 1, 0, 0.5, 2, 0.1], fur: [0.05, 20, 0, 0.6, 2, 0.16], cobble: [0.1, 30, 0, 0, 3, 0.3], wall: [0, 1, 0, 0, 2, 0.08], leaf: [0.1, 24, 0, 0.3, 2, 0.3], rubber: [0.25, 40, 0, 0.1, 0, 0], glow: [0, 1, 0, 0, 0, 0, 1], water: [0.9, 220, 0, 0, 4, 0.1], plank: [0.1, 40, 0, 0, 5, 0.3], tile: [0.15, 40, 0, 0, 6, 0.25] };
const MATS = Object.keys(MAT); let hashN = 1;
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
export const rand = (a, b = 7) => h2(a * 131 + 17, b * 977 + 3);

export class Scene {
  constructor() { this.P = []; this.N = []; this.C = []; this.M = []; this.glassTris = []; this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.stack = []; this.mt = 0; this.sparks = []; this.noShadow = []; this.cast = true; }
  push() { this.stack.push([...this.m]); return this; } pop() { this.m = this.stack.pop(); return this; }
  translate(x, y, z) { const m = this.m; for (let r = 0; r < 12; r += 4) m[r + 3] += m[r] * x + m[r + 1] * y + m[r + 2] * z; return this; }
  rot(a, b, t) { const m = this.m, c = Math.cos(t), s = Math.sin(t); for (let r = 0; r < 12; r += 4) { const p = m[r + a], q = m[r + b]; m[r + a] = p * c + q * s; m[r + b] = q * c - p * s; } return this; }
  rotateX(t) { return this.rot(1, 2, t); } rotateY(t) { return this.rot(2, 0, t); } rotateZ(t) { return this.rot(0, 1, t); }
  scale(x, y = x, z = x) { const m = this.m; for (let r = 0; r < 12; r += 4) { m[r] *= x; m[r + 1] *= y; m[r + 2] *= z; } return this; }
  in(fn) { this.push(); fn(this); return this.pop(); }
  at(x, y, z, fn) { this.push(); this.translate(x, y, z); fn(this); return this.pop(); }
  mat(name) { this.mt = MATS.indexOf(name); return this; }
  point(p) { const m = this.m; return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]]; }
  normal(n) { const m = this.m, a = [m[0], m[1], m[2]], b = [m[4], m[5], m[6]], c = [m[8], m[9], m[10]]; return norm([dot(cross(b, c), n), dot(cross(c, a), n), dot(cross(a, b), n)]); }
  tri(a, b, c, na, nb, nc, col, alpha) {
    const pa = this.point(a), pb = this.point(b), pc = this.point(c), f = cross(sub(pb, pa), sub(pc, pa));
    if (dot(f, f) < 1e-14) return;
    const A = this.normal(na), B = this.normal(nb), C = this.normal(nc);
    if (dot(f, [A[0] + B[0] + C[0], A[1] + B[1] + C[1], A[2] + B[2] + C[2]]) < 0) return this.emit(pa, pc, pb, A, C, B, col, alpha);
    this.emit(pa, pb, pc, A, B, C, col, alpha);
  }
  emit(a, b, c, A, B, C, col, alpha) {
    if (alpha !== undefined) { this.glassTris.push({ p: [a, b, c], n: [A, B, C], col, alpha, m: this.mt }); return; }
    this.P.push(...a, ...b, ...c); this.N.push(...A, ...B, ...C); this.C.push(...col); this.M.push(this.mt); this.noShadow.push(this.cast ? 0 : 1);
  }
  quad(a, b, c, d, n, col, al) { const N = Array.isArray(n[0]) ? n : [n, n, n, n]; this.tri(a, b, c, N[0], N[1], N[2], col, al); this.tri(a, c, d, N[0], N[2], N[3], col, al); }
  box(x, y, z, w, h, d, col, r) {
    col = c(col); r = Math.min(r ?? Math.min(0.03, 0.08 * Math.min(w, h, d)), w / 2, h / 2, d / 2);
    const H = [w / 2, h / 2, d / 2], O = [x, y, z];
    const v = (s, ax) => s.map((q, i) => O[i] + q * (H[i] - (i === ax ? 0 : r))); // corner of a face
    const n = (ax, sg) => { const q = [0, 0, 0]; q[ax] = sg; return q; };
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) { const u = (ax + 1) % 3, w2 = (ax + 2) % 3; const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const s = [0, 0, 0]; s[ax] = sg; s[u] = a; s[w2] = b; return v(s, ax); }); this.quad(...q, n(ax, sg), col); }
    if (r > 0) {
      for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, w2 = (ax + 2) % 3; for (const a of [1, -1]) for (const b of [1, -1]) { const s1 = [0, 0, 0], s2 = [0, 0, 0]; s1[u] = s2[u] = a; s1[w2] = s2[w2] = b; s1[ax] = -1; s2[ax] = 1; this.quad(v(s1, u), v(s2, u), v(s2, w2), v(s1, w2), [n(u, a), n(u, a), n(w2, b), n(w2, b)], col); } }
      for (const a of [1, -1]) for (const b of [1, -1]) for (const e of [1, -1]) { const s = [a, b, e]; this.tri(v(s, 0), v(s, 1), v(s, 2), n(0, a), n(1, b), n(2, e), col); }
    }
    return this;
  }
  lathe(x, y, z, pts, col, sides = 28, alpha, wave) { // [radius, height] from the foot to the top; a sharp corner is a point given twice
    col = c(col); const nn = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let d = [b[0] - a[0], b[1] - a[1]]; if (i > 0 && a[0] === p[0] && a[1] === p[1]) d = [b[0] - p[0], b[1] - p[1]]; else if (b[0] === p[0] && b[1] === p[1]) d = [p[0] - a[0], p[1] - a[1]]; return norm([d[1], -d[0]]); });
    for (let s = 0; s < sides; s++) { const a0 = s / sides * 2 * PI, a1 = (s + 1) / sides * 2 * PI;
      const at = (i, a) => { const k = wave ? wave(a, pts[i][1], i) : 1; return [x + Math.sin(a) * pts[i][0] * k, y + pts[i][1], z + Math.cos(a) * pts[i][0] * k]; }, no = (i, a) => [Math.sin(a) * nn[i][0], nn[i][1], Math.cos(a) * nn[i][0]];
      for (let i = 0; i + 1 < pts.length; i++) this.quad(at(i, a0), at(i, a1), at(i + 1, a1), at(i + 1, a0), [no(i, a0), no(i, a1), no(i + 1, a1), no(i + 1, a0)], col, alpha); }
    return this;
  }
  cylinder(x, y, z, r, h, col, sides = 24, b = 0.03) { b = Math.min(b, r / 3, h / 3); return this.lathe(x, y - h / 2, z, [[0, 0], [r - b, 0], [r - b, 0], [r, b], [r, b], [r, h - b], [r, h - b], [r - b, h], [r - b, h], [0, h]], col, sides); }
  cone(x, y, z, r, h, col, sides = 20) { return this.lathe(x, y - h / 2, z, [[0, 0], [r, 0], [r, 0], [r * 0.06, h * 0.96], [0, h]], col, sides); }
  sphere(x, y, z, r, col, alpha, seg = 22) { const n = Math.max(6, seg >> 1), p = []; for (let i = 0; i <= n; i++) { const a = i / n * PI; p.push([Math.sin(a) * r, -Math.cos(a) * r]); } col = c(col);
    for (let s = 0; s < seg; s++) { const a0 = s / seg * 2 * PI, a1 = (s + 1) / seg * 2 * PI, f = (i, a) => [Math.sin(a) * p[i][0], p[i][1], Math.cos(a) * p[i][0]]; for (let i = 0; i < n; i++) { const q = [f(i, a0), f(i, a1), f(i + 1, a1), f(i + 1, a0)], w = q.map((v) => [v[0] + x, v[1] + y, v[2] + z]); this.quad(...w, q, col, alpha); } } return this; }
  ball(x, y, z, rx, ry, rz, col, alpha, seg) { this.push(); this.translate(x, y, z); this.scale(rx, ry, rz); this.sphere(0, 0, 0, 1, col, alpha, seg); return this.pop(); }
  tube(path, r, col, sides = 10, closed = false, alpha) { // round rope along points; `r` may be a function of 0..1
    col = c(col); const n = path.length, R = typeof r === 'function' ? r : () => r; const T = path.map((p, i) => norm(sub(path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], path[closed ? (i + n - 1) % n : Math.max(0, i - 1)])));
    let u = norm(cross(T[0], Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); const F = T.map((t) => { u = norm(sub(u, t.map((q) => q * dot(u, t)))); return [u, cross(t, u)]; });
    const at = (i, k) => { const a = k / sides * 2 * PI, [p, q] = F[i], ca = Math.cos(a), sa = Math.sin(a), nr = p.map((v, j) => v * ca + q[j] * sa), rr = R(i / (n - 1)); return [path[i].map((v, j) => v + nr[j] * rr), nr]; };
    for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < sides; k++) { const j = (i + 1) % n, A = at(i, k), B = at(i, k + 1), D = at(j, k), E = at(j, k + 1); this.quad(A[0], B[0], E[0], D[0], [A[1], B[1], E[1], D[1]], col, alpha); }
    if (!closed) for (const i of [0, n - 1]) this.sphere(...path[i], R(i ? 1 : 0), col, alpha, 10);
    return this;
  }
  torus(x, y, z, R, r, col, axis = 'x', sides = 28, k = 12, sc = 1) { const p = []; for (let i = 0; i < sides; i++) { const a = i / sides * 2 * PI, u = Math.cos(a) * R, v = Math.sin(a) * R; p.push(axis === 'x' ? [x, y + u, z + v] : axis === 'y' ? [x + u, y, z + v * sc] : [x + u, y + v, z]); } return this.tube(p, r, col, k, true); }
  plate(pts, depth, col, bevel = 0.02) { // outline in x, y (convex or a fan from its middle), thickness along z
    col = c(col); const n = pts.length, m = [pts.reduce((t, p) => t + p[0], 0) / n, pts.reduce((t, p) => t + p[1], 0) / n], d = depth / 2; const inn = pts.map((p) => { const v = [p[0] - m[0], p[1] - m[1]], l = Math.hypot(...v); return [m[0] + v[0] * (1 - bevel / l), m[1] + v[1] * (1 - bevel / l)]; });
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = inn[i], b = inn[j], A = pts[i], B = pts[j]; let e = norm([B[1] - A[1], A[0] - B[0], 0]); if (e[0] * ((A[0] + B[0]) / 2 - m[0]) + e[1] * ((A[1] + B[1]) / 2 - m[1]) < 0) e = e.map((q) => -q);
      for (const s of [1, -1]) { this.tri([m[0], m[1], s * d], [a[0], a[1], s * d], [b[0], b[1], s * d], [0, 0, s], [0, 0, s], [0, 0, s], col); this.quad([a[0], a[1], s * d], [b[0], b[1], s * d], [B[0], B[1], s * (d - bevel)], [A[0], A[1], s * (d - bevel)], [[0, 0, s], [0, 0, s], e, e], col); }
      this.quad([A[0], A[1], d - bevel], [B[0], B[1], d - bevel], [B[0], B[1], bevel - d], [A[0], A[1], bevel - d], e, col); } return this; }
  ribbon(rows, col, shade) { // rows of [left, ..., right] points: a road, a cloth
    const nr = (i, j) => { const a = rows[Math.min(rows.length - 1, i + 1)][j], b = rows[Math.max(0, i - 1)][j], p = rows[i][Math.min(rows[i].length - 1, j + 1)], q = rows[i][Math.max(0, j - 1)]; const v = norm(cross(sub(p, q), sub(a, b))); return v[1] < 0 ? v.map((t) => -t) : v; };
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++) this.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j], [nr(i, j), nr(i, j + 1), nr(i + 1, j + 1), nr(i + 1, j)], c(shade ? shade(i, j) : col)); return this; }
  lump(x, y, z, r, wave, seed, col, seg = 16) { col = c(col); const n = seg >> 1, f = (i, s) => { const a = i / n * PI, b = (s % seg) / seg * 2 * PI, v = [Math.sin(a) * Math.sin(b), -Math.cos(a), Math.sin(a) * Math.cos(b)], k = r * (1 + wave * (vn(v[0] * 2.2 + seed * 9 + 40, v[1] * 2.2 + v[2] * 1.7 + 60) - 0.5) * 2); return [[x + v[0] * k, y + v[1] * k, z + v[2] * k], v]; };
    for (let s = 0; s < seg; s++) for (let i = 0; i < n; i++) { const A = f(i, s), B = f(i, s + 1), C = f(i + 1, s + 1), D = f(i + 1, s); this.quad(A[0], B[0], C[0], D[0], [A[1], B[1], C[1], D[1]], col); } return this; }
  spark(x, y, z, r, col, a = 1) { this.sparks.push({ p: this.point([x, y, z]), r, col: c(col), a }); return this; }
}
const c = (v) => (typeof v === 'string' ? hex(v) : v);

export function render(S, o) {
  const { width: W0, height: H0, ss = 1, eye, target, fov, mood, out, roll = 0 } = o, W = Math.round(W0 * ss), H = Math.round(H0 * ss);
  const t0 = Date.now(), P = Float32Array.from(S.P), N = Float32Array.from(S.N), n = S.M.length;
  const f = norm(sub(target, eye)); let r = norm(cross(f, [0, 1, 0])), u = cross(r, f); if (roll) { const cr = Math.cos(roll), sr = Math.sin(roll), r0 = r; r = r0.map((v, i) => v * cr + u[i] * sr); u = u.map((v, i) => v * cr - r0[i] * sr); }
  const F = H / 2 / Math.tan(fov / 2 * PI / 180), near = 0.15; const toEye = (p) => { const d = sub(p, eye); return [dot(d, r), dot(d, u), dot(d, f)]; };
  // --- shadow map
  const L = norm(mood.key), lr = norm(cross([0, 1, 0], L)), lu = cross(L, lr), SM = o.shadow ?? 1024, B = o.stage; const ct = B.map((q) => (q[0] + q[1]) / 2);
  let e0 = 0, e1 = 0; for (const x of B[0]) for (const y of B[1]) for (const z of B[2]) { const q = sub([x, y, z], ct); e0 = Math.max(e0, Math.abs(dot(q, lr))); e1 = Math.max(e1, Math.abs(dot(q, lu))); }
  const sm = new Float32Array(SM * SM).fill(-1e9), tx = 2 * Math.max(e0, e1) / SM, E = Math.max(e0, e1); const li = (x, y, z) => { const q = [x - ct[0], y - ct[1], z - ct[2]]; return [(dot(q, lr) + E) / tx, (dot(q, lu) + E) / tx, dot(q, L)]; };
  for (let t = 0; t < n; t++) { if (S.noShadow[t]) continue; const i = t * 9, a = li(P[i], P[i + 1], P[i + 2]), b = li(P[i + 3], P[i + 4], P[i + 5]), d = li(P[i + 6], P[i + 7], P[i + 8]); raster(a, b, d, SM, SM, (k, z) => { if (z > sm[k]) sm[k] = z; }); }
  const DISC = [[-0.94, -0.4], [0.35, -0.93], [0.9, 0.38], [-0.34, 0.93], [0, 0], [-0.45, 0.28], [0.42, -0.26], [0.2, 0.5]], soft = mood.soft / tx;
  const shadowAt = (p, nn, face, jx) => { const q = li(p[0] + nn[0] * tx * 1.6, p[1] + nn[1] * tx * 1.6, p[2] + nn[2] * tx * 1.6), nx = dot(nn, lr) / Math.max(face, 0.3), ny = dot(nn, lu) / Math.max(face, 0.3); let s = 0; const ca = Math.cos(jx), sa = Math.sin(jx); for (const [x, y] of DISC) { const dx = (x * ca - y * sa) * soft, dy = (x * sa + y * ca) * soft, i = Math.floor(q[0] + dx), j = Math.floor(q[1] + dy); if (i < 0 || j < 0 || i >= SM || j >= SM) { s++; continue; } if (sm[j * SM + i] < q[2] - (nx * dx + ny * dy) * tx + tx * 1.2) s++; } return s / 8; };
  // --- height map for the contact darkening
  const HM = 384, hb = [B[0][0], B[2][0]], hs = Math.max(B[0][1] - B[0][0], B[2][1] - B[2][0]), hm = new Float32Array(HM * HM).fill(B[1][0]);
  for (let t = 0; t < n; t++) { const i = t * 9, q = (k) => [(P[i + k] - hb[0]) / hs * HM, (P[i + k + 2] - hb[1]) / hs * HM, P[i + k + 1]]; raster(q(0), q(3), q(6), HM, HM, (k, z) => { if (z > hm[k]) hm[k] = z; }); }
  const blur = (src, rad) => { const tmp = new Float32Array(src.length), dst = new Float32Array(src.length); for (const [a, b, sx, sy] of [[src, tmp, 1, 0], [tmp, dst, 0, 1]]) for (let y = 0; y < HM; y++) for (let x = 0; x < HM; x++) { let s = 0, w = 0; for (let k = -rad; k <= rad; k++) { const xx = x + k * sx, yy = y + k * sy; if (xx < 0 || yy < 0 || xx >= HM || yy >= HM) continue; s += a[yy * HM + xx]; w++; } b[y * HM + x] = s / w; } return dst; };
  const cell = hs / HM, near1 = blur(hm, Math.max(1, Math.round(0.35 / cell))), far1 = blur(hm, Math.max(2, Math.round(0.9 / cell)));
  const openAt = (p, nn) => { const g = (h, off) => { const i = Math.floor((p[0] + nn[0] * off - hb[0]) / cell), j = Math.floor((p[2] + nn[2] * off - hb[1]) / cell); return i < 0 || j < 0 || i >= HM || j >= HM ? p[1] : h[j * HM + i]; }; const hid = Math.max(0, Math.min(1, (g(near1, 0.25) - p[1]) / 0.5)) * 0.55 + Math.max(0, Math.min(1, (g(far1, 0.5) - p[1]) / 1.2)) * 0.45; return (1 - 0.62 * hid) * (1 + 0.4 * Math.min(nn[1], 0)); };
  // --- visible triangles
  const zb = new Float32Array(W * H), id = new Int32Array(W * H).fill(-1); const scr = (e) => [W / 2 + e[0] / e[2] * F, H / 2 - e[1] / e[2] * F, 1 / e[2]];
  const clip = (tri) => { const q = []; for (let i = 0; i < 3; i++) { const a = tri[i], b = tri[(i + 1) % 3]; if (a[2] > near) q.push(a); if ((a[2] > near) !== (b[2] > near)) { const t = (near - a[2]) / (b[2] - a[2]); q.push(a.map((v, k) => v + (b[k] - v) * t)); } } return q; };
  const draw = (pts, fn) => { const q = clip(pts); for (let k = 2; k < q.length; k++) { const a = scr(q[0]), b = scr(q[k - 1]), d = scr(q[k]); raster(a, b, d, W, H, fn, true); } };
  for (let t = 0; t < n; t++) { const i = t * 9; draw([toEye([P[i], P[i + 1], P[i + 2]]), toEye([P[i + 3], P[i + 4], P[i + 5]]), toEye([P[i + 6], P[i + 7], P[i + 8]])], (k, z) => { if (z > zb[k]) { zb[k] = z; id[k] = t; } }); }
  // --- light
  const img = new Float32Array(W * H * 3); const { keyColor: K, sky, bounce, rim, rimColor, haze, window: win, windowColor } = mood, wd = norm(win), rd = norm(rim), hv = [0, 0, 0];
  const light = (p, nn, base, m, view) => {
    let [gloss, pow, metal, sheen, pat, amt, glow = 0] = MAT[MATS[m]]; let b = base;
    if (pat) { let tone = 1; const [x, y, z] = p;
      if (pat === 1) { const g = Math.abs(nn[1]) > 0.7 ? [x * 0.6 + z * 0.8, z] : [x + z, y]; tone += (vn(g[0] * 1.2, g[1] * 9) - 0.5) * 2 * amt; }
      else if (pat === 2) tone += (vn(x * 7 + y * 5, z * 7 - y * 4) - 0.5) * 2 * amt + (vn(x * 23, z * 23 + y * 21) - 0.5) * amt;
      else if (pat === 3) { const s = 0.42, row = Math.floor(z / s), xx = x / s + (row & 1) * 0.5, col = Math.floor(xx), fx = Math.abs(xx - col - 0.5), fz = Math.abs(z / s - row - 0.5), e = Math.max(0, Math.hypot(Math.max(0, fx - 0.3), Math.max(0, fz - 0.3)) - 0.1) / 0.12; tone += (h2(col, row) - 0.5) * 2 * amt * 0.6 - Math.min(1, e) * 0.34; }
      else if (pat === 4) { const a = vn(x * 2.5, z * 6), c2 = vn(x * 4 + 9, z * 9); nn = norm([nn[0] + (c2 - 0.5) * 0.25, nn[1], nn[2] + (a - 0.5) * 0.4]); tone += (a - 0.5) * 0.3; }
      else if (pat === 5) { const s = 0.34, k = Math.floor(z / s), e = Math.abs(z / s - k - 0.5); tone += (h2(k, 5) - 0.5) * amt + (vn(x * 1.1 + k * 7, z * 12) - 0.5) * amt * 1.4 - (e > 0.45 ? 0.45 : 0); }
      else if (pat === 6) { const s = 0.3, k = Math.floor(y / s), e = Math.abs(((x + z) / 0.4 + (k & 1) * 0.5) % 1); tone += (h2(k, Math.floor((x + z) / 0.4 + (k & 1) * 0.5)) - 0.5) * amt * 1.6 - (y / s - k < 0.16 ? 0.3 : 0) - (Math.abs(e - 0.5) > 0.45 ? 0.12 : 0); }
      tone = Math.max(0.05, tone); b = [base[0] * tone ** 0.9, base[1] * tone, base[2] * tone ** 1.15]; }
    const face = dot(nn, L), seen = Math.max(0, dot(nn, view)), edge = 1 - seen, lit = face > -0.05 ? shadowAt(p, nn, face, h2(p[0] * 997, p[2] * 991) * 6.28) : 0, air = openAt(p, nn), up = nn[1] * 0.5 + 0.5, rm = Math.max(0, dot(nn, rd)) * (0.25 + 0.75 * edge * edge) * air; const R = [0, 0, 0];
    let spot = 0, mir = 0, room = null, f0 = null; if (gloss > 0) { const d = 2 * dot(nn, view), q = [nn[0] * d - view[0], nn[1] * d - view[1], nn[2] * d - view[2]], hh = norm([L[0] + view[0], L[1] + view[1], L[2] + view[2]]); spot = face > 0 ? Math.max(0, dot(nn, hh)) ** pow * (pow + 8) * 0.04 * lit * gloss : 0; const w0 = dot(q, wd), ww = Math.max(0, Math.min(1, (w0 - 0.93) / 0.05)), t = Math.max(0, Math.min(1, q[1] * 0.8 + 0.35)); room = [0, 1, 2].map((i) => bounce[i] * 0.8 * (1 - t) + sky[i] * 1.3 * t + windowColor[i] * ww); mir = edge ** 5 * 0.9; }
    for (let i = 0; i < 3; i++) { let v = b[i] * (1 - metal) * (K[i] * Math.max(face, 0) * lit + (bounce[i] * (1 - up) + sky[i] * up) * air); v += (b[i] * 0.7 + 0.1) * rimColor[i] * rm; v += (b[i] + 0.06) * sheen * edge ** 3 * air * (sky[i] + K[i] * lit * 0.5); if (gloss > 0) { const f1 = metal ? b[i] : 0.045, mm = f1 + (Math.max(gloss, f1) - f1) * mir; v += f1 * K[i] * spot + mm * room[i] * (0.35 + 0.65 * air) * (0.35 + 0.65 * gloss) * (1 + 0.35 * metal); } if (glow) v = v * (1 - glow) + b[i] * 1.25 * glow; R[i] = v; }
    return R; };
  const fogOf = (d) => Math.min(haze.most, 1 - Math.exp(-Math.max(0, d - haze.start) * haze.density));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x, dx = (x + 0.5 - W / 2) / F, dy = (H / 2 - y - 0.5) / F, ray = [f[0] + r[0] * dx + u[0] * dy, f[1] + r[1] * dx + u[1] * dy, f[2] + r[2] * dx + u[2] * dy], t = id[k]; let col;
    if (t < 0) col = o.backdrop(norm(ray), x / W, y / H); else { const d = 1 / zb[k], p = [eye[0] + ray[0] * d, eye[1] + ray[1] * d, eye[2] + ray[2] * d], i = t * 9; const a = [P[i], P[i + 1], P[i + 2]], ab = sub([P[i + 3], P[i + 4], P[i + 5]], a), ac = sub([P[i + 6], P[i + 7], P[i + 8]], a), ap = sub(p, a), d00 = dot(ab, ab), d01 = dot(ab, ac), d11 = dot(ac, ac), d20 = dot(ap, ab), d21 = dot(ap, ac), q = d00 * d11 - d01 * d01, v = (d11 * d20 - d01 * d21) / q, w = (d00 * d21 - d01 * d20) / q, uu = 1 - v - w; let nn = norm([N[i] * uu + N[i + 3] * v + N[i + 6] * w, N[i + 1] * uu + N[i + 4] * v + N[i + 7] * w, N[i + 2] * uu + N[i + 5] * v + N[i + 8] * w]); const view = norm([-ray[0], -ray[1], -ray[2]]); if (dot(nn, view) < 0 && dot(nn, view) > -0.3) { /* edge of a smooth shape */ } else if (dot(nn, view) < 0) nn = nn.map((z) => -z); col = light(p, nn, [S.C[t * 3], S.C[t * 3 + 1], S.C[t * 3 + 2]], S.M[t], view); const g = fogOf(d); col = col.map((z, i) => z * (1 - g) + haze.color[i] * g); }
    img[k * 3] = col[0]; img[k * 3 + 1] = col[1]; img[k * 3 + 2] = col[2]; }
  // --- glass, far to near, front faces
  const glass = S.glassTris.map((g) => ({ ...g, e: g.p.map(toEye) })).sort((a, b) => (b.e[0][2] + b.e[1][2] + b.e[2][2]) - (a.e[0][2] + a.e[1][2] + a.e[2][2]));
  for (const g of glass) { const fn = norm(cross(sub(g.p[1], g.p[0]), sub(g.p[2], g.p[0]))); const mid = g.p[0], view0 = norm(sub(eye, mid)); if (dot(fn, view0) < 0) continue; const a = scr(g.e[0]), b = scr(g.e[1]), d = scr(g.e[2]), ar = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); if (g.e.some((q) => q[2] < near)) continue;
    raster(a, b, d, W, H, (k, z) => { if (z <= zb[k]) return; const x = k % W + 0.5, y = Math.floor(k / W) + 0.5, w1 = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / ar, w2 = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / ar, w0 = 1 - w1 - w2; const nn = norm([0, 1, 2].map((i) => g.n[0][i] * w0 + g.n[1][i] * w1 + g.n[2][i] * w2)), p = [0, 1, 2].map((i) => g.p[0][i] * w0 + g.p[1][i] * w1 + g.p[2][i] * w2), view = norm(sub(eye, p)), col = light(p, nn, g.col, g.m, view), edge = 1 - Math.max(0, dot(nn, view)), al = Math.min(1, g.alpha + edge ** 3 * 0.5), pk = Math.max(...col); const aa = pk > 3.2 ? Math.min(1, al + (pk - 3.2) * 0.5) : al; for (let i = 0; i < 3; i++) img[k * 3 + i] = img[k * 3 + i] * (1 - aa) + col[i] * aa; }, true); }
  for (const s of S.sparks) { const e = toEye(s.p); if (e[2] < near) continue; const [x, y, z] = scr(e), R = s.r * F * z; for (let j = Math.max(0, Math.floor(y - R)); j < Math.min(H, y + R); j++) for (let i = Math.max(0, Math.floor(x - R)); i < Math.min(W, x + R); i++) { const q = Math.hypot(i + 0.5 - x, j + 0.5 - y) / R, k = j * W + i; if (q < 1 && z > zb[k]) { const a = s.a * (1 - q * q) ** 1.5; for (let h = 0; h < 3; h++) img[k * 3 + h] += s.col[h] * a; } } }
  // --- down to size, tone curve, file
  const px = Buffer.alloc(W0 * H0 * 3), kk = ss; for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) { let q = [0, 0, 0]; for (let j = 0; j < kk; j++) for (let i = 0; i < kk; i++) { const k = ((y * kk + j) * W + x * kk + i) * 3; for (let h = 0; h < 3; h++) q[h] += tone1(img[k + h]); } q = q.map((v) => untone(v / (kk * kk))); const nx = x / W0 * 2 - 1, ny = y / H0 * 2 - 1, vg = 1 - (mood.vignette ?? 0.15) * Math.max(0, (nx * nx * 0.6 + ny * ny * 0.75 - 0.25) / 1.1); q = finish(q.map((v) => v * vg * mood.exposure), mood.saturation); for (let h = 0; h < 3; h++) px[(y * W0 + x) * 3 + h] = Math.max(0, Math.min(255, Math.round(q[h] * 255))); }
  writePng(out, W0, H0, px); console.log(out, n, 'triangles', S.glassTris.length, 'glass', ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  return { project: (p) => { const e = toEye(p); return [W0 / 2 + e[0] / e[2] * F / ss, H0 / 2 - e[1] / e[2] * F / ss, e[2]]; } };
}
const tone1 = (v) => v / (1 + v), untone = (v) => v / (1 - Math.min(v, 0.999)); // the mean of an edge stays between its two sides
function finish(q, sat) { const l = 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]; q = q.map((v) => Math.max(0, l + (v - l) * sat)); const low = Math.min(...q), cut = low < 0.08 ? low - 6.25 * low * low : 0.04; q = q.map((v) => v - cut); const pk = Math.max(...q); if (pk > 0.76) { const top = 1 - 0.0576 / (pk - 0.52), g = 1 - 1 / (0.15 * (pk - top) + 1); q = q.map((v) => v * top / pk * (1 - g) + top * g); } return q.map((v) => (v < 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); }
function raster(a, b, d, W, H, fn, persp) { const ar = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); if (Math.abs(ar) < 1e-9) return; const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], d[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], d[1]))); if (x0 > x1 || y0 > y1) return; const ia = 1 / ar;
  for (let y = y0; y <= y1; y++) { const py = y + 0.5; for (let x = x0; x <= x1; x++) { const pxx = x + 0.5, w1 = ((pxx - a[0]) * (d[1] - a[1]) - (py - a[1]) * (d[0] - a[0])) * ia, w2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (pxx - a[0])) * ia; if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue; fn(y * W + x, a[2] + (b[2] - a[2]) * w1 + (d[2] - a[2]) * w2); } } }
function writePng(file, w, h, rgb) { const crcT = Array.from({ length: 256 }, (_, n) => { let q = n; for (let k = 0; k < 8; k++) q = q & 1 ? 0xedb88320 ^ q >>> 1 : q >>> 1; return q >>> 0; }), crc = (b) => { let q = 0xffffffff; for (const v of b) q = crcT[(q ^ v) & 255] ^ q >>> 8; return (q ^ 0xffffffff) >>> 0; }, chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; }; const hd = Buffer.alloc(13); hd.writeUInt32BE(w); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2; const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))])); }
