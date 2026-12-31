/** The level in volumes, seen from the side by an eye that sways a little: what moves is drawn here, what stands still in workshop.ts. */
import { chance } from '../../core/random';
import type { Color } from '../../gl/types';
import { type CameraRig, createPerspectiveCamera } from '../../gl3d/camera';
import type { Area, MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Camera, goneOf, type Level, type Mover, placeMover, type State, TILE, tileAt } from '../../platform';
import { clamp } from './chunks';
import type { Window } from './flat';
import { drawHero, type Pose } from './hero3d';
import { LAST, LATER, type RevealBounds, type WorldPart } from './part';
import { HINT_INSET, insideReveal } from './rules';
import { INK, NIGHT } from './theme';
import { givesTo, windersOf, woundOf } from './toy';
import { CAR, isFlying, isWagon, type Wagon } from './train';
import { DEEP, drawWorkshop, gear } from './workshop';

const FOV = 0.52;
const box = [0, 0, 0, 0, 0, 0];
const last = [0, 0, 0, 0, 0, 0];
const flat = (color: Color, alpha: number): Color => [color[0], color[1], color[2], alpha];

/** A wagon of tin, its floor at `top`: lit from inside, on six wheels. The first one is the engine, with its lamp, its dome and its smoke behind the way of the toy. */
function drawWagon(r: Renderer3D, one: Wagon, x: number, top: number, steps: number): void {
  const { wagon: place, w } = one;
  const middle = x + w / 2;
  // It leans a little along its way, less than its floor: the feet stay on it.
  placeMover(one, steps - 1, last);
  const slope = clamp((top - last[1] - one.h) / Math.max(0.02, x - last[0]), -1, 1);
  const flies = isFlying(one, x);
  r.push(); r.translate(middle, top, 0); r.rotateZ(slope * (flies ? 0.14 : 0.3) * (Math.abs(x - last[0]) > 1 ? 0 : 1)); r.translate(-middle, -top, 0);
  const rail = top - CAR.rail;
  r.push(); r.glow(0.25); r.box(middle, top - 0.05, 0, w, 0.12, DEEP * 1.6, INK.stripe, 0.03); r.pop();
  r.push(); r.material('brass'); r.box(middle, top - 0.17, 0, w + 0.06, 0.14, DEEP * 1.66, INK.brass, 0.04); r.box(middle, rail + 0.5, 0, w + 0.4, 0.12, 0.3, INK.brass, 0.04); r.pop();
  r.push(); r.material('enamel');
  if (place === 0) {
    r.push(); r.translate(middle + 0.25, top - 0.68, 0.1); r.rotateZ(Math.PI / 2); r.cylinder(0, 0, 0, 0.52, w - 0.6, INK.train); r.material('brass'); r.cylinder(0, -w / 2 + 0.28, 0, 0.56, 0.1, INK.brass); r.cylinder(0, 0.3, 0, 0.545, 0.1, INK.brass); r.pop();
    r.box(x + 0.5, top - 0.62, 0, 1, 0.86, DEEP * 1.5, INK.train, 0.08);
    r.push(); r.material('brass'); r.cylinder(middle + 0.9, top + 0.25, -1.15, 0.2, 1, INK.iron); r.cylinder(middle + 0.9, top + 0.78, -1.15, 0.3, 0.16, INK.brass); r.pop();
  } else r.box(middle, top - 0.62, 0, w - 0.1, 0.84, DEEP * 1.5, INK.train, 0.1);
  r.pop();
  // Worn by many games: brass where the paint has gone, a few scratches.
  const seed = place + (one.ahead ?? 0) * 3;
  r.push(); r.material('brass');
  for (const side of [0.12, w - 0.12]) r.box(x + side, top - 0.62, DEEP * 0.75, 0.1, 0.86, 0.05, INK.brass, 0.02);
  r.box(middle, top - 0.98, DEEP * 0.755, w - 0.2, 0.07, 0.04, INK.brass, 0.01);
  for (let i = 0; i < 4; i++) { r.push(); r.translate(x + 0.4 + chance(seed, i) * (w - 0.8), top - 0.86 + chance(i, seed) * 0.1, DEEP * 0.76); r.rotateZ(0.5 - chance(seed, i + 9)); r.box(0, 0, 0, 0.14 + 0.2 * chance(i, seed + 4), 0.025, 0.02, i & 1 ? INK.steel : INK.brass, 0); r.pop(); }
  r.pop();
  // By night some of its travellers sleep.
  r.push();
  for (let i = 0; i < (place ? 4 : 1); i++) { const wakes = !place || chance(seed, i + 20) > 0.4; r.glow(wakes ? 0.75 : 0); r.box(x + (place ? 0.48 + i * 0.68 : 0.5), top - 0.55, DEEP * 0.75, 0.42, 0.4, 0.05, wakes ? INK.lamp : INK.eye, 0.05); }
  r.glow(0.75);
  if (place === 0) r.sphere(x + w + 0.02, top - 0.68, 0.1, 0.17, INK.lamp);
  r.pop();
  r.push(); r.material('steel');
  for (const at of [0.55, w / 2, w - 0.55]) for (const side of [-0.8, 0.95]) {
    r.push(); r.translate(x + at, rail + 0.33, side); r.rotateZ(-x / 0.33); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, 0.33, 0.14, INK.iron); r.box(0, 0.09, 0, 0.5, 0.05, 0.09, INK.steel, 0); r.pop();
  }
  r.pop();
  r.pop();
  if (one.flight) {
    // Sparks where the rail breaks off and where it is found again, smoke behind each wagon in the air.
    const since = Math.min(...one.flight.map((edge) => (x > edge ? x - edge : 9)));
    if (since < 3 && !r.reducedMotion) for (let i = 0; i < 6; i++) { const far = since * (0.3 + 0.5 * chance(i, place)); r.halo(x + 0.3 - far, rail + 0.2 + far * (1.4 * chance(place, i + 3)) - far * far * 0.35, 1.1, 0.34, flat(i & 1 ? INK.lamp : INK.piece, 0.9 * (1 - since / 3))); }
    if (flies) for (let i = 0; i < 3; i++) { const age = r.reducedMotion ? i / 3 : (steps / 40 + i / 3) % 1; r.halo(x - age * 2.4, rail + 0.4 - age * 0.5, 0.6, 0.7 + age * 1.6, flat(INK.off, 0.5 * (1 - age))); }
  }
  if (place === 0) {
    r.halo(x + w + 0.2, top - 0.68, 0.3, 3.2, flat(INK.lamp, 0.45));
    for (let i = 0; i < 4; i++) { const age = r.reducedMotion ? i / 4 : ((steps / 50 + i / 4) % 1); r.halo(middle + 0.9 - age * 3.2, top + 1 + age * 1.7, -1.4, 0.8 + age * 2, flat(INK.off, 0.34 * (1 - age))); }
  }
}

