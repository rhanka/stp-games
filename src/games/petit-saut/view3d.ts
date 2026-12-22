/**
 * The same world with real volumes. One column or one row is one metre: x is the column, row n lies at z = -n.
 * The camera follows from behind, so the directions on the screen are those of the 2D view.
 */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { FIELD_HEIGHT, VIEW } from './layout';
import {
  type Block, BUMP_TIME, COLUMNS, type Direction, END_TIME, HOP_TIME, type Item, itemX, type Lane, type Meadow, type Row, rowAt,
  type World,
} from './rules';
import { createPalette, drawControls, HEADING, mixNumber, type Palette, scatter } from './view';

/** Rows drawn in front of the camera target and behind it. */
const ROWS_AHEAD = 13;
const ROWS_BEHIND = 7;
/** The target is ahead of the hedgehog, which leaves more room for what comes. */
const LEAD = 2.5;
const PITCH = (55 * Math.PI) / 180;
const MIDDLE = (COLUMNS - 1) / 2;
/** Ground shown on each side of the columns. */
const SIDE = 3;
const DISTANCE = 21;
const FOV = (35 * Math.PI) / 180;
/** Metres in view on each side of the middle, for one metre of distance. */
const SPREAD = (Math.tan(FOV / 2) * VIEW.width) / FIELD_HEIGHT;
/** Metres in view on each side of the middle, on a row that is `ahead` of the target. Half a metre covers its near edge. */
export const sightAt = (ahead: number) => (DISTANCE + ahead * Math.cos(PITCH)) * SPREAD + 0.5;

const GROUND: Record<Row['kind'], number> = { meadow: 0.22, path: 0.1, stream: 0 };
const GROUND_BOTTOM = -0.5;
const LOG_RADIUS = 0.3;
const LOG_TOP = 0.24;
const BALL_RADIUS = 0.34;
/** Milestones stand beside the first column, above the carts, and lean back to face the camera. */
const SIGN_X = -1;
const SIGN_Y = 1.05;
const SIGN_BACK = 0.47;
const SIGN_TEXT = 0.42;

/** Radians to turn from the forward direction. */
const TURN: Record<Direction, number> = { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 };

/** Height on which the hedgehog stands. */
const surface = (row: Row) => (row.kind === 'stream' ? LOG_TOP : GROUND[row.kind]);

/** Directions of the spines over the back of the hedgehog: height above the horizon, then turn around the body. */
const SPINES: readonly (readonly [tilt: number, turn: number])[] = [
  ...[-1.2, -0.4, 0.4, 1.2].map((turn) => [0.15, turn] as const),
  ...[-1.5, -0.75, 0, 0.75, 1.5].map((turn) => [0.65, turn] as const),
  ...[-1.6, -0.5, 0.5, 1.6].map((turn) => [1.15, turn] as const),
];
/** All around the ball, except over its face. */
const BALL_SPINES: readonly (readonly [tilt: number, turn: number])[] = [
  ...[-1.9, -1.2, -0.4, 0.4, 1.2, 1.9].flatMap((turn) => [[0, turn], [0.6, turn], [-0.6, turn]] as const),
  [1.2, 0], [1.2, 2.1], [1.2, -2.1],
];

/** Every colour of a frame, mixed once for each theme. */
interface Colors extends Palette {
  look: SceneLook;
  /** Even rows, odd rows, then the same out of the columns. */
  tiles: Record<Row['kind'], readonly [Color, Color, Color, Color]>;
  leafDark: Color;
  leafLight: Color;
  petal: Color;
  stoneLight: Color;
  woodDark: Color;
  woodLight: Color;
  woodPale: Color;
  rut: Color;
  foam: Color;
  ring: Color;
}

function createColors(theme: Theme): Colors {
  const p = createPalette(theme);
  const tiles = (kind: Row['kind']) => {
    const ground = p.ground[kind];
    return [ground, p.shade(ground, 0.05), p.shade(ground, 0.16), p.shade(ground, 0.2)] as const;
  };
  return {
    ...p,
    look: { background: theme.background, fog: { near: 25, far: 34 } },
    tiles: { meadow: tiles('meadow'), path: tiles('path'), stream: tiles('stream') },
    leafDark: p.shade(p.leaf, 0.2),
    leafLight: p.light(p.leaf, 0.2),
    petal: p.light(p.hay, 0.6),
    stoneLight: p.light(p.stone, 0.2),
    woodDark: p.shade(p.wood, 0.5),
    woodLight: p.light(p.wood, 0.3),
    woodPale: p.light(p.wood, 0.55),
    rut: p.shade(p.ground.path, 0.14),
    foam: p.light(p.ground.stream, 0.45),
    ring: withAlpha(mix(p.ground.stream, theme.dark ? theme.inverse : theme.background, 0.7), 0.55),
  };
}

