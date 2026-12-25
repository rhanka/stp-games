/** The inside of the music box: a velvet wall, the long cylinder and its comb behind the way, drums, bellows, and a dancer whom one passes behind. */
import { chance } from '../../core/random';
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { lathe, type Mesh, plate } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { goneOf, isOn, type Level, type LevelData, type Mover, partOf, placeMover, type State, TILE, tileAt } from '../../platform';
import { isBlade, isBridge, isDamper, isDrum, isLid, isPin, isTray } from './music';
import type { Later } from './part';
import { INK } from './theme';
import { barOf, GIFT, givesTo, type Look, type ToyLevel, windersOf } from './toy';
import { DEEP, gear } from './workshop';

const PART = 16;
const box = [0, 0, 0, 0, 0, 0];
const flat = (color: Color, alpha: number): Color => [color[0], color[1], color[2], alpha];
const meshes = new Map<string, Mesh>();
const kept = (name: string, make: () => Mesh): Mesh => { let mesh = meshes.get(name); if (!mesh) meshes.set(name, (mesh = make())); return mesh; };
/** A disc of radius 1 that faces the eye, as round as a drum needs. */
const disc = () => kept('disc', () => plate(Array.from({ length: 96 }, (_, i): [number, number] => [Math.cos((i * Math.PI) / 48), Math.sin((i * Math.PI) / 48)]), 1, 0.004));

/** A round head that faces the eye: only its front is made, with few sides. A ball costs eight times as much, and there are hundreds of them. */
function nail(r: Renderer3D, x: number, y: number, z: number, size: number, color: Color): void {
  r.push(); r.translate(x, y, z); r.rotateX(Math.PI / 2); r.scale(size, size, size); r.mesh(kept('nail', () => lathe([[1, 0], [0.7, 0.7], [0, 1]], 8)), 0, 0, 0, color); r.pop();
}

/** How far in depth the tray goes for one tile of its reach. */
const AROUND = 0.42;
const depthOf = (one: Mover & { readonly high: number; readonly turn: number }, y: number): number => (-(y - one.y) / one.high) * Math.abs(one.turn) * AROUND;

const placesOf = (level: LevelData) => (level as ToyLevel).places ?? [];
const lookAt = (level: LevelData, x: number): Look => placesOf(level).findLast((one) => one.x <= x)?.look ?? 'plain';
/** What the front of a floor is made of, by place: one always knows where one is. */
const FRONT: Record<Look, Color> = { plain: INK.lacquer, lock: INK.lacquer, drum: INK.body, comb: INK.petrol, dance: INK.plum, works: INK.lacquer, hush: INK.petrol, lid: INK.lacquer };

/** The figure of a place, inlaid in brass under its rim. `y`: the top of the floor. */
function figure(r: Renderer3D, look: Look, x: number, y: number, wide: number): void {
  const z = DEEP;
  const every = (step: number, draw: (at: number, i: number) => void) => { const count = Math.floor((wide - 0.5) / step); for (let i = 0; i < count; i++) draw(x + wide / 2 + (i - (count - 1) / 2) * step, i); };
  if (look === 'lock') every(6.5, (at) => { // the plate of a lock
    r.box(at, y - 1.7, z, 1.5, 2.2, 0.08, INK.brass, 0.3);
    r.push(); r.translate(at, y - 1.35, z + 0.05); r.scale(0.27, 0.27, 0.06); r.mesh(disc(), 0, 0, 0, INK.eye); r.pop();
    r.box(at, y - 1.85, z + 0.05, 0.2, 0.8, 0.06, INK.eye, 0);
  });
  if (look === 'drum') every(0.9, (at, i) => { for (let k = 0; k < 3; k++) if (chance(i, k + 31) > 0.55) nail(r, at, y - 0.8 - k * 0.6, z, 0.12, INK.brass); }); // a line of its song
  if (look === 'comb') every(0.62, (at, i) => { const long = 0.5 + 0.28 * (i % 8); r.box(at, y - 0.5 - long / 2, z, 0.2, long, 0.06, INK.steel, 0.02); });
  if (look === 'dance') every(1.5, (at) => { for (let k = -2; k <= 2; k++) { r.push(); r.translate(at, y - 1.9, z); r.rotateZ(k * 0.42); r.box(0, 0.62, 0, 0.09, 1.1 - 0.12 * Math.abs(k), 0.05, INK.pearl, 0.02); nail(r, 0, 1.2 - 0.12 * Math.abs(k), 0, 0.09, INK.brass); r.pop(); } }); // a fan of feathers
  if (look === 'hush') every(4.4, (at, i) => { // the sign of a rest: a bar that hangs from a line
    r.box(at, y - 1, z, 2.6, 0.08, 0.06, INK.brass, 0); if (i % 2) r.box(at, y - 0.8, z, 1.1, 0.34, 0.08, INK.brass, 0.03); else r.box(at, y - 1.2, z, 1.1, 0.34, 0.08, INK.brass, 0.03);
  });
  if (look === 'lid') every(3.2, (at) => { for (let k = -3; k <= 3; k++) { r.push(); r.translate(at, y - 2.2, z); r.rotateZ(k * 0.42); r.box(0, 1.05, 0, 0.08, 1 - 0.1 * Math.abs(k), 0.05, INK.edge, 0); r.pop(); } r.sphere(at, y - 2.2, z, 0.3, INK.edge); }); // the sun outside
}

