/**
 * The three key pictures of version 1, at places of the real street (../model). Texts are added by ffmpeg.
 * node docs/design/kart/pictures/scenes.mjs <start|race|removal> <width> <supersampling> <out.png>
 */
import { render } from './render.mjs';
import { Low, team, C, thing, T, where, put, street, hay, chevron, town, house, flags, tree, harbour, hex, mixc, rand, eyes } from './kit.mjs';
import { Plane, load, save } from './hud.mjs'; import { HALF } from '../model/model.mjs'; import { spawnSync } from 'node:child_process';
const PI = Math.PI, { sin, cos } = Math, [, , name = 'start', W = '360', ss = '1', out = name + '.png'] = process.argv, w = +W, h = Math.round(w * 494 / 336), k = w / 336;
const s = new Low();
/** The mood FETE: linear light, names of src/gl3d/moods.ts where they exist. */
const mood = { soft: 0.1, rim: [-0.6, 0.35, -0.72], rimColor: [0.8, 0.62, 0.75], window: [0.35, 0.72, 0.6], windowColor: [2.6, 2.6, 2.7], key: [0.5, 0.8, 0.45], keyColor: [2.9, 2.55, 2.0], sky: [0.62, 0.7, 0.95], bounce: [0.7, 0.45, 0.36], haze: { color: hex('#cfeefb'), density: 0.0028, start: 45, most: 0.32 }, exposure: 0.92, saturation: 1.25, vignette: 0.06 };
const day = (top, mid, low) => { const a = hex(top), b = hex(mid), c = hex(low); return (r) => { const t = r[1]; return t > 0.16 ? mixc(b, a, Math.min(1, (t - 0.16) / 0.3)).map((v) => v * 1.7) : mixc(c, b, Math.max(0, t / 0.16)).map((v) => v * 1.7); }; };
const backdrop = day('#1f9fee', '#62cdf8', '#fdf3bf');
/** Sea, hills, the lower town and the boat. */
function far(from, boatS, boatD, k2 = 1, turn = 0.6) {
  const end = where(T.length, 0), sea = end[1] - 0.6; s.cast = false; s.mat('water'); s.quad([-4000, sea, 4000], [4000, sea, 4000], [4000, sea, -4000], [-4000, sea, -4000], [0, 1, 0], hex('#12a8e8'));
  s.cast = true; return sea;
}
function lower(s0, dirA, n, y0, fall, seed = 1) { // roofs of the lower town, simple
  const [x, , z] = where(s0); for (let i = 0; i < n; i++) { const q = 60 + 330 * rand(i, seed) ** 0.8, side = (rand(i, seed + 1) - 0.5) * (90 + q * 0.7), px = x + sin(dirA) * q + cos(dirA) * side, pz = z - cos(dirA) * q + sin(dirA) * side; s.at(px, y0 - q * fall, pz, () => { s.rotateY(rand(i, 5) * 1.5); house(s, { w: 9, h: 9 + 5 * rand(i, 6), d: 9, col: [C.candy, C.lemon, C.mint, C.violet, '#ff8f5c', C.cream][i % 6], roof: i % 2 ? '#e8452f' : '#ff6a3a', detail: 0 }); }); } }
let cam, hud;
const dbg = (n, p) => console.log(n, cam.project(p).map((v) => v.toFixed(0)).join(' '));
const behind = (sc, dc, back, up, ahead, aim, side = 0) => { const e = where(sc - back, dc + side, up), t = where(sc + ahead, dc, aim); return { eye: e.slice(0, 3), target: t.slice(0, 3) }; };
const stage = (sc, r = 34) => { const [x, y, z] = where(sc + r * 0.55); return [[x - r, x + r], [y - 7, y + 9], [z - r, z + r]]; };

