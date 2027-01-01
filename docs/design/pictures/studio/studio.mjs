// Every picture of the theme, at twice its size on the page. Usage: node studio.mjs <directory> [part of a name]
// Names: <kind>-<what>-<light|dark>.webp. The dark scheme is the evening.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { render, image, focus } from './render.mjs';
import { haze } from './haze.mjs';
import { NAMES } from './covers.mjs';
const OUT = process.argv[2].replace(/\/?$/, '/'), only = process.argv[3] ?? '', META = OUT + 'pictures.json'; mkdirSync(OUT, { recursive: true });
const meta = existsSync(META) ? JSON.parse(readFileSync(META, 'utf8')) : {}, say = console.log; console.log = () => {};
const want = (n) => n.includes(only), W = 720, H = 1280;
/** Most bytes of one file, by kind. */
const LIMITS = { hero: 23_000, shelf: 2_500, place: 17_500, level: 8_500, box: 6_500, star: 4_500, nap: 18_000 };
const shot = (file, name, args, w = W, h = H) => render(new URL(file, import.meta.url).href, name, args, w, h, 8);
const bounds = (a, w, h) => { let x0 = w, y0 = h, x1 = 0, y1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 6) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } x0 = Math.max(0, (x0 - 2) & ~1); y0 = Math.max(0, (y0 - 2) & ~1); return { left: x0, top: y0, width: (Math.min(w, x1 + 4) & ~1) - x0, height: (Math.min(h, y1 + 4) & ~1) - y0 }; };
/** Quality chosen by eye at the size of the page, with the filter that hides the edges of the blocks: ../../PICTURES.md, 6. */
async function save(name, rgba, w, h, quality, cut) {
  const most = LIMITS[name.split('-')[0]] ?? 60_000, part = cut ? image(rgba, w, h).extract(cut) : image(rgba, w, h), whole = cut && !name.startsWith('box') ? part : part.removeAlpha(), webp = (q) => whole.clone().webp({ quality: q, alphaQuality: 78, effort: 6, preset: 'photo', smartDeblock: true }).toBuffer();
  let b = await webp(quality); for (let q = quality - 3; b.length > most && q > 24; q -= 3) b = await webp(q);
  writeFileSync(OUT + name + '.webp', b); await (cut ? image(rgba, w, h).extract(cut) : image(rgba, w, h)).png().toFile(OUT + name + '.png');
  meta[name] = { ...(cut ? { x: cut.left / 2, y: cut.top / 2 } : {}), w: (cut?.width ?? w) / 2, h: (cut?.height ?? h) / 2, bytes: b.length };
  say(name.padEnd(28), `${meta[name].x ?? ''},${meta[name].y ?? ''}`.padEnd(10), `${meta[name].w}x${meta[name].h}`.padEnd(10), (b.length / 1000).toFixed(1) + ' kB');
}
const cutOut = (q, w = W, h = H) => bounds(q, w, h);
/** The difference between two pictures, as a layer: a thing with its shadow. */
const layer = (A, B, w, h) => { const o = Buffer.alloc(w * h * 4); for (let i = 0; i < w * h; i++) { const k = i * 4; let a = 0; for (let c = 0; c < 3; c++) { const d = B[k + c] - A[k + c]; a = Math.max(a, d > 0 ? d / (255 - A[k + c] || 1) : -d / (A[k + c] || 1)); } if (a < 0.05) continue; a = Math.min(1, a * 1.02); for (let c = 0; c < 3; c++) o[k + c] = Math.max(0, Math.min(255, Math.round((B[k + c] - (1 - a) * A[k + c]) / a))); o[k + 3] = Math.round(a * 255); } return o; };
/** What the shadows of the characters take away from an empty place, as a dark layer. It is soft: two pixels for three units of the screen are enough. */
async function saveShade(name, A, B, w, h) {
  const o = Buffer.alloc(w * h * 4); for (let i = 0; i < w * h; i++) { const k = i * 4, a = A[k] + A[k + 1] + A[k + 2], b = B[k] + B[k + 1] + B[k + 2], q = a > 24 ? (a - b) / Math.max(a - 33, 24) : 0; o[k] = 18; o[k + 1] = 9; o[k + 2] = 6; o[k + 3] = Math.round(Math.min(1, Math.max(0, q)) * 255); }
  const { data } = await image(o, w, h).resize(w / 2, h / 2).blur(1).raw().toBuffer({ resolveWithObject: true }); for (let k = 3; k < data.length; k += 4) data[k] = data[k] < 14 ? 0 : Math.round((data[k] - 14) * 1.058 / 6) * 6;
  const dark = (o) => { for (let k = 0; k < o.length; k += 4) { o[k] = 18; o[k + 1] = 9; o[k + 2] = 6; } }; dark(data);
  const small = await image(data, w / 2, h / 2).resize(w / 3, h / 3, { fit: 'fill', kernel: 'cubic' }).raw().toBuffer(); dark(small); for (let k = 3; k < small.length; k += 4) small[k] = Math.min(255, Math.round(small[k] / 6) * 6);
  const b = await image(small, w / 3, h / 3).webp({ quality: 20, alphaQuality: 100, effort: 6 }).toBuffer(); writeFileSync(OUT + name + '.webp', b); await image(data, w / 2, h / 2).png().toFile(OUT + name + '.png');
  meta[name] = { w: w / 3, h: h / 3, bytes: b.length }; say(name.padEnd(28), ''.padEnd(10), `${w / 3}x${h / 3}`.padEnd(10), (b.length / 1000).toFixed(1) + ' kB');
}
for (const [scheme, mood] of [['light', 'day'], ['dark', 'night']]) {
  const n = (s) => `${s}-${scheme}`;
  if (want(n('hero-echecs'))) await save(n('hero-echecs'), await focus(await shot('./chess.mjs', 'play', { mood, up: null, marks: [], take: null, out: false, cam: { eye: [-2.6, 3.3, 9.6], target: [-0.1, 0.62, 0.4], fov: 33 } }, 720, 800), 720, 800, { from: 10.5, to: 17, radius: 9 }), 720, 800, mood === 'night' ? 30 : 34);
  if (want(n('hero-petit-saut'))) await save(n('hero-petit-saut'), await focus(await shot('./garden.mjs', 'crossing', { mood }, 720, 800), 720, 800, { from: 9, to: 16, radius: 12 }), 720, 800, mood === 'night' ? 30 : 40);
  if (want(n('shelf'))) await save(n('shelf'), await shot('./shelf.mjs', 'shelf', { mood }, 720, 200), 720, 200, 70);
  for (const [place, sets] of [['table', ['men', 'pawns']], ['garden', ['pawns']]]) if (want(n('place-' + place)) || sets.some((set) => want(n(`shade-${place}-${set}`)))) {
    const view = async (set) => focus(await shot('./start.mjs', 'start', { mood, layer: 'bg', set, place, more: [160, 40] }, W, 1680), W, 1680, { from: 10.8, to: 18, radius: 12 }), empty = await view('none');
    await save(n('place-' + place), empty, W, 1680, mood === 'night' ? 30 : 40); for (const set of sets) await saveShade(n(`shade-${place}-${set}`), empty, await view(set), W, 1680);
  }
  for (const set of ['men', 'pawns']) for (const [i, l] of [...'pnk'].entries()) if (want(n(`level-${set}-${i + 1}`))) { const q = await shot('./start.mjs', 'start', { mood, layer: l, set }); const { top } = cutOut(q); await save(n(`level-${set}-${i + 1}`), q, W, H, mood === 'night' ? 30 : 40, { left: i * 240, top, width: 240, height: 920 - top }); } // a third of the screen, down to the foot of the stands
  if (want(n('scene-echecs'))) { const o = { mood, marks: [], take: null }, A = await shot('./chess.mjs', 'play', { ...o, layer: 'bg' }), q = await shot('./chess.mjs', 'play', { ...o, layer: 'man' }); if (mood === 'night') haze(A, W, H); await save(n('scene-echecs'), A, W, H, 68); await save(n('scene-echecs-man'), q, W, H, 76, cutOut(q)); }
  if (want(n('scene-solitaire'))) { const glow = (r) => (mood === 'night' ? haze(r, W, H, { at: [0.15, 0.1] }) : r), A = glow(await shot('./solitaire.mjs', 'table', { mood })), B = glow(await shot('./solitaire.mjs', 'table', { mood, run: 'laid' })), q = await shot('./solitaire.mjs', 'table', { mood, run: 'up', layer: 'run' }), L = layer(A, B, W, H); await save(n('scene-solitaire'), A, W, H, 66); await save(n('scene-solitaire-run'), q, W, H, 76, cutOut(q)); await save(n('scene-solitaire-laid'), L, W, H, 76, cutOut(L)); }
  for (const result of ['won', 'lost', 'draw']) if (want(n('scene-end-' + result))) await save(n('scene-end-' + result), await focus(await shot('./end.mjs', 'mate', { mood, result }), W, H, { from: 7.2, to: 14, radius: 16 }), W, H, 64);
  if (want(n('scene-aligne'))) { const view = async (cells) => focus(await shot('./frame.mjs', 'frame', { mood, layer: 'bg', cells }), W, H, { from: 10.8, to: 18, radius: 12 }), A = await view('162635'), L = layer(A, await view('1626354'), W, H), q = await shot('./frame.mjs', 'frame', { mood, layer: 'disc' }); await save(n('scene-aligne'), A, W, H, 66); await save(n('scene-aligne-disc'), q, W, H, 78, cutOut(q)); await save(n('scene-aligne-done'), L, W, H, 78, cutOut(L)); }
  if (want(n('nap'))) { const top = 96, q = await focus(await shot('./start.mjs', 'start', { mood, set: 'nap', place: 'garden' }), W, H, { from: 10.3, to: 14.5, radius: 13 }); await save(n('nap'), q, W, H, 66, { left: 0, top, width: W, height: 840 }); }
}
const ID = { damier: 'dames', aligne: 'aligne-4', saut: 'petit-saut', nombres: 'jardin-des-nombres' };
for (const id of NAMES) { const name = `box-${ID[id] ?? id}`; if (want(name)) await save(name, await shot('./covers.mjs', 'cover', { id }, 264, 330), 264, 330, 40, { left: 0, top: 0, width: 264, height: 288 }); } // the page never shows its foot
for (const full of [true, false]) { const name = full ? 'star-full' : 'star-empty'; if (want(name)) await save(name, await shot('./end.mjs', 'star', { full }, 216, 216), 216, 216, 50, { left: 0, top: 0, width: 216, height: 216 }); }
writeFileSync(META, JSON.stringify(meta, null, 1)); const all = Object.values(meta); say('total', all.length, 'pictures', (all.reduce((s, m) => s + m.bytes, 0) / 1000).toFixed(0), 'kB'); process.exit(0);