/** The floors: lacquer under a gold rim, velvet on top, and the figure of the place. */
function floors(r: Renderer3D, level: Level, from: number, to: number): void {
  const solid = (x: number, y: number) => (tileAt(level, x, y) & TILE.solid) !== 0;
  for (let y = 0; y < level.height; y++) for (let x = from; x < to; x++) {
    if (!solid(x, y) || solid(x, y + 1)) continue;
    const look = lookAt(level, x);
    let wide = 1;
    while (x + wide < to && solid(x + wide, y) && !solid(x + wide, y + 1) && lookAt(level, x + wide) === look) wide++;
    let low = y;
    while (low > 0 && Array.from({ length: wide }, (_, i) => solid(x + i, low - 1)).every(Boolean)) low--;
    const bottom = low === 0 ? -9 : low;
    const [middle, tall] = [x + wide / 2, y + 0.8 - bottom];
    r.push(); r.material(look === 'drum' ? 'varnish' : 'enamel', x); r.box(middle, bottom + tall / 2, -0.06, wide, tall, DEEP * 2 - 0.12, FRONT[look], 0.05); r.pop();
    r.push(); r.material('polish', x + y); r.glow(0.12); r.box(middle, y + 0.89, 0.04, wide + 0.12, 0.22, DEEP * 2 + 0.16, INK.edge, 0.06); r.pop();
    r.push(); r.material('felt'); r.box(middle, y + 1, 0, wide - 0.1, 0.03, DEEP * 1.7, INK.velvet, 0); r.pop();
    if (tall > 3) { r.push(); r.material('brass'); figure(r, look, x, y + 1, wide); r.pop(); }
    x += wide - 1;
  }
}

/** The inside of the case behind: panels of velvet between posts of walnut, a cornice, and the edge of the lid that stands ajar. */
function wall(r: Renderer3D, part: number): void {
  const [left, middle] = [part * PART, part * PART + PART / 2];
  r.push(); r.material('felt'); r.box(middle, 14, -17, PART, 64, 1, INK.plum, 0);
  // Padded velvet: round cushions that press on each other, a stud of brass where four meet.
  // Half a ball with few sides each: hundreds of them are seen at once.
  const cushion = kept('cushion', () => lathe([[1, 0], [0.75, 0.66], [0, 1]], 14));
  for (let row = 0; row < 14; row++) for (let i = 0; i < 6; i++) { const [x, y] = [left + (i + (row & 1 ? 0.5 : 0)) * 2.9, -9 + row * 2.9]; r.push(); r.translate(x, y, -16.7); r.rotateX(Math.PI / 2); r.scale(1.62, 0.62, 1.62); r.mesh(cushion, 0, 0, 0, INK.plum); r.pop(); }
  r.pop();
  r.push(); r.material('brass');
  for (let row = 0; row < 13; row++) for (let i = 0; i < 6; i++) nail(r, left + (i + (row & 1 ? 0 : 0.5)) * 2.9, -9 + row * 2.9, -16.42, 0.13, INK.stud);
  r.pop();
  r.push(); r.material('varnish', part);
  r.box(left, 12, -15.8, 1.7, 60, 1.5, INK.body, 0.2); r.box(left, 12, -15, 0.7, 60, 0.5, INK.bronze, 0.2);
  r.box(middle, 29.5, -15.4, PART, 2.2, 2.6, INK.body, 0.3); r.box(middle, 28, -14.9, PART, 0.7, 2, INK.bronze, 0.2);
  r.pop();
  r.push(); r.material('brass'); r.box(middle, 30.9, -14, PART, 0.16, 0.2, INK.stud, 0); r.pop();
  // The light of the workshop comes through the slit under the lid.
  r.push(); r.glow(0.9); r.box(middle, 32, -16, PART, 0.9, 0.2, INK.lamp, 0); r.pop();
  r.push(); r.material('varnish', part + 5); r.translate(middle, 32.8, -15.5); r.rotateX(0.42); r.box(0, 0.4, 8, PART, 1, 18, INK.body, 0.1); r.pop();
}