export interface View3D {
  /** Moves the camera, once per step of the rules. */
  follow(dt: number): void;
  draw(r3: Renderer3D): void;
  /** Texts and buttons over the scene. */
  drawOver(r: Renderer, pressed: Direction | null): void;
}

export function createView3D(world: World): View3D {
  const camera = createPerspectiveCamera(VIEW, {
    area: { x: 0, y: 0, width: VIEW.width, height: FIELD_HEIGHT },
    target: [MIDDLE, 0, -LEAD],
    distance: DISTANCE,
    pitch: PITCH,
    fov: FOV,
    near: 8,
    far: 45,
  });
  let theme: Theme | null = null;
  let colors: Colors;
  const goal = () => -(world.hog.row + LEAD);
  /** Row at the target of the camera. */
  const middleRow = () => -camera.target[2];
  const firstRow = () => Math.floor(middleRow()) - ROWS_BEHIND;
  const lastRow = () => Math.min(world.rows.length - 1, Math.ceil(middleRow()) + ROWS_AHEAD);
  const point: MutableVec3 = [0, 0, 0];

  return {
    follow: (dt) => camera.follow(MIDDLE, 0, goal(), dt),
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = createColors(theme);
      }
      if (r3.reducedMotion) camera.moveTo(MIDDLE, 0, goal());
      r3.begin(camera, colors.look);
      for (let index = firstRow(), last = lastRow(); index <= last; index++) {
        const row = rowAt(world, index);
        drawGround(r3, colors, row, index);
        if (row.kind === 'meadow') drawMeadow(r3, colors, row, index);
        else drawLane(r3, colors, row, index, world.time, sightAt(index - middleRow()));
        if (hasSign(index)) drawSign(r3, colors, index);
      }
      drawHero(r3, colors, world);
    },
    drawOver(r, pressed) {
      for (let index = firstRow(), last = lastRow(); index <= last; index++) {
        if (!hasSign(index)) continue;
        const z = -index - SIGN_BACK;
        project(camera, SIGN_X + SIGN_TEXT, SIGN_Y, z, point);
        const right = point[0];
        // The letters follow the size of the board, near or far.
        if (project(camera, SIGN_X, SIGN_Y, z, point)) {
          r.text(String(index), point[0], point[1], right - point[0], r.theme.text, { weight: 'bold' });
        }
      }
      drawControls(r, world, pressed);
    },
  };
}

function drawGround(r3: Renderer3D, c: Colors, row: Row, index: number): void {
  const tiles = c.tiles[row.kind];
  const odd = index % 2 === 0 ? 0 : 1;
  const top = GROUND[row.kind];
  const y = (top + GROUND_BOTTOM) / 2;
  const height = top - GROUND_BOTTOM;
  r3.box(MIDDLE, y, -index, COLUMNS, height, 1, tiles[odd]);
  // Darker ground where no hop can go.
  for (let side = -1; side <= 1; side += 2) {
    r3.box(MIDDLE + side * (COLUMNS / 2 + SIDE / 2), y, -index, SIDE, height, 1, tiles[2 + odd]);
  }
}

function drawBlock(r3: Renderer3D, c: Colors, block: Block, x: number, y: number, z: number): void {
  r3.shadow(x + 0.06, y, z, 1, 0.9);
  if (block === 'bush') {
    r3.box(x, y + 0.24, z, 0.82, 0.48, 0.74, c.leaf, 0.2);
    r3.box(x - 0.04, y + 0.52, z - 0.02, 0.54, 0.36, 0.5, c.leafLight, 0.17);
    r3.box(x + 0.22, y + 0.5, z + 0.18, 0.1, 0.1, 0.1, c.petal);
    r3.box(x - 0.24, y + 0.34, z + 0.34, 0.1, 0.1, 0.1, c.petal);
    r3.box(x + 0.08, y + 0.28, z + 0.34, 0.1, 0.1, 0.1, c.petal);
  } else if (block === 'stone') {
    r3.box(x - 0.05, y + 0.2, z, 0.7, 0.42, 0.62, c.stone, 0.16);
    r3.box(x + 0.24, y + 0.12, z + 0.14, 0.38, 0.26, 0.38, c.stoneLight, 0.11);
  } else {
    r3.cylinder(x, y + 0.2, z, 0.31, 0.4, c.wood);
    r3.cylinder(x, y + 0.41, z, 0.27, 0.03, c.woodPale);
    r3.cylinder(x, y + 0.43, z, 0.12, 0.02, c.wood);
  }
}

