// What says something on the board of the chess, drawn as the game draws it on a phone of 360 x 640, with two pixels of the screen for one of the page. No browser.
import { darkTestTheme, STEP, testTheme } from '../../src/core/testing';
import { resolveOptions } from '../../src/core/options';
import { Scene } from '../../src/gl3d/scene';
import module from '../../src/games/echecs/index';
import emo from '../../src/games/echecs/parts/emo';
import salon from '../../src/games/echecs/parts/salon';
import { VIEW } from '../../src/games/echecs/layout';
import { project } from '../../src/gl3d/picking';
import object from './chess.object.json';
import { createPainter } from './paint.mjs';
import { paintScene } from './scene.mjs';

const { at: PAGE, devicePixels: RATIO } = object.constraints.marks, [W, H] = PAGE.map((side) => side * RATIO);
export const LOOKS = { classique: undefined, salon, emo };
const PLACE = { unit: RATIO, left: 16 * RATIO, top: (H - VIEW.height * RATIO) / 2 };

/** Shows the models without baking them. */
class Plain extends Scene {
  still(_name, _bake, draw) { draw(this); }
}

const linear = (given) => { const v = Math.min(1, Math.max(0, given)); return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const against = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** The board, with what is written over it; `bareToo`: and without it. */
function picture(game, dark, bareToo = false) {
  const theme = dark ? darkTestTheme : testTheme, out = new Float32Array(W * H * 3), scene = new Plain({ view: VIEW, theme, reducedMotion: true });
  game.render3d(scene);
  paintScene(scene, out, W, H, PLACE);
  const bare = bareToo && light(out);
  game.render(createPainter(out, W, H, { ...PLACE, theme, view: VIEW }));
  return [light(out), bare];
}

/** The light of each pixel, as WCAG counts it. */
const light = (out) => Float32Array.from({ length: W * H }, (_, i) => 0.2126 * linear(out[i * 3]) + 0.7152 * linear(out[i * 3 + 1]) + 0.0722 * linear(out[i * 3 + 2]));

/** Whether a pixel is on this square or just beside it: `share` of a square on each side of its middle. */
function around(game, square, share = 0.98) {
  const [x, z, a, b] = [(square % 8) - 3.5, (square >> 3) - 3.5, [0, 0, 0], [0, 0, 0]], { camera } = game.solid;
  project(camera, x, 0, z, a);
  project(camera, x + 1, 0, z, b);
  const [left, top] = [PLACE.left + a[0] * RATIO, PLACE.top + a[1] * RATIO], reach = share * RATIO * Math.hypot(b[0] - a[0], b[1] - a[1]);
  return (i) => Math.abs((i % W) - left) < reach && Math.abs(Math.floor(i / W) - top) < reach;
}

/**
 * How a sign stands out: of the pixels that it changes, the contrast (WCAG) that a quarter of them reach against the same place without it (`ground`), or between its
 * lightest and its darkest parts, a twentieth of it each (`itself`): a line of light beside a line of ink is seen on any ground.
 */
function standsOut(without, withIt, isNear = () => true) {
  const changed = [];
  for (let i = 0; i < without.length; i++) if (Math.abs(without[i] - withIt[i]) > 0.004 && isNear(i)) changed.push(i);
  if (changed.length < 20) return { ground: 1, itself: 1, best: 1, pixels: changed.length };
  const at = (list, share) => list.sort((a, b) => a - b)[Math.floor(share * (list.length - 1))];
  const own = changed.map((i) => withIt[i]);
  const [ground, itself] = [at(changed.map((i) => against(without[i], withIt[i])), 0.75), against(at(own, 0.95), at(own, 0.05))];
  return { ground, itself, best: Math.max(ground, itself), pixels: changed.length };
}

const told = ({ sign, square, ground, itself }) => `${sign}, ${square}: ${ground.toFixed(2)} on its ground, ${itself.toFixed(2)} in itself`;
/** The signs of a look that stay under what the object asks for, as text. All of them are printed with TELL. */
export function weak(decor, dark, camera) {
  const all = marks(decor, dark, camera);
  if (process.env.TELL) console.log([`${decor} ${camera} ${dark ? 'evening' : 'day'}`, ...all.map(told)].join('\n'));
  return all.filter(({ best }) => best < object.constraints.marks.least).map(told);
}

/** What each sign is shown on, far enough from the others: column and row of a light square. The dark one is at its right. */
const SLOTS = { 'chosen square': [1, 1], keyboard: [3, 1], 'refused square': [5, 1], 'last move': [0, 4], target: [2, 4], capture: [4, 4], check: [6, 4] };

/** Every sign on a light and on a dark square: [{ sign, square, ground, itself, best }]. One picture for all of them, so that the test stays short. */
export function marks(decor, dark, camera = 'assis') {
  const list = [];
  for (const [square, right] of Object.entries({ light: 0, dark: 1 })) {
    const at = (sign) => SLOTS[sign][1] * 8 + SLOTS[sign][0] + right;
    const pieces = { [at('check')]: 'K', [at('capture')]: 'p', 63: 'k' };
    const rows = Array.from({ length: 8 }, (_, row) => Array.from({ length: 8 }, (_, column) => pieces[row * 8 + column] ?? '1').join(''));
    const game = module.create({ random: () => 0.5, options: resolveOptions(module.meta, { mode: 'duo', vue: '3d', decor, camera }), skin: LOOKS[decor] });
    game.match.restart(`${rows.join('/')} w - - 0 1`);
    game.solid.restart();
    // The sentence of help is not a sign of the board: without it, only the coordinates are drawn over.
    Object.defineProperty(game, 'showsHelp', { value: false });
    for (let t = 0; t < 2; t += STEP) game.update(STEP);
    const [without, bare] = picture(game, dark, !right);
    if (!right) list.push({ sign: 'coordinates', square: 'both', ...standsOut(bare, without) });
    game.selected = at('chosen square');
    game.focus = { square: at('keyboard'), onButton: false };
    game.mark = { square: at('refused square'), progress: 1 };
    // From a square to the one beside it, of the other colour: each of the two has to be marked, and is looked at alone.
    const [from, to] = [at('last move'), at('last move') + (right ? -1 : 1)];
    game.match.history.push({ move: from | (to << 6) });
    game.targets = [at('target'), at('capture')].map((to) => at('chosen square') | (to << 6));
    game.match.check = true;
    const [all] = picture(game, dark);
    for (const sign of Object.keys(SLOTS)) if (sign !== 'last move') list.push({ sign, square, ...standsOut(without, all, around(game, at(sign))) });
    list.push({ sign: 'last move, from', square, ...standsOut(without, all, around(game, from, 0.48)) }, { sign: 'last move, to', square: right ? 'light' : 'dark', ...standsOut(without, all, around(game, to, 0.48)) });
  }
  return list;
}