/** The great cylinder of the box, along the whole way: bronze, its pins set in rows. They go by, and lift the teeth of the comb over it. */
function cylinder(r: Renderer3D, x: number, half: number, turned: number, detail: number): void {
  const [y, z, radius] = [5, -11, 4.6];
  const long = half * 3.6;
  r.push(); r.material('satin'); r.translate(x, y, z); r.rotateZ(Math.PI / 2); r.cylinder(0, 0, 0, radius, long, INK.bronze); r.pop();
  const reach = half * 1.6;
  const pin = kept('pin', () => lathe([[0.17, -0.25], [0.17, 0.25], [0, 0.25]], 8));
  r.push(); r.material('satin');
  // Rings of a darker bronze, that stay where they are when the eye goes by.
  for (let i = Math.floor((x - reach) / 7.8); i <= (x + reach) / 7.8; i++) { r.push(); r.translate(i * 7.8, y, z); r.rotateZ(Math.PI / 2); r.cylinder(0, 0, 0, radius + 0.06, 0.3, INK.plum); r.pop(); }
  for (let i = Math.floor((x - reach) / 1.3); i <= (x + reach) / 1.3; i++) {
    const at = i * 1.3 + 0.65;
    let lifts = 0;
    for (let k = 0; k < (detail > 1 ? 5 : 3); k++) {
      // Rows of pins: twenty places around it.
      const turn = (Math.floor(chance(i, k) * 20) / 20 + turned) % 1;
      const angle = turn * Math.PI * 2;
      if (Math.cos(angle) < -0.15) continue;
      r.push(); r.translate(at, y + Math.sin(angle) * (radius + 0.12), z + Math.cos(angle) * (radius + 0.12)); r.rotateX(Math.PI / 2 - angle); r.mesh(pin, 0, 0, 0, INK.stud); r.pop();
      // Just before the top, a pin bends the tooth over it, then lets it go.
      if (turn > 0.13 && turn < 0.2) lifts = Math.max(lifts, (turn - 0.13) / 0.07);
    }
    r.push(); r.translate(at, y + 7.1, z + 2.4); r.rotateX(0.24 - lifts * 0.1); r.box(0, -1.7, 0, 0.9, 3.4 + (((i % 7) + 7) % 7) * 0.07, 0.16, INK.pewter, 0.03); r.pop();
  }
  r.pop();
  r.push(); r.material('varnish'); r.box(x, y + 7.8, z + 2.6, long, 1.7, 1.1, INK.bronze, 0.12); r.pop();
  r.push(); r.material('brass'); r.box(x, y + 7.1, z + 3.2, long, 0.12, 0.1, INK.stud, 0); for (let i = Math.floor((x - reach) / 5.2); i <= (x + reach) / 5.2; i++) nail(r, i * 5.2, y + 7.9, z + 3.15, 0.24, INK.stud); r.pop();
}

/** Where the light of the slit falls, in long soft pools. */
function light(r: Renderer3D, x: number, half: number): void {
  for (let i = Math.floor((x - half * 1.7) / 13); i <= (x + half * 1.7) / 13; i++) for (let k = 0; k < 4; k++) r.halo(i * 13 + 4 * chance(i, 3) - k * 1.7, 28 - k * 4.6, -14 + k * 0.6, 13 + k * 1.5, flat(INK.lamp, 0.15 - 0.028 * k));
}

type Tray = Mover & { readonly high: number; readonly turn: number };

/** Round windows in the long fronts: the wheels of the box turn behind them. */
function works(r: Renderer3D, level: Level, state: State, x: number, half: number): void {
  const places = placesOf(level);
  const turned = r.reducedMotion ? 0 : state.steps / 300;
  places.forEach(({ x: from, look }, i) => {
    const to = places[i + 1]?.x ?? level.width;
    if (look !== 'works' || to < x - half || from > x + half) return;
    for (let at = from + 5; at < to - 3; at += 8.5) {
      const top = (column: number) => { let y = 0; while (y < level.height && tileAt(level, Math.floor(column), y) & TILE.solid) y++; return y; };
      const y = top(at) - 3;
      if (y < 1 || top(at - 2.4) !== y + 3 || top(at + 2.4) !== y + 3 || Math.abs(at - x) > half + 3 || windersOf(level).some((wind) => Math.abs(wind.x - at) < 5)) continue;
      r.push(); r.translate(at, y, DEEP);
      r.push(); r.scale(2, 2, 0.12); r.mesh(disc(), 0, 0, 0, INK.stud); r.pop();
      r.push(); r.scale(1.82, 1.82, 0.14); r.mesh(disc(), 0, 0, 0, INK.eye); r.pop();
      r.push(); r.material('satin');
      r.push(); r.translate(-0.55, -0.35, 0.12); r.rotateZ(turned); r.scale(1.02, 1.02, 0.5); r.mesh(gear(16), 0, 0, 0, INK.iron); r.pop();
      r.push(); r.translate(0.86, 0.62, 0.12); r.rotateZ(-turned * 2 + 0.2); r.scale(0.56, 0.56, 0.5); r.mesh(gear(8), 0, 0, 0, INK.pewter); r.pop();
      nail(r, -0.55, -0.35, 0.2, 0.2, INK.stud); nail(r, 0.86, 0.62, 0.2, 0.13, INK.stud);
      r.pop();
      r.pop();
    }
  });
}

