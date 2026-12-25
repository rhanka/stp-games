// What says something on the board of the chess, drawn as the game draws it on a phone of 360 x 640, with two pixels of the screen for one of the page. No browser.
import { darkTestTheme, STEP, testTheme } from '../../src/core/testing';
import { resolveOptions } from '../../src/core/options';
import { Scene } from '../../src/gl3d/scene';
import module from '../../src/games/echecs/index';
import emo from '../../src/games/echecs/parts/emo';
import salon from '../../src/games/echecs/parts/salon';
import { VIEW } from '../../src/games/echecs/layout';
import { squareFrom } from '../../src/games/echecs/rules';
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

function picture(game, dark, written = true) {
  const theme = dark ? darkTestTheme : testTheme, out = new Float32Array(W * H * 3), scene = new Plain({ view: VIEW, theme, reducedMotion: true });
  game.render3d(scene);
  paintScene(scene, out, W, H, PLACE);
  if (written) game.render(createPainter(out, W, H, { ...PLACE, theme, view: VIEW }));
  return Float32Array.from({ length: W * H }, (_, i) => 0.2126 * linear(out[i * 3]) + 0.7152 * linear(out[i * 3 + 1]) + 0.0722 * linear(out[i * 3 + 2]));
}

/**
 * How a sign stands out: of the pixels that it changes, the contrast (WCAG) that a quarter of them reach against the same place without it (`ground`), or between its
 * lightest and its darkest parts, a twentieth of it each (`itself`): a line of light beside a line of ink is seen on any ground.
 */
function standsOut(without, withIt) {
  const changed = [];
  for (let i = 0; i < without.length; i++) if (Math.abs(without[i] - withIt[i]) > 0.004) changed.push(i);
  if (changed.length < 20) return { ground: 1, itself: 1, best: 1, pixels: changed.length };
  const at = (list, share) => list.sort((a, b) => a - b)[Math.floor(share * (list.length - 1))];
  const own = changed.map((i) => withIt[i]);
  const [ground, itself] = [at(changed.map((i) => against(without[i], withIt[i])), 0.75), against(at(own, 0.95), at(own, 0.05))];
  return { ground, itself, best: Math.max(ground, itself), pixels: changed.length };
}

const OPEN = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
const BOTH = [['light', 'e4'], ['dark', 'd4']];

/** Every sign on a light and on a dark square: [{ sign, square, ground, itself, best }]. */
export function marks(decor, dark, camera = 'assis') {
  const make = () => {
    const game = module.create({ random: () => 0.5, options: resolveOptions(module.meta, { mode: 'duo', vue: '3d', decor, camera }), skin: LOOKS[decor] });
    for (let t = 0; t < 2; t += STEP) game.update(STEP);
    game.match.restart(OPEN);
    return game;
  };
  const list = [], game = make(), plain = picture(game, dark);
  const add = (sign, square, put, back) => {
    put();
    list.push({ sign, square, ...standsOut(plain, picture(game, dark)) });
    back();
  };
  for (const [tone, name] of BOTH) {
    const at = squareFrom(name), move = at | (at << 6);
    add('chosen square', tone, () => { game.selected = at; }, () => { game.selected = -1; });
    add('keyboard', tone, () => { game.focus = { square: at, onButton: false }; }, () => { game.focus = null; });
    add('refused square', tone, () => { game.mark = { square: at, progress: 1 }; }, () => { game.mark = null; });
    add('last move', tone, () => { game.match.history.push({ move }); }, () => { game.match.history.length = 0; });
    add('target', tone, () => { game.targets = [move]; }, () => { game.targets = []; });
    const enemy = make(), kept = enemy.match.position.board;
    kept[at] = -1;
    const before = picture(enemy, dark);
    enemy.targets = [move];
    list.push({ sign: 'capture', square: tone, ...standsOut(before, picture(enemy, dark)) });
  }
  for (const [tone, name] of [['light', 'e4'], ['dark', 'd4']]) {
    const other = make();
    other.match.restart(name === 'e4' ? '4k3/8/8/8/4K3/8/8/8 w - - 0 1' : '4k3/8/8/8/3K4/8/8/8 w - - 0 1');
    const before = picture(other, dark);
    other.match.check = true;
    list.push({ sign: 'check', square: tone, ...standsOut(before, picture(other, dark)) });
  }
  list.push({ sign: 'coordinates', square: 'both', ...standsOut(picture(game, dark, false), plain) });
  return list;
}
