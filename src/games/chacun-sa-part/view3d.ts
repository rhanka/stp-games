/** The counter of the bakery with its volumes: friends of lacquer behind their trays, and food that one wants to cut. */
import type { Color, Theme } from '../../gl/types';
import { pickGround } from '../../gl3d/picking';
import { lathe, type Mesh } from '../../gl3d/shapes';
import { createTableCamera, type TableCamera } from '../../gl3d/toys/table';
import { drawToy } from '../../gl3d/toys/toy';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { COATS, FRIENDS, TONES } from './art';
import { drawBakery, drawEmbers, lookOf } from './bakery';
import { besideOf, guestFoot, type Lane, type Places, plateLane, rowLane, versusLane, VIEW } from './layout';
import { type Food, pageOf, roomOf, WHOLE } from './rules';
import { type Body, compares, firstLane, gazeOf, hopOf, isGlad, type Shown, tallOf, topOf, widthOf } from './scene';
import { COLUMN, longOf, RADIUS } from './tart';
import { liftOf } from './view';

const PITCH = 44;
/** Of a friend who looks up at the player. */
const LEAN = -0.3;
/** Height of the food for each unit of the depth that it has on the screen. */
const THICK = 0.0078;
/** Metres for a lift of 1. */
const LIFT = 0.9;

/** From the eye to the counter, as far in every shape: a box that shows it larger has a wider angle of view. */
const [FOV, UNIT, AT] = [17, 46, 262];
const FAR = VIEW.height / 2 / Math.tan((FOV / 2) * (Math.PI / 180)) / UNIT;
export function cameraFor({ width, height, wide, scale, spread, top }: Places): TableCamera {
  const unit = UNIT * scale;
  const fov = wide ? 2 * Math.atan(height / 2 / (FAR * unit)) * (180 / Math.PI) : FOV;
  return createTableCamera({ width, height }, { pitch: PITCH, fov, x: width / 2, y: top + AT * spread, unit });
}

const point: MutableVec3 = [0, 0, 0];
/** The box under a lane of the screen, `height` high on a base at `base`: its outline on the screen is the lane. Written again at each call. */
const laid = { x: 0, z: 0, width: 0, depth: 0 };
/** What a piece takes of the screen: a half has its own. */
const band = { x: 0, y: 0, whole: 0, deep: 0 };
function layBox(camera: TableCamera, { width, height: box }: Places, { x, y, whole, deep }: Lane, wholes: number, base: number, height: number): typeof laid {
  // A finger can hold a piece beyond the edge of the view, where nothing answers: from the middle, one unit is as long everywhere on a line.
  const middle = width / 2;
  const row = Math.max(deep / 2, Math.min(box - deep / 2, y));
  pickGround(camera, middle, row, point, base + height);
  const from = point[0];
  pickGround(camera, middle + 100, row, point, base + height);
  const unit = (point[0] - from) / 100;
  laid.x = from + (x - middle) * unit;
  laid.width = whole * wholes * unit;
  pickGround(camera, middle, row - deep / 2, point, base + height);
  const back = point[2];
  pickGround(camera, middle, row + deep / 2, point, base);
  laid.depth = Math.max(0.05, point[2] - back);
  laid.z = back + laid.depth / 2;
  return laid;
}

const TRAY = 0.07;

export interface View3D { draw(r3: Renderer3D): void }