/** A pendulum: it swings with the music and hangs still in the silence, while the lights of its arch go out one after the other. */
function pendulums(r: Renderer3D, level: LevelData, state: State, eye: number, half: number): void {
  const { hush } = level as ToyLevel;
  if (!hush) return;
  const [bar, music] = [barOf(hush, state.steps), hush.music / hush.every];
  const quiet = bar >= music;
  const left = quiet ? (1 - bar) / (1 - music) : bar / music;
  for (const [x, y] of hush.shown) {
    if (Math.abs(x - eye) > half + 3) continue;
    r.push(); r.translate(x, y, -0.95);
    r.push(); r.material('varnish'); r.box(0, 0.3, 0, 1.9, 0.6, 0.8, INK.body, 0.1); r.box(0, 2.1, -0.2, 0.9, 3.2, 0.4, INK.lacquer, 0.2); r.pop();
    r.push(); r.material('brass'); r.translate(0, 0.7, 0.2); r.rotateZ(quiet ? 0 : 0.5 * Math.sin((bar / music) * Math.PI * 9)); r.box(0, 1.5, 0, 0.1, 3, 0.08, INK.steel, 0); r.push(); r.glow(quiet ? 0.8 : 0.1); r.box(0, 2.1, 0.06, 0.62, 0.52, 0.2, quiet ? INK.lamp : INK.brass, 0.1); r.pop(); r.pop();
    // Seven lights: they fill during the music, and go out during the silence.
    for (let i = 0; i < 7; i++) { const a = Math.PI * (0.86 - (0.72 * i) / 6); const on = quiet ? left * 7 > i : left * 7 > i + 0.5; r.push(); r.glow(on ? (quiet ? 1 : 0.35) : 0); nail(r, Math.cos(a) * 1.9, 1.9 + Math.sin(a) * 2.2, 0, on ? 0.2 : 0.1, on ? (quiet ? INK.lamp : INK.belt) : INK.off); r.pop(); }
    r.pop();
    if (quiet) r.halo(x, y + 2.8, -0.4, 6, flat(INK.lamp, 0.28));
  }
}

/** A great key set in the floor: it turns as it takes a spring, and unwinds as the machine goes. Eight lights say how much is left. */
function winder(r: Renderer3D, level: LevelData, state: State, eye: number, half: number): void {
  for (const one of windersOf(level)) {
    if (Math.abs(one.x - eye) > half + 3) continue;
    const [gone, , left] = state.own.slice(one.runs);
    const gives = givesTo(state, one) && state.own[0] > 0;
    r.push(); r.translate(one.x, one.y, 0);
    r.push(); r.material('brass'); r.box(0, gives ? 0.02 : 0.08, 0, one.w, 0.16, DEEP * 1.8, INK.brass, 0.05); r.glow(gives ? 0.9 : 0.3); r.box(0, gives ? 0.09 : 0.15, 0, one.w - 0.5, 0.05, DEEP * 1.3, INK.belt, 0.02); r.pop();
    r.translate(0, -1.9, DEEP + 0.15);
    for (let i = 0; i < 8; i++) { const [a, on] = [Math.PI / 2 - (i * Math.PI) / 4, left > (i * GIFT.steps) / 8]; r.push(); r.glow(on ? 0.9 : 0); nail(r, Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0, on ? 0.17 : 0.1, on ? INK.lamp : INK.off); r.pop(); }
    r.push(); r.material('brass'); r.rotateZ((left - gone) / 40);
    r.push(); r.rotateX(Math.PI / 2); r.cylinder(0, 0.1, 0, 0.3, 0.5, INK.iron); r.pop();
    r.box(0, 0, 0.4, 0.5, 0.26, 0.2, INK.brass, 0.06);
    for (const side of [-1, 1]) { r.push(); r.translate(side * 0.62, 0, 0.4); r.scale(0.46, 0.46, 0.2); r.mesh(disc(), 0, 0, 0, INK.brass); r.scale(0.5, 0.5, 1.1); r.mesh(disc(), 0, 0, 0, INK.eye); r.pop(); }
    r.pop();
    if (gives) r.halo(0, 0, 0.8, 5, flat(INK.lamp, 0.4));
    r.pop();
  }
}

