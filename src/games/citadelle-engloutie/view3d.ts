/** A room in volumes: what stands still is in ruin3d.ts, what moves is here. */
import { bake } from '../../gl3d/bake';
import { type CameraRig, createPerspectiveCamera } from '../../gl3d/camera';
import type { Mesh } from '../../gl3d/shapes';
import { tube } from '../../gl3d/surfaces';
import type { Area, MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Level, type State, TILE, tileAt } from '../../platform';
import { type Dive, diverOf, type Landing, seaOf, surfaceOf } from './dive';
import { drawDiver, drawEdge } from './diver3d';
import { CORD, type Cues } from './cues';
import type { Framing } from './framing';
import { poseOf } from './pose';
import { BACK, ball, chance, drawAsleep, drawRuin, FRONT, WINDOW } from './ruin3d';
import { faint, INK, tone, VAULT } from './theme';

const [FOV, PITCH] = [0.5, 0.06];
/** Metres between her and the dark shape behind her. */
const EDGE = 0.42;
const circle = (part: number, radius: number, count: number) => Array.from({ length: count }, (_, i) => { const angle = (i / (part === 1 ? count : count - 1)) * Math.PI * 2 * part; return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0] as const; });
let rings: { wheel: Mesh; full: Mesh; half: Mesh } | undefined;
const made = () => (rings ??= { wheel: tube(circle(1, 0.46, 22), 0.055, 7, true), full: tube(circle(1, 0.44, 24), 0.03, 5, true), half: tube(circle(0.5, 0.44, 14), 0.03, 5) });

/** The rooms over and under this one: on an upright screen the citadel goes on, put out. */
export interface Neighbours { readonly above?: Level; readonly below?: Level }
export interface Scene3D { draw(r: Renderer3D, state: State, framing: Framing, landing: Landing | null, area: Area, size: { readonly width: number; readonly height: number }, cues?: Cues): void }