export function createView3D(shown: Shown): View3D {
  let theme: Theme | null = null;
  let look: SceneLook;
  let { places } = shown;
  let camera = cameraFor(places);

  const drawTray = (r3: Renderer3D, lane: Lane, wholes: number) => {
    const { x, z, width, depth } = layBox(camera, places, lane, wholes, 0, TRAY);
    r3.shadow(x + width / 2, 0.004, z + 0.02, width + 0.5, depth + 0.4);
    r3.material('enamel');
    r3.box(x + width / 2, TRAY / 2 - 0.01, z, width + 0.24, TRAY, depth + 0.2, TONES.tray);
    r3.box(x + width / 2, TRAY + 0.012, z - depth / 2 - 0.08, width + 0.24, 0.07, 0.06, TONES.trayRim);
    r3.box(x + width / 2, TRAY + 0.012, z + depth / 2 + 0.08, width + 0.24, 0.07, 0.06, TONES.trayRim);
    for (let side = -1; side <= 1; side += 2) r3.box(x + width / 2 + side * (width / 2 + 0.1), TRAY + 0.012, z, 0.06, 0.07, depth + 0.2, TONES.trayRim);
    r3.material('matte');
    for (let i = 0; i < wholes; i++) r3.box(x + ((i + 0.5) * width) / wholes, TRAY, z, width / wholes - 0.03, 0.012, depth, TONES.paper, 0);
  };

  const drawSheets = (r3: Renderer3D, lane: Lane, wholes: number) => {
    const { x, z, width, depth } = layBox(camera, places, lane, wholes, 0, 0.012);
    r3.material('matte');
    for (let i = 0; i < wholes; i++) {
      r3.box(x + ((i + 0.5) * width) / wholes, 0.006, z, width / wholes - 0.02, 0.012, depth + 0.16, TONES.paperLine, 0);
      r3.box(x + ((i + 0.5) * width) / wholes, 0.01, z, width / wholes - 0.07, 0.012, depth + 0.11, TONES.paper, 0);
    }
  };

  const drawFriend = (r3: Renderer3D, friend: number, x: number, y: number, size: number) => {
    pickGround(camera, x, y, point, 0);
    const [px, , pz] = point;
    // Towards the middle: beside the view, there is no answer.
    pickGround(camera, x > places.width / 2 ? x - size / 2 : x + size / 2, y, point, 0);
    const wide = Math.abs(point[0] - px) * 2;
    const hop = hopOf(shown, friend, r3.reducedMotion) * 0.34 * wide;
    r3.shadow(px, 0.005, pz, wide * 0.9, wide * 0.72);
    r3.push();
    r3.translate(px, hop, pz);
    r3.scale(wide, wide, wide);
    r3.rotateY(px * -0.05 + gazeOf(shown, friend) * 0.55);
    r3.rotateX(LEAN);
    drawToy(r3, FRIENDS[pageOf(shown.state).guests[friend]][isGlad(shown, friend) ? 1 : 0], COATS);
    r3.pop();
  };

  return {
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        look = lookOf(theme);
      }
      if (places !== shown.places) camera = cameraFor((places = shown.places));
      const { state, bodies, versus, time } = shown;
      const page = pageOf(state);
      const wholes = roomOf(page);
      const count = page.guests.length;
      r3.begin(camera, look);
      drawBakery(r3);
      drawEmbers(r3, time);
      for (let i = 0; i < count; i++) {
        const { x, y, size } = guestFoot(places, count, i);
        drawFriend(r3, i, x, y, size);
        drawTray(r3, plateLane(places, page, i), wholes);
      }
      if (versus) {
        for (let i = 0; i < 2; i++) {
          const lane = versusLane(places, page, i === 1);
          drawTray(r3, lane, wholes);
          drawFriend(r3, i === 0 ? versus.most : versus.least, besideOf(places), lane.y + lane.deep / 2 - 3, 38 * places.scale);
        }
      }
      // What was begun before lies on a sheet as long as one whole, and so does the share while it is written.
      if (compares(shown)) drawSheets(r3, firstLane(shown.phase, places, page), wholes);
      else if (!versus) for (let i = 0; i < page.goods.length; i++) if (page.goods[i] < WHOLE) drawSheets(r3, rowLane(places, page, i), 1);
      for (let i = 0; i < bodies.length; i++) {
        const body = bodies[i];
        const lift = liftOf(shown, body, r3.reducedMotion) * LIFT;
        const height = (body.deep * THICK) / places.scale;
        const whole = layBox(camera, places, body, widthOf(body) / body.whole, 0, height).depth;
        band.x = body.x;
        band.whole = body.whole;
        band.deep = tallOf(body);
        band.y = topOf(body) + band.deep / 2;
        const { x, z, width, depth } = layBox(camera, places, band, widthOf(body) / body.whole, 0, height);
        r3.shadow(x + width / 2, 0.02, z, width * 1.1 + lift * 0.2, depth * 1.2);
        r3.push();
        r3.translate(x, lift + 0.016, z);
        FILLERS[page.food](r3, body, width, height, depth, whole);
        r3.pop();
      }
    },
  };
}