/** Bellows of leather under a hole: they fill, then blow. */
function bellows(r: Renderer3D, level: LevelData, state: State): void {
  (level.winds ?? []).forEach((one, i) => {
    const part = partOf(one, state.steps);
    const blows = isOn(one, state.steps);
    const on = one.on ?? 0.5;
    const full = blows ? 1 - part / on : (part - on) / (1 - on);
    const x = one.x + one.w / 2;
    r.push(); r.translate(x, one.y + 0.6, 0);
    r.push(); r.material('brass'); r.cylinder(0, 0, 0, 0.9, 0.5, INK.brass); r.cylinder(0, 0.3, 0, 0.7, 0.3, INK.iron); r.pop();
    const tall = 1.4 + 2 * full;
    r.push(); r.material('cloth', i);
    for (let k = 0; k < 6; k++) r.box(0, -0.4 - (k * tall) / 6, 0, one.w * (k & 1 ? 0.62 : 0.76), tall / 6 + 0.02, DEEP * (k & 1 ? 1.4 : 1.7), k & 1 ? INK.lacquer : INK.velvet, 0.05);
    r.pop();
    r.push(); r.material('polish'); r.box(0, -0.7 - tall, 0, one.w * 0.86, 0.3, DEEP * 1.9, INK.edge, 0.06); r.pop();
    r.pop();
    if (!blows) return;
    // Its breath: rings of light and down that rise.
    for (let k = 0; k < 12; k++) {
      const age = r.reducedMotion ? k / 12 : (state.steps / 55 + k / 12) % 1;
      const side = (chance(i, k) - 0.5) * one.w * 0.8;
      r.halo(x + side * (0.4 + 0.6 * age), one.y + 1 + age * (one.h - 0.6), 0.4 * (k % 3) - 0.4, 0.5 + age * 1.3, flat(INK.off, 0.34 * Math.sin(age * Math.PI)));
      if (k % 3 === 0) { r.push(); r.translate(x + side * age, one.y + 1 + age * (one.h - 1), 0.5); r.rotateZ(age * 6 + k); r.box(0, 0, 0, 0.34, 0.07, 0.04, INK.pearl, 0.02); r.pop(); }
    }
  });
}

/** The dancer: a heron of porcelain in a skirt of feathers, on one leg. She turns with her tray. Her foot is at 0. */
function dancer(r: Renderer3D, turned: number, breath: number): void {
  const skirt = kept('skirt', () => lathe([[0.25, 2.7], [1.2, 2.2], [2.3, 1.34], [2.5, 1.28], [2.35, 1.5], [1.5, 2.7], [0.62, 3.6], [0.3, 3.9]], 40));
  const body = kept('body', () => lathe([[0, 3.3], [0.5, 3.5], [0.72, 4.1], [0.6, 4.75], [0.34, 5.25], [0.2, 5.6], [0, 5.7]], 28));
  const feather = kept('feather', () => plate([[-0.05, 0], [0.05, 0], [0.24, 0.62], [0.2, 0.92], [0, 1.08], [-0.2, 0.92], [-0.24, 0.62]], 0.05, 0.015));
  r.push(); r.rotateY(turned);
  r.push(); r.material('brass'); r.cylinder(0, 0.1, 0, 0.62, 0.2, INK.brass); r.cylinder(0, 0.8, 0, 0.09, 1.5, INK.brass); r.sphere(0, 1.5, 0, 0.17, INK.brass); r.cylinder(0, 2.2, 0, 0.09, 1.4, INK.brass); r.pop();
  r.push(); r.material('cloth'); r.mesh(skirt, 0, 0, 0, INK.silk); r.pop();
  r.push(); r.material('ceramic'); r.mesh(body, 0, 0, 0, INK.pearl);
  // Three rows of feathers on the skirt.
  for (const [count, radius, y, lean, size] of [[18, 2.02, 2.05, 2.45, 1.05], [14, 1.38, 2.86, 2.4, 0.95], [10, 0.74, 3.52, 2.35, 0.85]] as const) for (let i = 0; i < count; i++) { r.push(); r.rotateY((i * Math.PI * 2) / count + y); r.translate(0, y, radius); r.rotateX(lean); r.scale(size); r.mesh(feather, 0, 0, 0, i % 3 ? INK.plume : INK.silk); r.pop(); }
  // Her neck, a slow S; her head, a crest, a long beak.
  const neck = [[0, 5.6], [0.12, 5.95], [0.24, 6.3], [0.24, 6.65], [0.1, 6.98], [-0.03, 7.28], [0.02, 7.56]] as const;
  neck.forEach(([x, y], i) => {
    r.sphere(x, y, 0, 0.2 - i * 0.012, INK.pearl);
    if (i === 0) return;
    const [bx, by] = neck[i - 1];
    r.push(); r.translate((x + bx) / 2, (y + by) / 2, 0); r.rotateZ(-Math.atan2(x - bx, y - by)); r.cylinder(0, 0, 0, 0.17, 0.4, INK.pearl); r.pop();
  });
  r.push(); r.translate(0.08, 7.7, 0); r.scale(1.25, 0.9, 0.85); r.sphere(0, 0, 0, 0.26, INK.pearl); r.pop();
  r.push(); r.translate(0.72, 7.66, 0); r.rotateZ(-Math.PI / 2 - 0.1); r.cone(0, 0, 0, 0.1, 0.9, INK.brass); r.pop();
  for (const side of [-1, 1]) r.sphere(0.22, 7.78, side * 0.18, 0.05, INK.eye);
  for (let i = 0; i < 3; i++) { r.push(); r.translate(-0.14, 7.8, 0); r.rotateZ(1.15 + i * 0.25); r.scale(0.5, 0.9 - i * 0.15, 1); r.mesh(feather, 0, 0, 0, INK.silk); r.pop(); }
  // Her wings, raised as arms.
  for (const side of [-1, 1]) { r.push(); r.translate(0, 4.9, side * 0.5); r.rotateX(side * (0.75 + 0.12 * breath)); for (let i = 0; i < 6; i++) { r.push(); r.rotateZ((i - 2.5) * 0.23); r.scale(1.05, 1.5 + 0.7 * Math.sin(((i + 0.5) * Math.PI) / 6), 1); r.mesh(feather, 0, 0, 0, i & 1 ? INK.silk : INK.pearl); r.pop(); } r.pop(); }
  r.pop();
  // Her other leg, bent.
  r.push(); r.material('brass'); r.translate(0.35, 2.5, 0.25); r.rotateZ(0.9); r.cylinder(0, -0.7, 0, 0.07, 1.4, INK.brass); r.translate(0, -1.4, 0); r.rotateZ(-1.9); r.cylinder(0, -0.55, 0, 0.06, 1.1, INK.brass); r.pop();
  r.pop();
}

