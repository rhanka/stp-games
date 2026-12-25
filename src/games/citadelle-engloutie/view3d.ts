/** A room in volumes: what stands still is in ruin3d.ts, what moves is here; the water and all that goes with it is in waterworks3d.ts, which comes later. */
import { bake } from '../../gl3d/bake';
import { type CameraRig, createPerspectiveCamera } from '../../gl3d/camera';
import type { Mesh } from '../../gl3d/shapes';
import { tube } from '../../gl3d/surfaces';
import type { Area, MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Level, type State, TILE, tileAt } from '../../platform';
import { type Dive, diverOf, type Landing, surfaceOf } from './dive';
import { drawDiver, drawEdge } from './diver3d';
import { CORD, type Cues } from './cues';
import type { Framing } from './framing';
import { poseOf } from './pose';
import { LATER } from './part';
import { BACK, ball, drawRuin, FRONT, windowX, windowAt } from './ruin3d';
import { faint, INK, tone, VAULT } from './theme';

const [FOV, PITCH] = [0.5, 0.06];
/** Metres between her and the dark shape behind her. */
const EDGE = 0.42;
const circle = (part: number, radius: number, count: number) => Array.from({ length: count }, (_, i) => { const angle = (i / (part === 1 ? count : count - 1)) * Math.PI * 2 * part; return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0] as const; });
let rings: { full: Mesh; half: Mesh } | undefined;
const made = () => (rings ??= { full: tube(circle(1, 0.44, 24), 0.03, 5, true), half: tube(circle(0.5, 0.44, 14), 0.03, 5) });

/** The rooms over and under this one: on an upright screen the citadel goes on, put out. */
export interface Neighbours { readonly above?: Level; readonly below?: Level }
export interface Scene3D { draw(r: Renderer3D, state: State, framing: Framing, landing: Landing | null, area: Area, size: { readonly width: number; readonly height: number }, cues?: Cues): void }