/** Few faces: a tart has a hundred of them. */
const FOLD = lathe([[1, 0], [0.76, 0.66], [0, 1]], 8);
const BERRY = lathe([[0.86, 0], [1, 0.34], [0.72, 0.84], [0, 1]], 10);
const slices = new Map<number, Mesh>();
/** What a knife left of a strawberry: all that was beyond it is on its straight side. */
function sliceOf(part: number): Mesh {
  let mesh = slices.get(part);
  if (!mesh) {
    const vertices = BERRY.vertices.slice();
    for (let i = 0; i < vertices.length; i += 6) {
      if (vertices[i] <= part - 0.5) continue;
      vertices[i] = part - 0.5;
      vertices.set([1, 0, 0], i + 3);
    }
    slices.set(part, (mesh = { ...BERRY, vertices }));
  }
  return mesh;
}
/** One of them, that stands on `y`; `long` is its depth for a width of 1. */
function dome(r3: Renderer3D, mesh: Mesh, x: number, y: number, z: number, radius: number, tall: number, long: number, color: Color): void {
  r3.push();
  r3.translate(x, y, z);
  r3.scale(radius, tall, radius * long);
  r3.mesh(mesh, 0, 0, 0, color);
  r3.pop();
}

/** Of a loaf: the height of its middle, and from there to its top, for a height of 1. */
const LOW = 0.4;
const HIGH = 0.62;
function drawLog(r3: Renderer3D, height: number, depth: number, radius: number, a: number, b: number, color: Color): void {
  r3.push();
  r3.translate((a + b) / 2, height * LOW, 0);
  r3.scale(1, (2 * height * HIGH * radius) / depth, radius);
  r3.rotateZ(Math.PI / 2);
  r3.cylinder(0, 0, 0, depth / 2, b - a, color);
  r3.pop();
}

