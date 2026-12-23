// End of a round, on the board of the living room. Won: the dark king lies down. Lost: the light one does, with the other knight beside him. Draw: both stand. And the stars, cast in brass.
import { S, C, E, makeCamera, sdBox, len2, len3, smooth, clamp, mix, mixC, lin, setC, fbm, noise, smax, extrude } from './core.mjs';
import { man, P } from './pieces.mjs';
import { wood } from './chess.mjs';
import { things, backdrop, walnut } from './room.mjs';
import { start, ivory } from './start.mjs';
const { abs, min, max, floor, sin, cos, PI, atan2 } = Math;
const DK1 = lin('#5a3526'), DK2 = lin('#2a1610'), BRASS = lin('#e3b04c'), FR = lin('#4b2a1c'), FR2 = lin('#33190f');
const Q = 1.15, BACK = -5.2 * Q; // side of a square, far edge of the squares
const MEN = {
  won: [['n', -0.98, -0.45, 0.5, 'w'], ['q', 0.72, -1.5, 0, 'w'], ['r', -1.75, -1.7, 0, 'w'], ['p', 2.2, -2.2, 0, 'b'], ['b', -2.9, -3.1, 0, 'b'], ['p', 0.0, -3.3, 0, 'w'], ['p', 1.72, -4.05, 0, 'b']],
  lost: [['n', 1.12, -0.6, -0.45, 'b'], ['q', -0.72, -1.55, 0, 'b'], ['p', -1.95, -0.95, 0, 'w'], ['r', 1.9, -2.3, 0, 'b'], ['p', 0.35, -2.75, 0, 'w'], ['b', -2.5, -3.2, 0, 'w'], ['p', 2.95, -3.6, 0, 'b']],
  draw: [['k', -0.72, 0.35, 0.5, 'w'], ['k', 0.86, -0.15, -0.5, 'b'], ['p', -1.85, -1.35, 0, 'w'], ['p', 1.95, -2.1, 0, 'b'], ['p', 0.3, -3.3, 0, 'w'], ['p', -2.6, -3.6, 0, 'b']],
};
export function mate({ mood = 'day', layer = 'all', result = 'won' } = {}) {
  const base = start({ mood }), day = mood === 'day', camera = makeCamera({ eye: [0.1, 1.95, 7.0], target: [0.1, 0.78, 0], fov: 38, shift: [0, -0.1] });
  const room = things({ books: [-3.1, -11.4, -0.3], cup: [3.5, -10.2] }, -0.42, 1.05), R = { d: 9, limit: 9 };
  const back = backdrop(mood, camera.eye, { depth: -22, glow: [-6.4, 4.2], pane: [5.1, 13, 2.2, 14], blur: 0.6, wide: 0.7, dim: day ? 0.8 : 0.95, discs: [[-2.6, 4.7, 0.3, 0.4], [1.9, 5.9, 0.36, 0.45], [3.3, 3.7, 0.24, 0.4], [-4.4, 6.6, 0.34, 0.4]] });
  const men = MEN[result], fallen = result === 'won' ? 'b' : result === 'lost' ? 'w' : '';
  const map = (x, y, z) => {
    let d = max(y + 0.42, -15 - z), limit = 9; S.m = 1; // the table
    if (z < BACK - 0.6) { R.d = d; R.limit = limit; room.map(x, y, z, R); d = R.d; limit = R.limit; } else limit = min(limit, z - BACK + 0.7);
    const frame = sdBox(x, y + 0.23, z - 2 - BACK / 2 + 0.28, 12, 0.23, 2 - BACK / 2 + 0.28, 0.07); if (frame < d) { d = frame; S.m = 2; }
    const top = max(y - 0.004, BACK - z); if (top < d) { d = top; S.m = 3; }
    for (const [t, ex, ez, a, side] of men) {
      const px = x - ex, pz = z - ez, r2 = px * px + pz * pz; if (r2 > 1.1) { limit = min(limit, max(Math.sqrt(r2) - 0.45, 0.1)); continue; }
      const q = man(t, px * cos(a) + pz * sin(a), y, -px * sin(a) + pz * cos(a), side, true); if (q < d) { d = q; S.m = P.m === 1 ? 6 : P.m === 3 ? 7 : side === 'w' ? 4 : 5; }
    }
    // the king, on his side, turned towards the eye
    const kx = x + 0.34, kz = z - 1.12, ya = -0.2, ux = kx * cos(ya) + kz * sin(ya), uz = -kx * sin(ya) + kz * cos(ya), t = 1.45, uy = y - 0.35;
    const lx = ux * cos(t) - uy * sin(t), ly = ux * sin(t) + uy * cos(t);
    if (!fallen) ; else if (ux > -0.6 && ux < 2.2 && abs(uz) < 0.8 && y < 1) { const q = man('k', lx, ly, uz, fallen); if (q < d) { d = q; S.m = P.m === 1 ? 6 : fallen === 'b' ? 5 : 4; } } else limit = min(limit, max(max(-0.55 - ux, ux - 2.1), max(abs(uz) - 0.45, y - 0.8), 0.08));
    S.d = d; return min(d, limit);
  };
  const shade = (m, x, y, z, nx, ny, nz) => {
    if (m >= 30) { room.shade(m, x, y, z, nx, ny, nz, !day); return; }
    if (m === 1) { setC(walnut(x, z, mood, wood), 0.2); return; }
    if (m === 2) { if (ny > 0.8 && abs(z - BACK + 0.13) < 0.022) { setC(lin('#eab05c'), 0.45, 0.25); return; } setC(wood(z, x, FR, FR2, { plank: 9, seed: 8, joint: false }), 0.4); return; }
    if (m === 3) { const i = floor(x / Q + 0.5), j = floor(z / Q + 0.2), l = (i + j) & 1; setC(wood(x + i * 7.3, z + j * 3.1, l ? lin('#f4a878') : lin('#995236'), l ? lin('#de8a58') : lin('#7a4130'), { plank: 60, seed: i * 8 + j, joint: false, scale: 1.1 }), 0.34); return; }
    if (m === 4) { ivory(x, y, z); return; }
    if (m === 5 && fallen === 'b' && z > 0.2 && abs(nx) > 0.93 && x < 0.2) { setC(mixC(lin('#8a3b34'), lin('#6d2a26'), noise(x * 60, y * 60, z * 60)), 0, 0, 0.04); return; }
    if (m === 5) { setC(mixC(DK1, DK2, fbm(x * 8, y * 1.4, z * 8, 3)), 0.52); return; }
    if (m === 7) { setC(lin('#1c1310'), 0.7); return; }
    setC(BRASS, 0.75, 1);
  };
  return { ...base, ...(day ? {} : { exposure: 0.98, saturation: 0.98 }), map, shade, alpha: undefined, wantDepth: true, env: (dx, dy, dz, eye) => (eye ? back(dx, dy, dz) : base.env(dx, dy, dz, false)), camera, near: 2.5, far: 40, mirrorFrom: 0.33 };
}
const star2 = (x, y, r, k) => { // five points, rounded
  const a = atan2(x, y), s = (PI * 2) / 5, q = abs(a - s * floor(a / s + 0.5)), l = len2(x, y), px = l * sin(q), py = l * cos(q);
  // edge from the tip (0, r) to the notch
  const nx = r * k * sin(s / 2), ny = r * k * cos(s / 2), ex = nx, ey = ny - r, wx = px, wy = py - r, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
  const d = len2(wx - ex * t, wy - ey * t); return (ex * wy - ey * wx) > 0 ? d : -d;
};
export function star({ full = true, mood = 'night' } = {}) {
  const gold = lin('#f0b440'), rose = lin('#d98f2a');
  return {
    map: (x, y, z) => {
      const d2 = star2(x, y, 0.94, 0.56) - 0.12;
      let d;
      if (full) { const inner = max(-d2, 0), h = 0.09 + 0.2 * (1 - Math.exp(-inner * 3.4)); d = smax(d2, abs(z) - h, 0.06) * 0.72; }
      else d = extrude(abs(d2 + 0.075) - 0.055, z, 0.05, 0.03);
      S.m = 1; S.d = d; return d;
    },
    shade: (m, x, y, z) => { if (full) { const n = noise(x * 3, y * 3, z * 3); setC(mixC(gold, rose, n * 0.35 + smooth(0.6, -0.9, y) * 0.35), 0.72, 1); C.er = 0.06; C.eg = 0.036; C.eb = 0.006; } else setC(lin('#caa66a'), 0.6, 1); },
    env: (dx, dy, dz) => { const w = 0.16 + 0.5 * smooth(-0.5, 0.9, dy); E.r = w * 1.05; E.g = w * 0.95; E.b = w * 0.85; const u = dx * -0.42 + dy * 0.6 + dz * 0.68; if (u > 0) { const s = (dx * 0.85 + dz * 0.52) / u, t = (dy * 0.8 - dz * 0.52 + dx * 0.3) / u, k = smooth(0.62, 0.5, abs(s)) * smooth(0.6, 0.48, abs(t)) * smooth(0.02, 0.06, abs(s)) * 3.4; E.r += k; E.g += k * 0.96; E.b += k * 0.88; } const k2 = smooth(0.75, 0.98, dx * 0.8 + dy * -0.3 + dz * 0.5) * 0.8; E.r += k2; E.g += k2 * 0.6; E.b += k2 * 0.3; },
    lights: [{ dir: [-0.45, 0.6, 0.66], color: [1.9, 1.7, 1.4], k: 12, far: 3 }], ambient: { sky: [0.5, 0.5, 0.5], ground: [0.3, 0.25, 0.2] }, exposure: 1, saturation: 1.05,
    alpha: (m) => m === 1, camera: makeCamera({ eye: [0, 0.35, 6], target: [0, 0.03, 0], fov: 21 }), far: 12, near: 3, mirrorFrom: 2, aa: 8,
  };
}
