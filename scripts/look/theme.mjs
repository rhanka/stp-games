// Measures a theme of the chess (src/gl3d/theme.ts) without a browser: the figures of the game, its cameras and its light, on a phone of 360 x 640.
import { darkTestTheme } from '../../src/core/testing';
import { BOARD, BOARD_TOP, SCENE_AREA, SEATED_AREA, SQUARE, VIEW } from '../../src/games/echecs/layout';
import { createBoardCamera, createSeatedCamera } from '../../src/gl3d/board/camera';
import { project } from '../../src/gl3d/picking';
import { widen } from '../../src/gl3d/renderer';
import { INSTANCE_FLOATS, Scene, trianglesOf } from '../../src/gl3d/scene';
import { drawFigure, lightOf, paintsOf } from '../../src/gl3d/theme';
import object from './chess.object.json';
import { paintScene } from './scene.mjs';

export const KINDS = ['king', 'queen', 'bishop', 'knight', 'rook', 'pawn'];
const { contrast, silhouettes } = object.constraints;
const [WIDTH, HEIGHT] = contrast.at;
/** Pixels of the screen, and not of the page. */
const screenOf = ({ at, devicePixels }) => at.map((side) => side * devicePixels);
const placeOf = (W, H) => ({ unit: W / WIDTH, left: (16 * W) / WIDTH, top: (H - (VIEW.height * W) / WIDTH) / 2 });
const cameraOf = (high) => {
  const flat = { scale: SQUARE, x: BOARD / 2, y: BOARD_TOP + BOARD / 2 };
  const camera = (high ? createBoardCamera : createSeatedCamera)(VIEW, { columns: 8, rows: 8 }, { fit: high ? SCENE_AREA : SEATED_AREA, back: false, flat });
  camera.update(0, true);
  return camera;
};

/** CSS pixels of a square of the far row, from the chair of the player. */
export function farSquare() {
  const camera = cameraOf(false), [a, b] = [[0, 0, 0], [0, 0, 0]];
  project(camera, 0, 0, -3.5, a);
  project(camera, 1, 0, -3.5, b);
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/** figures: [camp, role, column, row]. With `bare`, the scene of the figures alone; else its picture. */
function board(theme, W, H, figures, { bare = false, high = false } = {}) {
  const scene = new Scene({ view: VIEW, theme: darkTestTheme, reducedMotion: true }), place = paintsOf(theme.palette);
  scene.begin(cameraOf(high), { mood: lightOf(theme).mood, stage: { min: [-4.8, -0.7, -4.8], max: [4.8, 2, 4.8] }, whole: true });
  if (!bare) {
    const colorOf = (name) => { scene.material(place[name].matter, 1); return place[name].color; };
    scene.push();
    scene.box(0, -0.3, 0, 8.5, 0.5, 8.5, colorOf('frame'), 0.04);
    for (let x = 0; x < 8; x++) for (let z = 0; z < 8; z++) scene.box(x - 3.5, -0.05, z - 3.5, 0.99, 0.1, 0.99, colorOf((x + z) % 2 ? 'squareDark' : 'squareLight'));
    scene.pop();
  }
  const own = theme.camps.map(({ palette }) => paintsOf(palette));
  for (const [camp, role, x, z] of figures) {
    scene.push();
    scene.translate(x - 3.5, 0, z - 3.5);
    if (!camp) scene.rotateY(Math.PI);
    drawFigure(scene, theme.camps[camp], own[camp], role, theme.camps[camp][role], theme.line[0]);
    scene.pop();
  }
  if (bare) return { scene, W, H };
  const out = new Float32Array(W * H * 3);
  paintScene(scene, out, W, H, placeOf(W, H));
  return out;
}

/** 1 for each pixel that the solids of a scene cover. */
function mask({ scene, W, H }) {
  const [eye] = scene.camera.views, m = new Float32Array(16), V = eye.view, on = new Uint8Array(W * H), at0 = placeOf(W, H);
  widen(m, eye.projection, [0, 0, W, H], [at0.left, H - at0.top - VIEW.height * at0.unit, at0.left + VIEW.width * at0.unit, H - at0.top]);
  for (const batch of scene.batches) {
    if (!batch.count || batch.translucent || batch.shape === 'shadow') continue;
    const { vertices, indices, first, count } = trianglesOf(batch), d = batch.data;
    for (let n = 0; n < batch.count * INSTANCE_FLOATS; n += INSTANCE_FLOATS) {
      const r = d[n + 15];
      const at = (i) => {
        const l = [0, 1, 2].map((a) => vertices[i * 6 + a] * (d[n + 12 + a] - 2 * r) + vertices[i * 6 + 3 + a] * r);
        const w = [0, 1, 2].map((k) => d[n + 4 * k] * l[0] + d[n + 4 * k + 1] * l[1] + d[n + 4 * k + 2] * l[2] + d[n + 4 * k + 3]);
        const s = [0, 1, 2].map((k) => V[k] * w[0] + V[4 + k] * w[1] + V[8 + k] * w[2] + V[12 + k]);
        const c = [0, 1, 3].map((k) => m[k] * s[0] + m[4 + k] * s[1] + m[8 + k] * s[2] + m[12 + k]);
        return [((c[0] / c[2] + 1) / 2) * W, ((1 - c[1] / c[2]) / 2) * H];
      };
      for (let i = first; i < first + count; i += 3) {
        const [a, b, c] = [at(indices[i]), at(indices[i + 1]), at(indices[i + 2])];
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (!area) continue;
        const [x0, x1, y0, y1] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])];
        for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, x1); x++) {
          const [px, py] = [x + 0.5, y + 0.5];
          const u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
          if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) on[y * W + x] = 1;
        }
      }
    }
  }
  return on;
}

