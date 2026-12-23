// Learning Aligne 4: its frame stands on the table of the living room, seen from a corner. The scene of the tutorial, and a target for the 3D view of the game.
import { S, C, sdBox, sdBox2, len2, smax, clamp, lin, setC } from './core.mjs';
import { start } from './start.mjs';
const { abs, min, max, round, cos, sin, SQRT1_2 } = Math;
const CELL = 0.42, FOOT = 0.2, TURN = 0.34, BLUE = lin('#2b69a8'), IVORY = lin('#f6e7cb'), RED = lin('#d9482b'), DARK = lin('#8a5522'), PALE = lin('#ffe6c8');
/** Middle of a cell of the frame, in its own axes; row 6 is above the frame. */
export const cell = (i, j) => [(i - 3) * CELL, FOOT + 0.1 + (j + 0.5) * CELL + (j > 5 ? 0.16 : 0)];
/** The same point on the table. */
export const world = (u, y, w = 0) => [u * cos(TURN) + w * sin(TURN), y, -u * sin(TURN) + w * cos(TURN)];
/** `cells`: columns played in turn, as in the tutorial of the game. `layer`: 'all', 'bg' without the waiting disc, 'disc' the waiting disc alone. */
export function frame({ mood = 'day', cells = '162635', layer = 'all', wait = 4 } = {}) {
  const base = start({ mood, set: 'none' }), full = new Map(), height = Array(7).fill(0); [...cells].forEach((c, n) => full.set(`${c},${height[c]++}`, n % 2));
  const token = (u, y, w, side) => { // round for one player, cross for the other
    const r = len2(u, y); let d = sdBox2(r, w, 0.19, 0.052, 0.025), m = side ? 22 : 21; const a = (u + y) * SQRT1_2, b = (u - y) * SQRT1_2;
    const mark = side ? min(sdBox(a, b, abs(w) - 0.052, 0.1, 0.024, 0.012, 0.008), sdBox(b, a, abs(w) - 0.052, 0.1, 0.024, 0.012, 0.008)) : sdBox2(abs(r - 0.098), abs(w) - 0.052, 0.02, 0.012, 0.008); if (mark < d) { d = mark; m = side ? 24 : 23; } return [d, m]; };
  const map = (x, y, z) => {
    const limit = base.map(x, y, z); let d = S.d, m = S.m; const u = x * cos(TURN) - z * sin(TURN), w = x * sin(TURN) + z * cos(TURN), far = sdBox(u, y - 1.72, w, 1.72, 1.75, 0.62); if (layer === 'disc' && S.ray === 0) { d = 9; m = 0; }
    if (far > 0.4) { S.d = d; S.m = m; return min(d, limit, far); }
    const put = (q, k) => { if (q < d) { d = q; m = k; } }, seen = layer !== 'disc' || S.ray !== 0;
    if (seen) {
      const i = clamp(round(u / CELL) + 3, 0, 6), j = clamp(round((y - FOOT - 0.1) / CELL - 0.5), 0, 5), [cx, cy] = cell(i, j), r = len2(u - cx, y - cy);
      let q = sdBox(u, y - FOOT - 0.1 - 3 * CELL, w, 3.5 * CELL + 0.1, 3 * CELL + 0.1, 0.09, 0.04); q = smax(q, -(r - 0.172), 0.02); q = max(q, -sdBox(u, y - FOOT - 0.1 - 6 * CELL - 0.1, w, 3.5 * CELL, 0.12, 0.056)); put(q, 20);
      put(sdBox(abs(u) - 3.5 * CELL - 0.06, y - 0.5, w, 0.09, 0.5, 0.17, 0.05), 20); put(sdBox(abs(u) - 3.5 * CELL - 0.06, y - 0.08, w, 0.12, 0.08, 0.56, 0.06), 20);
      const side = full.get(`${i},${j}`); if (side !== undefined) put(...token(u - cx, y - cy, w, side));
    }
    if (wait !== null && layer !== 'bg') { const [cx, cy] = cell(wait, 6); put(...token(u - cx, y - cy, w, 0)); }
    S.d = d; S.m = m; return min(d, max(limit, d < 0.4 ? 0 : 0.02));
  };
  const shade = (m, x, y, z, nx, ny, nz) => { if (m < 20 || m > 24) { base.shade(m, x, y, z, nx, ny, nz); return; } if (m === 20) setC(BLUE, 0.45); else if (m === 21) setC(IVORY, 0.5); else if (m === 22) setC(RED, 0.5); else setC(m === 23 ? DARK : PALE, 0.3); C.wrap = m === 20 ? 0.2 : 0.5; };
  return { ...base, map, shade, wantDepth: layer !== 'disc', alpha: layer === 'disc' ? (m) => m >= 20 && m < 25 : undefined };
}