function drawMeadow(r3: Renderer3D, c: Colors, meadow: Meadow, index: number): void {
  const y = GROUND.meadow;
  const z = -index;
  for (let column = 0; column < COLUMNS; column++) {
    const block = meadow.blocks[column];
    if (block) {
      drawBlock(r3, c, block, column, y, z);
      continue;
    }
    const seed = scatter(index, column);
    const x = column - 0.25 + (seed % 20) / 40;
    if (seed % 3 === 0) {
      for (let blade = -1; blade <= 1; blade++) r3.cone(x + blade * 0.08, y + 0.08, z - 0.25, 0.04, blade === 0 ? 0.2 : 0.14, c.leaf);
    } else if (seed % 7 === 1) {
      r3.box(x, y + 0.07, z - 0.25, 0.03, 0.14, 0.03, c.leaf);
      r3.box(x, y + 0.17, z - 0.25, 0.15, 0.06, 0.15, c.petal, 0.03);
      r3.box(x, y + 0.2, z - 0.25, 0.06, 0.05, 0.06, c.pumpkin);
    }
  }
  // A hedge closes both sides. The sign takes the place of a bush.
  if (!hasSign(index)) r3.box(-1, y + 0.25, z, 0.8, 0.5, 0.86, c.leafDark, 0.2);
  r3.box(COLUMNS, y + 0.25, z, 0.8, 0.5, 0.86, c.leafDark, 0.2);
}

/** Every tenth row, on both kinds of ground. */
const hasSign = (index: number) => index > 0 && index % 10 === 0;

function drawSign(r3: Renderer3D, c: Colors, index: number): void {
  r3.box(SIGN_X, SIGN_Y / 2, -index - SIGN_BACK, 0.09, SIGN_Y, 0.06, c.wood);
  r3.push();
  r3.translate(SIGN_X, SIGN_Y, -index - SIGN_BACK);
  r3.rotateX(-PITCH);
  r3.box(0, 0, 0, 0.94, 0.56, 0.06, c.wood, 0.03);
  r3.box(0, 0, 0.02, 0.84, 0.46, 0.06, r3.theme.raised);
  r3.pop();
}

function drawLane(r3: Renderer3D, c: Colors, lane: Lane, index: number, time: number, sight: number): void {
  const forward = lane.velocity > 0 ? 1 : -1;
  const z = -index;
  const y = GROUND[lane.kind];
  if (lane.kind === 'path') {
    for (let side = -1; side <= 1; side += 2) r3.box(MIDDLE, y, z + side * 0.27, COLUMNS + SIDE * 2, 0.012, 0.07, c.rut);
  } else {
    // Ripples drift with the current.
    const drift = (((lane.velocity * time) % 2) + 2) % 2;
    for (let x = MIDDLE - COLUMNS / 2 - SIDE + drift; x < MIDDLE + COLUMNS / 2 + SIDE; x += 2) {
      r3.box(x, y, z - 0.36, 0.4, 0.02, 0.04, c.foam);
      r3.box(x + 1, y, z + 0.38, 0.32, 0.02, 0.04, c.foam);
    }
  }
  const { items } = lane;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    // The far rows are wider than the course, so an item can show again one loop further.
    for (let turn = -1; turn <= 1; turn++) {
      const x = itemX(lane, item, time) + turn * lane.loop;
      if (Math.abs(x - MIDDLE) > sight + item.size / 2 + 0.35) continue;
      if (lane.kind === 'path') drawCart(r3, c, item, x, y, z, forward);
      else drawLog(r3, c, item, x, z);
    }
  }
}