function mover(r: Renderer3D, one: Mover, steps: number, i: number, inBox: boolean): void {
  placeMover(one, steps, box);
  const [x, y, w, h] = box;
  const middle = x + w / 2;
  if (one.throws) { // a box that opens: its lid, its spring
    const out = y - one.y;
    r.push(); r.material('steel'); for (let k = 0; k < 4; k++) r.cylinder(middle, one.y + h * 0.5 + (out * (k + 0.5)) / 4, 0, 0.5 - 0.05 * (k & 1), 0.09, INK.steel); r.pop();
    r.push(); r.material('enamel'); r.box(middle, y + h - 0.2, 0, w, 0.4, 2, INK.beetle, 0.1); r.glow(0.3); r.box(middle, y + h - 0.02, 0, w * 0.6, 0.06, 1.2, INK.spring, 0.02); r.pop();
  } else if (one.solid) { // a hammer: its shaft, its head, its striped face
    r.push(); r.material('steel'); r.cylinder(middle, y + h + 3, 0, w * 0.2, 6, INK.iron); r.box(middle, y + h / 2 + 0.3, 0, w * 0.76, h - 0.6, 1.9, INK.steel, 0.14); r.pop();
    r.push(); r.material('enamel'); r.glow(0.22); r.box(middle, y + 0.45, 0, w, 0.9, 2.5, INK.danger, 0.12); r.pop();
    r.push(); r.glow(0.15); for (let k = 0; k < 3; k++) { r.push(); r.translate(middle + (k - 1) * w * 0.3, y + 0.45, 1.26); r.rotateZ(-0.5); r.box(0, 0, 0, 0.2, 0.86, 0.03, INK.stripe, 0); r.pop(); } r.pop();
  } else if (isWagon(one)) {
    drawWagon(r, one, x, y + h, steps);
  } else { // a floor that carries
    r.push(); r.material('brass'); r.box(middle, y + h / 2, 0, w, h, DEEP * 1.7, INK.brass, 0.12); r.pop();
    r.push(); r.glow(0.25); r.box(middle, y + h - 0.02, 0, w - 0.2, 0.06, DEEP * 1.6, INK.stripe, 0.02); r.pop();
    r.push(); r.material('steel');
    if (one.turn) {
      const [radius, angle] = [Math.abs(one.turn), Math.atan2(y + h / 2 - one.y, middle - one.x)];
      r.push(); r.translate(one.x, one.y, -DEEP - 0.35); r.rotateZ(angle); r.box(radius / 2, 0, 0, radius, 0.22, 0.2, INK.iron, 0.05); r.pop();
      // One wheel for all the floors of a hub.
      if (!one.ahead) { if (inBox) { r.push(); r.translate(one.x, one.y, -DEEP - 0.74); r.rotateZ(angle); r.scale(radius * 0.785, radius * 0.785, 1); r.mesh(gear(18), 0, 0, 0, INK.stripe); r.pop(); } r.push(); r.translate(one.x, one.y, -DEEP - 0.7); r.rotateZ(angle); r.scale(radius * 0.74, radius * 0.74, 1); r.mesh(gear(18), 0, 0, 0, INK.iron); r.pop(); r.push(); r.material('brass'); r.translate(one.x, one.y, -DEEP - 0.25); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, 0.42, 0.5, INK.brass); r.pop(); }
    } else if (one.path) {
      const [dx, dy] = one.path[0];
      r.push(); r.translate(one.x + w / 2 + dx / 2, one.y + h / 2 + dy / 2, -DEEP - 0.3); r.rotateZ(Math.atan2(dy, dx)); r.box(0, 0, 0, Math.hypot(dx, dy) + 1, 0.16, 0.16, INK.iron, 0.04); r.pop();
      r.push(); r.translate(middle, y + h / 2, -DEEP - 0.1); r.rotateZ(steps / 20 + i); r.scale(0.55, 0.55, 1); r.mesh(gear(9), 0, 0, 0, INK.steel); r.pop();
    }
    r.pop();
  }
}

