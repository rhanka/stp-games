// A small distance-field renderer for still pictures: one light, soft shadows, occlusion, gloss. Scratch tool, no browser.
export const S = { m: 0, d: 0, ray: 0 }; // d: true distance, without the limits that only shorten a step
// // material of the last map()
export const C = { r: 0, g: 0, b: 0, gloss: 0, metal: 0, sheen: 0, er: 0, eg: 0, eb: 0, wrap: 0, bump: 0 };
export const E = { r: 0, g: 0, b: 0 };
const { sqrt, abs, min, max, floor, exp, pow } = Math;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const len2 = (x, y) => sqrt(x * x + y * y);
export const len3 = (x, y, z) => sqrt(x * x + y * y + z * z);
// ---------- noise ----------
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const rnd = (x, y = 0, z = 0) => hash(x | 0, y | 0, z | 0);
export function noise(x, y, z) {
  const xi = floor(x), yi = floor(y), zi = floor(z);
  let u = x - xi, v = y - yi, w = z - zi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = mix(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), b = mix(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u);
  const c = mix(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), d = mix(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u);
  return mix(mix(a, b, v), mix(c, d, v), w);
}
export const fbm = (x, y, z, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); t += a; x = x * 2.03 + 11.7; y = y * 2.03 + 3.1; z = z * 2.03 + 7.9; a *= 0.5; } return s / t; };
// ---------- distances ----------
export const sdBox = (x, y, z, hx, hy, hz, r = 0) => { const a = abs(x) - hx + r, b = abs(y) - hy + r, c = abs(z) - hz + r; const o = len3(max(a, 0), max(b, 0), max(c, 0)); return o + min(max(a, max(b, c)), 0) - r; };
export const sdBox2 = (x, y, hx, hy, r = 0) => { const a = abs(x) - hx + r, b = abs(y) - hy + r; return len2(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r; };
export const sdCap = (x, y, z, ax, ay, az, bx, by, bz, r) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az; const h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)); return len3(px - dx * h, py - dy * h, pz - dz * h) - r; };
/** Half profile of a cone: radius r1 at y1, r2 at y2 (y1 < y2). */
export function sdTrap(r, y, r1, y1, r2, y2) {
  const he = (y2 - y1) / 2, yy = y - (y1 + y2) / 2;
  const k1x = r2, k1y = he, k2x = r2 - r1, k2y = 2 * he;
  const cax = r - min(r, yy < 0 ? r1 : r2), cay = abs(yy) - he;
  const t = clamp(((k1x - r) * k2x + (k1y - yy) * k2y) / (k2x * k2x + k2y * k2y));
  const cbx = r - k1x + k2x * t, cby = yy - k1y + k2y * t;
  const s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * sqrt(min(cax * cax + cay * cay, cbx * cbx + cby * cby));
}
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export function sdPoly(px, py, v) {
  const n = v.length; let d = (px - v[0][0]) ** 2 + (py - v[0][1]) ** 2, s = 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ex = v[j][0] - v[i][0], ey = v[j][1] - v[i][1], wx = px - v[i][0], wy = py - v[i][1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)), bx = wx - ex * t, by = wy - ey * t;
    d = min(d, bx * bx + by * by);
    const c1 = py >= v[i][1], c2 = py < v[j][1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * sqrt(d);
}
export const extrude = (d2, z, h, r = 0) => { const a = d2 + r, b = abs(z) - h + r; return min(max(a, b), 0) + len2(max(a, 0), max(b, 0)) - r; };
export const lin = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
export const setC = (c, gloss = 0, metal = 0, sheen = 0) => { C.r = c[0]; C.g = c[1]; C.b = c[2]; C.gloss = gloss; C.metal = metal; C.sheen = sheen; C.er = C.eg = C.eb = 0; C.wrap = 0; };
export const mixC = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
// ---------- tracing ----------
export function march(scene, ox, oy, oz, dx, dy, dz, t0, t1, steps = 180) {
  let t = t0;
  const eps = scene.eps ?? 0.0006;
  for (let i = 0; i < steps; i++) {
    const d = scene.map(ox + dx * t, oy + dy * t, oz + dz * t);
    if (d < eps * (1 + t * 0.12)) return t;
    t += d * (scene.step ?? 0.92);
    if (t > t1) return -1;
  }
  return t < t1 ? t : -1;
}
export function shadow(scene, ox, oy, oz, dx, dy, dz, t1, k) {
  let res = 1, t = 0.012;
  for (let i = 0; i < 110; i++) {
    const st = scene.map(ox + dx * t, oy + dy * t, oz + dz * t), h = S.d;
    if (h < 0.0004) return 0;
    res = min(res, (k * h) / t);
    t += clamp(st * 0.85, 0.008, 0.35);
    if (t > t1 || res < 0.004) break;
  }
  res = clamp(res);
  return res * res * (3 - 2 * res);
}
const N = [0, 1, 0];
function normal(scene, x, y, z, e) {
  const a = scene.map(x + e, y - e, z - e), b = scene.map(x - e, y - e, z + e), c = scene.map(x - e, y + e, z - e), d = scene.map(x + e, y + e, z + e);
  const nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d; const l = len3(nx, ny, nz) || 1;
  N[0] = nx / l; N[1] = ny / l; N[2] = nz / l;
}
function occlusion(scene, x, y, z, nx, ny, nz, r) {
  let o = 0, s = 1;
  for (let i = 1; i <= 5; i++) { const h = (r * i * i) / 25 + 0.006; scene.map(x + nx * h, y + ny * h, z + nz * h); o += (h - min(S.d, h)) * s; s *= 0.72; }
  return clamp(1 - (o * 1.9) / r * 0.55);
}
const out = [0, 0, 0];
export const G = { m: 0, t: 0, nx: 0, ny: 0, nz: 0 };
export function trace(scene, ox, oy, oz, dx, dy, dz, depth) {
  S.ray = depth ? 1 : 0;
  const t = march(scene, ox, oy, oz, dx, dy, dz, depth ? 0.01 : scene.near ?? 0.01, scene.far ?? 60, depth ? 70 : 220);
  if (t < 0) { scene.env(dx, dy, dz, true); if (!depth) { G.m = -1; G.t = 99; G.nx = G.ny = G.nz = 0; } out[0] = E.r; out[1] = E.g; out[2] = E.b; return out; }
  const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
  scene.map(x, y, z); const m = S.m;
  normal(scene, x, y, z, 0.0009 + t * 0.00006);
  let nx = N[0], ny = N[1], nz = N[2];
  if (!depth) { G.m = m; G.t = t; G.nx = nx; G.ny = ny; G.nz = nz; }
  scene.shade(m, x, y, z, nx, ny, nz);
  const ar = C.r, ag = C.g, ab = C.b, gloss = C.gloss, metal = C.metal, sheen = C.sheen, er = C.er, eg = C.eg, eb = C.eb, wrap = C.wrap;
  S.ray = 1;
  const ao = occlusion(scene, x, y, z, nx, ny, nz, scene.aoRadius ?? 0.5);
  let r = 0, g = 0, b = 0, sr = 0, sg = 0, sb = 0;
  const nv = max(-(nx * dx + ny * dy + nz * dz), 0);
  const px = x + nx * 0.004, py = y + ny * 0.004, pz = z + nz * 0.004;
  let vis = 0;
  for (const L of scene.lights) {
    let lx, ly, lz, far, fall = 1;
    if (L.pos) { lx = L.pos[0] - x; ly = L.pos[1] - y; lz = L.pos[2] - z; const d = len3(lx, ly, lz); lx /= d; ly /= d; lz /= d; far = d; fall = (L.range * L.range) / (L.range * L.range * 0.25 + d * d); if (L.aim) { const c = -(lx * L.aim[0] + ly * L.aim[1] + lz * L.aim[2]); fall *= smooth(L.outer, L.inner, c); } }
    else { [lx, ly, lz] = L.dir; far = L.far ?? 14; }
    let nl = nx * lx + ny * ly + nz * lz; const w = wrap * 0.5; nl = max((nl + w) / (1 + w), 0);
    if (nl <= 0 || fall <= 0.002) continue;
    let sh = L.k ? shadow(scene, px, py, pz, lx, ly, lz, far, L.k) : 1;
    if (sh > 0 && L.mask) sh *= L.mask(x, y, z);
    sh = mix(1, sh, L.strength ?? 1);
    const q = nl * sh * fall;
    vis = max(vis, sh * fall);
    r += L.color[0] * q; g += L.color[1] * q; b += L.color[2] * q;
    if (gloss > 0) {
      const hx = lx - dx, hy = ly - dy, hz = lz - dz, hl = len3(hx, hy, hz) || 1;
      const nh = max((nx * hx + ny * hy + nz * hz) / hl, 0), p = pow(2, 3 + gloss * 7.5);
      const s = pow(nh, p) * (p + 8) * 0.04 * gloss * sh * fall * (nl > 0 ? 1 : 0) * 0.5 * (scene.specular ?? 1);
      sr += L.color[0] * s; sg += L.color[1] * s; sb += L.color[2] * s;
    }
  }
  const up = 0.5 + 0.5 * ny, A = scene.ambient;
  const aoS = ao * ao * (3 - 2 * ao) * 0.6 + ao * 0.4;
  r += mix(A.ground[0], A.sky[0], up) * aoS; g += mix(A.ground[1], A.sky[1], up) * aoS; b += mix(A.ground[2], A.sky[2], up) * aoS;
  const f = pow(1 - nv, 5);
  if (sheen > 0) { const q = sheen * pow(1 - nv, 2.5) * aoS; r += q; g += q; b += q; }
  let R = ar * r * (1 - metal) + er, Gg = ag * g * (1 - metal) + eg, B = ab * b * (1 - metal) + eb;
  if (gloss > 0) {
    const fr = metal ? 1 : clamp(0.04 + 0.96 * f) * mix(0.35, 1, gloss);
    const k = 2 * (nx * dx + ny * dy + nz * dz), rx = dx - k * nx, ry = dy - k * ny, rz = dz - k * nz;
    let qr, qg, qb;
    if (!depth && gloss > (scene.mirrorFrom ?? 0.3)) { const s = trace(scene, px, py, pz, rx, ry, rz, 1); qr = s[0]; qg = s[1]; qb = s[2]; }
    else { scene.env(rx, ry, rz, false); const o = mix(0.35, 1, ao); qr = E.r * o; qg = E.g * o; qb = E.b * o; }
    const mr = metal ? ar : 1, mg = metal ? ag : 1, mb = metal ? ab : 1;
    R = R * (1 - fr * 0.6) + (qr * fr + sr) * mr; Gg = Gg * (1 - fr * 0.6) + (qg * fr + sg) * mg; B = B * (1 - fr * 0.6) + (qb * fr + sb) * mb;
  }
  if (scene.fog) { const q = scene.fog(t, x, y, z); if (q > 0) { const fc = scene.fogColor; R = mix(R, fc[0], q); Gg = mix(Gg, fc[1], q); B = mix(B, fc[2], q); } }
  out[0] = R; out[1] = Gg; out[2] = B; return out;
}
// ---------- camera and film ----------
export function makeCamera({ eye, target, fov, roll = 0, shift = [0, 0] }) {
  const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]; const fl = len3(...f); f.forEach((_, i) => (f[i] /= fl));
  let u = [Math.sin(roll), Math.cos(roll), 0];
  if (abs(f[1]) > 0.999) u = [0, 0, -1];
  let r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; const rl = len3(...r); r = r.map((v) => v / rl);
  const up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const k = Math.tan((fov * Math.PI) / 360);
  return { eye, f, r, up, k, shift };
}
/** Screen position (0..1, 0..1) of a point: places the interface over the picture. */
export function project(cam, aspect, x, y, z) {
  const px = x - cam.eye[0], py = y - cam.eye[1], pz = z - cam.eye[2];
  const zf = px * cam.f[0] + py * cam.f[1] + pz * cam.f[2], xr = px * cam.r[0] + py * cam.r[1] + pz * cam.r[2], yu = px * cam.up[0] + py * cam.up[1] + pz * cam.up[2];
  return [0.5 + (xr / zf / cam.k / aspect - cam.shift[0]) / 2, 0.5 - (yu / zf / cam.k - cam.shift[1]) / 2];
}
const film = (x) => { x = max(0, x); const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e)); };
const enc = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * pow(v, 1 / 2.4) - 0.055);
/** Renders rows y0..y1. Returns RGBA floats 0..1 in sRGB. */
export function renderRows(scene, W, H, y0, y1) {
  const cam = scene.camera, aspect = W / H, buf = new Float32Array((y1 - y0) * W * 4), depths = scene.wantDepth ? new Float32Array((y1 - y0) * W) : null;
  const ex = scene.exposure ?? 1, sat = scene.saturation ?? 1;
  const px = new Float32Array(3);
  const sample = (sx, sy) => {
    const u = ((sx / W) * 2 - 1 + cam.shift[0]) * aspect * cam.k, v = (1 - (sy / H) * 2 + cam.shift[1]) * cam.k;
    let dx = cam.f[0] + cam.r[0] * u + cam.up[0] * v, dy = cam.f[1] + cam.r[1] * u + cam.up[1] * v, dz = cam.f[2] + cam.r[2] * u + cam.up[2] * v;
    const l = len3(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    const c = trace(scene, cam.eye[0], cam.eye[1], cam.eye[2], dx, dy, dz, 0);
    let r = film(c[0] * ex * 0.8), g = film(c[1] * ex * 0.8), b = film(c[2] * ex * 0.8);
    const q = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    px[0] = clamp(mix(q, r, sat)); px[1] = clamp(mix(q, g, sat)); px[2] = clamp(mix(q, b, sat));
  };
  const meta = new Float32Array((y1 - y0 + 2) * W * 5);
  for (let y = y0 - 1; y <= y1; y++) for (let x = 0; x < W; x++) {
    sample(x + 0.5, y + 0.5);
    const k = ((y - y0 + 1) * W + x) * 5; meta[k] = G.m; meta[k + 1] = G.t; meta[k + 2] = G.nx; meta[k + 3] = G.ny; meta[k + 4] = G.nz;
    if (depths && y >= y0 && y < y1) depths[(y - y0) * W + x] = G.t;
    if (y >= y0 && y < y1) { const o = ((y - y0) * W + x) * 4; buf[o] = px[0]; buf[o + 1] = px[1]; buf[o + 2] = px[2]; buf[o + 3] = scene.alpha ? (scene.alpha(G.m) ? 1 : 0) : 1; }
  }
  // more samples where the shape or the colour changes
  const aa = scene.aa ?? 4; let extra = 0;
  if (aa) {
    const base = Float32Array.from(buf);
    const grid = [[0.125, 0.375], [0.375, 0.875], [0.625, 0.125], [0.875, 0.625], [0.3, 0.6], [0.7, 0.4], [0.1, 0.9], [0.9, 0.1]].slice(0, aa);
    for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
      const k = ((y - y0 + 1) * W + x) * 5; let edge = false;
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = clamp(x + ax, 0, W - 1), q = ((y + ay - y0 + 1) * W + xx) * 5;
        if (meta[q] !== meta[k] || abs(meta[q + 1] - meta[k + 1]) > 0.03 * (1 + meta[k + 1] * 0.05) || meta[q + 2] * meta[k + 2] + meta[q + 3] * meta[k + 3] + meta[q + 4] * meta[k + 4] < 0.9) { edge = true; break; }
        if (y + ay >= y0 && y + ay < y1) { const o = ((y - y0) * W + x) * 4, w = ((y + ay - y0) * W + xx) * 4; if (abs(base[o] - base[w]) + abs(base[o + 1] - base[w + 1]) + abs(base[o + 2] - base[w + 2]) > 0.16) { edge = true; break; } }
      }
      if (!edge) continue;
      extra++;
      let r = 0, g = 0, b = 0, a = 0;
      for (const [sx, sy] of grid) { sample(x + sx, y + sy); const al = scene.alpha ? (scene.alpha(G.m) ? 1 : 0) : 1; r += px[0] * al; g += px[1] * al; b += px[2] * al; a += al; }
      const o = ((y - y0) * W + x) * 4; if (a > 0) { buf[o] = r / a; buf[o + 1] = g / a; buf[o + 2] = b / a; } buf[o + 3] = a / grid.length;
    }
  }
  for (let i = 0; i < buf.length; i++) if (i % 4 !== 3) buf[i] = enc(buf[i]);
  return depths ? { buf, depths } : { buf };
}