const trianglesIn = ({ scene }) => scene.batches.reduce((sum, batch) => sum + (batch.count ? (trianglesOf(batch).count / 3) * batch.count : 0), 0);
export const trianglesOfFigure = (theme, camp, role) => trianglesIn(board(theme, 1, 1, [[camp, role, 3, 3]], { bare: true }));
export const trianglesOfRound = (theme) => trianglesIn(board(theme, 1, 1, ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook']
  .flatMap((role, x) => [[0, role, x, 7], [0, 'pawn', x, 6], [1, role, x, 0], [1, 'pawn', x, 1]]), { bare: true }));

const linear = (given) => { const v = Math.min(1, Math.max(0, given)); return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
/**
 * Contrast (WCAG) of a figure with what is just outside, at each point of its outline. `plain`: of the 3 pixels inside, all together. `point`: at each point, the better of
 * the line around the figure and of the body behind this line. `alone`: of the line only. Medians, with the share of the points above 1.3.
 */
function outline(out, on, W, H) {
  const lum = (i) => 0.2126 * linear(out[i * 3]) + 0.7152 * linear(out[i * 3 + 1]) + 0.0722 * linear(out[i * 3 + 2]);
  const R = 5, deep = new Uint8Array(W * H), all = [], points = [], lines = [];
  let [light, count] = [0, 0];
  for (let r = 1; r <= R; r++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (on[i] && !deep[i] && [i - 1, i + 1, i - W, i + W].some((j) => (r === 1 ? !on[j] : deep[j] === r - 1))) deep[i] = r;
  }
  const against = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) {
    const i = y * W + x;
    if (!on[i]) continue;
    light += lum(i);
    count++;
    if (deep[i] !== 1) continue;
    const sum = [0, 0, 0, 0], n = [0, 0, 0, 0], add = (k, l) => { sum[k] += l; n[k]++; };
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const j = i + dy * W + dx, l = lum(j), far = Math.max(Math.abs(dx), Math.abs(dy)), isLine = deep[j] === 1 || deep[j] === 2;
      if (far <= 3) add(on[j] ? 1 : 0, l);
      if (on[j] && isLine && far <= 2) add(2, l);
      if (on[j] && !isLine) add(3, l);
    }
    const [outside, inside, line, body] = sum.map((value, k) => value / n[k]);
    all.push(against(inside, outside));
    lines.push(against(line, outside));
    points.push(Math.max(against(line, outside), n[3] ? against(body, outside) : 0));
  }
  const read = (list) => ({ median: list.sort((a, b) => a - b)[list.length >> 1], share: list.filter((ratio) => ratio >= 1.3).length / list.length });
  return { plain: read(all), point: read(points), alone: read(lines), light: light / count };
}

/** Every role of each camp, on a light and on a dark square. */
export function contrasts(theme) {
  const [W, H] = screenOf(contrast);
  return [0, 1].flatMap((camp) => {
    const figures = KINDS.flatMap((role, i) => [[camp, role, i + 1, (i + 1) % 2 ? 2 : 1], [camp, role, i + 1, (i + 1) % 2 ? 5 : 6]]);
    const picture = board(theme, W, H, figures);
    return figures.map((figure) => ({ camp, role: figure[1], square: (figure[2] + figure[3]) % 2 ? 'dark' : 'light', ...outline(picture, mask(board(theme, W, H, [figure], { bare: true })), W, H) }));
  });
}

/** What two outlines of a camp share, foot on foot: 1 is the same shape. */
export function overlaps(theme, camp, high) {
  const [W, H] = screenOf(silhouettes), masks = KINDS.map((role) => mask(board(theme, W, H, [[camp, role, 3, camp ? 0 : 7]], { bare: true, high })));
  return KINDS.flatMap((one, i) => KINDS.slice(i + 1).map((other, j) => {
    let [both, any] = [0, 0];
    for (let n = 0; n < W * H; n++) {
      both += masks[i][n] & masks[i + 1 + j][n];
      any += masks[i][n] | masks[i + 1 + j][n];
    }
    return [`${one}/${other}`, both / any];
  })).sort((a, b) => b[1] - a[1]);
}