if (name === 'start') {
  const S0 = 12; far(); street(s, -14, 128); town(s, 22, 74, { seed: 3, skip: (q, d) => d < 0 && q > 62 }); lower(96, 0.05, 40, -15, 0.2, 4);
  for (const [a, b] of [[4.4, 0], [5.0, 1], [5.6, 0], [6.2, 1]]) for (let i = 0; i < 12; i++) put(s, S0 + a, -HALF + (i + 0.5) * HALF / 6, 0.02, () => s.mat('matte').box(0, 0, 0, HALF / 6, 0.02, 0.6, (i + b) % 2 ? C.white : C.ink, 0));
  for (let i = 0; i < 3; i++) for (const h of [-1, 1]) put(s, S0 + 13 + i * 3.4, h * 1.0, 0.03, () => { s.rotateY(h * 0.75); s.mat('matte').box(0, 0, 0, 3.0, 0.02, 0.75, C.cream, 0); });
  const lanes = [-3.4, -1.2, 1.4, 3.6];
  put(s, S0, lanes[0], 0, () => { s.rotateX(-0.05); team.norbert(s, { look: [0.5, 0.05], wide: 1.05 }); });
  put(s, S0, lanes[1], 0, () => { s.rotateX(-0.05); team.flaque(s, { look: [0.1, -0.1], wide: 1.15, slosh: 0.1 }); });
  put(s, S0, lanes[3], 0, () => { s.rotateX(-0.05); team.boulon(s, { look: [-0.5, -0.1], wide: 1.05 }); });
  put(s, S0, lanes[2], 0, () => { s.rotateX(-0.05); team.brindille(s, { look: [0.1, -0.1], wide: 1.05, hand: -1 }); });
  // the posts and the elastic, pulled back towards us
  for (const d of [-6.4, 6.4]) put(s, S0 + 8, d, 0, () => { s.mat('enamel'); for (let i = 0; i < 6; i++) s.cyl(0, 0.4 + i * 0.62, 0, 0.3, 0.62, i % 2 ? C.cream : C.tomato, 10); s.mat('brass').ell(0, 4.0, 0, 0.42, 0.42, 0.42, C.lemon, 10); });
  const band = [[S0 + 8, -6.4, 1.6], [S0 + 3, -5.6, 1.1], [S0 - 0.9, -4.6, 0.75], [S0 - 1.75, -3.0, 0.7], [S0 - 2.2, 0, 0.7], [S0 - 1.75, 3.0, 0.7], [S0 - 0.9, 4.7, 0.75], [S0 + 3, 5.6, 1.1], [S0 + 8, 6.4, 1.6]].map(([a, b, c]) => where(a, b, c).slice(0, 3)); s.mat('enamel').rope(band, 0.16, C.lemon, 8); s.rope(band.map(([a, b, c]) => [a, b + 0.19, c]), 0.07, C.tomato, 5);
  flags(s, S0 + 24, 7.4); flags(s, S0 + 48, 7.6); { const [x, y, z] = where(68, 6.8); }
  chevron(s, 78, -HALF - 1.6, 0, 1); chevron(s, 86, -HALF - 1.6, 0, 1); hay(s, 62, 104, -1);
  const b = where(120, 0), sea = where(T.length)[1]; const boat = [b[0] + 60, sea - 2, b[2] - 1500]; harbour(s, boat, 1.2, 13);
  const c = behind(S0, 0, 10.6, 5.7, 14, 0.2); cam = render(s, { width: w, height: h, ss: +ss, shadow: w > 500 ? 2048 : 1024, ...c, fov: 58, mood, stage: stage(S0, 30), backdrop, out });
  dbg('fish', where(S0, lanes[1], 1.8)); dbg('left', where(S0, lanes[0], 0)); dbg('right', where(S0, lanes[3], 0)); dbg('horizon', [0, 0, -4000]); dbg('boat', boat);
  hud = (p) => { const X = w * 0.4, Y = h * 0.862; p.ring(X, Y, 62 * k, 5 * k, C.white, 0.9); p.ring(X, Y, 62 * k, 5 * k, C.lemon, 1, 2.0, 4.3); p.disc(X, Y + 40 * k, 25 * k, C.white, 0.95); p.disc(X, Y + 40 * k, 20 * k, C.tomato, 1); for (const q of [0, 1]) { const y = Y - 16 * k + q * 14 * k; p.line(X - 9 * k, y, X, y + 8 * k, 4 * k, C.white, 0.95); p.line(X + 9 * k, y, X, y + 8 * k, 4 * k, C.white, 0.95); } button(p, 'horn'); };
}
if (name === 'race') {
  const S0 = 812, me = -1.5; far(); street(s, S0 - 14, S0 + 150); town(s, S0 - 12, S0 + 112, { seed: 11 }); { const a = where(S0)[3]; lower(S0 + 185, a, 46, where(S0 + 185)[1] - 8, 0.2, 9); }
  put(s, S0, me, 0, () => { s.rotateY(-0.3); s.rotateZ(0.05); team.flaque(s, { look: [-1, -0.35], wide: 1.3, slosh: -0.28, steer: 0.2, gold: 1 }); });
  put(s, S0, me, 0, () => { s.rotateY(-0.4); s.translate(0.1, 0.95, -1.1); s.scale(1.25); thing.gant(s, 3.9, 6, 0.4); }); // the mitt
  const N = [S0 + 9.6, 2.45]; put(s, N[0], N[1], 0.7, () => { s.rotateY(-0.55); s.rotateZ(-0.42); s.rotateX(0.25); team.norbert(s, { empty: true }); });
  put(s, N[0] - 1.6, N[1] - 2.3, 3.5, () => { s.rotateZ(0.55); s.scale(1.9); team.mouse(s, '#a79bc4', { look: [0.4, -0.7] }); });
  put(s, N[0] - 1.6, N[1] - 0.3, 4.5, () => { s.rotateZ(-0.15); s.scale(1.9); team.mouse(s, '#e8a77c', { look: [0, -0.8] }); });
  put(s, N[0] - 1.6, N[1] + 1.5, 3.3, () => { s.rotateZ(-0.7); s.scale(1.9); team.mouse(s, '#f7e3d2', { look: [-0.5, -0.7] }); });
  put(s, N[0] - 1.6, N[1] - 1.4, 6.0, () => { s.rotateZ(0.4); s.scale(1.7); team.hat(s); });
  for (const [a, d, y, r] of [[15, -3.4, 0.44, 0.4], [19, -0.9, 0.95, 1.4], [6.0, 4.6, 0.44, 2.1]]) put(s, S0 + a, d, y, () => { s.rotateZ(r); s.rotateX(r * 2); thing.striped(s); });
  put(s, S0 + 21, -3.6, 0, () => { s.rotateY(0.6); thing.caisse(s); });
  put(s, S0 + 25, 0.2, 0, () => { s.rotateY(-0.1); team.boulon(s, { look: [0.3, 0.1] }); }); put(s, S0 + 42, 2.4, 0, () => team.brindille(s, { look: [0.3, 0] }));
  put(s, S0 + 0.4, -4.15, 0.82, () => { s.rotateY(0.12); s.rotateZ(-0.08); thing.meule(s, 0.6); }); for (let i = 0; i < 5; i++) put(s, S0 - 0.9 - i * 0.5, -4.3 + 0.3 * sin(i * 2), 0.25, () => s.mat('matte').ell(0, 0, 0, 0.16 + 0.05 * i, 0.14 + 0.04 * i, 0.16, '#fff0d8', 7)); // what the fish has seen
  flags(s, S0 + 30, 7.6); flags(s, S0 + 62, 7.6); const g = where(S0 + 150), f = where(S0)[3], sea = where(T.length)[1], boat = [g[0] + sin(f) * 420 + cos(f) * 10, sea - 1, g[2] - cos(f) * 420 + sin(f) * 10]; harbour(s, boat, -f + 1.2, 4.6);
  for (let i = 0; i < 7; i++) put(s, S0 - 1.2 - i * 0.55, me + 0.5 + 0.35 * sin(i * 2.4), 0.5 + 0.35 * rand(i, 2), () => s.mat('glow').ell(0, 0, 0, 0.07 + 0.04 * (i % 3), 0.07 + 0.04 * (i % 3), 0.08, i % 2 ? '#fff0a0' : C.lemon, 6));
  const c = behind(S0, me * 0.55, 9, 4.4, 12, 0.6); cam = render(s, { width: w, height: h, ss: +ss, shadow: w > 500 ? 2048 : 1024, ...c, fov: 60, roll: 0.03, mood, stage: stage(S0, 30), backdrop, out });
  dbg('me', where(S0, me, 1)); dbg('norbert', where(N[0], N[1], 1)); dbg('hat', where(N[0], N[1], 5.8)); dbg('boat', boat); dbg('cheese', where(S0 - 1.6, -4, 0.8));
  hud = (p) => { const X = w * 0.36, Y = h * 0.86; p.ring(X, Y, 62 * k, 4 * k, C.white, 0.6); p.disc(X + 30 * k, Y, 22 * k, C.white, 0.85); p.disc(X + 30 * k, Y, 18 * k, C.tomato, 0.9); button(p, 'matelas'); way(p, [[0.62, C.violet, 6], [0.58, C.tomato, 6], [0.53, C.candy, 6], [0.5, C.mint, 8]]); };
}
if (name === 'removal') {
  const S0 = 1352, me = 0.6, P = 1367; const sea = far(); street(s, S0 - 16, P); town(s, S0 - 14, 1362, { seed: 21, skip: (q, d) => (d < 0 ? q > 1338 : q > 1352) });
  // the pier: planks on posts
  for (let q = P - 2.4; q < T.length - 1; q += 1.2) put(s, q + 0.6, 0, -0.12, () => s.mat('wood').box(0, 0, 0, 2 * HALF + 1.4, 0.2, 1.1, Math.round(q / 1.2) % 2 ? '#f0b06a' : '#e09a50', 0));
  for (let q = P + 2; q < T.length; q += 8) for (const h of [-1, 1]) { const a = where(q, h * (HALF + 0.6)); s.mat('enamel'); s.cyl(a[0], (a[1] + sea) / 2 + 0.3, a[2], 0.3, a[1] - sea + 1.8, C.cream, 8); s.cyl(a[0], a[1] + 1.1, a[2], 0.36, 0.4, C.tomato, 8); }
  { const rows = []; for (let q = S0 - 16; q <= P; q += 3) { const a = where(q, -HALF - 2.6, 0), b = where(q, -HALF - 2.6); rows.push([[b[0] - 0.4, sea - 1, b[2]], [a[0], a[1], a[2]]]); } s.mat('cobble').ribbon(rows, '#f3c48e'); }
  hay(s, 1334, 1366, -1);
  // the tower on the head of Brindille
  const tower = (list, lean) => { for (const [h, f, turn = 0] of list) { s.rotateZ(lean); s.in(() => { s.rotateY(turn); f(); }); s.translate(0, h, 0); } };
  put(s, S0, me, 0, () => { s.rotateY(-0.16); s.rotateZ(0.05); team.brindille(s, { look: [-0.5, 0.75], wide: 1.25, hand: 1, up: 0.72, steer: -0.3 }); s.translate(0, 2.42, -0.04);
    tower([[0.52, () => { s.scale(0.62, 1, 0.66); s.translate(0, -0.27, 0); thing.matelas(s); }], [0.5, () => thing.valise(s, C.orange), 0.15], [0.44, () => { s.scale(0.84); thing.valise(s, C.mint); }, -0.3], [1.5, () => { s.scale(1.0); thing.horloge(s); }, 0.12], [0.66, () => { s.translate(0, 0.66, 0); s.rotateZ(PI); s.scale(0.7); thing.chaise(s, C.apple); }, 0.5], [0.6, () => { s.scale(1.0); thing.globe(s); }, 0.2], [0, () => { s.scale(1.0); thing.bouilloire(s, C.tomato); }, 0.4]], 0.06); });
  put(s, S0 + 0.2, me - 1.3, 3.0, () => { s.rotateZ(1.0); s.rotateY(-0.3); s.scale(1.15); thing.lampe(s); });
  // what somebody has lost, and who wants it
  put(s, S0 + 8.5, 3.0, 0.03, () => { s.mat('glow').loft([0, 1].map((q) => Array.from({ length: 18 }, (_, i) => [sin(i * PI / 9) * (1.15 + q * 0.24), 0.03, cos(i * PI / 9) * (1.15 + q * 0.24)])), C.lemon); s.rotateY(0.5); s.scale(1.25); thing.chaise(s, C.candy); });
  put(s, S0 + 14, -1.2, 0, () => { s.rotateY(-0.25); team.norbert(s, { look: [-0.7, -0.3] }); s.translate(0, 2.78, 0.05); tower([[0.5, () => thing.valise(s, C.azure)], [0.45, () => { s.scale(0.8); thing.valise(s, C.lemon); }, 0.3], [0, () => thing.lampe(s)]], 0.05); });
  put(s, S0 + 29, 1.4, 0, () => { team.flaque(s, { look: [0, 0] }); s.translate(0, 2.35, 0.5); tower([[0.6, () => { s.scale(0.8); thing.caisse(s); }], [0, () => thing.bouilloire(s, C.lemon)]], 0.04); });
  const g = where(1424, -19), a = where(1424)[3], boat = [g[0], sea + 0.3, g[2]]; harbour(s, boat, -a + PI + 0.5, 1.5);
  const c = behind(S0, me * 0.6, 11.5, 6.4, 8.5, 2.0); cam = render(s, { width: w, height: h, ss: +ss, shadow: w > 500 ? 2048 : 1024, ...c, fov: 58, roll: 0.02, mood, stage: stage(S0, 28), backdrop, out });
  dbg('me', where(S0, me, 0)); dbg('top', where(S0, me, 8)); dbg('chair', where(S0 + 8.5, 3, 0.5)); dbg('boat', boat); dbg('norbert', where(S0 + 14, -1.2, 1));
  hud = (p) => { const X = w * 0.34, Y = h * 0.87; p.ring(X, Y, 62 * k, 4 * k, C.white, 0.6); p.disc(X + 34 * k, Y, 22 * k, C.white, 0.85); p.disc(X + 34 * k, Y, 18 * k, C.tomato, 0.9); button(p, 'horn'); way(p, [[0.8, C.mint, 6], [0.76, C.candy, 6], [0.69, C.violet, 8], [0.6, C.tomato, 6]]); const bx = w - 40 * k, by = 42 * k; p.disc(bx, by, 27 * k, C.ink, 0.4); p.ring(bx, by, 24 * k, 6 * k, C.white, 0.9); p.ring(bx, by, 24 * k, 6 * k, C.tomato, 1, 0, 4.4); p.poly([[bx - 13 * k, by + 1 * k], [bx + 13 * k, by + 1 * k], [bx + 8 * k, by + 10 * k], [bx - 8 * k, by + 10 * k]], C.white); p.round(bx - 6 * k, by - 6 * k, 12 * k, 6 * k, 1, C.white); p.round(bx - 2 * k, by - 12 * k, 5 * k, 7 * k, 1, C.white); };
}
function button(p, what) { const X = w - 54 * k, Y = h - 58 * k, r = 38 * k; p.disc(X, Y + 3 * k, r, C.ink, 0.35); p.disc(X, Y, r, C.white, 1); p.disc(X, Y, r - 4 * k, what === 'horn' ? C.lemon : C.mint, 1);
  if (what === 'horn') { p.poly([[X - 20, Y - 6], [X - 6, Y - 6], [X + 12, Y - 18], [X + 12, Y + 18], [X - 6, Y + 6], [X - 20, Y + 6]].map(([a, b]) => [X + (a - X) * k, Y + (b - Y) * k]), C.ink); p.ring(X + 13 * k, Y, 9 * k, 3 * k, C.ink, 1, 0.5, 2.6); p.ring(X + 13 * k, Y, 15 * k, 3 * k, C.ink, 1, 0.7, 2.4); }
  if (what === 'meule') { p.disc(X, Y, 23 * k, '#e88f12'); p.disc(X, Y, 20 * k, '#ffe27a'); for (const [a, b, c] of [[-7, -6, 5], [8, -9, 3.5], [6, 7, 5], [-9, 8, 3], [0, 1, 2.5]]) p.disc(X + a * k, Y + b * k, c * k, '#f0a020'); }
  if (what === 'matelas') { p.round(X - 24 * k, Y - 13 * k, 48 * k, 20 * k, 6 * k, C.cream); for (const a of [-15, 0, 15]) p.round(X + (a - 4) * k, Y - 13 * k, 7 * k, 20 * k, 1, C.azure); for (const a of [-16, 0, 16]) { p.line(X + (a - 5) * k, Y + 9 * k, X + (a + 5) * k, Y + 13 * k, 3 * k, C.ink); p.line(X + (a + 5) * k, Y + 13 * k, X + (a - 5) * k, Y + 17 * k, 3 * k, C.ink); } } }