function drawCart(r3: Renderer3D, c: Colors, item: Item, x: number, y: number, z: number, forward: 1 | -1): void {
  const { size } = item;
  r3.shadow(x, y, z, size + 0.25, 0.95);
  r3.box(x, y + 0.27, z, size, 0.16, 0.6, c.wood, 0.05);
  // The shaft shows which way the cart rolls.
  r3.box(x + forward * (size / 2 + 0.12), y + 0.22, z, 0.3, 0.07, 0.07, c.woodDark);
  r3.sphere(x + forward * (size / 2 + 0.28), y + 0.22, z, 0.07, c.woodDark);
  for (let end = -1; end <= 1; end += 2) {
    for (let side = -1; side <= 1; side += 2) {
      r3.push();
      r3.translate(x + end * (size / 2 - 0.3), y + 0.17, z + side * 0.34);
      r3.rotateX(Math.PI / 2);
      r3.cylinder(0, 0, 0, 0.17, 0.08, c.woodDark);
      r3.cylinder(0, side * 0.03, 0, 0.08, 0.06, c.woodPale);
      r3.pop();
    }
  }
  const top = y + 0.35;
  if (item.cargo === 'hay') {
    r3.box(x, top + 0.2, z, size - 0.16, 0.42, 0.56, c.hay, 0.16);
    r3.box(x - size * 0.22, top + 0.2, z, 0.06, 0.44, 0.58, c.woodLight, 0.02);
    r3.box(x + size * 0.22, top + 0.2, z, 0.06, 0.44, 0.58, c.woodLight, 0.02);
  } else if (item.cargo === 'pumpkins') {
    const count = Math.max(2, Math.floor(size / 0.6));
    for (let i = 0; i < count; i++) {
      const cx = x - size / 2 + 0.36 + (i * (size - 0.72)) / (count - 1);
      r3.push();
      r3.translate(cx, top + 0.18, z);
      r3.scale(1, 0.82, 1);
      r3.sphere(0, 0, 0, 0.26, c.pumpkin);
      r3.pop();
      r3.box(cx, top + 0.42, z, 0.06, 0.12, 0.06, c.leaf);
    }
  } else {
    const side = (size - 0.3) / 2;
    for (let end = -1; end <= 1; end += 2) {
      const cx = x + end * (side / 2 + 0.05);
      r3.box(cx, top + 0.19, z, side, 0.38, 0.5, c.woodLight, 0.03);
      r3.box(cx, top + 0.19, z, side - 0.1, 0.12, 0.53, c.woodPale);
    }
  }
}

function drawLog(r3: Renderer3D, c: Colors, item: Item, x: number, z: number): void {
  const length = item.size;
  r3.push();
  r3.translate(x, LOG_TOP - LOG_RADIUS, z);
  r3.rotateZ(Math.PI / 2);
  r3.cylinder(0, 0, 0, LOG_RADIUS, length, c.wood);
  // Paler wood at both ends, with a ring.
  r3.cylinder(0, 0, 0, LOG_RADIUS * 0.82, length + 0.03, c.woodPale);
  r3.cylinder(0, 0, 0, LOG_RADIUS * 0.4, length + 0.05, c.wood);
  r3.pop();
  r3.box(x - length * 0.12, LOG_TOP - 0.01, z - 0.04, length * 0.5, 0.03, 0.05, c.woodLight);
  r3.box(x + length * 0.2, LOG_TOP - 0.02, z + 0.1, length * 0.3, 0.03, 0.04, c.woodLight);
}

function drawSpine(r3: Renderer3D, c: Colors, tilt: number, turn: number, reach: number, length: number): void {
  r3.push();
  r3.rotateY(turn);
  r3.rotateX(Math.PI / 2 - tilt); // from the vertical down to the back
  r3.cone(0, reach + length / 2, 0, 0.075, length, c.spines);
  r3.pop();
}

/** Stands on the origin of the group and looks along -z. */
function drawHedgehog(r3: Renderer3D, c: Colors): void {
  for (let side = -1; side <= 1; side += 2) {
    r3.box(side * 0.13, 0.04, -0.13, 0.12, 0.08, 0.16, c.face, 0.04);
    r3.box(side * 0.13, 0.04, 0.14, 0.12, 0.08, 0.16, c.face, 0.04);
    r3.sphere(side * 0.16, 0.42, -0.2, 0.07, c.face);
    r3.sphere(side * 0.1, 0.33, -0.39, 0.035, c.ink);
  }
  r3.push();
  r3.translate(0, 0.28, 0.03);
  r3.push();
  r3.scale(1, 0.88, 1.12);
  r3.sphere(0, 0, 0, 0.29, c.spines);
  r3.pop();
  for (let i = 0; i < SPINES.length; i++) drawSpine(r3, c, SPINES[i][0], SPINES[i][1], 0.22, 0.2);
  r3.pop();
  r3.sphere(0, 0.25, -0.24, 0.19, c.face);
  r3.box(0, 0.22, -0.42, 0.12, 0.11, 0.14, c.face, 0.05);
  r3.sphere(0, 0.25, -0.5, 0.05, c.ink);
}