export function createScene3D(dive: Dive, { above, below }: Neighbours = {}): Scene3D {
  const { room, level } = dive;
  let rig: CameraRig | null = null;
  let made3d = '';
  const lantern: MutableVec3 = [0, 0, 0.45];
  const mid = level.width / 2;
  const look: SceneLook = {
    mood: VAULT, background: INK.deep, shadow: faint(INK.outline, 0.75), set: room.id, whole: true, stage: { min: [-1, -1, -3], max: [level.width + 1, level.height + 1, 2] },
    lamps: [{ at: lantern, color: [6.4, 3.7, 1.5], reach: 3 }, { at: [WINDOW.x, WINDOW.y, BACK + 1.1], color: [0.5, 0.92, 1], reach: 2.6 }],
  };

  /** Water with light through it: a body that one sees into, a skin that shines, and a line at the front that tells its height. */
  const water = (r: Renderer3D, x: number, w: number, low: number, top: number, time: number, detail: boolean) => {
    const deep = FRONT - BACK - 0.06;
    r.push(); r.material('water', 3);
    r.box(x + w / 2, (low + top) / 2, (FRONT + BACK) / 2, w - 0.01, top - low, deep, faint(tone(INK.waterDeep, 1.5), 0.5), 0);
    r.translate(0, 0.012 * Math.sin(time * 1.7), 0);
    r.box(x + w / 2, top - 0.02, (FRONT + BACK) / 2, w - 0.01, 0.05, deep, faint(INK.waterLine, 0.5), 0);
    r.pop();
    r.push(); r.glow(0.75); r.box(x + w / 2, top - 0.02, FRONT + 0.01, w - 0.01, 0.055, 0.03, INK.waterLine, 0.01); r.pop();
    if (!detail) return;
    // Light that the skin throws on the wall behind, and what floats in it.
    for (let i = 0; i < w * 1.4; i++) {
      const at = x + ((i + 0.5) / (w * 1.4)) * w + 0.25 * Math.sin(time * 0.7 + i * 2.1);
      const down = top - 0.3 - chance(i, 8) * Math.max(0.1, top - low - 0.6);
      r.halo(at, down, BACK + 0.25, 0.5 + 0.7 * chance(i, 9) + 0.12 * Math.sin(time * 1.9 + i), faint(INK.waterLine, 0.17 + 0.09 * Math.sin(time * 1.3 + i * 1.7)));
    }
    // Shafts of light that lean, from the skin down, and fade before the floor.
    for (let i = 0; i < w / 1.6; i++) {
      const [at, long] = [x + 0.7 + i * 1.6 + 0.12 * Math.sin(time * 0.5 + i), (top - low) * (0.55 + 0.4 * chance(i, 21))];
      for (const [part, light, wide] of [[0.5, 0.02, 0.4], [0.62, 0.02, 0.7], [0.75, 0.018, 1], [0.87, 0.016, 1.35], [1, 0.014, 1.7]] as const) { r.push(); r.glow(1); r.translate(at - 0.16 * long * part, top - (long * part) / 2 - 0.05, -0.9 + chance(i, 4)); r.rotateZ(-0.31); r.box(0, 0, 0, (0.24 + 0.3 * chance(i, 6)) * wide, long * part, 0.02, faint(INK.foam, light + 0.006 * Math.sin(time * 0.9 + i * 2)), 0); r.pop(); }
    }
  };

  return {
    draw(r, state, framing, landing, area, { width, height }, cues) {
      const { hero, steps } = state;
      const diver = diverOf(state);
      const still = r.reducedMotion;
      const time = still ? 0 : steps / 60;
      const detail = r.level !== 'low' && r.level !== 'plain';
      const { wheel, full, half } = made();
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
      lantern[0] = hero.x - hero.face * 0.08;
      lantern[1] = hero.y + 0.82 + (still ? 0 : 0.03 * Math.sin(time * 9));
      r.begin(rig!, look);
      const upright = area.height / tile > level.height + 1;
      r.still('ruin', bake, (r3) => drawRuin(r3, level, detail, upright ? { sides: false, above: !above, below: !below } : undefined), `${detail} ${upright}`);
      if (upright) for (const [name, other, from] of [['above', above, level.height], ['below', below, -(below?.height ?? 0)]] as const) if (other) { r.push(); r.translate(0, from, 0); r.still(name, bake, (r3) => drawAsleep(r3, other)); r.pop(); }

      const { pools } = room.waters;
      const sea = seaOf(dive, steps);
      pools.forEach((pool, i) => {
        const top = pool.y + state.own[i] / pool.w;
        if (top - pool.y > 0.03 && top > sea) water(r, pool.x, pool.w, pool.y, top, time, detail);
      });
      if (sea > 0) {
        water(r, 0.98, level.width - 1.96, 1, sea, time, detail);
        // Its line in the stone of the two walls.
        r.push(); r.glow(0.6); for (const x of [0.5, level.width - 0.5]) r.box(x, sea - 0.02, FRONT + 0.05, 0.98, 0.07, 0.03, INK.waterLine, 0.01); r.pop();
      }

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

      const { door } = room;
      if (door) {
        const pool = pools[door.pool];
        const deep = state.own[door.pool] / pool.w;
        const { x, y } = level.movers![door.mover];
        const lift = Math.min(1, deep / door.deep) * 0.12 + ((diver.broken >> door.mover) & 1 ? 1.72 : 0);
        const shake = still || !cues ? 0 : cues.knock * Math.sin(steps * 1.3);
        r.push(); r.translate(x + 0.5 + 0.03 * shake, y + 1 + lift + 0.02 * Math.abs(shake), 0);
        r.push(); r.material('stone', 21); r.box(0, 0, -0.5, 0.36, 1.98, 2.5, tone(INK.patina, 0.42), 0.05); r.pop();
        // Bronze goes green where the water runs.
        r.push(); r.material('stone', 9); for (let i = 0; i < 5; i++) r.box(-0.02, 0.5 - i * 0.29 - 0.2 * chance(i, 2), 0.76, 0.3, 0.1 + 0.1 * chance(i, 5), 0.02, tone(INK.patina, 0.75), 0.01); r.pop();
        r.push(); r.material('brass'); for (const at of [-0.7, 0, 0.7]) { r.box(0, at, 0.78, 0.44, 0.13, 0.06, INK.bronze, 0.03); ball(r, 0, at, 0.84, 0.06, INK.bronze); } r.pop();
        r.pop();
        // The float, its chain over two pulleys, and the mark that it has to reach.
        const at = pool.x + pool.w - 0.5;
        const floats = pool.y + Math.max(0.22, deep) + 0.02 * Math.sin(time * 1.7);
        r.push(); r.material('brass');
        // Pushed, the door pulls on its chain, and the chain on the float.
        r.push(); r.translate(at, y + 2.55, 0.1); r.rotateZ(0.09 * shake); r.cylinder(0, (floats - y - 2.55) / 2, 0, 0.022, y + 2.55 - floats, INK.bronze); r.pop();
        r.box((at + x + 0.5) / 2, y + 2.6 + 0.05 * shake, 0.1, x + 0.5 - at, 0.035, 0.035, INK.bronze, 0.01);
        r.push(); r.rotateX(Math.PI / 2); r.cylinder(at, 0.1, -(y + 2.52), 0.12, 0.1, tone(INK.bronze, 0.8)); r.pop();
        r.material('stone', 4); ball(r, at, floats, 0.1, 0.27, INK.patina); r.material('brass'); r.push(); r.translate(at, floats, 0.1); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, 0.285, 0.05, INK.bronze); r.pop();
        r.pop();
        // A light runs along the chain, from the door to the float.
        if (cues && cues.knock > 0) { const far = still ? 1 : 1 - cues.knock; r.halo(x + 0.5 + (at - x - 0.5) * Math.min(1, far * 1.6), far < 0.62 ? y + 2.6 : y + 2.6 + ((floats - y - 2.6) * (far - 0.62)) / 0.38, FRONT, 1.4, faint(INK.lantern, 0.5)); }
        r.push(); r.glow(0.3); for (const side of [pool.x + 0.22, pool.x + pool.w - 0.22]) r.box(side, pool.y + door.deep, FRONT + 0.04, 0.44, 0.07, 0.05, INK.patina, 0.02); r.pop();
      }

      let wheels = 0;
      level.marks.forEach(({ name, x, y }, i) => {
        const taken = state.taken[i];
        if (name === 'wheel') {
          const { from, speed } = room.waters.wheels[wheels++];
          r.push(); r.translate(x, y, -0.75);
          r.push(); r.material('stone', 6); r.cylinder(0, 0.08, 0, 0.3, 0.16, tone(INK.patina, 0.6)); r.pop();
          r.push(); r.material('brass'); r.cylinder(0, 0.5, 0, 0.09, 1, tone(INK.patina, 0.7)); r.pop();
          if (cues && cues.knock > 0) r.halo(0, 1.12, 0.4, 2.2, faint(INK.lantern, 0.55 * Math.min(1, cues.knock * 3)));
          // It turns as long as the water flows.
          r.translate(0, 1.12, 0.22); r.rotateZ((state.own[from] / speed) * 1.6);
          r.push(); r.material('brass'); r.mesh(wheel, 0, 0, 0, INK.bronze); for (let k = 0; k < 3; k++) { r.push(); r.rotateZ((k * Math.PI) / 3); r.box(0, 0, 0, 0.9, 0.06, 0.05, INK.bronze, 0.02); r.pop(); } ball(r, 0, 0, 0.02, 0.1, INK.bronze); r.pop();
          r.pop();
        } else if (name === 'piece' && !taken) {
          r.push(); r.translate(x, y + 0.42, -0.1); r.rotateY(still ? 0.2 : 0.35 * Math.sin(time)); r.material('stone', 11);
          r.box(0, 0, 0, 0.5, 0.74, 0.12, INK.ledgeWet, 0.05);
          r.glow(0.8); for (const [dy, w] of [[0.18, 0.28], [0.04, 0.2], [-0.1, 0.28]] as const) r.box(0, dy, 0.065, w, 0.035, 0.02, INK.waterLine, 0);
          r.pop();
          r.halo(x, y + 0.42, 0.1, 1.5, faint(INK.waterLine, 0.2));
        } else if (name === 'lamp') {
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
        const { drop, stung, flow } = cues;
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
        // Arrows on the front of the water: down in the basin that empties, up in the one that fills.
        if (flow) for (const [pool, way] of [[pools[flow.out], -1], [pools[flow.into], 1]] as const) for (const row of [0, 1]) {
          const [x, y] = [pool.x + pool.w / 2, pool.y + pool.h / 2 + way * (row * 0.42 - 0.2 + (still ? 0 : 0.1 * Math.sin(time * 4)))];
          for (const side of [-1, 1]) { r.push(); r.translate(x + side * 0.19, y, FRONT + 0.12); r.rotateZ(-side * way * 0.75); r.box(0, 0, 0, 0.56, 0.11, 0.05, INK.foam, 0); r.pop(); }
        }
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
        r.halo(hero.x - hero.face * 0.1, hero.y + 0.82, 0.4, 1.1, faint(INK.lantern, 0.34));
        r.halo(hero.x, hero.y + 1, BACK + 0.3, 5.5, faint(INK.lantern, 0.16));
      }
    },
  };
}