export function createScene3D(dive: Dive, { above, below }: Neighbours = {}): Scene3D {
  const { room, level } = dive;
  let rig: CameraRig | null = null;
  let made3d = '';
  // Its light starts between her and the wall: it is the wall that it shows, and it draws her edge.
  const lantern: MutableVec3 = [0, 0, -0.75];
  const mid = level.width / 2;
  const look: SceneLook = {
    mood: VAULT, background: INK.deep, shadow: faint(INK.outline, 0.75), set: room.id, whole: true, stage: { min: [-1, -1, -3], max: [level.width + 1, level.height + 1, 2] },
    lamps: [{ at: lantern, color: [5.4, 3.1, 1.25], reach: 3 }, { at: [windowX(level), windowAt(level), BACK + 1.1], color: [0.5, 0.92, 1], reach: 2.6 }],
  };

  return {
    draw(r, state, framing, landing, area, { width, height }, cues) {
      const { hero, steps } = state;
      const diver = diverOf(state);
      const still = r.reducedMotion;
      const time = still ? 0 : steps / 60;
      const detail = r.level !== 'low' && r.level !== 'plain';
      const { full, half } = made();
      const { tile } = framing;
      const distance = area.height / tile / 2 / Math.tan(FOV / 2);
      const shape = [area.x, area.y, area.width, area.height, tile].join();
      if (shape !== made3d) {
        made3d = shape;
        rig = createPerspectiveCamera(r, { area, distance, fov: FOV, pitch: PITCH, near: 5, far: 120 });
      }
      const yaw = still ? 0 : (framing.x - mid) * 0.006;
      rig!.turnTo(yaw, PITCH);
      // The canvas can be larger than the box: its middle is not that of what is framed.
      rig!.moveTo(framing.x + (area.x + area.width / 2 - width / 2) / tile, framing.y - (area.y + area.height / 2 - height / 2) / tile, 0);
      lantern[0] = hero.x + hero.face * 0.3;
      lantern[1] = hero.y + 0.82 + (still ? 0 : 0.03 * Math.sin(time * 9));
      r.begin(rig!, look);
      const upright = area.height / tile > level.height + 1;
      r.still('ruin', bake, (r3) => {
        drawRuin(r3, level, detail, upright ? { sides: false, above: !above, below: !below } : undefined);
        if (room.jets) LATER.file?.vents(r3, room.jets);
      }, `${detail} ${upright}`);
      if (upright) for (const [name, other, from] of [['above', above, level.height], ['below', below, -(below?.height ?? 0)]] as const) if (other) { r.push(); r.translate(0, from, 0); r.still(name, bake, (r3) => LATER.file?.asleep(r3, other)); r.pop(); }

      LATER.file?.waterworks(r, { dive, state, time, still, detail, cues });

      // A slab: thin, pale, cut through; it shakes and drops dust while it bears a blow.
      level.movers!.forEach(({ x, y, solid }, i) => {
        if (solid || (diver.broken >> i) & 1) return;
        const struck = diver.slab === i;
        r.push(); r.translate(struck && !still ? 0.025 * Math.sin(steps * 1.7) : 0, 0, 0); r.material('stone', i * 5);
        r.glow(0.14);
        for (const side of [-1, 1]) { r.push(); r.translate(x + 0.5 + side * 0.24, y + 0.82, (FRONT + BACK) / 2); r.rotateZ(side * (struck ? 0.07 : 0.02)); r.box(0, 0, 0, 0.45, 0.32, FRONT - BACK + 0.06, INK.crack, 0.02); r.pop(); }
        r.pop();
        if (struck && !still) for (let k = 0; k < 4; k++) ball(r, x + 0.2 + 0.2 * k, y + 0.6 - ((steps * 0.03 + k * 0.23) % 0.9), 0.6, 0.025, INK.crack);
      });

      level.marks.forEach(({ name, x, y }, i) => {
        const taken = state.taken[i];
        if (name === 'lamp') {
          const swing = taken && !still ? 0.14 * Math.sin(time * 5) : 0;
          r.push(); r.translate(x, y + 2.3, -0.4); r.rotateZ(swing); r.material('brass');
          r.cylinder(0, -0.3, 0, 0.025, 0.6, INK.bronze); r.cone(0, -0.78, 0, 0.32, 0.56, INK.bronze); r.cylinder(0, -1.07, 0, 0.34, 0.07, INK.bronze); ball(r, 0, -1.14, 0, 0.09, tone(INK.bronze, 0.6)); r.pop();
          if (taken) r.halo(x, y + 1.3, 0, 2.6, faint(INK.lantern, 0.3));
        } else if (name === 'exit') {
          // Steps that go down, with a light at their end.
          r.push(); r.material('stone', 8); for (let k = 0; k < 3; k++) r.box(x - 0.3 + k * 0.32, y - 0.1, -1.4, 0.3, 0.3 - k * 0.08, 1, tone(INK.stone, 0.4), 0.02); r.pop();
          r.push(); r.glow(0.9); for (let k = 0; k < 2; k++) for (const up of [-1, 1]) { r.push(); r.translate(x - 0.12 + k * 0.26, y + 1 + up * 0.1, 0.5); r.rotateZ(-up * 0.75); r.box(0, 0, 0, 0.3, 0.07, 0.04, INK.lantern, 0.02); r.pop(); } r.pop();
          r.halo(x + 0.2, y + 1, 0, 3, faint(INK.lantern, 0.26));
          // Under the water its light comes through.
          if (surfaceOf(dive, state, x, y) > y + 1) r.halo(x + 0.2, y + 1, FRONT + 0.1, 2.4, faint(INK.lantern, 0.42));
        }
      });

      if (landing) {
        // A full ring: on her feet. Half a ring, open at the bottom: by the hands; open at the top: on bent legs. A cross: it is too high. Three drops: into the water.
        const { x, y, end } = landing;
        r.push(); r.glow(1); r.translate(x, y + 0.05, 0.3);
        if (end === 'lands') { r.rotateX(-1.25); r.mesh(full, 0, 0, 0, INK.lantern); } else if (end === 'hands') r.mesh(half, 0, 0, 0, INK.lantern); else if (end === 'bends') { r.translate(0, 0.44, 0); r.rotateZ(Math.PI); r.mesh(half, 0, 0, 0, INK.lantern); }
        else if (end === 'water') for (const side of [-1, 0, 1]) ball(r, side * 0.3, side ? 0 : 0.22, 0, 0.06, INK.lantern);
        else for (const side of [-1, 1]) { r.push(); r.rotateZ((side * Math.PI) / 4); r.box(0, 0.1, 0, 0.62, 0.07, 0.07, INK.lantern, 0.02); r.pop(); }
        r.pop();
      }

      if (cues) {
        const { drop, stung } = cues;
        const cross = (x: number, y: number) => { r.push(); r.translate(x, y, 0.5); for (const side of [-1, 1]) { r.push(); r.rotateZ((side * Math.PI) / 4); r.box(0, 0, 0, 0.56, 0.07, 0.07, INK.lantern, 0); r.pop(); } r.pop(); };
        r.push(); r.glow(0.8);
        if (drop) {
          const { x, top, floor, hard } = drop;
          const long = Math.min(CORD, top - floor);
          r.box(x, top - long / 2, 0.5, 0.035, long, 0.035, INK.scarf, 0);
          for (let k = 1; k <= long; k++) r.box(x, top - k, 0.5, 0.15, 0.09, 0.11, INK.scarf, 0);
          if (hard) cross(x, Math.max(floor + 0.35, top - long - 0.35));
        }
        if (stung) cross(stung.x, stung.y + 1.25);
        r.pop();
      }

      if (diver.act !== 'hurt' || still || diver.since % 10 >= 4) {
        let ground = Math.floor(hero.y + 0.05);
        while (ground > 0 && !(tileAt(level, Math.floor(hero.x), ground - 1) & TILE.solid)) ground--;
        if (hero.y - ground < 6) r.shadow(hero.x, hero.ground ? hero.y + 0.012 : ground + 0.012, 0, 0.9, 0.66);
        const turn = diver.act === 'stand' && Math.abs(hero.vx) <= 0.15 ? 0.52 : 0.3;
        const [facing, pose] = [hero.face < 0 ? Math.PI + turn : -turn, poseOf(diver, still)];
        // The dark line is further along the look of the eye, so that it stays around her at both ends of the room.
        const [toX, toY, toZ] = [rig!.target[0] + Math.sin(yaw) * Math.cos(PITCH) * distance - hero.x, rig!.target[1] + Math.sin(PITCH) * distance - hero.y - 0.9, Math.cos(yaw) * Math.cos(PITCH) * distance];
        const part = EDGE / Math.hypot(toX, toY, toZ);
        r.push(); r.translate(hero.x - toX * part, hero.y - toY * part, 0.05 - toZ * part); r.rotateY(facing); r.scale(1 + part); drawEdge(r, pose); r.pop();
        r.push(); r.translate(hero.x, hero.y, 0.05); r.rotateY(facing);
        drawDiver(r, pose, still ? 0 : 0.3 + Math.min(1, Math.abs(hero.vx) / 5) * (0.6 + 0.4 * Math.sin(time * 7)));
        r.pop();
        // Around the flame alone: a larger one would wash her out.
        r.halo(hero.x - hero.face * 0.1, hero.y + 0.82, 0.4, 0.42, faint(INK.lantern, 0.4));
        r.halo(hero.x, hero.y + 1, BACK + 0.3, 5.5, faint(INK.lantern, 0.16));
      }
    },
  };
}
