// Nine more covers, same table and same light as the first thirteen. Original scenes, drawn after what each game shows.
import { C, sdBox, sdBox2, sdCap, sdTrap, smin, smax, len2, len3, smooth, clamp, mixC, lin, setC, fbm, noise, rnd } from './core.mjs';
import { texture } from './tex.mjs';
import { wood } from './chess.mjs';
const { abs, min, max, floor, sin, cos, PI, atan2 } = Math;
const ell = (x, y, z, a, b, c) => (len3(x / a, y / b, z / c) - 1) * min(a, b, c);
const INK = lin('#1a1e2a');
/** The snail on the pieces of its word. */
const snail = (first, rest, wrap, decal) => ({ bg: ['#5a9fd0', '#3274ab'], cam: [0.3, 1.75, 5.5, 0.03, 1.02, 0, 33], build: async () => {
  // The letters of the pieces of the game: a child reads them before the ones of a title.
  const letters = (t) => texture(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><text x="100" y="131" font-family="Noto Sans, sans-serif" font-weight="700" font-size="86" text-anchor="middle" fill="#2b1d14">${t}</text></svg>`, 160, 160);
  const g = [await letters(first), await letters(rest)], B = [[-0.68, 0.41], [0.45, 0.68]];
  return {
    put: (x, y, z, put) => {
      for (let i = 0; i < 2; i++) { put(sdBox(x - B[i][0], y - 0.36, z - 0.1, B[i][1], 0.32, 0.5, 0.08), 10 + i); put(sdBox(x - B[i][0], y - 0.05, z - 0.1, B[i][1] - 0.02, 0.05, 0.48, 0.04), 1); }
      const w = z - 0.1;
      put(smin(smin(ell(x + 0.12, y - 0.79, w, 0.98, 0.13, 0.27), sdCap(x, y, w, 0.5, 0.85, 0, 0.7, 1.36, 0.06, 0.14), 0.16), ell(x - 0.74, y - 1.47, w - 0.08, 0.25, 0.23, 0.22), 0.08), 2);
      const r = len2(x + 0.32, y - 1.36); put(sdBox2(r, w, 0.58, 0.27, 0.12), r < 0.13 || (r > 0.26 && r < 0.4) ? 4 : 3);
      for (const s of [-1, 1]) {
        const ex = 0.74 + s * 0.17; put(sdCap(x, y, w, 0.74 + s * 0.1, 1.62, 0.06, ex, 1.96, 0.1, 0.045), 2); put(len3(x - ex, y - 2.03, w - 0.12) - 0.135, 5); put(len3(x - ex - 0.012, y - 2.035, w - 0.2) - 0.078, 6); put(len3(x - ex + 0.02, y - 2.07, w - 0.268) - 0.022, 5);
        put(len3(x - 0.74 - s * 0.17, y - 1.42, w - 0.235) - 0.045, 7);
      }
      put(max(len2(len2(x - 0.74, y - 1.47) - 0.1, w - 0.29) - 0.016, y - 1.43), 6);
    },
    paint: (m, x, y, z, nx, ny, nz) => {
      if (m >= 10) { const i = m - 10, base = lin('#fbefd6'); if (nz > 0.7) decal(g[i], (x - B[i][0]) / 1.12 + 0.5, 0.5 - (y - 0.4) / 1.12, base, 0.34); else setC(base, 0.34); return; }
      setC(m === 1 ? lin('#d8333f') : m === 2 ? lin('#f5b930') : m === 3 ? lin('#d8333f') : m === 4 ? lin('#fbefd6') : m === 5 ? [1, 1, 1] : m === 6 ? INK : lin('#ef7f8f'), m === 3 || m === 4 ? 0.6 : 0.4); if (m === 2) C.wrap = 0.3;
    },
  };
} });

export const more = ({ glyph, wrap, decal, rot, apple, applePaint, BRASS }) => ({
  // Margot the goose, in the blue teapot on wheels
  course: { bg: ['#b5473c', '#95342c'], cam: [0.5, 1.75, 5.5, 0.06, 0.86, 0, 33], build: () => ({
    put: (X, y, Z, put) => {
      const [u, w] = rot(X, Z, 0.5); const r = len2(u, w);
      let d = ell(u, y - 0.68, w, 0.7, 0.5, 0.6);
      d = smin(d, sdCap(u, y, w, 0.5, 0.58, 0, 0.92, 0.72, 0, 0.13), 0.14); d = smin(d, sdCap(u, y, w, 0.92, 0.72, 0, 1.12, 1.06, 0, 0.085), 0.08);
      d = smin(d, max(len2(len2(u + 0.68, y - 0.74) - 0.3, w) - 0.06, u + 0.5), 0.05); put(d, abs(y - 0.7) < 0.09 && u < 0.72 && u > -0.72 ? 2 : 1);
      put(len2(r - 0.36, y - 1.1) - 0.06, 3);
      for (const a of [-0.5, 0.48]) { const q = len2(u - a, y - 0.27), t = abs(w) - 0.52; put(sdBox2(q, t, 0.27, 0.1, 0.06), 4); put(sdBox2(q, t - 0.07, 0.12, 0.06, 0.03), 5); }
      put(smin(smin(ell(u, y - 1.12, w, 0.31, 0.24, 0.29), sdCap(u, y, w, 0, 1.1, 0, 0.05, 1.62, 0, 0.125), 0.16), len3(u - 0.07, y - 1.72, w) - 0.21, 0.08), 6);
      put(ell(u - 0.34, y - 1.68, w, 0.2, 0.062, 0.12), 7);
      for (const s of [-1, 1]) { put(len3(u - 0.2, y - 1.79, w - s * 0.14) - 0.042, 8); put(len3(u - 0.225, y - 1.805, w - s * 0.165) - 0.014, 9); }
      put(len2(len2(u - 0.03, w) - 0.145, y - 1.36) - 0.06, 5); put(sdBox(u + 0.42 + (y - 1.42) * 0.1, y - 1.42 - 0.04 * sin(u * 9), w + 0.05, 0.3, 0.075, 0.03, 0.025), 5);
      put(sdBox(X, y - 0.05, Z - 1.42, 3, 0.07, 0.16, 0.04), floor(X / 0.42 + 40) & 1 ? 10 : 11);
    },
    paint: (m) => { setC(m === 1 ? lin('#2f66ad') : m === 2 ? lin('#cfe0f2') : m === 3 ? lin('#f4ead6') : m === 4 ? lin('#262b38') : m === 5 ? lin('#f2a72c') : m === 6 ? lin('#fbf5ea') : m === 7 ? lin('#ef8a1e') : m === 8 ? INK : m === 9 ? [1, 1, 1] : m === 10 ? lin('#f6ead2') : lin('#c8322f'), m === 1 || m === 2 ? 0.62 : m === 4 ? 0.2 : 0.3); if (m === 6) C.wrap = 0.4; },
  }) },
  // two tiles with the same pear, one of them in the air
  mahjong: { bg: ['#2d6f8e', '#1f536d'], cam: [0.45, 3.35, 4.55, 0.02, 0.5, 0.1, 33], build: async () => {
    const pear = '<path d="M100 52c22 0 30 20 32 44 2 26 38 44 38 82 0 40-32 58-70 58s-70-18-70-58c0-38 36-56 38-82 2-24 10-44 32-44z" fill="#4f9a45"/><path d="M72 150c-14 12-20 26-16 44" fill="none" stroke="#a8d67e" stroke-width="12" stroke-linecap="round"/><path d="M100 58q-2-26 12-40" fill="none" stroke="#5b3a24" stroke-width="11" stroke-linecap="round"/><path d="M112 36c18-22 44-20 56-12-10 20-36 28-56 12z" fill="#2f7d3f"/>';
    const berry = '<path d="M100 236c-40-22-76-66-70-108 4-28 38-38 70-24 32-14 66-4 70 24 6 42-30 86-70 108z" fill="#d8333f"/><g fill="#ffe08c"><path d="M70 136l6 14-12 0zM100 150l6 14-12 0zM130 136l6 14-12 0zM84 178l6 14-12 0zM116 178l6 14-12 0zM100 204l6 14-12 0z"/></g><path d="M100 112c-28-2-48-14-56-32 18-4 30 0 38 6-2-16 6-30 18-40 12 10 20 24 18 40 8-6 20-10 38-6-8 18-28 30-56 32z" fill="#2f7d3f"/>';
    const grape = '<g fill="#7d4fa8"><circle cx="58" cy="118" r="26"/><circle cx="100" cy="112" r="26"/><circle cx="142" cy="118" r="26"/><circle cx="78" cy="156" r="26"/><circle cx="122" cy="156" r="26"/><circle cx="100" cy="196" r="26"/></g><g fill="#b58ad8"><circle cx="50" cy="110" r="7"/><circle cx="92" cy="104" r="7"/><circle cx="134" cy="110" r="7"/><circle cx="70" cy="148" r="7"/><circle cx="114" cy="148" r="7"/><circle cx="92" cy="188" r="7"/></g><path d="M100 88V40" stroke="#5b3a24" stroke-width="11" stroke-linecap="round"/><path d="M104 62c12-26 46-30 62-20-8 24-40 34-62 20z" fill="#2f7d3f"/>';
    const ring = '<circle cx="100" cy="128" r="62" fill="none" stroke="#2f6fb0" stroke-width="30"/>';
    const face = (i) => texture(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="256" viewBox="0 0 200 256"><rect width="200" height="256" fill="#fff6e2"/>${i}</svg>`, 200, 256);
    const f = [await face(berry), await face(pear), await face(ring), await face(grape), await face(pear)], G = 0.47, at = [[-G, -0.6], [G, -0.6], [-G, 0.6], [G, 0.6]];
    return {
      put: (x, y, z, put) => {
        for (let i = 0; i < 4; i++) { const [cx, cz] = at[i]; if (i === 1) continue; const d = sdBox(x - cx, y - 0.23, z - cz, 0.44, 0.23, 0.56, 0.09); put(d, y < 0.16 ? 30 : 10 + i); }
        const d1 = sdBox(x - G, y - 0.23, z + 0.6, 0.44, 0.23, 0.56, 0.09); put(d1, y < 0.16 ? 30 : 11);
        const [a, b] = rot(x - 0.02, y - 1.16, 0.2), [c, e] = rot(b, z - 0.02, 0.14); const d = sdBox(a, c, e, 0.44, 0.23, 0.56, 0.09); put(d, c < -0.07 ? 30 : 14);
      },
      paint: (m, x, y, z, nx, ny) => {
        if (m === 30) { setC(lin('#2f8a57'), 0.45); return; }
        const base = lin('#fff6e2'); if (ny < 0.75) { setC(base, 0.4); return; }
        if (m === 14) { const [a, b] = rot(x - 0.02, y - 1.16, 0.2), [, e] = rot(b, z - 0.02, 0.14); decal(f[4], a / 0.8 + 0.5, e / 1.02 + 0.5, base, 0.35); return; }
        const [cx, cz] = at[m - 10]; decal(f[m - 10], (x - cx) / 0.8 + 0.5, (z - cz) / 1.02 + 0.5, base, 0.35);
      },
    };
  } },
  // letter blocks, one still unknown
  'mot-mystere': { bg: ['#7a57a3', '#5d3f82'], cam: [0.1, 1.75, 5.3, 0, 0.72, 0, 33], build: async () => {
    const g = [await texture(glyph('M', '#25456f', 190), 160, 160), await texture(glyph('?', '#7a2f13', 200), 160, 160), await texture(glyph('T', '#2f7d3f', 190), 160, 160)];
    const at = [[-0.74, 0.4, 0.1, 0.24], [0.02, 1.08, 0.0, -0.12], [0.78, 0.4, 0.06, -0.28]];
    return {
      put: (x, y, z, put) => {
        at.forEach(([cx, cy, cz, a], i) => { let [u, w] = rot(x - cx, z - cz, a), v = y - cy; if (i === 1) [u, v] = rot(u, v, 0.14); put(sdBox(u, v, w, i === 1 ? 0.42 : 0.4, i === 1 ? 0.42 : 0.4, 0.4, 0.09), 10 + i); });
        for (const [px, pz, a, s] of [[-0.38, 1.2, 0.6, 1], [0.4, 1.42, -0.5, 0.86], [1.02, 1.0, 1.2, 0.8], [-1.05, 0.95, -0.4, 0.8]]) { const [u, w] = rot(x - px, z - pz, a); put(ell(u, y - 0.05 - u * u * 0.25, w, 0.24 * s, 0.045, 0.14 * s) * 0.8, 20); }
      },
      paint: (m, x, y, z, nx, ny, nz) => {
        if (m === 20) { setC(lin('#f08fb2'), 0.2); C.wrap = 0.4; return; }
        const i = m - 10, [cx, cy, cz, a] = at[i]; let [u, w] = rot(x - cx, z - cz, a), v = y - cy; if (i === 1) [u, v] = rot(u, v, 0.14);
        const base = i === 1 ? wood(u * 0.7, v + 3, lin('#f8c24a'), lin('#e9a02c'), { plank: 30, seed: 2, joint: false }) : wood(u, v + i * 3, lin('#f3d9ac'), lin('#dfb67c'), { plank: 30, seed: i, joint: false });
        const [fx, fz] = rot(nx, nz, a); void fx; if (fz > 0.8 && w > 0.36) decal(g[i], u / 0.72 + 0.5, 0.5 - v / 0.72, base, 0.34); else setC(base, 0.34);
      },
    };
  } },
  // glossy bubbles over the sand, and one of the little creatures of the reef
  bulles: { bg: ['#2f9db0', '#1d7488'], cam: [0, 1.5, 5.4, 0, 1.02, 0, 33], floor: ['#f0d59a', '#dcb871'], build: () => {
    const col = ['#ec5f86', '#f6bf3c', '#7a5cc0', '#38b27c'], balls = [[-0.72, 2.22, 0], [0, 2.22, 1], [0.72, 2.22, 0], [1.44, 2.22, 2], [-1.44, 2.22, 3], [-0.36, 1.62, 2], [0.36, 1.62, 0], [1.08, 1.62, 3], [0.72, 1.02, 0]];
    return {
      put: (x, y, z, put) => {
        for (const [bx, by, c] of balls) put(len3(x - bx, y - by, z + 0.5) - 0.345, 10 + c);
        put(len3(x - 0.42, y - 0.36, z - 0.95) - 0.075, 16); put(len3(x - 0.62, y - 0.56, z - 0.75) - 0.05, 16); put(len3(x + 1.18, y - 0.75, z - 0.35) - 0.06, 16);
        // a round fish
        const [u, w] = rot(x + 0.46, z - 0.7, -0.36), v = y - 0.52, b = ell(u, v, w, 0.42, 0.38, 0.4);
        put(b - 0.012 * abs(sin(u * 9) * sin(v * 9) * sin(w * 9)), v < -0.12 ? 21 : 20);
        for (const s of [-1, 1]) { put(len3(u - s * 0.17, v - 0.1, w - 0.34) - 0.09, 22); put(len3(u - s * 0.175, v - 0.11, w - 0.405) - 0.05, 23); put(len3(u - s * 0.19, v - 0.13, w - 0.445) - 0.016, 22); put(ell(u - s * 0.47, v + 0.02 - abs(u) * 0.1, w, 0.15, 0.1, 0.05) * 0.8, 24); }
        put(max(len2(len2(u, v + 0.06) - 0.07, w - 0.395) - 0.02, v + 0.07), 23); put(ell(u, v - 0.4, w, 0.05, 0.1, 0.15), 24);
        const px = x - 0.74, pz = z - 1.05, r = len2(px, pz), a = atan2(pz, px), q = 0.5 + 0.5 * cos(a * 5); put(max(r - 0.12 - 0.24 * q * q, abs(y - 0.03) - 0.05 + r * 0.05) * 0.55, 25);
      },
      paint: (m) => { if (m < 14) setC(lin(col[m - 10]), 0.85); else if (m === 16) setC(lin('#e8fbff'), 0.9); else { setC(m === 20 ? lin('#f8c53a') : m === 21 ? lin('#fff1cf') : m === 22 ? [1, 1, 1] : m === 23 ? INK : m === 24 ? lin('#ee8a2c') : lin('#ee6d4e'), m === 23 ? 0.7 : 0.3); if (m === 21 || m === 20) C.wrap = 0.35; } },
    };
  } },
  // three paper lanterns over the harbour at night
  envahisseurs: { bg: ['#26356e', '#111a3c'], cam: [0, 1.7, 5.4, 0, 1.12, 0, 33], floor: ['#17244f', '#1b2a5c'], floorGloss: 0.72, night: true, lamps: [[-0.95, 1.45, 0.1, [1.1, 0.75, 0.2]], [0.25, 1.2, 0.35, [1.5, 0.5, 0.2]], [1.12, 1.95, -0.3, [0.9, 0.35, 0.6]]], build: () => {
    const L = [[-0.82, 1.72, -0.2, 0.37, '#ffbf3f', '#f08a1e', 0.18], [0.1, 1.05, 0.3, 0.53, '#ff7a45', '#d8322a', -0.1], [0.86, 1.98, -0.3, 0.36, '#ff8fb8', '#c23f86', -0.22]];
    const bits = []; for (let i = 0; i < 26; i++) bits.push([(rnd(i, 3) - 0.5) * 3.3, 0.35 + rnd(i, 5) * 2.5, -0.5 + rnd(i, 7) * 1.7, rnd(i, 9) * 3, i % 5]);
    const cols = ['#ffd45c', '#54c6e8', '#ff7fa8', '#7fd67a', '#fff2d2'];
    return {
      put: (x, y, z, put) => {
        L.forEach(([cx, cy, cz, R, , , a], i) => {
          let [u, v] = rot(x - cx, y - cy, a); const w = z - cz, near = len3(u, v, w) - R * 1.9; if (near > 0.5) { put(near, 99); return; }
          const r = len2(u, w), rib = 0.02 * R * abs(cos(v * (9 / R))); put((len2(r / R, v / (R * 0.84)) - 1) * R * 0.84 * 0.92 + rib, 10 + i);
          put(sdBox2(r, abs(v) - R * 0.84, R * 0.34, 0.05 * R + 0.02, 0.015), 20); put(sdCap(u, v, w, 0, -R * 0.95, 0, 0.02, -R * 1.45, 0, 0.045 * R + 0.012), 21); put(len2(len2(u, v - R * 1.08) - R * 0.14, w) - 0.014, 20);
          for (const s of [-1, 1]) { put(len3(u - s * R * 0.32, v - R * 0.1, w - R * 0.93) - R * 0.1, 22); }
          put(max(len2(len2(u, v + R * 0.08) - R * 0.17, w - R * 0.98) - R * 0.045, v + R * 0.1), 22);
        });
        for (const [px, py, pz, a, c] of bits) { const dx = x - px, dy = y - py, dz = z - pz; if (len3(dx, dy, dz) > 0.3) { put(len3(dx, dy, dz) - 0.1, 99); continue; } const [u, v] = rot(dx, dy, a), [p, q] = rot(v, dz, a * 1.7); put(sdBox(u, p, q, 0.055, 0.035, 0.012, 0.006), 30 + c); }
      },
      paint: (m, x, y) => {
        if (m < 13) { const [, cy, , R, a, b] = L[m - 10], t = clamp((y - cy) / R * 0.5 + 0.5), c = mixC(lin(b), lin(a), smooth(0.05, 0.8, t)); setC(c.map((q) => q * 0.5), 0.1); const k = 0.55 + 0.75 * smooth(0.9, 0.15, abs(t - 0.45) * 2); C.er = c[0] * k; C.eg = c[1] * k; C.eb = c[2] * k; } else if (m === 20) setC(lin('#6b3a22'), 0.3); else if (m === 21) setC(lin('#e8b04a'), 0.2); else if (m === 22) setC(lin('#2a1010'), 0.3); else { const c = lin(cols[m - 30] ?? '#ffffff'); setC(c, 0.2); C.er = c[0] * 0.35; C.eg = c[1] * 0.35; C.eb = c[2] * 0.35; }
      },
    };
  } },
  // a firefly between the hedges
  labyrinthe: { bg: ['#2b5a55', '#173a38'], cam: [0, 3.6, 4.6, 0, 0.12, 0.05, 33], floor: ['#c9b27c', '#b39a66'], night: true, sun: [0.55, 0.68, 1.05], floorBack: -1.6, lamps: [[0.02, 0.7, 0.42, [2.6, 1.9, 0.6]]], build: () => {
    const H = [[-1.75, -1.35, 1.75, -1.35], [-1.75, -1.35, -1.75, 1.8], [1.75, -1.35, 1.75, 1.8], [-0.95, -0.5, 0.95, -0.5], [0.95, -0.5, 0.95, 0.45], [-0.95, -0.5, -0.95, 0.45], [-0.42, 1.15, 0.95, 1.15], [-0.95, 1.15, -0.95, 1.9], [0.95, 1.15, 0.95, 1.9]];
    const dots = [[-0.45, 0.45], [0.5, 0.4], [-1.35, 0.2], [-1.35, 0.85], [1.35, -0.3], [1.35, 0.4], [0.4, -0.92], [-0.4, -0.92], [0.95, 0.8], [-0.42, 0.82]];
    return {
      put: (x, y, z, put) => {
        let d = 9; for (const [ax, az, bx, bz] of H) { const cx = (ax + bx) / 2, cz = (az + bz) / 2; d = min(d, sdBox(x - cx, y - 0.24, z - cz, abs(bx - ax) / 2 + 0.17, 0.27, abs(bz - az) / 2 + 0.17, 0.13)); }
        if (d < 0.2) d = (d + 0.05 * (noise(x * 13, y * 13, z * 13) - 0.55)) * 0.75; put(d, 1);
        for (const [px, pz] of dots) put(len3(x - px, y - 0.11, z - pz) - 0.052, 5);
        // the firefly, seen from the front
        const u = x - 0.02, v = y - 0.4, w = z - 0.42; put(ell(u, v + 0.02, w, 0.17, 0.16, 0.2), 10); put(len3(u, v - 0.13, w - 0.1) - 0.12, 11);
        for (const s of [-1, 1]) { const [a, b] = rot(u - s * 0.24, v - 0.1, s * -0.5); put(ell(a, b, w + 0.08, 0.2, 0.035, 0.12) * 0.8, 12); put(len3(u - s * 0.05, v - 0.16, w - 0.2) - 0.035, 13); put(len3(u - s * 0.052, v - 0.165, w - 0.23) - 0.016, 14); put(sdCap(u, v, w, s * 0.04, 0.23, 0.1, s * 0.11, 0.35, 0.13, 0.013), 11); put(len3(u - s * 0.11, v - 0.36, w - 0.13) - 0.026, 10); }
      },
      paint: (m, x, y, z) => { if (m === 1) { setC(mixC(lin('#4f9a4a'), lin('#28683a'), noise(x * 9, y * 9, z * 9)), 0.05); C.wrap = 0.3; } else if (m === 5) { setC(lin('#ffe9a0'), 0.2); C.er = 1.1; C.eg = 0.85; C.eb = 0.35; } else if (m === 10) { setC(lin('#ffd84a'), 0.2); C.er = 1.5; C.eg = 1.0; C.eb = 0.24; } else if (m === 11) setC(lin('#4a3226'), 0.4); else if (m === 12) { setC(lin('#f2fbff'), 0.4); C.er = 0.3; C.eg = 0.3; C.eb = 0.26; } else if (m === 13) setC([1, 1, 1], 0.3); else setC(INK, 0.6); },
    };
  } },
  // a full basket
  verger: { bg: ['#74b4d8', '#4f91bd'], cam: [0.15, 2.2, 5.1, 0, 0.82, 0, 33], floor: ['#9cc766', '#7fae4d'], build: () => ({
    put: (x, y, z, put) => {
      const r = len2(x, z), a = atan2(z, x), row = floor(y / 0.115), w = 0.028 * abs(sin(a * 13 + (row & 1) * PI / 2)) + 0.012 * abs(sin((y / 0.115) * PI));
      let d = sdTrap(r, y, 0.66, 0.02, 0.9, 0.72) - 0.02; if (d < 0.25) d = max(d - w, -(sdTrap(r, y, 0.56, 0.2, 0.8, 0.95))) * 0.7; put(d, 1);
      put(len2(r - 0.9, y - 0.73) - 0.07 - 0.012 * sin(a * 40 + (y - 0.73) * 30), 2); put(max(len2(len2(x, (y - 0.72) * 0.86) - 0.9, z) - 0.058, 0.7 - y), 2);
      for (const [px, py, pz, s] of [[-0.45, 0.62, 0.22, 1.35], [0.48, 0.55, 0.26, 1.42]]) apple((x - px) * s, (y - py) * s, (z - pz) * s, (q, m) => put(q / s, m));
      put(smin(len3(x - 0.02, y - 0.88, z - 0.36) - 0.27, len3(x - 0.05, y - 1.17, z - 0.33) - 0.16, 0.2), 10); put(sdCap(x, y, z, 0.05, 1.3, 0.33, 0.12, 1.46, 0.33, 0.022), 31);
      put(len3(x + 0.2, y - 0.98, z + 0.32) - 0.27, 11); put(len3(x - 0.42, y - 0.96, z + 0.3) - 0.27, 12); put(len3(x + 0.62, y - 0.86, z + 0.28) - 0.22, 11);
      apple((x - 1.12) * 1.45, y * 1.45, (z - 0.95) * 1.45, (q, m) => put(q / 1.45, m)); const q = ell((x + 1.05), y - 0.2, z - 1.0, 0.24, 0.2, 0.2); put(q, 11);
    },
    paint: (m, x, y, z) => { if (m >= 30) return applePaint(m, x, y); if (m === 1 || m === 2) { setC(mixC(lin('#dca45c'), lin('#a86e34'), fbm(x * 9, y * 14, z * 9, 3)), 0.14); return; } setC(m === 10 ? mixC(lin('#c9d44c'), lin('#8fbf3f'), smooth(0.7, 1.2, y)) : m === 11 ? lin('#7b4aa0') : lin('#f29a2c'), 0.42); },
  }) },
  // a tree frog that counts on, stone after stone
  'bond-par-bond': { bg: ['#4fa0b5', '#2c7a94'], cam: [0, 2.75, 5.0, 0, 0.42, 0.12, 33], floor: ['#2f8fae', '#26809f'], floorGloss: 0.5, build: async () => {
    const g = [await texture(glyph('4', '#25456f', 190), 160, 160), await texture(glyph('5', '#7a2f13', 190), 160, 160), await texture(glyph('6', '#2f6a3c', 190), 160, 160)], S3 = [[-0.8, 1.14], [0.08, 1.44], [0.94, 1.08]];
    return {
      put: (x, y, z, put) => {
        S3.forEach(([sx, sz], i) => { const r = len2(x - sx, (z - sz) * 1.08); put(sdBox2(r, y - 0.06, 0.41, 0.12, 0.08), 10 + i); });
        const rl = len2(x + 0.02, z + 0.35); put(max(sdBox2(rl, y - 0.05, 0.98, 0.045, 0.03), -max(abs(atan2(z + 0.35, x + 0.02) - 0.9) * rl - 0.09 * rl, 0.05 - rl)) * 0.9, 20);
        const u = x + 0.02, v = (y - 0.1) / 1.12, w = z + 0.35;
        let d = ell(u, v - 0.38, w, 0.46, 0.34, 0.48); d = smin(d, ell(u, v - 0.6, w - 0.18, 0.4, 0.24, 0.34), 0.12); for (const s of [-1, 1]) d = smin(d, len3(u - s * 0.23, v - 0.86, w - 0.18) - 0.13, 0.07);
        put(d, v < 0.36 && w > 0.2 ? 31 : 30);
        for (const s of [-1, 1]) { put(ell(u - s * 0.47, v - 0.2, w + 0.02, 0.2, 0.2, 0.34), 30); put(sdCap(u, v, w, s * 0.27, 0.34, 0.34, s * 0.33, 0.06, 0.5, 0.075), 30); for (const t of [-1, 0, 1]) put(len3(u - s * 0.33 - t * 0.1, v - 0.045, w - 0.58 + abs(t) * 0.03) - 0.055, 34); put(len3(u - s * 0.24, v - 0.88, w - 0.25) - 0.1, 32); put(len3(u - s * 0.24, v - 0.89, w - 0.325) - 0.052, 33); put(len3(u - s * 0.255, v - 0.912, w - 0.37) - 0.016, 32); put(len3(u - s * 0.3, v - 0.56, w - 0.44) - 0.05, 35); }
        put(max(len2(len2(u, v - 0.66) - 0.17, w - 0.5) - 0.018, v - 0.6), 33);
        for (const [a, b, c] of [[0, 0, 0], [0.13, 0.02, 0.06], [0.05, 0.12, 0.03]]) put(len3(x - 1.06 - a, y - 0.26 - b, z - 0.66 - c) - 0.1, 21); put(ell(x - 1.12, y - 0.48, z - 0.7, 0.13, 0.03, 0.07) * 0.8, 22); put(sdBox2(len2(x - 1.12, z - 0.68), y - 0.03, 0.34, 0.09, 0.06), 20);
      },
      paint: (m, x, y, z, nx, ny) => { if (m < 13) { const i = m - 10, [sx, sz] = S3[i], base = mixC(lin('#efe6d2'), lin('#d3c6ab'), noise(x * 7, y * 7, z * 7)); if (ny > 0.8) decal(g[i], (x - sx) / 0.6 + 0.5, (z - sz) / 0.58 + 0.5, base, 0.2); else setC(base, 0.2); return; } setC(m === 20 ? lin('#4f9f52') : m === 21 ? lin('#d6304a') : m === 22 ? lin('#3f8f4f') : m === 30 ? lin('#6cc04a') : m === 31 ? lin('#e9f2b8') : m === 32 ? [1, 1, 1] : m === 33 ? INK : m === 34 ? lin('#f2a13c') : lin('#f2a08c'), m === 30 ? 0.42 : m === 33 ? 0.6 : 0.25); if (m >= 30) C.wrap = 0.35; },
    };
  } },
  // a bear who asked for thirteen marbles: a box of ten, and three
  'dix-par-boite': { bg: ['#3a9488', '#23706a'], cam: [0.25, 2.55, 5.0, 0.02, 0.62, 0.15, 33], build: () => ({
    put: (x, y, z, put) => {
      const u = x + 0.02, w = z + 0.5;
      put(smin(ell(u, y - 0.46, w, 0.56, 0.54, 0.5), ell(u, y - 0.12, w, 0.5, 0.2, 0.46), 0.1), 1); put(sdBox2(len2(u, w) - 0.27, y - 0.93, 0.07, 0.05, 0.04), 2);
      put(ell(u, y - 1.27, w, 0.52, 0.47, 0.47), 3);
      for (const s of [-1, 1]) {
        put(ell(u - s * 0.4, y - 1.66, w + 0.02, 0.2, 0.2, 0.13), 3); put(ell(u - s * 0.4, y - 1.66, w - 0.1, 0.12, 0.12, 0.06), 4);
        put(sdCap(u, y, w, s * 0.5, 0.62, 0.1, s * 0.62, 0.5, 0.62, 0.13), 1); put(len3(u - s * 0.62, y - 0.5, w - 0.74) - 0.155, 3);
        put(len3(u - s * 0.19, y - 1.36, w - 0.4) - 0.085, 5); put(len3(u - s * 0.19, y - 1.365, w - 0.44) - 0.06, 6); put(len3(u - s * 0.2 + 0.03, y - 1.395, w - 0.492) - 0.018, 5);
        put(len3(u - s * 0.36, y - 1.17, w - 0.32) - 0.065, 7);
      }
      put(ell(u, y - 1.15, w - 0.4, 0.2, 0.145, 0.13), 4); put(ell(u, y - 1.225, w - 0.52, 0.065, 0.048, 0.045), 6);
      put(max(len2(len2(u, y - 1.19) - 0.1, w - 0.52) - 0.014, y - 1.135), 6);
      const bx = x, bz = z - 0.68; put(max(sdBox(bx, y - 0.2, bz, 0.96, 0.2, 0.45, 0.06), -sdBox(bx, y - 0.36, bz, 0.87, 0.24, 0.36, 0.03)), 8); put(sdBox(bx, y - 0.22, bz - 0.46, 0.2, 0.07, 0.025, 0.02), 2);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) put(len3(bx - (i - 2) * 0.342, y - 0.32, bz - (j - 0.5) * 0.345) - 0.166, j ? 10 : 9);
      for (const [a, b] of [[0.62, 1.52], [0.98, 1.36], [0.25, 1.62]]) put(len3(x - a, y - 0.166, z - b) - 0.166, 9);
    },
    paint: (m, x, y, z) => { setC(m === 1 ? lin('#2f72b8') : m === 2 ? BRASS : m === 3 ? lin('#d79f5e') : m === 4 ? lin('#f8ead0') : m === 5 ? [1, 1, 1] : m === 6 ? INK : m === 7 ? lin('#ef8f9a') : m === 8 ? lin('#f0892b') : m === 9 ? lin('#d8333f') : lin('#2f63b8'), m >= 9 ? 0.75 : 0.4, m === 2 ? 0.25 : 0); if (m === 3 || m === 4) C.wrap = 0.35; },
  }) },
  // the snail crawls over the word that two wooden pieces have just made
  // The two pieces of a boat, as the game cuts the word in each language.
  'ecris-et-hop': snail('ba', 'teau', wrap, decal),
  'ecris-et-hop-en': snail('b', 'oat', wrap, decal),
  // a cat under the table, a present on it
  'a-sa-place': { bg: ['#7a72c8', '#554d9e'], cam: [0.3, 1.8, 5.5, 0.03, 1.06, 0, 33], build: () => ({
    put: (x, y, z, put) => {
      put(sdBox(x, y - 1.36, z, 1.12, 0.09, 0.72, 0.05), 1); put(sdBox(x, y - 1.2, z - 0.6, 0.94, 0.07, 0.03, 0.02), 2);
      for (const s of [-1, 1]) for (const t of [-1, 1]) put(sdBox(x - s * 0.95, y - 0.64, z - t * 0.56, 0.095, 0.64, 0.095, 0.03), 2);
      const u = x + 0.16, w = z - 0.36;
      put(smin(ell(u, y - 0.32, w, 0.4, 0.36, 0.34), ell(u, y - 0.74, w - 0.06, 0.38, 0.3, 0.3), 0.06), 3); put(ell(u, y - 0.3, w - 0.2, 0.23, 0.25, 0.17), 4);
      for (const s of [-1, 1]) {
        { const [a, b] = rot(u - s * 0.25, y - 1.0, s * 0.3); put(max(ell(a, b, w - 0.04, 0.125, 0.2, 0.07), -b - 0.12), 3); put(ell(a, b - 0.01, w - 0.095, 0.065, 0.12, 0.035), 7); }
        put(len3(u - s * 0.15, y - 0.8, w - 0.315) - 0.088, 5); put(len3(u - s * 0.145, y - 0.8, w - 0.352) - 0.062, 6); put(len3(u - s * 0.15 + 0.025, y - 0.828, w - 0.405) - 0.018, 5);
        put(ell(u - s * 0.18, y - 0.07, w - 0.3, 0.14, 0.085, 0.18), 3); put(ell(u - s * 0.07, y - 0.645, w - 0.33, 0.095, 0.07, 0.07), 4);
      }
      put(ell(u, y - 0.695, w - 0.395, 0.045, 0.032, 0.03), 7); for (const s of [-1, 0, 1]) put(sdBox(u - s * 0.1, y - 0.98 + abs(s) * 0.025, w - 0.18, 0.024, 0.075, 0.09, 0.02), 10);
      put(smin(sdCap(u, y, w, 0.3, 0.14, -0.05, 0.62, 0.22, 0.05, 0.075), sdCap(u, y, w, 0.62, 0.22, 0.05, 0.72, 0.56, 0.08, 0.07), 0.08), 3); put(len3(u - 0.725, y - 0.62, w - 0.08) - 0.085, 4);
      const p = x - 0.42, q = z - 0.02; put(sdBox(p, y - 1.76, q, 0.38, 0.32, 0.36, 0.04), 8); put(sdBox(p, y - 2.05, q, 0.43, 0.08, 0.41, 0.03), 8);
      put(min(sdBox(p, y - 1.79, q, 0.085, 0.355, 0.42, 0.01), sdBox(p, y - 1.79, q, 0.44, 0.355, 0.085, 0.01)), 9);
      for (const s of [-1, 1]) { const [a, b] = rot(p - s * 0.17, y - 2.24, s * -0.5); put(max(ell(a, b, q, 0.2, 0.115, 0.11), -ell(a, b, q, 0.11, 0.05, 0.2)), 9); } put(len3(p, y - 2.2, q) - 0.085, 9);
    },
    paint: (m) => { setC(m === 1 ? lin('#f6bf3c') : m === 2 ? lin('#d99a55') : m === 3 ? lin('#f0892b') : m === 4 ? lin('#fff3df') : m === 5 ? [1, 1, 1] : m === 6 ? INK : m === 7 ? lin('#ef8f9a') : m === 8 ? lin('#d8333f') : m === 9 ? lin('#fbefd6') : lin('#7a3d17'), m === 3 || m === 4 ? 0.3 : 0.5); if (m === 3 || m === 4) C.wrap = 0.35; },
  }) },
  // a cube of our own, its top row on the way round
  cube: { bg: ['#4d7f97', '#2f586e'], cam: [0.1, 3.0, 5.2, 0, 0.42, 0, 33], build: () => {
    const S = 0.48, paints = ['#6b2f82', '#dd4b3e', '#e58a12', '#f4ecd8', '#74b3ea', '#0f7f74'].map(lin), dark = lin('#1b2130');
    // Rows from the top; the sides that nobody sees have one colour.
    const front = [2, 2, 4, 0, 2, 2, 5, 2, 1], right = [1, 1, 5, 1, 1, 3, 2, 1, 4], up = [0, 3, 0, 0, 0, 5, 1, 0, 0];
    const round = (v) => max(-1, min(1, floor(v + 0.5)));
    /** The place in the cube, in small cubes; the top row is turned. */
    const local = (x, y, z, isTop) => { const [u, w] = rot(x, z, isTop ? 1.12 : 0.62); return [u / S, (y - 0.72) / S, w / S]; };
    const layer = (x, y, z, isTop, put) => {
      const [u, v, w] = local(x, y, z, isTop), a = round(u), b = isTop ? 1 : min(0, round(v)), c = round(w), [p, q, r] = [u - a, v - b, w - c];
      put(sdBox(p, q, r, 0.49, 0.49, 0.49, 0.09) * S, 1);
      const tile = (n, s, t) => sdBox(n, s, t, 0.035, 0.405, 0.405, 0.03);
      if (a) put(tile(p - a * 0.495, q, r) * S, a > 0 ? 20 + right[(1 - b) * 3 + 1 - c] : 24);
      if (c) put(tile(r - c * 0.495, p, q) * S, c > 0 ? 30 + front[(1 - b) * 3 + a + 1] : 35);
      if (b > 0) put(tile(q - 0.495, p, r) * S, 40 + up[(c + 1) * 3 + a + 1]);
    };
    const sign = (i, s, t) => (i === 0 ? len2(s, t) - 0.16 : i === 1 ? max(-t - 0.13, abs(s) * 0.87 + t * 0.5 - 0.1) : i === 2 ? abs(s) + abs(t) - 0.2 : i === 3 ? abs(len2(s, t) - 0.14) - 0.04 : i === 4 ? max(abs(s) - 0.19, abs(t) - 0.055) : min(max(abs(s) - 0.18, abs(t) - 0.055), max(abs(t) - 0.18, abs(s) - 0.055)));
    return {
      put: (x, y, z, put) => { layer(x, y, z, false, put); layer(x, y, z, true, put); },
      paint: (m, x, y, z) => {
        if (m === 1) { setC(dark, 0.35); return; }
        const color = m % 10, [u, v, w] = local(x, y, z, m >= 40 || y > 0.72 + S / 2), [p, q, r] = [u - round(u), v - round(v), w - round(w)];
        const [s, t] = m < 30 ? [-r, q] : m < 40 ? [p, q] : [p, -r];
        setC(mixC(paints[color], color === 2 || color === 3 || color === 4 ? INK : [1, 1, 1], 0.32 * smooth(0.012, -0.012, sign(color, s, t))), 0.55);
      },
    };
  } },
  // a little tug, its crystals, and a comet
  asteroides: { bg: ['#43357a', '#1c1740'], cam: [0.1, 1.6, 6.5, 0.1, 1.14, 0, 33], night: true, floor: ['#2b2359', '#2b2359'], stars: true, build: () => ({
    put: (X, Y, Z, put) => {
      // tug, turned towards the left and tilted
      let [x, y] = rot(X + 0.42, Y - 1.02, 0.16); let z = Z - 0.35; [x, z] = rot(x, z, 0.42);
      let h = ell(x, y, z, 0.86, 0.4, 0.42); h = max(h, y - 0.12); put(h, 1); put(max(ell(x, y - 0.02, z, 0.9, 0.44, 0.46), abs(y - 0.1) - 0.045), 2);
      put(sdBox(x + 0.05, y - 0.36, z, 0.3, 0.26, 0.24, 0.08), 3); put(sdBox(x + 0.05, y - 0.64, z, 0.36, 0.05, 0.3, 0.04), 1); put(max(sdBox2(len2(x + 0.05, y - 0.4), abs(z) - 0.24, 0.13, 0.03, 0.02), 0), 4); put(sdBox2(len2(x + 0.05, y - 0.4), abs(z) - 0.255, 0.095, 0.03, 0.02), 5);
      put(sdBox(x + 0.36, y - 0.42, z, 0.03, 0.12, 0.15, 0.02), 5); put(sdBox2(len2(x - 0.36, z), y - 0.4, 0.11, 0.26, 0.03), 4); put(sdBox2(len2(x - 0.36, z), y - 0.58, 0.115, 0.05, 0.02), 1);
      put(ell(x - 1.02, y + 0.02, z, 0.34, 0.13, 0.13), 6); put(sdBox2(len2(y + 0.02, z), x - 0.82, 0.17, 0.07, 0.03), 4);
      // crystals in tow
      const cry = (px, py, pz, s, a) => { let [u, v] = rot(X - px, Y - py, a); const w = Z - pz; u /= s; v /= s; const ww = w / s, r = max(abs(u) * 0.87 + abs(ww) * 0.5, abs(ww)); return (max(r - 0.2, r * 0.75 + abs(v) - 0.42)) * s * 0.85; };
      put(cry(1.0, 0.62, 0.5, 0.95, 0.35), 8); put(cry(1.42, 0.36, 0.2, 0.7, -0.4), 8); put(sdCap(X, Y, Z, 0.5, 0.86, 0.42, 0.95, 0.66, 0.5, 0.018), 4);
      // comet
      { const [u, v] = rot(X - 1.55, Y - 2.72, 0.75); if (u > -1.1) put(ell(u, v, Z + 1.0, 0.95, 0.2 + 0.05 * clamp(u, -1, 1), 0.2) * 0.7, 7); else put(0.3, 99); put(ell(u + 0.1, v - 0.24, Z + 1.0, 0.6, 0.07, 0.07) * 0.8, 7); put(ell(u + 0.1, v + 0.26, Z + 1.0, 0.66, 0.07, 0.07) * 0.8, 7); }
      const cx = X - 0.95, cy = Y - 2.15, cz = Z + 0.9, r = len3(cx, cy, cz); if (r > 1.1) put(r - 0.7, 99); else { let q = r - 0.42 + 0.05 * (fbm(cx * 5, cy * 5, cz * 5, 3) - 0.5); for (const [a, b, c, k] of [[-0.16, 0.12, 0.36, 0.13], [0.16, -0.06, 0.38, 0.1], [-0.05, -0.24, 0.34, 0.08]]) q = smax(q, -(len3(cx - a, cy - b, cz - c) - k), 0.03); put(q * 0.8, 9); }
    },
    paint: (m, x, y, z) => { if (m === 9) { setC(mixC(lin('#cfc4e8'), lin('#8d7fb8'), fbm(x * 6, y * 6, z * 6, 3)), 0.1); return; } if (m === 7) { const q = smooth(2.6, 1.3, x); setC(lin('#8fd8f5'), 0); C.er = 0.16 + 0.3 * q; C.eg = 0.3 + 0.5 * q; C.eb = 0.55 + 0.6 * q; return; } if (m === 8) { setC(lin('#7fe9f2'), 0.8); C.er = 0.1; C.eg = 0.42; C.eb = 0.5; return; } if (m === 6) { setC(lin('#ffd25c'), 0); C.er = 1.8; C.eg = 0.95; C.eb = 0.25; return; } if (m === 5) { setC(lin('#8fdcf5'), 0.8); C.er = 0.12; C.eg = 0.3; C.eb = 0.36; return; } if (m === 4) { setC(BRASS, 0.55, 0.6); return; } setC(m === 1 ? lin('#e2483d') : lin('#fff3dc'), 0.5); },
  }) },
});