export const room: Later['room'] = (r, data, state, x, half, detail) => {
  const level = data as Level;
  const still = r.reducedMotion;
  for (let part = Math.max(-1, Math.floor((x - half) / PART)); part <= Math.min(Math.ceil(level.width / PART), Math.floor((x + half) / PART)); part++) r.still(`${level.id}:${part}`, bake, (r3) => {
    floors(r3, level, Math.max(0, part * PART), Math.min(level.width, (part + 1) * PART));
    // Before the start and after the end, the case of the box.
    if (part === -1 || (part + 1) * PART > level.width) {
      const from = part === -1 ? -PART : level.width;
      r3.push(); r3.material('varnish'); r3.box(from + PART / 2, 9, -0.06, PART, 40, DEEP * 2, INK.lacquer, 0.05); r3.pop();
      r3.push(); r3.material('brass'); r3.box(part === -1 ? -0.12 : level.width + 0.12, 9, DEEP, 0.16, 40, 0.1, INK.brass, 0.02); r3.pop();
    }
  });
  if (detail > 0) {
    for (let part = Math.floor((x - half * 1.6) / PART); part <= (x + half * 1.6) / PART; part++) r.still(`wall:${part}`, bake, (r3) => wall(r3, part));
    const { hush } = data as ToyLevel;
    // It turns with the music: by the clock of the silence, where one hears it.
    const near = hush?.shown.some(([at]) => Math.abs(at - x) < 30);
    cylinder(r, x, half, still ? 0 : ((near ? state.own[hush!.runs] : state.steps) / 1440) % 1, detail);
    light(r, x, half);
  }
  winder(r, level, state, x, half);
  pendulums(r, level, state, x, half);
  bellows(r, level, state);
  works(r, level, state, x, half);
  let hub: Tray | undefined;
  for (const one of level.movers!) if (isTray(one) && Math.abs(one.x - x) < half + 9 && (!hub || Math.abs(one.x - x) < Math.abs(hub.x - x))) hub = one;
  if (!hub) return;
  const reach = Math.abs(hub.turn);
  r.push(); r.translate(hub.x, hub.y, 0);
  // The ring of the tray, higher behind her than before her.
  r.push(); r.material('brass');
  const at = (i: number) => { const a = (i * Math.PI) / 36; return [Math.cos(a) * reach, Math.sin(a) * hub.high - 0.42, -Math.sin(a) * reach * AROUND] as const; };
  for (let i = 0; i < 72; i++) {
    const [[ax, ay, az], [bx, by, bz]] = [at(i), at(i + 1)];
    const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
    const flatly = Math.hypot(dx, dz);
    r.push(); r.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); r.rotateY(Math.atan2(-dz, dx)); r.rotateZ(Math.atan2(dy, flatly)); r.box(0, 0, 0, Math.hypot(flatly, dy) + 0.03, 0.16, 0.34, INK.brass, 0); r.pop();
  }
  r.pop();
  r.push(); r.material('polish'); r.cylinder(0, -2.4, 0, 2.1, 0.6, INK.edge); r.material('varnish'); r.cylinder(0, -8, 0, 1.7, 11, INK.lacquer); r.pop();
  r.translate(0, -2.1, 0);
  dancer(r, still ? 0.5 : -(goneOf(hub, state) / 60 / hub.every) * Math.PI * 2, still ? 0 : Math.sin(state.steps / 40));
  r.pop();
};