/** Before the file of a level is there: the colour of its wall, and nothing on it. */
const BARE: SceneLook = { background: INK.plum };
let shadowTick = 0;

export interface Scene3D { draw(r: Renderer3D, camera: Camera, view: Window, middle: number, area: Area, bare?: boolean, bounds?: RevealBounds): void }

export function createScene3D(level: Level, state: State, part?: WorldPart): Scene3D {
  let rig: CameraRig | null = null;
  let made = '';
  const bulb: MutableVec3 = [0, 0, 2.2];
  const look: SceneLook = { mood: NIGHT.mood, fog: NIGHT.fog, background: INK.air, set: level.id, whole: true, stage: { min: [0, 0, -4], max: [1, 1, 3] }, lamps: [{ at: bulb, color: [1.5, 0.95, 0.4], reach: 7 }], shadows: 0 };
  let staged = NaN;
  let cast: number[] = [];
  let castAt = -Infinity;
  // Its key: how far it has turned, and when that was read.
  let [turned, at, deep] = [0, state.steps, 0];
  const pose: { -readonly [K in keyof Pose]: Pose[K] } = { run: 0, stride: 0, air: false, rise: 0, key: 0, away: -1 };
  return {
    draw(r, camera, { height, tile }, middle, area, bare = false, bounds?: RevealBounds) {
      const { hero, steps } = state;
      const still = r.reducedMotion;
      const shape = [area.x, area.y, area.width, area.height, tile].join();
      const seen = area.height / tile;
      if (shape !== made) {
        made = shape;
        rig = createPerspectiveCamera(r, { area, distance: seen / 2 / Math.tan(FOV / 2), fov: FOV, pitch: 0.07, near: 6, far: 130 });
      }
      const sway = still ? 0 : 0.085 * Math.sin(camera.x / 17);
      rig!.turnTo(sway, 0.075);
      // The canvas can be larger than the box: its middle is not that of the level.
      rig!.moveTo(camera.x + (area.x + area.width / 2 - middle) / tile, camera.y - (area.y + area.height / 2 - height / 2) / tile, 0);
      const half = (seen * area.width) / area.height / 2 + 3;
      const cell = Math.round(camera.x / 8) * 1000 + Math.round(camera.y / 8);
      if (cell !== staged) {
        staged = cell;
        const [cx, cy] = [Math.round(camera.x / 8) * 8, Math.round(camera.y / 8) * 8];
        look.stage = { min: [cx - half - 6, cy - seen / 2 - 6, -3], max: [cx + half + 6, cy + seen / 2 + 6, 2.4] };
      }
      const lamp = look.lamps![0];
      let near = 14;
      lamp.reach = 0.01;
      level.marks.forEach(({ name, x, y }, i) => {
        const far = Math.hypot(x - hero.x, y - hero.y);
        if ((name === 'exit' || (name === 'lamp' && state.taken[i])) && far < near) { near = far; bulb[0] = x; bulb[1] = y + 1.9; lamp.reach = 8; }
      });
      const later = level.id === LAST.id ? LATER.file : undefined;
      const showHero = !bare && (state.down === 0 || steps % 8 < 4);
      const castHero = r.level === 'high' || r.level === 'medium';
      const speed = Math.abs(hero.vx);
      const lean = -clamp(speed * 0.014, 0, 0.13);
      let tall = 1;
      if (showHero) {
        // Behind or before what turns: it comes back to its own way on the first floor that stays.
        const goal = later?.depth(level, state) ?? 0;
        if (hero.rider >= 0 || hero.ground || state.down > 0) deep += (goal - deep) * (hero.rider >= 0 && goal ? 0.5 : 0.2);
        // The key turns as fast as the spring is wound: nearly nothing when it has run down.
        turned = (turned + Math.max(0, steps - at) * (0.012 + 0.2 * woundOf(state))) % (Math.PI * 2);
        at = steps;
        pose.air = !hero.ground;
        pose.run = hero.ground ? hero.x * 2.4 : 0.9;
        pose.stride = hero.ground ? clamp(speed / 7, 0, 1) : 0.7;
        pose.rise = hero.ground ? 0 : clamp(hero.vy, -16, 16);
        pose.key = still ? 0.3 : turned;
        pose.away = -hero.face;
        // Stretched on its way up; it leans into its run.
        tall = still ? 1 : 1 + clamp(hero.vy * 0.009, -0.1, 0.14) + (hero.ground ? 0.03 * Math.abs(Math.sin(pose.run)) * pose.stride : 0);
        if (castHero && steps - castAt >= 2) {
          // Only the baked shell casts a shadow. Its position and lean can change independently of the key and limbs.
          const next = [hero.x, hero.y, deep, hero.face, tall, lean, pose.stride, Number(pose.air), pose.rise];
          if (next.some((value, i) => !(Math.abs(value - cast[i]) < 0.001))) {
            cast = next;
            castAt = steps;
            look.shadows = ++shadowTick;
          }
        }
      }
      r.begin(rig!, bare ? BARE : look);
      if (bare) return;
      const detail = r.level === 'plain' ? 0 : r.level === 'low' ? 1 : 3;
      const roomHalf = bounds ? Math.min(half, (bounds[1] - bounds[0]) / 2 + 1) : half;
      if (later) later.room(r, level, state, camera.x, half, detail); else drawWorkshop(r, level, camera.x, roomHalf, detail);
      const shown = (x: number, y: number, more = 1) => Math.abs(x - camera.x) < half + more && Math.abs(y - camera.y) < seen / 2 + more + 2;
      // Great wheels in the back, one tooth on each beat.
      const beat = steps / 30;
      const tooth = Math.floor(beat) + Math.min(1, (beat % 1) * 5);
      if (!later && r.level !== 'low' && r.level !== 'plain') for (let k = Math.floor((camera.x - half * 1.4) / 19); k <= (camera.x + half * 1.4) / 19; k++) {
        const size = 3 + chance(k, 2) * 2.6;
        r.push(); r.material('matte'); r.translate(k * 19 + 6 * chance(k, 1), 7 + 6 * chance(k, 3), -6.5); r.rotateZ((still ? 0 : tooth) * ((k & 1 ? 1 : -1) * Math.PI * 2) / 16); r.scale(size, size, 1); r.mesh(gear(16), 0, 0, 0, INK.wheel);
        r.push(); r.rotateX(Math.PI / 2); r.cylinder(0, 0.155, 0, 0.66, 0.02, INK.air); r.cylinder(0, 0.18, 0, 0.2, 0.08, INK.wheel); r.pop();
        for (let spoke = 0; spoke < 3; spoke++) { r.push(); r.rotateZ((spoke * Math.PI) / 3); r.box(0, 0, 0.18, 1.36, 0.1, 0.04, INK.wheel, 0); r.pop(); }
        r.pop();
      }
      (level.movers ?? []).forEach((one, i) => {
        if (isWagon(one)) {
          placeMover(one, steps, box);
          if (shown(box[0], box[1], one.w + 2) && insideReveal(box[0] + one.w / 2, one.w / 2, bounds)) mover(r, one, steps, i, false);
          return;
        }
        placeMover(one, goneOf(one, state), box);
        const far = Math.abs(one.turn ?? 0) + Math.hypot(...(one.path?.[0] ?? [0, 0])) + one.w + one.h;
        if (shown(one.x, one.y, far) && insideReveal(box[0] + box[2] / 2, box[2] / 2, bounds) && !later?.mover(r, level, state, one)) mover(r, one, goneOf(one, state), i, !!later);
      });
      if (!later) {
        if (part?.solid) part.solid(r, level, state, camera.x, half, bounds);
        else for (const one of windersOf(level)) {
          if (!shown(one.x, one.y, one.w) || !insideReveal(one.x, one.w / 2, bounds)) continue;
          const giving = givesTo(state, one) && state.own[0] > 0;
          r.push(); r.translate(one.x, one.y, 0); r.material('brass'); r.box(0, giving ? 0.02 : 0.07, 0, one.w, 0.12, DEEP * 1.7, INK.brass, 0.04); r.glow(giving ? 0.85 : 0.3); r.box(0, giving ? 0.09 : 0.13, 0, one.w - 0.5, 0.06, DEEP * 1.2, giving ? INK.lamp : INK.belt, 0.02); r.pop();
        }
      }
      const from = Math.max(0, Math.floor(bounds ? Math.max(camera.x - half, bounds[0]) : camera.x - half));
      const to = Math.min(level.width, bounds ? Math.min(camera.x + half, bounds[1]) : camera.x + half);
      for (let y = 0; y < level.height; y++) for (let x = from; x < to; x++) {
        const tile = tileAt(level, x, y);
        const belt = tile & TILE.solid ? level.belts[y * level.width + x] ?? 0 : 0;
        if (belt) {
          const along = (((steps / 60) * belt) % 1 + 1) % 1;
          r.push(); r.glow(0.5); r.translate(x + along, y + 1.015, 0);
          for (const side of [-1, 1]) { r.push(); r.translate(0, 0, side * 0.32); r.rotateY(-side * Math.sign(belt) * 0.7); r.box(0, 0, 0, 0.14, 0.03, 0.9, INK.belt, 0); r.pop(); }
          r.pop();
        }
        if (tile & TILE.spring) {
          r.push(); r.material('steel'); for (let k = 0; k < 4; k++) r.cylinder(x + 0.5, y + 0.12 + k * 0.17, 0, 0.36 - 0.05 * (k & 1), 0.08, INK.steel); r.pop();
          r.push(); r.material('enamel'); r.glow(0.3); r.cylinder(x + 0.5, y + 0.86, 0, 0.54, 0.2, INK.spring); r.pop();
        }
      }
      level.marks.forEach(({ name, x, y }, i) => {
        if (!shown(x, y) || !insideReveal(x, 0.4, bounds, HINT_INSET)) return;
        const lit = state.taken[i];
        if (name === 'piece') {
          if (lit) return;
          r.push(); r.translate(x, y + 0.55 + (still ? 0 : 0.08 * Math.sin(steps / 14 + x)), 0); r.rotateY(still ? 0.3 : steps / 28 + x); r.scale(0.4, 0.4, 1);
          r.push(); r.material('brass'); r.glow(0.35); r.mesh(gear(8, 0.16), 0, 0, 0, INK.piece); r.pop();
          for (const side of [-1, 1]) { r.push(); r.translate(0, 0, side * 0.085); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, 0.36, 0.02, INK.eye); r.pop(); }
          r.pop();
          r.halo(x, y + 0.55, -0.3, 1.7, flat(INK.piece, 0.22));
        } else if (name === 'lamp') {
          r.push(); r.translate(x, y, -0.8);
          r.push(); r.material('brass'); r.cylinder(0, 0.07, 0, 0.42, 0.14, INK.brass); r.cylinder(0, 0.8, 0, 0.055, 1.5, INK.brass); r.pop();
          r.push(); r.material('enamel'); r.cone(0, 1.95, 0, 0.62, 0.62, INK.coat); r.pop();
          r.push(); r.glow(lit ? 1 : 0); r.sphere(0, 1.62, 0, 0.24, lit ? INK.lamp : INK.off); r.pop(); r.pop();
          if (lit) { r.halo(x, y + 1.6, -0.4, 5, flat(INK.lamp, 0.4)); r.halo(x, y + 0.03, -0.4, 4.5, flat(INK.lamp, 0.35), true); }
        } else if (name === 'key') {
          r.push(); r.translate(x, y, 0); r.material('brass'); r.cylinder(0, 0.1, 0, 0.4, 0.2, INK.iron); r.cylinder(0, 0.5, 0, 0.09, 0.9, INK.brass); r.translate(0, 1.15, 0); r.rotateY(still ? 0.3 : steps / 40);
          for (const side of [-1, 1]) { r.push(); r.translate(side * 0.3, 0, 0); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, 0.32, 0.16, INK.brass); r.cylinder(0, 0, 0, 0.15, 0.2, INK.eye); r.pop(); }
          r.pop();
          r.halo(x, y + 1.1, -0.4, 2.6, flat(INK.brass, 0.3));
        } else if (name === 'exit') {
          // The way out: the round window of a great clock, lit from inside.
          r.push(); r.translate(x, y + 1.5, -0.9);
          r.push(); r.material('brass'); r.rotateZ(still ? 0 : steps / 120); r.scale(1.75, 1.75, 1); r.mesh(gear(14, 0.5), 0, 0, 0, INK.brass); r.pop();
          r.push(); r.glow(0.9); r.translate(0, 0, 0.27); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, 1.2, 0.06, INK.lamp); r.pop();
          r.box(0, 0.35, 0.33, 0.1, 0.8, 0.04, INK.eye, 0); r.box(0.27, -0.02, 0.33, 0.6, 0.1, 0.04, INK.eye, 0);
          r.pop();
          r.halo(x, y + 1.5, -0.2, 6.5, flat(INK.lamp, 0.35));
        }
      });
      for (const thing of state.things) if (shown(thing.x, thing.y) && insideReveal(thing.x, thing.w / 2, bounds, HINT_INSET)) {
        r.push(); r.translate(thing.x, thing.y, 0); r.rotateY(thing.side < 0 ? Math.PI : 0);
        r.push(); r.material('enamel'); r.translate(0, 0.28, 0); r.scale(1, 0.85, 0.9); r.sphere(0, 0, 0, 0.5, INK.beetle); r.pop();
        r.push(); r.material('brass'); r.box(0, 0.5, 0, 0.1, 0.46, 0.8, INK.brass, 0.05); r.sphere(0.5, 0.3, 0, 0.2, INK.iron); r.pop();
        for (const side of [-1, 1]) r.sphere(0.6, 0.4, side * 0.13, 0.08, INK.white);
        for (let k = 0; k < 3; k++) r.box(-0.3 + k * 0.3 + (still ? 0 : 0.06 * Math.sin(steps / 5 + k * 2)), 0.07, 0.4, 0.09, 0.16, 0.12, INK.eye, 0.02);
        r.pop();
        r.shadow(thing.x, thing.y + 0.01, 0, 1.2, 1);
      }
      if (showHero) {
        // On the floor its real shadow is enough. In the air the disc says where it will land.
        if (!castHero || !hero.ground) {
          let ground = Math.floor(hero.y + 0.05);
          while (ground > 0 && !(tileAt(level, Math.floor(hero.x), ground - 1) & (TILE.solid | TILE.ledge))) ground--;
          if (hero.y - ground < 8) r.shadow(hero.x, hero.ground ? hero.y + 0.01 : ground + 0.02, 0, 0.9, 0.8);
        }
        if (later) {
          const away = seen / 2 / Math.tan(FOV / 2);
          later.hidden(r, level, state, deep, [camera.x + (area.x + area.width / 2 - middle) / tile + away * Math.sin(sway), camera.y - (area.y + area.height / 2 - height / 2) / tile + away * 0.075, away]);
        }
        r.push(); r.translate(hero.x, hero.y, deep); r.rotateY(hero.face < 0 ? Math.PI + 0.35 : -0.35);
        r.scale(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
        r.rotateZ(lean);
        drawHero(r, pose);
        r.pop();
      }
      // Wide-screen workshop proscenium flats conceal static tiles and edges outside the portrait reveal interval.
      if (bounds) {
        const wingW = Math.max(8, half);
        const wingH = seen * 2.4;
        const wingY = camera.y;
        r.push();
        r.material('matte');
        r.box(bounds[0] - wingW / 2, wingY, DEEP + 0.35, wingW, wingH, 0.2, INK.farther, 0);
        r.box(bounds[1] + wingW / 2, wingY, DEEP + 0.35, wingW, wingH, 0.2, INK.farther, 0);
        r.material('brass');
        r.box(bounds[0] - 0.08, wingY, DEEP + 0.42, 0.16, wingH, 0.12, INK.brass, 0);
        r.box(bounds[1] + 0.08, wingY, DEEP + 0.42, 0.16, wingH, 0.12, INK.brass, 0);
        r.pop();
      }
    },
  };
}
