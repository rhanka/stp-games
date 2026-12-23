// Choice of the level: the pawn, the knight and the king wait on the walnut table of the living room.
import { S, C, E, makeCamera, sdBox2, sdTrap, smin, len2, len3, clamp, mixC, lin, setC, fbm, noise, smooth } from './core.mjs';
import { man, P } from './pieces.mjs';
import { moods, wood } from './chess.mjs';
import { things, backdrop, walnut } from './room.mjs';
import { garden, sky, SUN } from './garden.mjs';
const { min, max, sin, cos } = Math;
export const IV1 = lin('#f6e7cb'), IV2 = lin('#d9b47c'), BRASS = lin('#e3b04c');
export const SCALE = 1.52;
const MEN = [['p', -1.33, 0.12, 0.12], ['n', 0, 0, 0.42], ['k', 1.33, 0.05, -0.12]];
/** Turned ivory-coloured wood, with its rings. */
export const ivory = (x, y, z) => { const g = fbm(x * 5, y * 0.7, z * 5, 3), l = 0.5 + 0.5 * sin((x * 1.3 + z * 0.8 + g * 1.6 + y * 0.12) * 17), q = noise(x * 60, y * 3, z * 60); setC(mixC(IV1, IV2, clamp(0.08 + l * 0.42 + g * 0.34 + (q > 0.74 ? 0.14 : 0))), 0.44); C.wrap = 0.32; };
/** The family of pawns, in painted wood: small, medium, large with a crown. Sizes before SCALE. */
const FAM = { p: { H: 0.88, B: 0.325, R: 0.2, c: ['#ee6d8b', '#c9405f'] }, n: { H: 1.13, B: 0.345, R: 0.232, c: ['#f6c03f', '#db8f1c'] }, k: { H: 1.32, B: 0.37, R: 0.262, c: ['#4a90dc', '#235da3'] } };
export function pawn(kind, x, y, z, asleep = false) {
  const { H, B, R } = FAM[kind], r = len2(x, z), cy = H - R; P.m = 0;
  let d = smin(Math.min(sdBox2(r, y - 0.055, B, 0.055, 0.045), sdBox2(r, y - 0.13, B * 0.84, 0.045, 0.04)), sdTrap(r, y, B * 0.72, 0.13, B * 0.36, cy - R * 0.75) - 0.012, 0.07);
  d = Math.min(d, sdBox2(r, y - (cy - R * 0.86), B * 0.62, 0.034, 0.03)); d = smin(d, len2(r, y - cy) - R, 0.025);
  const f = z > 0 ? 1 : 0;
  if (f && asleep) { // eyes shut and a small smile, drawn on the ball of the head
    const h = y - cy, l = len3(x, h, z), u = Math.atan2(x, z) * R, v = Math.atan2(h, r) * R, arc = (px, py, w) => Math.max(len2(len2(px, py) - w, l - R) - R * 0.042, py - R * 0.03);
    for (const [dd, m] of [[arc(Math.abs(u) - R * 0.44, v - R * 0.14, R * 0.17), 3], [arc(u, v + R * 0.2, R * 0.13), 3], [len3(Math.abs(x) - R * 0.66, h + R * 0.14, z - R * 0.72) - R * 0.11, 10]]) if (dd < d) { d = dd; P.m = m; }
  }
  else if (f) for (const [dd, m] of [[len3(Math.abs(x) - R * 0.36, y - cy - R * 0.1, z - R * 0.9) - R * 0.135, 3], [len3(Math.abs(x) - R * 0.33, y - cy - R * 0.15, z - R * 1.01) - R * 0.045, 9], [Math.max(len2(len2(x, y - cy + R * 0.14) - R * 0.24, z - R * 0.93) - R * 0.045, y - cy + R * 0.2), 3], [len3((Math.abs(x) - R * 0.62), y - cy + R * 0.14, z - R * 0.76) - R * 0.1, 10]]) if (dd < d) { d = dd; P.m = m; }
  if (kind === 'k') { const a = Math.atan2(z, x), n = (Math.PI * 2) / 7, q = a - n * Math.floor(a / n + 0.5), yy = y - H + 0.03; let c = Math.max(Math.abs(r - 0.185 - yy * 0.12) - 0.018, Math.abs(yy - 0.085) - 0.115); c = Math.max(c, -(len2(r * sin(q), yy - 0.245) - 0.088)); c *= 0.8; if (c < d) { d = c; P.m = 1; } }
  return d;
}
const painted = (kind, y) => { const { H, c } = FAM[kind]; setC(mixC(lin(c[1]), lin(c[0]), smooth(0.0, H * 0.8, y)), 0.5); C.wrap = 0.25; };
export const LIGHTS = {
  day: [{ dir: [-0.55, 0.62, 0.56], color: [2.6, 2.22, 1.68], k: 13, far: 12 }, { dir: [0.7, 0.4, -0.59], color: [0.34, 0.38, 0.42], k: 0 }],
  night: [{ pos: [-3.4, 6.4, 3.2], aim: [0.42, -0.8, -0.42], inner: 0.96, outer: 0.7, range: 7.6, color: [3.7, 2.45, 1.36], k: 10 }, { dir: [0.78, 0.35, -0.5], color: [0.2, 0.31, 0.58], k: 0 }, { pos: [-3.9, 3.2, -5.6], range: 4.6, color: [1.9, 1.05, 0.42], k: 0 }],
};
/** Asleep in a row, each one leaning on the next: [kind, x, z, turn, lean]. */
const NAP = [['p', -1.06, 0.34, 0.35, -0.16], ['n', -0.12, 0.05, 0.05, -0.1], ['k', 0.96, 0.0, -0.12, 0.17]];
/** `set`: 'men', 'pawns', 'nap' or 'none'; `more`: rows added above and below a screen of 360 x 640, which does not move. */
export function start({ mood = 'day', layer = 'all', set = 'men', place = 'table', more = [0, 0] } = {}) {
  const out = place === 'garden', tall = (640 + more[0] + more[1]) / 640;
  const M = moods[mood], day = mood === 'day', camera = makeCamera({ eye: [0, 3.5, 9.4], target: [0, 1.32, 0], fov: 39.5, shift: [0, (1 - tall + more[0] / 320) / tall] }); camera.k *= tall;
  const room = things({ lamp: [-3.75, -6.9], books: [2.95, -7.6, 0.25] }, 0, 0.9), R = { d: 9, limit: 9 };
  const back = backdrop(mood, camera.eye, { depth: -20, glow: [-5.4, 3.2], pane: [3.7, 11, 2.9, 12], blur: 0.5, wide: 0.66, discs: [[-1.7, 5.3, 0.34, 0.5], [0.5, 6.15, 0.24, 0.4], [1.7, 4.6, 0.3, 0.45], [-0.35, 4.15, 0.2, 0.4]] });
  const lawn = out && garden(mood, [['bush', -3.7, -5.4, 1.15], ['bush', 3.8, -5.0, 1.25], ['bush', -0.4, -8.6, 1.3], ['bush', 6.4, -8.4, 1.6], ['bush', -6.6, -9.4, 1.6], ['tree', -4.4, -11.5, 1.45], ['tree', 3.7, -12.6, 1.55], ['tree', 8.6, -15, 1.8], ['tree', -9.6, -15.5, 1.9], ['tree', 0.2, -19, 1.7], ...(mood === 'day' ? [] : [['light', -1.9, -2.2, 2.7], ['light', 1.4, -3.0, 3.6], ['light', 0.5, -4.6, 2.5], ['light', 2.2, 1.6, 0.7], ['light', -2.3, 1.5, 1.0]])]), far = out && sky(mood, { at: mood === 'day' ? [-0.3, 0.2] : [0.085, 0.135], moon: 0.027 });
  const map = (x, y, z) => {
    let d = max(y, -10.5 - z), limit = 9; S.m = 1;
    if (out) { R.d = 9; R.limit = 9; lawn.map(x, y, z, R); d = R.d; limit = R.limit; }
    else if (z < -3.4) { R.d = d; R.limit = limit; room.map(x, y, z, R); d = R.d; limit = R.limit; } else limit = min(limit, z + 3.5);
    for (let i = 0; i < (set === 'none' ? 0 : 3); i++) {
      const [t, ex, ez, a, lean = 0] = (set === 'nap' ? NAP : MEN)[i]; const px = (x - ex) / SCALE, pz = (z - ez) / SCALE, py = y / SCALE;
      if (S.ray === 0 && layer !== 'all' && layer !== t) continue;
      const r2 = px * px + pz * pz;
      if (r2 > 1.2) { limit = min(limit, max(Math.sqrt(r2) - 0.45, 0.1) * SCALE); continue; }
      if (set === 'nap') { const u = px * cos(a) + pz * sin(a), w = -px * sin(a) + pz * cos(a), v = u * cos(lean) - py * sin(lean), h = u * sin(lean) + py * cos(lean) + 0.3 * Math.abs(sin(lean)), q = pawn(t, v, h, w, true) * SCALE; if (q < d) { d = q; S.m = P.m === 1 ? 6 : P.m === 3 ? 8 : P.m ? P.m : 11 + i; } continue; }
      // a turned stand with a brass ring
      const r = Math.sqrt(r2); let q = sdBox2(r, py - 0.05, 0.4, 0.05, 0.03) * SCALE;
      if (q < d) { d = q; S.m = 5; }
      q = (len2(r - 0.4, py - 0.075) - 0.013) * SCALE; if (q < d) { d = q; S.m = 6; }
      const u = px * cos(a) + pz * sin(a), w = -px * sin(a) + pz * cos(a);
      if (set === 'pawns') { q = pawn(t, u, py - 0.1, w) * SCALE; if (q < d) { d = q; S.m = P.m === 1 ? 6 : P.m === 3 ? 8 : P.m ? P.m : 11 + i; } continue; }
      q = man(t, u, py - 0.1, w, 'w', true) * SCALE;
      if (q < d) { d = q; S.m = P.m === 1 ? 6 : P.m === 2 ? 7 : P.m === 3 ? 8 : 4; }
    }
    if (layer !== 'all' && layer !== 'bg' && S.ray === 0 && (S.m < 4 || S.m >= 30)) S.m = 0;
    S.d = d; return min(d, limit);
  };
  const shade = (m, x, y, z, nx, ny, nz) => {
    if (m >= 40) { lawn.shade(m, x, y, z); return; }
    if (m === 9) { setC([1, 1, 1], 0.2); return; }
    if (m === 10) { setC(lin('#e8587a'), 0.1); return; }
    if (m >= 11 && m < 14) { painted('pnk'[m - 11], y / SCALE - 0.1); return; }
    if (m >= 30) { room.shade(m, x, y, z, nx, ny, nz, !day); return; }
    if (m <= 1) { setC(walnut(x * 0.8, z * 0.8, mood, wood, 4, 2.6), 0.3); return; }
    if (m === 4) { ivory(x, y, z); return; }
    if (m === 5) { setC(wood(x, z, lin('#5a3122'), lin('#331a10'), { plank: 30, joint: false }), 0.5); return; }
    if (m === 6) { setC(BRASS, 0.7, 0.85); if (day) { C.er = 0.05; C.eg = 0.03; } else { C.er = 0.2; C.eg = 0.115; C.eb = 0.02; } return; }
    if (m === 8) { setC(lin('#1c1310'), 0.7); return; }
    setC(lin('#5b3a24'), 0);
  };
  return {
    map, shade, lights: out ? [SUN[mood].lights[0], ...LIGHTS[mood].slice(day ? 1 : 0, day ? 2 : 1), SUN[mood].lights[1]] : LIGHTS[mood], ambient: out ? SUN[mood].ambient : day ? { sky: [0.5, 0.56, 0.62], ground: [0.38, 0.29, 0.22] } : { sky: [0.12, 0.14, 0.22], ground: [0.12, 0.08, 0.05] },
    env: (dx, dy, dz, eye) => { if (out && eye) return far(dx, dy, dz); if (eye) return back(dx, dy, dz); if (day) return M.env(dx, dy, dz); const w = smooth(-0.2, 0.9, dy); E.r = 0.06 + 0.05 * w; E.g = 0.05 + 0.06 * w; E.b = 0.05 + 0.12 * w; const c = dx * -0.33 + dy * 0.83 + dz * 0.44, k = smooth(0.94, 0.97, c) * 6; const g = smooth(0.1, 0.95, dx * -0.55 + dy * 0.2 + dz * 0.8) * 0.62; E.r += k + g; E.g += k * 0.7 + g * 0.62; E.b += k * 0.4 + g * 0.3; },
    exposure: day ? 0.92 : 1, saturation: day ? 1.05 : 0.98, wantDepth: layer === 'bg' || set === 'nap', alpha: layer !== 'all' && layer !== 'bg' ? (m) => m >= 4 && m < 30 : undefined,
    camera, far: out ? 60 : 40, ...(out ? { fog: (t) => smooth(12, 40, t) * (day ? 0.6 : 0.5), fogColor: lin(day ? '#ffcf9c' : '#2f4a78') } : {}), near: 3, mirrorFrom: 0.33, aa: 6,
  };
}