/** When each blade was last trodden: it bends, then trembles. Only for the drawing. */
const trodden = new WeakMap<Mover, number>();

export const mover: Later['mover'] = (r, level, state, one) => {
  placeMover(one, goneOf(one, state), box);
  const [x, y, w, h] = box;
  const middle = x + w / 2;
  if (isDrum(one)) {
    const radius = one.dome;
    r.push(); r.translate(middle, y + h - radius, 0);
    r.push(); r.material('brass'); r.scale(radius, radius, 2.7); r.mesh(disc(), 0, 0, 0, INK.brass); r.pop();
    r.push(); r.material('varnish'); r.scale(radius - 0.32, radius - 0.32, 1); r.mesh(disc(), 0, 0, 0.9, INK.body); r.pop();
    r.rotateZ(((state.steps / 60) * -one.spin) / radius);
    // On its face the notes of its song, on its rim the threads that show it turning.
    r.material('brass');
    for (let i = 0; i < 48; i++) {
      r.push(); r.rotateZ((i * Math.PI) / 24);
      r.box(0, radius + 0.005, 0, 0.1, 0.05, 2.72, i % 4 ? INK.copper : INK.iron, 0);
      if (!(i % 2)) r.box(0, radius - 0.95, 1.42, 0.1, 0.9, 0.05, INK.brass, 0);
      for (let k = 0; k < 3; k++) if (chance(i, k + 5) > 0.45) nail(r, 0, radius - 1.9 - k * 0.8, 1.42, 0.13, INK.stud);
      r.pop();
    }
    r.pop();
    return true;
  }
  if (isPin(level, one)) {
    const [angle, my] = [Math.atan2(y + h / 2 - one.y, middle - one.x), y + h / 2];
    r.push(); r.material('steel'); r.translate(middle, my, 0); r.rotateZ(angle - Math.PI / 2);
    for (const z of [-0.75, 0.75]) { r.cylinder(0, -1.1, z, 0.17, 2, INK.steel); r.cylinder(0, -1.72, z, 0.3, 0.16, INK.iron); }
    r.pop();
    r.push(); r.material('brass'); r.box(middle, my, 0, w, h, DEEP * 1.6, INK.brass, 0.1); r.glow(0.25); r.box(middle, y + h - 0.02, 0, w - 0.16, 0.06, DEEP * 1.5, INK.stripe, 0.02); r.pop();
    return true;
  }
  if (isBlade(one)) {
    const { hero, steps } = state;
    if (Math.abs(hero.x - middle) < w / 2 + 0.6 && hero.vy > 9 && hero.y - y - h < 1.4) { if (steps - (trodden.get(one) ?? -99) > 20 || steps < (trodden.get(one) ?? 0)) trodden.set(one, steps); }
    const since = steps - (trodden.get(one) ?? -999);
    const bend = r.reducedMotion || since < 0 || since > 90 ? 0 : 0.34 * Math.exp(-since / 20) * Math.cos(since / 2.6);
    // Its root is in the brass behind; the longer it is, the higher it throws.
    r.push(); r.material('brass'); r.box(middle, y - 0.35, -DEEP - 0.5, 2.46, 0.9, 0.9, INK.brass, 0.08); nail(r, middle, y - 0.3, -DEEP + 0.02, 0.2, INK.iron); r.box(middle, (y - 10) / 2, -DEEP - 0.6, 0.4, y + 9.4, 0.4, INK.bronze, 0.05); r.pop();
    r.push(); r.translate(middle, y + h / 2, -DEEP - 0.3); r.rotateX(bend);
    const long = 2.3 + one.bounce * 0.35;
    r.push(); r.material('steel'); r.box(0, 0, long / 2, w, 0.16, long, INK.steel, 0.03); r.box(0, -0.16, long - 0.3, w * 0.7, 0.2, 0.5, INK.iron, 0.05); r.pop();
    r.push(); r.glow(0.3 + (since < 24 ? 0.7 * (1 - since / 24) : 0)); r.box(0, 0.09, long / 2 + 0.3, w - 0.3, 0.03, long - 1, INK.stripe, 0); for (let i = 0; i < Math.round(one.bounce) - 1; i++) r.box(0, -0.02, long + 0.01, w - 0.5 - i * 0.34, 0.05, 0.04, INK.lamp, 0); r.pop();
    r.pop();
    if (since < 24) r.halo(middle, y + 0.5, 0.6, 2.4 + since * 0.1, flat(INK.lamp, 0.5 * (1 - since / 24)));
    return true;
  }
  if (isBridge(one)) {
    r.push(); r.material('ceramic'); r.box(middle, y + h / 2, 0, w, h, DEEP * 1.6, INK.pearl, 0.1); r.pop();
    r.push(); r.glow(0.6); r.box(middle, y + h, 0, w - 0.4, 0.05, DEEP * 1.4, INK.lamp, 0); r.pop();
    r.push(); r.material('brass'); for (const side of [-1, 1]) r.box(middle + side * w * 0.34, y - 6, 0, 0.16, 12, 0.16, INK.stud, 0.03); r.pop();
    return true;
  }
  if (isDamper(one)) { // a foot of felt under a block of wood, on its rod
    r.push(); r.material('brass'); r.box(middle, y + h + 6, 0, 0.3, 12, 0.3, INK.stud, 0.05); r.pop();
    r.push(); r.material('varnish', middle); r.box(middle, y + h / 2 + 0.5, 0, w - 0.2, h - 1, DEEP * 1.5, INK.body, 0.2); r.pop();
    r.push(); r.material('brass'); r.box(middle, y + 1, 0, w, 0.18, DEEP * 1.6, INK.brass, 0.04); r.pop();
    r.push(); r.material('felt'); r.box(middle, y + 0.46, 0, w, 0.92, DEEP * 1.6, INK.danger, 0.3); r.pop();
    return true;
  }
  if (isLid(one)) {
    r.push(); r.material('varnish', 2); r.box(middle, y + h / 2 + 0.3, -1.6, w, h - 0.6, 6.4, INK.body, 0.3); r.pop();
    r.push(); r.material('felt'); r.box(middle, y + 0.25, -1.4, w - 0.6, 0.5, 5.8, INK.velvet, 0.15); r.pop();
    r.push(); r.material('brass'); r.box(middle, y + 0.55, 1.62, w + 0.1, 0.16, 0.12, INK.brass, 0.02); r.box(middle, y + h - 0.4, 1.62, w + 0.1, 0.16, 0.12, INK.brass, 0.02); r.pop();
    // The warm light of the workshop, beyond its edge.
    r.push(); r.glow(1); r.box(x + w + 0.12, y + h / 2, 0, 0.1, h, 2.6, INK.lamp, 0); r.pop();
    for (let i = 0; i < 4; i++) r.halo(x + w + 2.4, y - 1 - i * 2, -1.5, 9, flat(INK.lamp, 0.26));
    return true;
  }
  if (isTray(one)) {
    r.push(); r.translate(middle, y + h / 2, depthOf(one, y + h / 2)); r.scale(1, 1, 0.7);
    r.push(); r.material('ceramic'); r.cylinder(0, 0, 0, w / 2, h, INK.pearl); r.glow(0.25); r.cylinder(0, h / 2 - 0.01, 0, w / 2 - 0.14, 0.05, INK.stripe); r.pop();
    r.push(); r.material('brass'); r.cylinder(0, -h / 2 - 0.1, 0, 0.3, 0.2, INK.brass); r.pop();
    r.pop();
    return true;
  }
  return false;
};

export const depth: Later['depth'] = (level, state) => {
  const { hero } = state;
  const one = level.movers?.[hero.rider];
  if (!one || !isTray(one)) return 0;
  placeMover(one, goneOf(one, state), box);
  return depthOf(one, box[1] + box[3] / 2);
};

/** Behind her, the toy is not seen: a lantern through the feathers of her skirt says where it goes, and an arrow over it. */
export const hidden: Later['hidden'] = (r, level, { hero }, z, eye) => {
  if (z > -0.6 || !level.movers?.some((one) => isTray(one) && Math.abs(one.x - hero.x) < 2.7)) return;
  // On the line from the eye to the toy, before all that hides it.
  const near = (2.75 - z) / (eye[2] - z);
  const [x, y] = [hero.x + (eye[0] - hero.x) * near, hero.y + 0.6 + (eye[1] - hero.y - 0.6) * near];
  r.halo(x, y, 2.75, 2.6, flat(INK.lamp, 0.75));
  r.halo(x, y, 2.76, 0.9, flat(INK.white, 0.8));
  r.push(); r.glow(0.8); r.translate(x, y + 1.15, 2.7); r.rotateZ(Math.PI); r.cone(0, 0, 0, 0.2, 0.36, INK.lamp); r.pop();
};
