/** The landscape as a small theatre on the table: a painted sky under a red valance, a lawn, wooden toys, and in front of it the pieces of the words. */
import { mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { pickGround } from '../../gl3d/picking';
import { WOODS } from '../../gl3d/places/table';
import { createRoomOf, type Room } from '../../gl3d/toys/paints';
import { createTableCamera, drawTable, drawToyShadow, type Laid, layOn, settingOf } from '../../gl3d/toys/table';
import { drawToy, type Toy } from '../../gl3d/toys/toy';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { DROP } from './art';
import { SHELF_Z } from './garden';
import { boxRects, FRAME, GROUND, METRE, PITCH, RAIL, trayRect, VIEW } from './layout';
import { BOARD, compose, RIVER, ROAD, type Shown, skyFor } from './stage';
import { createSkies, grassOf, litTile, type Skies, skyOf, tilesOf } from './view';

const TABLE = -0.34;
const RAIL_TOP = TABLE + 0.14;
const TILE = 0.2;
const TILE_TOP = RAIL_TOP + TILE;
const NIGHTS = 8;
/** Height of the painted sky, and how much it shines: the light comes from behind it, and it must throw no shadow on the lawn. */
const SKY = 3.62;
const PAINTED = 0.62;
/** Stars of the painted night: x and height. */
const STARS = [[-3.3, 1.5], [-0.5, 2.9], [0.5, 2.2], [1.3, 3.05], [2.1, 2.5], [2.9, 3.1], [3.4, 2.1], [-1.2, 1.7]] as const;
/** Discs of the two clouds: x, height and radius. */
const CLOUDS = [[1.7, 2.62, 0.2], [1.98, 2.7, 0.29], [2.3, 2.62, 0.21], [-0.1, 2.98, 0.15], [0.12, 3.04, 0.2], [0.35, 2.98, 0.14]] as const;

interface Tones { room: Room; skies: Skies; well: Color; lamplight: Color; valance: Color; fold: Color; beam: Color }

const feet = new Map<Toy, number>();
/** Width of a toy near the ground: its shadow. */
function footOf(toy: Toy): number {
  let foot = feet.get(toy);
  if (foot === undefined) {
    foot = Math.max(0.2, ...toy.parts.filter(({ y, height }) => y - height / 2 < 0.3).map(({ x, width }) => 2 * Math.abs(x) + width));
    feet.set(toy, foot);
  }
  return foot;
}

export interface View3D { draw(r3: Renderer3D): void }

export function createView3D(shown: Shown): View3D {
  const camera = createTableCamera(VIEW, { pitch: PITCH, fov: 20, x: VIEW.width / 2, y: GROUND, unit: METRE });
  const setting = settingOf(camera, VIEW.width, TABLE, -BOARD.back + 0.2);
  const roomOf = createRoomOf(setting);
  let theme: Theme | null = null;
  let tones: Tones;
  const rail = layOn(camera, RAIL, RAIL_TOP);
  /** Boxes on the rail, by their number, laid once: each with its hole. */
  const boxes = [0, 1, 2, 3].map((count) => boxRects(count).map(({ x, y, width, height }) =>
    [layOn(camera, { x, y, width, height }, RAIL_TOP), layOn(camera, { x: x + FRAME, y: y + FRAME, width: width - 2 * FRAME, height: height - 2 * FRAME }, RAIL_TOP)] as const));
  /** Nests of the trays of each size, laid once. */
  const nests: Laid[][] = Array.from({ length: 10 }, (_, count) => Array.from({ length: count }, (_, i) => layOn(camera, trayRect(i, count), TABLE)));
  const point: MutableVec3 = [0, 0, 0];
  /** Metres, to the right or towards the player, of what is seen there at this height. */
  const at = (x: number, y: number, height: number, axis: 0 | 2): number => {
    pickGround(camera, x, y, point, height);
    return point[axis];
  };

  const drawTile = (r3: Renderer3D, index: number, lit: boolean) => {
    const { paints } = tones.room;
    const { x, y, width, height, set } = tilesOf(shown, r3.reducedMotion)[index];
    const down = shown.pressed?.kind === 'piece' && shown.pressed.index === index ? 0.08 : 0;
    // Pieces rise from the table to the rail. Their top is what must be under the letters.
    const top = TABLE + TILE + (TILE_TOP - TABLE - TILE) * set - down;
    const left = at(x - width / 2, y, top, 0);
    const right = at(x + width / 2, y, top, 0);
    const back = at(x, y - height / 2, top, 2);
    const front = at(x, y + height / 2, top, 2);
    const cx = (left + right) / 2;
    const cz = (back + front) / 2;
    if (set < 0.5) drawToyShadow(r3, cx, TABLE, cz, right - left, front - back);
    r3.material('enamel');
    r3.box(cx, top - TILE / 2, cz, right - left - 0.02, TILE, front - back, (lit ? paints.yellow : paints.cream).face, 0.06);
    r3.box(cx, top - TILE - 0.02, cz, right - left - 0.04, 0.06, front - back - 0.04, paints.red.face, 0.02);
  };

  const drawLand = (r3: Renderer3D, glow: number, glowAt: number, still: boolean) => {
    const { room: { paints }, skies, lamplight, valance, fold, beam } = tones;
    const { obstacle } = shown;
    const depth = BOARD.front - BOARD.back;
    const z = (BOARD.front + BOARD.back) / 2;
    r3.shadow(0, TABLE + 0.004, BOARD.front + 0.25, 13, 0.9);
    r3.push();
    r3.material('varnish');
    r3.box(0, -0.18, z, 12, 0.32, depth, paints.wood.face, 0.05);
    r3.material('brass');
    r3.box(0, -0.06, BOARD.front + 0.015, 12, 0.08, 0.05, paints.brass.face);
    r3.material('grass');
    r3.box(0, -0.02, z, 11.9, 0.05, depth - 0.1, grassOf(skies, shown, glow), 0.02);
    // The painted sky, and the valance that hangs over it.
    r3.material('matte');
    r3.glow(PAINTED);
    r3.box(0, SKY / 2, BOARD.back - 0.06, 12, SKY, 0.08, skyOf(skies, shown, glow), 0);
    r3.pop();
    // What hangs up there shines enough to throw no shadow on the sky either. Seen from above, the beam covers the valance: one straight
    // edge dims the top of the sky, and not the outline of each ball.
    r3.push();
    r3.glow(0.52);
    r3.material('varnish');
    r3.box(0, SKY + 0.06, BOARD.back + 0.12, 12.2, 0.16, 0.56, beam, 0.05);
    r3.material('cloth');
    r3.box(0, SKY - 0.06, BOARD.back + 0.06, 12, 0.2, 0.08, valance, 0.03);
    for (let i = 0; i < 24; i++) r3.sphere(-5.75 + i * 0.5, SKY - 0.17, BOARD.back + 0.05, 0.25, i % 2 ? valance : fold);
    r3.pop();
    r3.push();
    r3.material('matte');
    r3.glow(PAINTED);
    const sky = skyFor(obstacle);
    if (sky === 'ink') {
      for (let i = 0; i < STARS.length; i++) r3.sphere(STARS[i][0], STARS[i][1], BOARD.back, 0.035 + 0.02 * (i % 2), paints.yellow.face);
    } else if (sky !== 'grey') {
      r3.translate(0, 0, BOARD.back - 0.03);
      r3.rotateX(Math.PI / 2);
      // Here y goes towards the player, and z down.
      for (let i = 0; i < CLOUDS.length; i++) r3.cylinder(CLOUDS[i][0], 0.01 + (i % 3) * 0.004, -CLOUDS[i][1], CLOUDS[i][2], 0.04, paints.white.face);
    }
    r3.pop();
    if (sky !== 'ink') {
      // Painted hills, cut in thin wood.
      for (let i = 0; i < 3; i++) {
        r3.push();
        r3.material('matte');
        r3.glow(0.45);
        r3.translate(-3.6 + i * 3.5, -0.4 - (i % 2) * 0.3, BOARD.back + 0.03);
        r3.scale(1, 0.62, 1);
        r3.rotateX(Math.PI / 2);
        r3.cylinder(0, 0, 0, 2.1, 0.06, skies.hill);
        r3.pop();
      }
    }
    if (obstacle === 'riviere') {
      const wide = (RIVER.right - RIVER.left) * (still ? 1 : shown.entering);
      const x = (RIVER.left + RIVER.right) / 2;
      if (wide > 0.05) {
        r3.box(x, 0, z, wide + 0.2, 0.05, depth, paints.pine.face, 0.02);
        r3.push();
        r3.material('water');
        r3.box(x, 0.012, z, wide, 0.04, depth + 0.06, paints.water.face);
        r3.pop();
        for (let i = 0; i < 7; i++) {
          const way = ((i * 0.61 + (still ? 0 : shown.time * 0.28)) % 3.7) + 0.1;
          r3.box(x + (((i * 0.53) % 1) - 0.5) * wide * 0.66, 0.036, BOARD.back + way, wide * 0.26, 0.012, 0.05, paints.white.face, 0.005);
        }
      }
    } else if (obstacle === 'route') {
      const wide = 12 * (still ? 1 : shown.entering);
      r3.box(0, 0.005, (ROAD.back + ROAD.front) / 2, wide, 0.04, ROAD.front - ROAD.back, skies.road, 0.01);
      for (let i = 0; i < 8; i++) if (Math.abs(-4.2 + i * 1.2) < wide / 2) r3.box(-4.2 + i * 1.2, 0.027, 0.06, 0.6, 0.008, 0.07, paints.white.face);
    }
    if (glow > 0) r3.cylinder(glowAt, 0.012, -0.6, 1.62 * glow, 0.012, lamplight);
  };

  return {
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        const room = roomOf(theme);
        const skies = createSkies(room);
        tones = {
          room, skies, well: mix(WOODS.table, room.ink, 0.5), lamplight: mix(skies.nightGrass[NIGHTS], room.paints.yellow.face, 0.5),
          valance: mix(room.paints.red.face, room.ink, 0.4), fold: mix(room.paints.red.face, room.ink, 0.22), beam: mix(room.paints.wood.face, room.ink, 0.35),
        };
      }
      const { room, well } = tones;
      const { paints } = room;
      const still = r3.reducedMotion;
      const { actors, count, glow, glowAt } = compose(shown, still);
      r3.begin(camera, room.look);
      drawTable(r3, camera, setting);
      drawLand(r3, glow, glowAt, still);
      for (let i = 0; i < count; i++) {
        const { toy, x, z, lift, scale, turn, wide, tall } = actors[i];
        if (scale <= 0.01) continue;
        const shelved = shown.obstacle === null && z === SHELF_Z && lift > 0;
        if (lift < 1.5 && toy !== DROP && !shelved) drawToyShadow(r3, x, 0.03, z, footOf(toy) * scale, Math.min(0.9, footOf(toy)) * scale, lift);
        r3.push();
        r3.translate(x, lift, z);
        if (turn !== 0) r3.rotateZ(turn);
        r3.scale(scale * wide, scale * tall, scale * wide);
        drawToy(r3, toy, paints);
        r3.pop();
      }
      drawToyShadow(r3, rail.x, TABLE, rail.z, rail.width, rail.depth);
      r3.material('varnish');
      r3.box(rail.x, (TABLE + RAIL_TOP) / 2, rail.z, rail.width, RAIL_TOP - TABLE, rail.depth, paints.walnut.face, 0.06);
      r3.material('brass');
      r3.box(rail.x, RAIL_TOP - 0.02, rail.z + rail.depth / 2, rail.width - 0.1, 0.05, 0.03, paints.brass.face);
      r3.material('satin');
      for (let i = 0; i < shown.boxes; i++) {
        const [edge, hole] = boxes[shown.boxes][i];
        r3.box(edge.x, RAIL_TOP, edge.z, edge.width, 0.03, edge.depth, paints.pine.face, 0.01);
        r3.box(hole.x, RAIL_TOP + 0.004, hole.z, hole.width, 0.03, hole.depth, well, 0.01);
      }
      const { pieces } = shown;
      const lit = litTile(shown);
      for (let i = 0; i < pieces.length; i++) {
        const nest = nests[pieces.length][i];
        r3.material('satin');
        r3.box(nest.x, TABLE + 0.004, nest.z, nest.width - 0.06, 0.012, nest.depth - 0.06, well, 0.005);
        drawTile(r3, i, i === lit);
      }
    },
  };
}
