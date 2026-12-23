// Solitaire on its felt, on the table of the living room: same lamp, same books, same cup as the chess scene.
import { S, makeCamera, sdBox2, clamp, mixC, lin, setC, fbm, noise, extrude, project } from './core.mjs';
import { moods, wood } from './chess.mjs';
import { things, wallpaper, walnut, ground } from './room.mjs';
import { cardFace, cardBack } from './covers.mjs';
import { texture, pick, T } from './tex.mjs';
const { abs, min, max, sin, cos, PI } = Math;
const SU = { s: 'spade', h: 'heart', d: 'diamond', c: 'club' };
export const HW = 0.4775, HH = 0.67, PITCH = 1.03;
const TOP = -5.02, TAB = -3.28, DOWN = 0.2, UP = 0.56, FX = 3.92, FZ = 6.05;
const COLUMNS = [[0, 'Rc Dh Vc 10h'], [1, '8s'], [2, 'Vd 10s 9h'], [2, '6c 5h'], [3, 'Ds'], [4, '9c 8d'], [5, 'Rd Dc']];
const p = (54 * PI) / 180, D = 20.15;
export const CAMERA = makeCamera({ eye: [0, D * sin(p), D * cos(p)], target: [0, 0, 0], fov: 45.3, shift: [0, 0.1] });
const PAWN = 'M0-46a17 17 0 0 1 9 31h5q5 5 0 10h-5q2 24 15 31v14h-48v-14q13-7 15-31h-5q-5-5 0-10h5a17 17 0 0 1 9-31z';
/** `run`: 'none', 'up' (in the hand) or 'laid'; `layer`: 'all' or 'run' (only what is in the hand). */
export async function table({ mood = 'day', run = 'none', layer = 'all' } = {}) {
  const M = moods[mood], day = mood === 'day', faces = new Map(), only = layer === 'run';
  const face = async (id) => { if (!faces.has(id)) faces.set(id, await texture(cardFace(id.slice(0, -1), SU[id.at(-1)]), 230, 322)); return faces.get(id); };
  const back = await texture(cardBack(230, 322, '#25456f', '#2f5a91', '#e0a93b'), 230, 322);
  const slots = await Promise.all(['spade', 'heart', 'club', 'diamond'].map((s) => texture(cardFace('', s).replace(/<rect[^>]*>/g, '').replace(/<text.*<\/text>/, '').replace(/fill="#[0-9a-f]{6}"/g, 'fill="#ffffff"'), 230, 322)));
  const emblem = await texture(`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240" viewBox="0 0 420 240"><g fill="none" stroke="#fff" stroke-width="3"><ellipse cx="210" cy="120" rx="200" ry="110"/><ellipse cx="210" cy="120" rx="188" ry="99" stroke-width="1.6"/></g><g fill="#fff"><path transform="translate(130 142) scale(.82)" d="${PAWN}"/><path transform="translate(210 130) scale(1.12)" d="${PAWN}"/><path transform="translate(292 118) scale(1.4)" d="${PAWN}"/><path d="M270 52l8 10 14-15 14 15 8-10v16h-44z"/></g></svg>`, 420, 240);
  const cols = [];
  for (const [i, [down, up]] of COLUMNS.entries()) {
    const list = []; let z = TAB, k = 0;
    for (let j = 0; j < down; j++) { list.push({ x: (i - 3) * PITCH, z, y: 0.014 + k++ * 0.024, t: back }); z += DOWN; }
    for (const id of [...up.split(' '), ...(i === 5 && run === 'laid' ? ['7c', '6h'] : [])]) { list.push({ x: (i - 3) * PITCH, z, y: 0.014 + k++ * 0.024, t: await face(id) }); z += UP; }
    cols.push(list);
  }
  const top = [
    { x: -3 * PITCH, z: TOP, y: 0.15, h: 0.15, t: back }, { x: -2 * PITCH, z: TOP, y: 0.05, h: 0.05, t: await face('7d') },
    { x: 0, z: TOP, y: 0.03, h: 0.03, t: await face('2s') }, { x: PITCH, z: TOP, y: 0.045, h: 0.045, t: await face('3h') }, { x: 2 * PITCH, z: TOP, y: 0.02, h: 0.02, t: await face('Ac') },
  ];
  const hz = TAB + 4 * DOWN + 2 * UP, RX = 1.42 * PITCH, RZ = hz + 0.72, RA = -0.09;
  const held = run === 'up' ? [{ x: RX, z: RZ, y: 0.7, t: await face('7c') }, { x: RX + 0.05, z: RZ + UP, y: 0.725, t: await face('6h') }] : [];
  const felt1 = lin(day ? '#2c6b54' : '#1f604a'), felt2 = lin(day ? '#1f5441' : '#144836'), line = lin(day ? '#8fcbae' : '#63a486');
  const spot = (x, y) => ground(CAMERA, 9 / 16, x, y, -0.06);
  const room = things({ lamp: spot(0.255, 0.193), books: spot(0.545, 0.222).concat(0.12, 0.86), cup: spot(0.81, 0.243), turns: [0.02, 0.14, 0.4] }, -0.06), R = { d: 9, limit: 9 }, edgeZ = ground(CAMERA, 9 / 16, 0.5, 0.05, -0.06)[1];
  const back2 = wallpaper(mood, CAMERA, 9 / 16, { glow: [0.27, -0.03], pane: [0.643, 0.978, -0.3, 0.032], bars: [0.811, -0.2], discs: [] });
  let hit = null;
  const map = (x, y, z) => {
    let d = max(y + 0.06, edgeZ - z), limit = 9; S.m = 1; hit = null;
    const felt = extrude(sdBox2(x, z, FX, FZ, 0.35), y + 0.03, 0.03, 0.02); if (felt < d) { d = felt; S.m = 2; }
    if (z < -FZ - 0.4) { R.d = d; R.limit = limit; room.map(x, y, z, R); d = R.d; limit = R.limit; } else if (y < 6) limit = min(limit, z + FZ + 0.5);
    if (y < 0.9 && abs(x) < 4.2 && z > -6 && z < 3.4) {
      const c = clamp(Math.round(x / PITCH + 3), 0, 6), lx = x - (c - 3) * PITCH;
      limit = min(limit, max(PITCH - HW - abs(lx), 0.02) + max(y - 0.35, 0));
      if (z < -4.16) { for (const q of top) if (abs(q.x - (c - 3) * PITCH) < 0.1) { const e = extrude(sdBox2(lx, z - q.z, HW, HH, 0.075), y - q.y, q.h, 0.008); if (e < d) { d = e; S.m = 3; hit = q; } } limit = min(limit, max(-4.1 - z, 0.03)); }
      else { const L = cols[c]; for (let i = 0; i < L.length; i++) { const q = L[i]; if (z < q.z - HH - 0.5 || (i < L.length - 1 && z > L[i + 1].z + HH + 0.3)) continue; const e = extrude(sdBox2(lx, z - q.z, HW, HH, 0.075), y - q.y, 0.0115, 0.006); if (e < d) { d = e; S.m = 3; hit = q; } } limit = min(limit, max(z + 4.2, 0.03)); }
    } else limit = min(limit, max(y - 0.85, abs(x) - 4.15, z - 3.35, -5.95 - z, 0.06));
    for (const q of held) { const px = x - q.x, pz = z - q.z, u = px * cos(RA) + pz * sin(RA), v = -px * sin(RA) + pz * cos(RA); const e = extrude(sdBox2(u, v, HW, HH, 0.075), y - q.y - 0.05 * v, 0.0115, 0.006) * 0.95; if (e < d) { d = e; S.m = 4; hit = q; } }
    if (held.length && y < 1.4) limit = min(limit, max(abs(y - 0.72) - 0.1, 0.05));
    if (only && S.ray === 0 && S.m !== 4) S.m = 0;
    S.d = d; return min(d, limit);
  };
  const shade = (m, x, y, z, nx, ny, nz) => {
    if (m >= 30) { room.shade(m, x, y, z, nx, ny, nz, !day); return; }
    if (m <= 1) { setC(walnut(x, z, mood, wood), day ? 0.2 : 0.04); return; }
    if (m === 2) {
      const t = fbm(x * 1.3, 1, z * 1.3, 3) * 0.4 + noise(x * 42, 2, z * 42) * 0.34 + 0.12; let c = mixC(felt1, felt2, t);
      const e = abs(sdBox2(x, z, FX - 0.14, FZ - 0.14, 0.27)); if (e < 0.018) c = mixC(c, line, 0.8);
      pick(emblem, x / 4.6 + 0.5, (z - 3.9) / 2.63 + 0.5); if (abs(x) < 2.3 && abs(z - 3.9) < 1.31) c = mixC(c, line, T.a * 0.34);
      for (const sx of [0, 1, 2, 3]) { const q = sdBox2(x - sx * PITCH, z - TOP, HW, HH, 0.075); if (abs(q) < 0.02) c = mixC(c, line, 0.85); else if (q < 0) { c = c.map((v) => v * 0.72); pick(slots[sx], (x - sx * PITCH) / (HW * 2) + 0.5, (z - TOP) / (HH * 2) + 0.5); c = mixC(c, line, T.a * 0.75); } }
      setC(c, 0, 0, 0.05); return;
    }
    map(x, y, z); const q = hit ?? { x: 0, z: 0, t: back };
    let u = x - q.x, v = z - q.z; if (m === 4) { const a = u * cos(RA) + v * sin(RA), b = -u * sin(RA) + v * cos(RA); u = a; v = b; }
    if (ny > 0.6) { pick(q.t, u / (HW * 2) + 0.5, v / (HH * 2) + 0.5); setC([T.r, T.g, T.b], 0); } else setC(mixC([0.86, 0.81, 0.72], [0.55, 0.5, 0.43], (0.5 + 0.5 * sin(y * 300)) * 0.7), 0);
  };
  return { map, shade, env: (dx, dy, dz, eye) => (eye ? back2(dx, dy, dz) : M.env(dx, dy, dz)), lights: M.lights, ambient: M.ambient, alpha: only ? (m) => m === 4 : undefined, exposure: M.exposure, saturation: M.saturation, camera: CAMERA, far: 70, near: 9, mirrorFrom: 0.35, aa: 8, aoRadius: 0.35, specular: day ? 1 : 0.3 };
}
/** Where the run is on a 360 x 640 screen, in the hand and once laid. */
export function places() { const hz = TAB + 4 * DOWN + 2 * UP, at = (x, y, z) => { const q = project(CAMERA, 9 / 16, x, y, z); return [q[0] * 360, q[1] * 640]; }; return { up: at(1.42 * PITCH, 0.7, hz + 0.72), laid: at(2 * PITCH, 0.15, hz), corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(2 * PITCH + a * HW, 0.15, hz + b * HH + (b > 0 ? UP : 0))) }; }