/** Between two pieces that lie side by side, in metres on each side: less for a crumb. */
const gapOf = (width: number): number => Math.min(0.022, width * 0.12);
/** `whole`: the depth of a piece that is not cut across, for what has one size everywhere. */
type Fill = (r3: Renderer3D, body: Body, width: number, height: number, depth: number, whole: number) => void;
/** Each food in a box that begins at x = 0 and stands on y = 0. */
const FILLERS: Readonly<Record<Food, Fill>> = {
  pain(r3, { piece: { from, length } }, width, height, depth) {
    // A long loaf: a log a little flat, round at its own ends, with a white face where a knife went.
    const [low, high] = [height * LOW, height * HIGH];
    const cap = Math.min(depth * 0.42, width * 0.4);
    const gap = 1.6 * gapOf(width);
    const crumb = Math.min(0.035, width * 0.12);
    const [left, right] = [from === 0 ? cap : gap, width - (from + length === WHOLE ? cap : gap)];
    r3.material('felt');
    drawLog(r3, height, depth, 1, left, right, TONES.crumb);
    r3.material('satin');
    drawLog(r3, height, depth, 1.04, left + (from === 0 ? -0.01 : crumb), right - (from + length === WHOLE ? -0.01 : crumb), TONES.crust);
    for (let side = 0; side < 2; side++) {
      if (side === 0 ? from !== 0 : from + length !== WHOLE) continue;
      r3.push();
      r3.translate(side === 0 ? left : right, low, 0);
      r3.scale(cap * 0.98, high * 1.04, depth * 0.52);
      r3.sphere(0, 0, 0, 1, TONES.crust);
      r3.pop();
    }
    const metre = width / length;
    const step = WHOLE / 7;
    const thin = Math.min(0.085, depth * 0.12);
    r3.material('felt');
    for (let i = Math.floor(from / step); (i + 0.2) * step < from + length; i++) {
      const at = ((i + 0.5) * step - from) * metre;
      if (at < 0.17 || at > width - 0.17) continue;
      r3.push();
      r3.translate(at, low + high * 0.9, 0);
      r3.rotateY(-0.6);
      r3.scale(thin, high * 0.24, depth * 0.36);
      r3.sphere(0, 0, 0, 1, TONES.crumb);
      r3.pop();
    }
  },
  tarte(r3, { piece, side, berries }, width, height, depth, whole) {
    const gap = gapOf(width);
    const wide = width - 2 * gap;
    r3.material('satin');
    r3.box(width / 2, height * 0.34, 0, wide, height * 0.68, depth, TONES.biscuit, 0.03);
    // The edge of the pastry, in front and behind, in small folds. Where a knife went across, there is none.
    const folds = Math.max(1, Math.round((wide / whole) * 7));
    for (let i = 0; i < folds; i++) {
      for (let edge = -1; edge <= 1; edge += 2) if (side === 'all' || (side === 'back') === edge < 0) dome(r3, FOLD, gap + ((i + 0.5) * wide) / folds, height * 0.58, edge * (depth / 2 - height * 0.17), Math.min(height * 0.24, (wide / folds) * 0.62), height * 0.28, 1, TONES.biscuit);
    }
    r3.material('ceramic');
    const [inner, outer] = [-depth / 2 + (side === 'front' ? -0.004 : height * 0.25), depth / 2 - (side === 'back' ? -0.004 : height * 0.25)];
    r3.box(width / 2, height * 0.42, (inner + outer) / 2, wide - 0.01, height * 0.62, outer - inner, TONES.custard, 0.01);
    // Strawberries cut in two, their pale heart up: one size on each lane, whatever the piece.
    const column = (width * COLUMN) / longOf(piece, side);
    const [size, long] = [column * RADIUS, Math.min(whole * 0.147, column * 0.4)];
    for (let i = 0; i < berries.length; i++) {
      const { x: at, line, part } = berries[i];
      const [x, z] = [at * column, side !== 'all' ? 0 : (line ? 0.2 : -0.2) * whole];
      dome(r3, part === 1 ? BERRY : sliceOf(part), x, height * 0.7, z, size, long * 0.8, long / size, TONES.berry);
      if (part > 0.7) dome(r3, FOLD, x, height * 0.7 + long * 0.66, z, size * 0.46, long * 0.2, 1.5, TONES.berryLight);
    }
  },
  chocolat(r3, { piece: { from, length } }, width, height, depth) {
    const gap = gapOf(width);
    const wide = width - 2 * gap;
    r3.material('enamel');
    r3.box(width / 2, height * 0.26, 0, wide, height * 0.52, depth, TONES.cocoa, 0.02);
    const metre = width / length;
    const step = WHOLE / 12;
    for (let i = Math.floor(from / step); i * step < from + length; i++) {
      const a = Math.max(gap + 0.008, (i * step - from) * metre + 0.012);
      const b = Math.min(width - gap - 0.008, ((i + 1) * step - from) * metre - 0.012);
      if (b - a < 0.03) continue;
      for (let row = -1; row <= 1; row++) r3.box((a + b) / 2, height * 0.56, (row * depth) / 3, b - a, height * 0.4, depth / 3 - 0.03, TONES.cocoaTop);
    }
  },
};