/** Rolled up and safe, centred on the origin of the group, its sleepy face towards +z. */
function drawBall(r3: Renderer3D, c: Colors): void {
  r3.sphere(0, 0, 0, 0.29, c.spines);
  // The spines of the ball point away from the face, which is on the other side of a turn of PI.
  r3.push();
  r3.rotateY(Math.PI);
  for (let i = 0; i < BALL_SPINES.length; i++) drawSpine(r3, c, BALL_SPINES[i][0], BALL_SPINES[i][1], 0.22, BALL_RADIUS - 0.16);
  r3.pop();
  r3.sphere(0, 0.02, 0.16, 0.18, c.face);
  for (let side = -1; side <= 1; side += 2) r3.box(side * 0.07, 0.07, 0.33, 0.07, 0.02, 0.03, c.ink);
  r3.sphere(0, 0, 0.34, 0.04, c.ink);
}

function drawHero(r3: Renderer3D, c: Colors, world: World): void {
  const { hog, end } = world;
  const row = rowAt(world, hog.row);
  if (end) {
    const t = r3.reducedMotion ? 1 : 1 - (1 - end.elapsed / END_TIME) ** 2;
    r3.push();
    if (end.cause === 'water') {
      const size = 0.45 + 0.3 * t;
      r3.cylinder(hog.x, 0.01, -hog.row, size, 0.02, c.ring);
      r3.cylinder(hog.x, 0.02, -hog.row, size * 0.75, 0.02, c.ring);
      r3.translate(hog.x, 0.12 + 0.12 * (1 - t), -hog.row);
    } else {
      // The ball rolls to the near side of the path while the cart waits, and makes one full turn.
      const forward = row.kind !== 'meadow' && row.velocity < 0 ? -1 : 1;
      const x = Math.min(COLUMNS - 1, Math.max(0, hog.x + forward * 0.35 * t));
      const z = -hog.row + 0.72 * t;
      const ground = mixNumber(surface(row), Math.max(surface(row), surface(rowAt(world, hog.row - 1))), t);
      r3.shadow(x, ground, z, 0.8, 0.8);
      r3.translate(x, ground + BALL_RADIUS, z);
      r3.rotateZ(-forward * t * Math.PI * 2);
    }
    // Tilted back a little: the face looks at the camera.
    r3.rotateX(-0.6);
    drawBall(r3, c);
    r3.pop();
    return;
  }
  let { x } = hog;
  let z = -hog.row;
  let ground = surface(row);
  /** Row under the hedgehog, which receives its shadow. */
  let under = row;
  let lift = 0;
  if (hog.hop) {
    const { fromRow, fromX, toRow, toX, elapsed } = hog.hop;
    const t = r3.reducedMotion ? 1 : Math.min(1, elapsed / HOP_TIME);
    x = mixNumber(fromX, toX, t);
    z = -mixNumber(fromRow, toRow, t);
    ground = mixNumber(surface(rowAt(world, fromRow)), surface(rowAt(world, toRow)), t);
    under = rowAt(world, t < 0.5 ? fromRow : toRow);
    lift = Math.sin(Math.PI * t) * 0.4;
  } else if (hog.bump !== null && !r3.reducedMotion) {
    const nudge = Math.sin((Math.PI * hog.bump) / BUMP_TIME) * 0.12;
    x += HEADING[hog.facing][0] * nudge;
    z += HEADING[hog.facing][1] * nudge;
  }
  // Smaller in the air, and on a log, whose top is narrow.
  const spread = (under.kind === 'stream' ? 0.55 : 0.8) - lift * 0.5;
  r3.shadow(x, surface(under) + 0.005, z, spread, spread);
  r3.push();
  r3.translate(x, ground + lift, z);
  r3.rotateY(TURN[hog.facing]);
  drawHedgehog(r3, c);
  r3.pop();
}
