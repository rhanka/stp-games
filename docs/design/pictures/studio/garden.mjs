// The second place of the 3D direction: the garden, at golden hour and at night. The hedgehog of Petit Saut on his log, for the catalogue.
import { S, C, E, makeCamera, sdBox2, sdCap, smin, len2, len3, smooth, clamp, mix, mixC, lin, setC, fbm, noise, rnd } from './core.mjs';
import { hog, hogPaint } from './covers.mjs';
const { abs, min, max, floor, sin, cos, PI, atan2, exp } = Math;
const G = { day: [lin('#93ad4c'), lin('#5c8638')], night: [lin('#3f7a5c'), lin('#23513f')] }, LEAF = { day: [lin('#7f9f45'), lin('#3f6b35')], night: [lin('#2f6a5a'), lin('#153a38')] };
const PETAL = ['#fff3e0', '#f08aa8', '#ffcf5a', '#c89af0'].map(lin);
/** Sky of the garden. `at`: place of the sun or of the moon, as [x / depth, y / depth]; `moon`: its radius, in the same unit. */
export function sky(mood, { at = [-0.62, 0.2], horizon = 0.02, moon = 0.1, discs = [] } = {}) {
  const day = mood === 'day', top = lin(day ? '#5f63ad' : '#0b1133'), mid = lin(day ? '#d88a96' : '#1e2d63'), low = lin(day ? '#ffd59a' : '#3f5d86');
  return (dx, dy, dz) => {
    const w = max(-dz, 0.05), X = dx / w, Y = dy / w - horizon;
    let c = mixC(low, mid, smooth(0.02, 0.26, Y)); c = mixC(c, top, smooth(0.16, 0.5, Y));
    const r = len2(X - at[0], Y - at[1]);
    if (day) { const g = exp(-(r * r) / 0.16); c = mixC(c, lin('#ffe3a6'), g * 0.85); c = c.map((q) => q + 0.9 * smooth(0.1, 0.05, r)); const cl = fbm(X * 2.2 + 3, Y * 7, 1, 4); c = mixC(c, lin('#ffc6b0'), smooth(0.52, 0.72, cl) * smooth(0.16, 0.5, Y) * 0.6); }
    else { c = mixC(c, lin('#6f8fc0'), exp(-(r * r) / 0.09) * 0.5); c = mixC(c, lin('#fff4d2'), smooth(moon * 1.05, moon * 0.9, r) * (0.86 + 0.14 * noise(X * 40, Y * 40, 3))); const u = X * 9, v = Y * 9, i = floor(u), j = floor(v), k = rnd(i, j, 5); if (k > 0.86 && Y > 0.12) c = mixC(c, [0.9, 0.92, 1], smooth(0.12, 0.03, len2(u - i - 0.5, v - j - 0.5)) * 0.8); }
    for (const [cx, cy, R, a, col] of discs) c = mixC(c, lin(col), smooth(R, R * 0.8, len2(X - cx, Y - cy)) * a);
    E.r = c[0]; E.g = c[1]; E.b = c[2];
  };
}
const blob = (x, y, z, R) => { const n = 0.13 * R * sin(x * 5 / R + 1) * sin(y * 5 / R) * sin(z * 5 / R + 2); return len3(x, y, z) - R + n; };
/** Grass with flowers, bushes and trees. `things`: [kind, x, z, size]. Sets S.m from 40 to 49. */
export function garden(mood, list, { flowers = true, cell = 1.0, dig } = {}) {
  const map = (x, y, z, out) => {
    const hole = dig ? dig(x, z) : 0, d = (y - 0.03 * (noise(x * 1.3, 2, z * 1.3) - 0.5) + hole) * (hole > 0 && hole < 0.9 ? 0.6 : 1); if (d < out.d) { out.d = d; S.m = 40; }
    if (flowers && y < 0.4) {
      const i = floor(x / cell), j = floor(z / cell), k = rnd(i, j, 21);
      if (k > 0.45 && hole === 0) { const px = (i + 0.25 + 0.5 * rnd(i, j, 22)) * cell, pz = (j + 0.25 + 0.5 * rnd(i, j, 23)) * cell, s = 0.075 + 0.045 * rnd(i, j, 24), r = len2(x - px, z - pz), a = atan2(z - pz, x - px) + k * 9; const q = max(r - s * (0.72 + 0.34 * cos(a * 5)), abs(y - 0.085) - 0.012) * 0.6; if (q < out.d) { out.d = q; S.m = 41 + floor(rnd(i, j, 25) * 3.99); } const c = len3(x - px, (y - 0.1) * 1.3, z - pz) - s * 0.34; if (c < out.d) { out.d = c; S.m = 45; } }
      const e = min(x / cell - i, i + 1 - x / cell, z / cell - j, j + 1 - z / cell) * cell; out.limit = min(out.limit, e + 0.12);
    } else if (flowers) out.limit = min(out.limit, y - 0.2);
    for (const [kind, ex, ez, s] of list) {
      const px = x - ex, pz = z - ez, r = len2(px, pz), R = kind === 'tree' ? 1.5 * s : 1.35 * s; if (r > R + 0.3) { out.limit = min(out.limit, r - R); continue; }
      if (kind === 'bush') { let q = smin(smin(blob(px, y - 0.55 * s, pz, 0.72 * s), blob(px - 0.6 * s, y - 0.4 * s, pz + 0.1, 0.5 * s), 0.12), blob(px + 0.62 * s, y - 0.42 * s, pz, 0.52 * s), 0.12) * 0.8; if (q < out.d) { out.d = q; S.m = 46; } }
      else if (kind === 'tree') { const t = sdCap(px, y, pz, 0, 0, 0, 0.05 * s, 1.6 * s, 0, 0.16 * s); if (t < out.d) { out.d = t; S.m = 47; } const q = smin(smin(blob(px, y - 2.35 * s, pz, 1.05 * s), blob(px - 0.75 * s, y - 1.95 * s, pz, 0.68 * s), 0.2), blob(px + 0.78 * s, y - 2.0 * s, pz, 0.72 * s), 0.2) * 0.8; if (q < out.d) { out.d = q; S.m = 46; } }
      else if (kind === 'stone') { const q = blob(px, (y - 0.16 * s) * 1.4, pz, 0.42 * s) * 0.6; if (q < out.d) { out.d = q; S.m = 48; } }
      else if (kind === 'light') { const q = len3(px, y - s, pz) - 0.045; if (q < out.d) { out.d = q; S.m = 49; } }
    }
  };
  const shade = (m, x, y, z) => {
    if (m < 40) return false; const day = mood === 'day';
    if (m === 40) { const g = fbm(x * 0.9, 1, z * 0.9, 3), b = noise(x * 34, 3, z * 9); setC(mixC(G[mood][0], G[mood][1], clamp(g * 0.9 + b * 0.35 - 0.1)), 0); C.wrap = 0.3; return true; }
    if (m < 45) { const c = PETAL[m - 41]; setC(day ? c : c.map((q) => q * 0.75), 0.05); C.wrap = 0.5; return true; }
    if (m === 45) { setC(lin('#f2b52e'), 0); return true; }
    if (m === 46) { setC(mixC(LEAF[mood][0], LEAF[mood][1], noise(x * 3.4, y * 3.4, z * 3.4)), 0); C.wrap = 0.35; return true; }
    if (m === 47) { setC(lin('#6b4630'), 0); return true; }
    if (m === 48) { setC(mixC(lin('#a49bb8'), lin('#7f7898'), noise(x * 6, y * 6, z * 6)), 0.05); return true; }
    setC(lin('#fff2a8'), 0); C.er = 1.5; C.eg = 1.1; C.eb = 0.2; return true;
  };
  return { map, shade };
}
export const SUN = {
  day: { lights: [{ dir: [-0.62, 0.52, -0.3].map((v) => v / len3(0.62, 0.52, 0.3)), color: [2.9, 2.05, 1.15], k: 9, far: 14 }, { dir: [-0.42, 0.46, 0.78], color: [0.85, 0.7, 0.55], k: 0 }], ambient: { sky: [0.56, 0.56, 0.68], ground: [0.36, 0.36, 0.2] } },
  night: { lights: [{ dir: [0.5, 0.62, -0.3].map((v) => v / len3(0.5, 0.62, 0.3)), color: [0.6, 0.85, 1.45], k: 9, far: 14 }, { dir: [-0.4, 0.45, 0.8], color: [0.5, 0.42, 0.42], k: 0 }], ambient: { sky: [0.2, 0.28, 0.5], ground: [0.1, 0.16, 0.18] } },
};
/** The hedgehog on a log over the stream: the featured game of the catalogue, 360 x 400. */
export function crossing({ mood = 'day' } = {}) {
  const day = mood === 'day', camera = makeCamera({ eye: [-0.9, 2.55, 7.4], target: [-0.05, 0.86, 0], fov: 32.5 });
  const back = sky(mood, day ? { at: [-0.5, 0.16] } : { at: [0.36, 0.34], discs: [[-0.42, 0.08, 0.035, 0.7, '#ffe48a'], [0.15, 0.03, 0.028, 0.6, '#ffe48a'], [-0.18, 0.2, 0.02, 0.5, '#d8f28a']] });
  const place = garden(mood, [['bush', -3.4, -4.6, 1.25], ['bush', 3.5, -4.9, 1.4], ['bush', 0.7, -7.2, 1.2], ['tree', -4.6, -8.4, 1.25], ['tree', 4.7, -9.4, 1.45], ['tree', 1.9, -12.5, 1.5], ['tree', -2.2, -13.5, 1.5], ['tree', -7.4, -13, 1.7], ['tree', 7.8, -14.5, 1.8], ['stone', -2.3, 2.35, 0.9], ['stone', 2.35, -2.2, 1.0], ...(day ? [] : [['light', -1.5, 0.9, 1.35], ['light', 1.9, -0.6, 1.75], ['light', -2.1, -2.2, 1.6], ['light', 1.0, 2.1, 0.75]])], { dig: (x, z) => 0.95 * smooth(1.72, 1.42, abs(z - 0.15 + 0.14 * sin(x * 1.25))) });
  const out = { d: 9, limit: 9 };
  const map = (x, y, z) => {
    out.d = 9; out.limit = 9; S.m = 40;
    place.map(x, y, z, out); if (S.m === 40 && y < -0.05) S.m = 2;
    { const q = y + 0.2 + 0.006 * sin(x * 5 + z * 11); if (q < out.d) { out.d = q; S.m = 1; } } // the stream runs across
    // the log lies across the water, seen from its side
    const ly = y + 0.08, lz = z - 0.05, r = len2(ly, lz) + 0.018 * sin(atan2(ly, lz) * 9 + x * 0.7), q = max(r - 0.44, abs(x - 0.25) - 1.95) * 0.85; if (q < out.d) { out.d = q; S.m = 3; }
    const hx = x - 0.62, hy = y - 0.31, hz = z - 0.05, s = 1.16, a = -0.42, u = hx * cos(a) + hz * sin(a), w = -hx * sin(a) + hz * cos(a);
    if (len3(hx, hy - 0.6, hz) < 1.6) hog(u * s, hy * s, w * s, (dd, m) => { if (dd / s < out.d) { out.d = dd / s; S.m = m; } }, false); else out.limit = min(out.limit, len3(hx, hy - 0.6, hz) - 1.3);
    S.d = out.d; return min(out.d, out.limit) * 0.9;
  };
  const shade = (m, x, y, z, nx, ny, nz) => {
    if (m >= 20 && m < 30) { hogPaint(m, x, y, z); return; }
    if (place.shade(m, x, y, z)) return;
    if (m === 1) { const n = noise(x * 1.6, 3, z * 7); setC(mixC(lin(day ? '#4a86c4' : '#1f4a7a'), lin(day ? '#6fb0d8' : '#2d6795'), n), 0.72); return; }
    if (m === 2) { setC(mixC(lin(day ? '#9a6b40' : '#3a3a38'), lin(day ? '#7a4f2e' : '#2a2c30'), noise(x * 5, y * 9, z * 5)), 0); return; }
    const end = abs(nx) > 0.75, r = len2(y + 0.08, z - 0.05); setC(end ? mixC(lin('#eac592'), lin('#b9854c'), 0.5 + 0.5 * sin(r * 60)) : mixC(lin('#9a6238'), lin('#6d3f22'), fbm(x * 1.6, y * 12, z * 12, 3)), 0.08);
  };
  return { map, shade, ...SUN[mood], env: (dx, dy, dz, eye) => { back(dx, abs(dy), eye ? dz : -abs(dz) - 0.2); }, camera, near: 2, far: 60, exposure: day ? 0.92 : 1.05, saturation: day ? 1.04 : 1.02, wantDepth: true, mirrorFrom: 0.5, aa: 6, fog: (t) => smooth(9, 34, t) * (day ? 0.62 : 0.5), fogColor: lin(day ? '#ffcf9c' : '#2f4a78') };
}