function way(p, at) { const X = 15 * k, y0 = h * 0.2, y1 = h * 0.56; p.line(X, y0, X, y1, 7 * k, C.ink, 0.45); p.line(X, y0, X, y1, 4 * k, C.white, 0.9); p.poly([[X - 9 * k, y0 - 12 * k], [X + 9 * k, y0 - 12 * k], [X + 6 * k, y0 - 4 * k], [X - 6 * k, y0 - 4 * k]], C.tomato); p.poly([[X - 1 * k, y0 - 14 * k], [X - 1 * k, y0 - 26 * k], [X + 8 * k, y0 - 15 * k]], C.white); for (const [t, col, r] of at) { p.disc(X, y1 + (y0 - y1) * t, (r + 2) * k, C.white); p.disc(X, y1 + (y0 - y1) * t, r * k, col); } }
const text = [];
const say = (t, x, y, size, col = 'white', o = {}) => text.push({ t, x: x * k, y: y * k, size: size * k, col, ...o });
if (hud) { if (name === 'race') { say('3', 34, 42, 54, 'white', { left: 1 }); say('e', 68, 32, 24, 'white', { left: 1 }); } if (name === 'removal') say('7', 34, 42, 54, 'white', { left: 1 }); if (name === 'start') say('Tire…  et lâche !', 168, 44, 35, 'white'); const im = load(out), p = new Plane(im); hud(p); save(out, im); }
if (text.length) { const f = text.map(({ t, x, y, size, col, left }) => `drawtext=fontfile=/usr/share/fonts/truetype/lato/Lato-Black.ttf:text='${t}':x=${left ? x.toFixed(0) : `${x.toFixed(0)}-tw/2`}:y=${y.toFixed(0)}-th/2:fontsize=${size.toFixed(0)}:fontcolor=${col}:borderw=${(2.6 * k).toFixed(0)}:bordercolor=0x2b1a4f`).join(','); const tmp = out.replace('.png', '.t.png'); spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', f, tmp], { stdio: 'inherit' }); spawnSync('mv', [tmp, out]); }
