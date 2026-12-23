/** The landscape as a small theatre on the table: a painted sky, a lawn of lacquer, wooden toys, and in front of it the pieces of the words. */
import { mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { pickGround } from '../../gl3d/picking';
import { createRoomOf, type Room } from '../../gl3d/toys/paints';
import { createTableCamera, drawPlanks, drawToyShadow, type Laid, layOn } from '../../gl3d/toys/table';
import { drawToy, type Toy } from '../../gl3d/toys/toy';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { DROP } from './art';
import { SHELF_Z } from './garden';
import { GROUND, METRE, PITCH, RAIL, trayRect, VIEW } from './layout';
import { BOARD, compose, RIVER, ROAD, type Shown } from './stage';
import { createSkies, grassOf, litTile, onRail, type Skies, tilesOf } from './view';

const TABLE = -0.34;
const RAIL_TOP = TABLE + 0.14;
const TILE = 0.2;
const TILE_TOP = RAIL_TOP + TILE;
const NIGHTS = 8;

interface Tones { room: Room; skies: Skies; day: SceneLook; rain: SceneLook; nights: readonly SceneLook[]; well: Color; lamplight: Color }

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
  const roomOf = createRoomOf(camera.distance);
  let theme: Theme | null = null;
  let tones: Tones;
  const rail = layOn(camera, RAIL, RAIL_TOP);
  const slots = [0, 1, 2].map((i) => layOn(camera, { x: RAIL.x + 8 + i * 100, y: RAIL.y + 7, width: 96, height: RAIL.height - 14 }, RAIL_TOP));
  /** Nests of the trays of each size, laid once. */
  const nests: Laid[][] = Array.from({ length: 10 }, (_, count) => Array.from({ length: count }, (_, i) => layOn(camera, trayRect(i, count), TABLE)));
  const point: MutableVec3 = [0, 0, 0];

  const drawTile = (r3: Renderer3D, index: number, lit: boolean) => {
    const { paints } = tones.room;
    const { x, y, width, height, set } = tilesOf(shown, r3.reducedMotion)[index];
    const down = shown.pressed?.kind === 'piece' && shown.pressed.index === index ? 0.08 : 0;
    // Pieces rise from the table to the rail. Their top is what must be under the letters.
    const top = TABLE + TILE + (TILE_TOP - TABLE - TILE) * set - down;
    pickGround(camera, x - width / 2, y, point, top);
    const left = point[0];
    pickGround(camera, x + width / 2, y, point, top);
    const right = point[0];
    pickGround(camera, x, y - height / 2, point, top);
    const back = point[2];
    pickGround(camera, x, y + height / 2, point, top);
    const front = point[2];
    const cx = (left + right) / 2;
    const cz = (back + front) / 2;
    if (set < 0.5) drawToyShadow(r3, cx, TABLE, cz, right - left, front - back);
    r3.box(cx, top - TILE / 2, cz, right - left - 0.02, TILE, front - back, (lit ? paints.yellow : paints.cream).face, 0.06);
    r3.box(cx, top - TILE - 0.02, cz, right - left - 0.04, 0.06, front - back - 0.04, paints.red.face, 0.02);
  };

  const drawLand = (r3: Renderer3D, glow: number, still: boolean) => {
    const { room: { paints }, skies, lamplight } = tones;
    const { obstacle } = shown;
    const depth = BOARD.front - BOARD.back;
    const z = (BOARD.front + BOARD.back) / 2;
    r3.shadow(0, TABLE + 0.004, BOARD.front + 0.25, 13, 0.9);
    r3.box(0, -0.18, z, 12, 0.32, depth, paints.wood.face, 0.05);
    r3.box(0, -0.06, BOARD.front + 0.015, 12, 0.08, 0.05, paints.brass.face);
    r3.box(0, -0.02, z, 11.9, 0.05, depth - 0.1, grassOf(skies, shown, glow), 0.02);
    if (obstacle !== 'nuit') {
      // Painted hills, cut in thin wood.
      for (let i = 0; i < 3; i++) {
        r3.push();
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
        r3.box(x, 0.012, z, wide, 0.04, depth + 0.06, paints.water.face);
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
    if (glow > 0) r3.cylinder(-0.4, 0.012, -0.6, 1.62 * glow, 0.012, lamplight);
  };

  return {
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        const room = roomOf(theme);
        const { paints } = room;
        const ambient = room.look.ambient ?? 0.5;
        const skies = createSkies(room, theme);
        // The sky is what is behind the scene: no light changes its colour.
        const under = (background: Color, light = 1): SceneLook => ({ ...room.look, background, ambient: ambient * light });
        tones = {
          room, skies, well: mix(room.planks[0], room.ink, 0.3), lamplight: mix(skies.nightGrass[NIGHTS], paints.yellow.face, 0.5),
          day: under(skies.day), rain: under(skies.rain, 0.86), nights: skies.night.map((sky, i) => under(sky, 0.62 + (0.3 * i) / NIGHTS)),
        };
      }
      const { room, day, rain, nights, well } = tones;
      const { paints } = room;
      const still = r3.reducedMotion;
      const { actors, count, glow } = compose(shown, still);
      r3.begin(camera, shown.obstacle === 'nuit' ? nights[Math.round(glow * NIGHTS)] : shown.obstacle === 'pluie' ? rain : day);
      drawPlanks(r3, room, -3, 9, TABLE);
      drawLand(r3, glow, still);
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
      r3.box(rail.x, (TABLE + RAIL_TOP) / 2, rail.z, rail.width, RAIL_TOP - TABLE, rail.depth, paints.walnut.face, 0.06);
      r3.box(rail.x, RAIL_TOP - 0.02, rail.z + rail.depth / 2, rail.width - 0.1, 0.05, 0.03, paints.brass.face);
      if (onRail(shown).length === 0) for (let i = 0; i < 3; i++) r3.box(slots[i].x, RAIL_TOP, slots[i].z, slots[i].width, 0.02, slots[i].depth, paints.wood.face, 0.008);
      const { pieces } = shown;
      const lit = litTile(shown);
      for (let i = 0; i < pieces.length; i++) {
        const nest = nests[pieces.length][i];
        r3.box(nest.x, TABLE + 0.004, nest.z, nest.width - 0.06, 0.012, nest.depth - 0.06, well, 0.005);
        drawTile(r3, i, i === lit);
      }
    },
  };
}
