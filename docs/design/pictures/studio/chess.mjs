import { S, C, E, G, makeCamera, sdBox, len2, len3, smooth, clamp, mix, mixC, lin, setC, fbm, noise, rnd, project, sdCap, smin } from './core.mjs';
import { man, P } from './pieces.mjs';
import { things, backdrop, wallpaper, walnut, ground } from './room.mjs';
const { abs, min, max, floor, sin, cos, PI, exp } = Math;
const NORM = (v) => { const l = len3(...v); return v.map((x) => x / l); };
export const POSITION = ['r.bq.rk.', 'ppp..ppp', '..np.n..', '..b.p...', '..B.P...', '..NP.N..', 'PPP..PPP', 'R.BQ.RK.'];
const W1 = lin('#f3e4cd'), W2 = lin('#dcc3a0'), B1 = lin('#5a342b'), B2 = lin('#351d18'), BRASS = lin('#e3b04c');
const SQ_L = lin('#f4a878'), SQ_L2 = lin('#de8a58'), SQ_D = lin('#995236'), SQ_D2 = lin('#7a4130'), FR = lin('#4d241d'), FR2 = lin('#361713');
export const moods = {
  day: {
    ambient: { sky: [0.5, 0.58, 0.7], ground: [0.36, 0.28, 0.22] },
    lights: [{ dir: NORM([-0.52, 0.74, -0.42]), color: [2.45, 2.06, 1.55], k: 15, far: 14, mask: windowMask, strength: 1 }],
    env: dayEnv, exposure: 0.92, table: ['#cf9a63', '#a56f3f'], saturation: 1.06,
  },
  night: {
    ambient: { sky: [0.12, 0.14, 0.25], ground: [0.1, 0.07, 0.07] },
    lights: [
      { pos: [-7.4, 11.5, -8.6], aim: NORM([7.2, -11.5, 8.9]), inner: 0.94, outer: 0.58, range: 18, color: [1.8, 1.22, 0.8], k: 11, strength: 1 },
      { dir: NORM([0.62, 0.5, -0.6]), color: [0.24, 0.31, 0.56], k: 0 },
      { pos: [-3.05, 3.0, -9.4], range: 3.4, color: [1.15, 0.66, 0.26], k: 0 },
    ],
    env: nightEnv, exposure: 1, table: ['#7a4a30', '#4d2a1a'], saturation: 1.03,
  },
};
// sun through a window with a plant in front of it
function windowMask(x, y, z) {
  const t = y / 0.74, u = x + 0.52 * t, v = z + 0.42 * t;
  const a = u * 0.94 + v * 0.34, b = -u * 0.34 + v * 0.94;
  const pane = (q, size, bar) => { const f = abs(q / size - floor(q / size) - 0.5) * size; return smooth(size / 2 - bar - 0.16, size / 2 - bar + 0.16, f); };
  let s = 1 - 0.82 * max(pane(a + 1.4, 7.4, 0.2), pane(b + 4.6, 8.6, 0.2));
  // leaves
  let leaf = 1;
  for (const [cx, cy, r, an, l] of LEAVES) { const dx = a - cx, dy = b - cy, p = dx * cos(an) + dy * sin(an), q = -dx * sin(an) + dy * cos(an); const w = r * (1 - (p / l) * (p / l)); leaf = min(leaf, smooth(-0.1, 0.16, abs(q) - max(w, 0) + max(0, abs(p) - l))); }
  s *= mix(0.32, 1, leaf);
  return 0.16 + 0.84 * s;
}
const LEAVES = [[-6.2, -7.4, 0.55, 0.5, 1.9], [-4.7, -8.2, 0.5, 1.2, 1.7], [-7.2, -5.6, 0.55, -0.1, 1.9], [-5.4, -5.9, 0.45, 0.8, 1.6], [6.9, 6.1, 0.55, 0.4, 1.9], [5.6, 7.4, 0.5, 0.9, 1.8], [7.4, 4.3, 0.45, -0.3, 1.6], [-3.3, -9.3, 0.4, 1.7, 1.4]];
function dayEnv(dx, dy, dz) {
  const w = smooth(0.25, 0.75, dy) * 0.5 + 0.35;
  E.r = 0.75 * w; E.g = 0.82 * w; E.b = 0.92 * w;
  // the window, a bright shape on the upper left
  const a = dx * 0.63 - dz * -0.77 * -1, u = (-dx * 0.75 + -dz * 0.66), v = dy, s = dx * 0.66 - dz * 0.75;
  if (u > 0) { const q = smooth(0.42, 0.36, abs(s / u) * 0.9) * smooth(0.25, 0.32, v / u) * smooth(1.7, 1.5, v / u); const bar = smooth(0.02, 0.05, abs(s / u)) * smooth(0.02, 0.05, abs(v / u - 0.85)); const k = 3.2 * q * bar; E.r += k; E.g += k * 0.96; E.b += k * 0.88; }
}
function nightEnv(dx, dy, dz) {
  const w = smooth(-0.2, 0.9, dy); E.r = 0.05 + 0.05 * w; E.g = 0.045 + 0.06 * w; E.b = 0.05 + 0.12 * w;
  const l = NORM([-6.2, 12.5, -10.5]), c = dx * l[0] + dy * l[1] + dz * l[2], k = smooth(0.955, 0.975, c) * 6 + smooth(0.6, 1, c) * 0.06;
  E.r += k; E.g += k * 0.68; E.b += k * 0.36;
}
export function wood(x, z, light, dark, { plank = 2.3, seed = 0, scale = 1, joint = true } = {}) {
  const i = floor(x / plank), fx = x / plank - i, off = rnd(i, seed, 3) * 50;
  const zz = z + off, g = fbm(x * 5 * scale + off, zz * 0.55 * scale, off, 3), ring = 0.5 + 0.5 * sin((x * 3.2 + g * 5.5 + fbm(x * 0.8, zz * 0.22, off, 3) * 6) * 2.3 * scale);
  const pore = smooth(0.62, 0.8, noise(x * 46 * scale, zz * 2.2 * scale, off));
  let t = 0.3 * ring + 0.45 * g + 0.22 * rnd(i, seed, 9) + 0.12 * pore;
  let c = mixC(light, dark, clamp(t));
  if (joint) { const e = min(fx, 1 - fx) * plank, j = smooth(0.0, 0.035, e); c = c.map((v) => v * mix(0.35, 1, j)); }
  return c;
}
/** The whole table. `up`: square of the lifted man; `marks`: squares it may reach; `men`: false for an empty board. */
export function play({ mood = 'day', up = [5, 5], marks = [[3, 4], [6, 3], [7, 4], [3, 6], [4, 7]], take = [4, 3], out = true, rows = POSITION, cam, layer = 'all' } = {}) {
  const M = moods[mood], [t1, t2] = M.table.map(lin); void t1; void t2;
  const pitch = (49.7 * PI) / 180, camera = makeCamera(cam ?? { eye: [0, 20 * sin(pitch), 20 * cos(pitch)], target: [0, 0, 0], fov: 52.6, shift: [0, 0.197] });
  const room = things(cam ? { lamp: [-4.6, -10.5], books: [1.2, -9.5, -0.25], cup: [5.2, -7.2] } : { lamp: ground(camera, 9 / 16, 0.297, 0.3125, -0.42), books: ground(camera, 9 / 16, 0.462, 0.382, -0.42).concat(0.12, 0.86), cup: ground(camera, 9 / 16, 0.757, 0.401, -0.42), turns: [0.02, 0.14, 0.4] }, -0.42), R = { d: 9, limit: 9 };
  const back = cam ? backdrop(mood, camera.eye, { depth: -30, glow: [-5, 5], pane: [4.5, 15, 1, 14], blur: 1.1 }) : wallpaper(mood, camera, 9 / 16);
  const grid = rows.map((r) => [...r]), edgeZ = cam ? -16.6 : ground(camera, 9 / 16, 0.5, 0.237, -0.42)[1];
  const extra = out ? [['p', -2.91, 5.71, 0.2], ['p', -2.11, 5.88, 0], ['b', -1.24, 5.66, 0], ['P', 1.71, -5.22, 0], ['P', 2.46, -5.12, 0]] : [];
  const has = new Set(marks.map(([a, b]) => a + b * 8));
  const lift = 0.3;
  const map = (x, y, z) => {
    let d = max(y + 0.42, edgeZ - z), limit = 9; S.m = 1; // table
    if (z < -5.5) { R.d = d; R.limit = limit; room.map(x, y, z, R); d = R.d; limit = R.limit; } else if (y < 6.6) limit = min(limit, z + 5.6);
    const ax = abs(x), az = abs(z);
    // board: a frame with a brass line, squares on top
    const frame = sdBox(x, y + 0.21, z, 4.46, 0.21, 4.46, 0.07);
    if (frame < d) { d = frame; S.m = 2; }
    if (ax < 4.3 && az < 4.3) { const top = sdBox(x, y + 0.1, z, 4.03, 0.106, 4.03, 0.006); if (top < d) { d = top; S.m = 3; } }
    if (y < 1.95 && ax < 4.2 && az < 4.2) {
      const i = clamp(floor(x + 4), 0, 7), j = clamp(floor(z + 4), 0, 7), lx = x + 3.5 - i, lz = z + 3.5 - j;
      // never step over the next square without looking at it
      const edge = max(0.5 - max(abs(lx), abs(lz)), 0) + 0.1;
      const c = grid[j]?.[i];
      if (c && c !== '.') {
        const lifted = up && up[0] === i && up[1] === j; if (lifted && layer === 'bg') { S.m = S.m; } else {
        const q = man(c.toLowerCase(), lx, y - (lifted ? lift : 0), lz, c < 'a' ? 'w' : 'b');
        if (q < d) { d = q; S.m = P.m === 1 && c.toLowerCase() === 'k' ? 6 : P.m === 2 ? 7 : c < 'a' ? 4 : 5; if (lifted) S.m += 10; } }
      }
      if (has.has(i + j * 8)) { const r = len2(lx, lz); let q = max(r - 0.215, abs(y) - 0.012); if (q < d) { d = q; S.m = 9; } q = max(r - 0.165, abs(y) - 0.04); if (q < d) { d = q; S.m = 8; } }
      limit = min(limit, edge);
    } else limit = min(limit, max(ax - 4.12, az - 4.12, y - 1.9, 0.05));
    for (const [t, ex, ez, a] of extra) {
      const px = x - ex, pz = z - ez;
      if (px * px + pz * pz > 1) { limit = min(limit, max(len2(px, pz) - 0.45, 0.1)); continue; }
      const q = man(t.toLowerCase(), px * cos(a) + pz * sin(a), y + 0.42, -px * sin(a) + pz * cos(a), t < 'a' ? 'w' : 'b');
      if (q < d) { d = q; S.m = t < 'a' ? 4 : 5; }
    }
    S.d = d;
    return d < limit ? d : limit;
  };
  const shade = (m, x, y, z, nx, ny, nz) => {
    if (m > 10 && m < 30) m -= 10;
    if (m >= 30) { room.shade(m, x, y, z, nx, ny, nz, mood === 'night'); return; }
    if (m === 1) { setC(walnut(x, z, mood, wood), mood === 'night' ? 0.04 : 0.2); return; }
    if (m === 2) {
      const a = max(abs(x), abs(z));
      if (ny > 0.8 && abs(a - 4.16) < 0.022) { setC(lin('#eab05c'), 0.45, 0.25); return; }
      const along = abs(x) > abs(z); setC(wood(along ? x : z, along ? z : x, FR, FR2, { plank: 9, seed: 8, joint: false }), mood === 'night' ? 0.07 : 0.34); return;
    }
    if (m === 3) {
      const i = floor(x + 4), j = floor(z + 4), l = (i + j) % 2 === 0, lx = x + 4 - i, lz = z + 4 - j;
      const e = min(min(lx, 1 - lx), min(lz, 1 - lz));
      let c = wood(x + i * 7.3, z + j * 3.1, l ? SQ_L : SQ_D, l ? SQ_L2 : SQ_D2, { plank: 60, seed: i * 8 + j, joint: false, scale: 1.3 });
      if (up && i === up[0] && j === up[1]) c = mixC(c, BRASS, 0.62);
      if (take && i === take[0] && j === take[1]) { const r = len2(lx - 0.5, lz - 0.5); if (abs(r - 0.435) < 0.03) { setC(lin('#ffd76a'), 0.3); C.er = 0.25; C.eg = 0.17; C.eb = 0.04; return; } }
      setC(c.map((v) => v * mix(0.55, 1, smooth(0, 0.022, e))), mood === 'night' ? 0.1 : 0.26); return;
    }
    if (m === 4) { const t = fbm(x * 9, y * 1.4, z * 9, 3); setC(mixC(W1, W2, t * 0.75), 0.2); C.wrap = 0.35; return; }
    if (m === 5) { const t = fbm(x * 9, y * 1.4, z * 9, 3); setC(mixC(B1, B2, t), 0.24); return; }
    if (m === 6) { setC(BRASS, 0.75, 1); return; }
    if (m === 7) { setC(lin('#5b3a24'), 0); return; }
    if (m === 8) { setC(lin('#45b8f0'), 0.3); C.er = 0.015; C.eg = 0.13; C.eb = 0.24; return; }
    if (m === 9) { setC(lin('#0c1d2b'), 0.1); }
  };
  const env = (dx, dy, dz, eye) => (eye ? back(dx, dy, dz) : M.env(dx, dy, dz));
  return { map, shade, env, lights: cam ? [...M.lights, { dir: NORM([-0.55, 0.5, 0.67]), color: mood === 'night' ? [1.05, 0.68, 0.4] : [0.7, 0.6, 0.46], k: 0 }] : M.lights, ambient: M.ambient, exposure: M.exposure, saturation: M.saturation, camera, far: 70, near: cam ? 1.5 : 9, mirrorFrom: 0.29, aa: 6, specular: mood === 'night' ? 0.3 : 1, alpha: layer === 'man' ? (m) => m > 10 && m < 30 : undefined, wantDepth: !!cam };
}
