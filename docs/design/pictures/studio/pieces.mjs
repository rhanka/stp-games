// Chess men, turned on a lathe, with the round heads of the family of pawns.
import { sdTrap, sdBox2, sdBox, sdCap, smin, smax, len2, len3, extrude, sdPoly, clamp } from './core.mjs';
const { abs, min, max, atan2, PI, cos, sin, floor } = Math;
const disc = (r, y, R, y0, y1, k) => sdBox2(r, y - (y0 + y1) / 2, R, (y1 - y0) / 2, k);
const ball = (r, y, cy, R) => len2(r, y - cy) - R;
const foot = (r, y, R) => min(disc(r, y, R, 0, 0.11, 0.05), disc(r, y, R * 0.8, 0.09, 0.18, 0.04));
// outline of the head, smoothed; [x, y, corner]
const KEY = [[-0.2, 0.17], [0.0, 0.16], [0.2, 0.17], [0.215, 0.33], [0.255, 0.55], [0.225, 0.78], [0.12, 0.95], [0.035, 1.13, 1], [-0.015, 0.985, 1], [-0.1, 0.95], [-0.215, 0.85], [-0.335, 0.71], [-0.375, 0.63], [-0.335, 0.56], [-0.235, 0.585], [-0.13, 0.63], [-0.075, 0.575], [-0.12, 0.46], [-0.19, 0.33]];
const HEAD = (() => {
  const out = [], n = KEY.length, at = (i) => KEY[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), ma = p1[2] ? 0 : 0.5, mb = p2[2] ? 0 : 0.5;
    for (let k = 0; k < 5; k++) { const t = k / 5, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((c) => (2 * t3 - 3 * t2 + 1) * p1[c] + (t3 - 2 * t2 + t) * ma * (p2[c] - p0[c]) + (3 * t2 - 2 * t3) * p2[c] + (t3 - t2) * mb * (p3[c] - p1[c]))); }
  }
  return out;
})();
export const TOP = { p: 0.86, r: 0.98, n: 1.16, b: 1.24, q: 1.38, k: 1.56 };
/** Distance to one man standing on y = 0. `P.m`: 0 wood, 1 brass, 2 the dark inside of a cut. */
export const P = { m: 0 };
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export function man(type, x, y, z, side, eyes = false) {
  P.m = 0;
  const r = len2(x, z);
  if (type === 'p') {
    let d = smin(foot(r, y, 0.31), sdTrap(r, y, 0.215, 0.14, 0.095, 0.5) - 0.01, 0.06);
    d = min(d, disc(r, y, 0.17, 0.49, 0.55, 0.028));
    d = smin(d, ball(r, y, 0.69, 0.172), 0.02);
    if (eyes) { const e = len3(abs(x) - 0.058, y - 0.715, z - 0.152) - 0.024; if (e < d) { P.m = 3; return e; } }
    return d;
  }
  if (type === 'r') {
    let d = smin(foot(r, y, 0.35), sdTrap(r, y, 0.25, 0.14, 0.18, 0.62), 0.06);
    d = min(d, disc(r, y, 0.235, 0.6, 0.66, 0.028));
    let top = disc(r, y, 0.255, 0.65, 0.96, 0.025);
    top = max(top, -disc(r, y, 0.165, 0.84, 1.2, 0.01));
    const a = atan2(z, x), s = (PI * 2) / 6, q = a - s * floor(a / s + 0.5);
    top = max(top, -sdBox2(r * sin(q), y - 1.0, 0.045, 0.115, 0.01));
    return min(d, top);
  }
  if (type === 'b') {
    let d = smin(foot(r, y, 0.33), sdTrap(r, y, 0.225, 0.14, 0.09, 0.68), 0.06);
    d = min(d, disc(r, y, 0.18, 0.66, 0.72, 0.028));
    const e = y - 0.92, k = len2(r / 0.165, e / 0.25);
    let h = (k - 1) * 0.16;
    h = max(h, -(abs((x * 0.62 + e * 0.78) - 0.06) - 0.018) - 0 * z);
    if (h > -0.02 && k < 0.985) P.m = 2;
    d = min(d, h);
    const t = ball(r, y, 1.19, 0.05);
    if (t < d) { P.m = 1; return t; }
    return d;
  }
  if (type === 'q' || type === 'k') {
    const K = type === 'k', H = K ? 0.94 : 0.86;
    let d = smin(foot(r, y, K ? 0.37 : 0.36), sdTrap(r, y, 0.25, 0.14, 0.11, H), 0.07);
    d = min(d, disc(r, y, 0.21, H - 0.04, H + 0.03, 0.03));
    d = min(d, disc(r, y, 0.165, H + 0.03, H + 0.085, 0.025));
    if (K) {
      d = min(d, sdTrap(r, y, 0.13, H + 0.07, 0.225, H + 0.29) - 0.012);
      d = smin(d, len2(r / 1.5, y - (H + 0.27)) * 1.0 - 0.135, 0.03);
      const c = min(sdBox(x, y - (H + 0.51), z, 0.034, 0.115, 0.034, 0.014), sdBox(x, y - (H + 0.53), z, 0.09, 0.034, 0.034, 0.014));
      if (c < d) { P.m = 1; return c; }
      if (eyes) { const e = len3(abs(x) - 0.058, y - 0.8, z - 0.128) - 0.024; if (e < d) { P.m = 3; return e; } }
      return d;
    }
    let c = sdTrap(r, y, 0.12, H + 0.07, 0.245, H + 0.33) - 0.01;
    c = max(c, -(len2(r, (y - (H + 0.42)) * 1.3) - 0.2));
    const a = atan2(z, x), s = (PI * 2) / 8, q = a - s * floor(a / s + 0.5), qx = r * cos(q) - 0.25, qz = r * sin(q);
    c = max(c, -(len3(qx, y - (H + 0.4), qz) - 0.105));
    d = min(d, c);
    const t = min(ball(r, y, H + 0.33, 0.075), len3(r * cos(q - 0) - 0.0, 9, 9));
    if (t < d) { P.m = 1; return t; }
    return d;
  }
  // knight: an outline cut in wood, on a turned foot
  let d = smin(foot(r, y, 0.33), disc(r, y, 0.215, 0.14, 0.25, 0.05), 0.05);
  const hx = side === 'b' ? -x : x;
  const w = 0.105 + 0.05 * clamp(1 - (y - 0.2) * 1.5) + 0.02;
  if (abs(z) < 0.5 && r < 0.75) {
    let h = extrude(sdPoly(hx, y, HEAD), z, w, 0.055);
    h = smax(h, -(len2(hx + 0.03, z) - 0.035 - (y - 0.97) * 0.35), 0.02);
    const back = len2(hx + 0.12, y - 0.55), an = atan2(y - 0.55, hx + 0.12);
    if (back > 0.27 && an > -0.5 && an < 1.75 && y < 1.0) h += 0.012 * smoothstep(0.27, 0.33, back) * (0.5 + 0.5 * cos(an * 26));
    d = smin(d, h, 0.05);
    const eye = len3(hx + 0.13, y - 0.78, abs(z) - w + 0.01) - 0.032;
    if (eye < d) { P.m = 1; return eye; }
  } else d = min(d, r - 0.5 + 0.12);
  return d;
}
