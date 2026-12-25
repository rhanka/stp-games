/**
 * The bridge of arms, on the scaffold of the third night: the octopus has torn the planks away, and its eight arms are the way. They rise and sink. Under who carries the flame
 * an arm grows hot: it trembles, lets go, and comes back. In later.ts: without it the scaffold is the one of the first night.
 */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Mesh } from '../../gl3d/shapes';
import { tube } from '../../gl3d/surfaces';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import { createState, type Mover, placeMover, readLevel, type State } from '../../platform';
import { createArms, type Pace } from './arms';
import type { Tide } from './beam';
import { type Place, readPlace } from './place';
import { girth } from './reach';
import { comeBack, DT } from './rules';
import { COLUMNS, ROWS, type Screen } from './screens';
import { INK } from './tones';
import { meshOf } from './view3d';
import { QUIET } from './tide';
import { words } from './words';
import { KEEPER, SEA, type World } from './world';

/** As many lamps and flasks as on the scaffold: a round that is kept can be read there. The first arm lies over the planks that are left. */
export const BRIDGE: Screen = {
  id: 'scaffold', gust: 0, crest: 19, arms: [],
  rows: [
    '................',
    '................',
    '................',
    '................',
    '..............*.',
    '..........o.====',
    '................',
    '................',
    '................',
    '.*..............',
    '====............',
    '................',
    '................',
    '................',
    '..............*.',
    '......o.....====',
    '................',
    '................',
    '.S.F............',
    '=========.......',
  ],
};
/** Seconds of a rise and a fall, the same for all, and how far they go. */
const [EVERY, SINKS] = [4.5, 0.5];
/** Its left end, its width, the row of its back when it is high, and its place in the turn: of two that follow, one is high when the other is low. */
const ARMS = [
  [4.4, 3.2, 17.35, 0], [8.4, 2.8, 16, 0.5],
  [8.9, 2.7, 13.45, 0], [6.5, 2.7, 12.2, 0.5], [4.5, 2.4, 10.95, 0],
  [4.8, 2.4, 8.45, 0], [7, 2.4, 7.2, 0.5], [9, 2.6, 5.95, 0],
] as const;
const THICK = 0.3;
export const MOVERS: readonly Mover[] = ARMS.map(([x, w, row, ahead]) => ({ x, y: ROWS - row - THICK, w, h: THICK, path: [[0, -SINKS]], every: EVERY, ahead: ahead * EVERY }));

/**
 * Steps. Who carries the flame stands on it for `hot`; then it trembles for `shakes`, whatever he does, and lets go. It is away for AWAY, and always comes back.
 * Never under 1.2 s of trembling: a child has to see it, then to jump.
 */
export const HEAT: Readonly<Record<Pace, { hot: number; shakes: number }>> = { brise: { hot: 84, shakes: 120 }, 'grand-vent': { hot: 36, shakes: 84 }, tempete: { hot: 43, shakes: 72 } };
export const AWAY = 150;
/** Of them, those that it takes to slip away, and to be back. */
const SLIP = 24;

const places = new Map<Screen, Place>();
export function placeOf(): Place {
  const known = places.get(BRIDGE);
  if (known) return known;
  const read = readPlace(BRIDGE);
  const { id, rows, signs, kinds } = read.level;
  const place = { ...read, level: readLevel({ id, rows, signs, kinds, movers: MOVERS }) };
  places.set(BRIDGE, place);
  return place;
}

/** After each step of the engine. `state.own` holds one number for each arm: 0 at rest, more as it grows hot, below 0 while it is away. Returns the arm that begins to tremble, or -1; `gone` hears one that lets go. */
export function stepArmsOf(state: State, flame: boolean, pace: Pace, gone?: () => void): number {
  const { own, hero } = state;
  const { hot, shakes } = HEAT[pace];
  let begins = -1;
  for (let i = 0; i < MOVERS.length; i++) {
    const on = hero.rider === i && hero.ground;
    const was = own[i] ?? 0;
    if (was < 0) own[i] = was + 1;
    else if (was >= hot) own[i] = was + 1;
    else own[i] = on && flame ? was + 1 : Math.max(0, was - 1);
    if (was < hot && own[i] >= hot) begins = i;
    if (own[i] >= hot + shakes) {
      own[i] = -AWAY;
      gone?.();
    }
    // Nothing is there: the feet go through.
    const { x, w } = MOVERS[i];
    if (own[i] < 0 && hero.x > x - 0.4 && hero.x < x + w + 0.4 && Math.abs(hero.y - topOf(i, state.steps)) < 1) hero.through = 2;
  }
  return begins;
}
const box = [0, 0, 0, 0, 0];
/** Up from the bottom, as in the engine. */
export function topOf(i: number, steps: number): number {
  placeMover(MOVERS[i], steps, box);
  return box[1] + box[3];
}

export function startBridge(world: World): string {
  const place = placeOf();
  const { x, y } = place.level.start;
  const own: Tide = { level: SEA, down: 0, told: false, quiet: QUIET };
  Object.assign(world, { place, state: createState(place.level, KEEPER, world.state.dice), arms: createArms(BRIDGE, world.pace), warm: [], tide: own });
  world.state.own = MOVERS.map(() => 0);
  // The first one shows it over the planks, before anything depends on it.
  if (!world.lit.includes(true)) world.state.own[0] = HEAT[world.pace].hot;
  world.arms.last = { arm: { kind: 'sweep', from: 'left', row: 0, columns: [0, 0], lamp: 0 }, phase: 'gone', time: 0, lasts: 0 };
  if (world.lit.includes(true)) comeBack(world);
  Object.assign(world.keeper, { x: world.state.hero.x ?? x, y: ROWS - (world.state.hero.y ?? y) });
  return words.arms;
}

export function stepBridge(world: World): string {
  if (world.lives <= 0 || world.done >= 0) return '';
  // Who comes back finds them all at rest.
  if (world.news.includes('life') || world.news.includes('splash')) world.state.own.fill(0);
  let said = '';
  world.tide!.quiet -= DT;
  const begins = stepArmsOf(world.state, world.keeper.flame, world.pace, () => world.news.push('loose'));
  if (begins >= 0) {
    world.news.push('sign');
    said = world.state.hero.rider === begins ? words.hot : '';
  }
  // The first arm shows it by itself: what the arms are stays to be read meanwhile.
  // The lives that are left are told first.
  if (world.news.includes('life')) return '';
  return said || (world.news.includes('loose') || begins >= 0 ? (world.tide!.quiet > 0 ? words.arms : words.loose) : '');
}

/** How it is seen: how much it trembles, from 0 to 1, and how far it has slipped away, from 0 to 1. */
export function lookOf(world: World, i: number): { shakes: number; away: number } {
  const heat = world.state.own[i] ?? 0;
  const { hot } = HEAT[world.pace];
  if (world.done >= 0) return { shakes: 0, away: 0 };
  if (heat < 0) return { shakes: 0, away: Math.max(0, Math.min(1, (AWAY + heat) / SLIP, -heat / SLIP)) };
  return { shakes: heat >= hot ? 1 : 0, away: 0 };
}

/** Points along an arm: x, down from its back, z to the player, radius. */
const JOINTS = 44;
const shapes: Float32Array[] = [];
/** From behind the tower, round its side, then flat across; its tip rolls up at the other end. */
function shapeOf(i: number): Float32Array {
  if (shapes[i]) return shapes[i];
  const out = new Float32Array(JOINTS * 4);
  const { x, w } = MOVERS[i];
  const [axis, wide, back] = girth(placeOf());
  const side = x + w / 2 < axis ? -1 : 1;
  const [root, tip] = side < 0 ? [x, x + w] : [x + w, x];
  for (let k = 0; k < JOINTS; k++) {
    const t = k / (JOINTS - 1);
    const thick = 0.44 * (1 - t) ** 0.7 + 0.1;
    // Its way round the tower, then where it carries, then its tip.
    const [comes, lies, curl] = [Math.min(1, t / 0.45), Math.min(1, Math.max(0, (t - 0.45) / 0.4)), Math.max(0, (t - 0.85) / 0.15)];
    const [a, b, c] = [(1 - comes) ** 2, 2 * comes * (1 - comes), comes ** 2];
    const px = a * (axis + side * wide * 0.8) + b * (axis + side * (wide + 2)) + c * root + (tip - root) * lies;
    // Its back is the floor, as wide as it is said; before, it comes from below.
    out.set([px - side * Math.sin(curl * 3.4) * 0.34, thick + 2.2 * (1 - comes) ** 1.5 - 0.5 * (1 - Math.cos(curl * 3)) * 0.5, a * back + b * -2.4 + curl * 0.35, thick], k * 4);
  }
  return (shapes[i] = out);
}
/** Where its shape is now, across, down and back; it trembles as a whole: seen without a colour and without a sound. Null: it is away. */
export function poseOf(world: World, i: number, still: boolean): readonly [x: number, row: number, z: number] | null {
  const { shakes, away } = lookOf(world, i);
  if (away >= 1) return null;
  const side = MOVERS[i].x + MOVERS[i].w / 2 < 8 ? -1 : 1;
  const [dx, dy] = !shakes ? [0, 0] : still ? [0.08, 0] : [0.1 * Math.sin(world.clock * 39), 0.13 * Math.sin(world.clock * 47)];
  return [side * away * 4 + dx, ROWS - topOf(i, world.state.steps) + away * 3 + dy, -away * 3];
}

const X = (x: number) => x - COLUMNS / 2;
/** A dark line round it, in metres. */
const ROUND = 0.09;
let made: { back: Mesh; rim: Mesh; cups: readonly (readonly number[])[]; tip: readonly number[] }[] = [];
const meshes = () => {
  if (!made.length) made = MOVERS.map((_, i) => {
    const shape = shapeOf(i);
    const points = Array.from({ length: JOINTS }, (_, k): Vec3 => [X(shape[k * 4]), -shape[k * 4 + 1], shape[k * 4 + 2]]);
    const sizes = Array.from({ length: JOINTS }, (_, k) => shape[k * 4 + 3]);
    const cups = [];
    // Two rows under its front, where it carries.
    for (let k = 18; k < JOINTS - 1; k += 2) cups.push([points[k][0], points[k][1] - sizes[k] * (k % 4 ? 0.8 : 0.35), points[k][2] + sizes[k] * (k % 4 ? 0.6 : 0.92), sizes[k] * 0.4, k % 4 ? 0.95 : 0.4]);
    return { back: tube(points, sizes, 10), rim: tube(points.map(([x, y, z]): Vec3 => [-x, y, z]), sizes.map((one) => one + ROUND), 6), cups, tip: [...points[JOINTS - 1], sizes[JOINTS - 1]] };
  });
  return made;
};
const EDGE: Color = [0.045, 0.008, 0.035, 1];
const BACK: Color = [INK.arm[0] * 1.05, INK.arm[1] * 1.1, INK.arm[2] * 1.1, 1];

export function drawBridge(r3: Renderer3D, world: World): void {
  const still = r3.reducedMotion;
  const { bead, cup } = meshOf();
  for (let i = 0; i < MOVERS.length; i++) {
    const pose = poseOf(world, i, still);
    if (!pose) continue;
    const { back, rim, cups, tip } = meshes()[i];
    r3.push();
    r3.translate(pose[0], ROWS - pose[1], pose[2]);
    // Round it, a little larger and turned inside out by its mirror: only its far side is drawn, so its border is seen.
    r3.push();
    r3.scale(-1, 1, 1);
    r3.material('matte');
    r3.mesh(rim, 0, 0, 0, EDGE);
    r3.pop();
    r3.material('enamel');
    r3.glow(0.36);
    r3.mesh(back, 0, 0, 0, BACK);
    r3.push();
    r3.translate(tip[0], tip[1], tip[2]);
    r3.scale(tip[3]);
    r3.mesh(bead, 0, 0, 0, BACK);
    r3.pop();
    for (const [x, y, z, size, down] of cups) {
      r3.push();
      r3.translate(x, y, z);
      r3.rotateX(Math.PI / 2 + down);
      r3.scale(size);
      r3.mesh(cup, 0, 0, 0, INK.armPale);
      r3.pop();
    }
    r3.glow(0);
    r3.pop();
    if (!lookOf(world, i).shakes) continue;
    // Drops shaken off, steam from under the feet, and the mark of a sign.
    const { x, w } = MOVERS[i];
    const y = topOf(i, world.state.steps);
    r3.push();
    r3.material('water', i);
    for (let k = 0; k < 14; k++) {
      const part = still ? (k * 0.31) % 1 : (world.clock * (k % 2 ? 1.9 : 0.9) + k * 0.31) % 1;
      const at = X(x + ((k * 0.618) % 1) * w);
      if (!(k % 2)) { r3.halo(at, y + 0.15 + part * 1.3, 0.6, 0.7 + part, withAlpha(INK.foam, 0.62 * (1 - part))); continue; }
      r3.push();
      r3.translate(at, y - 0.6 - part * 1.4, 0.5);
      r3.scale(0.07);
      r3.mesh(bead, 0, 0, 0, INK.foam);
      r3.pop();
    }
    r3.pop();
    r3.push();
    r3.translate(X(x + w / 2), y - 1.25, 0.9);
    r3.scale(1, 1, 0.2);
    r3.glow(0.9);
    r3.cone(0, 0, 0, 0.5, 0.85, INK.sign);
    r3.glow(0);
    r3.box(0, -0.05, 0.55, 0.1, 0.3, 0.9, INK.outline, 0);
    r3.box(0, -0.29, 0.55, 0.1, 0.1, 0.9, INK.outline, 0);
    r3.pop();
  }
}

/** The same in the flat view: `X` and `Y` put a place of the table in the box. `behind`: only what is behind the tower, before that one is drawn. */
export function flatBridge(r: Renderer, world: World, X: (x: number) => number, Y: (y: number) => number, unit: number, behind = false): void {
  const still = r.reducedMotion;
  for (let i = 0; i < MOVERS.length; i++) {
    const pose = poseOf(world, i, still);
    if (!pose) continue;
    const reach = shapeOf(i);
    const at = (k: number, down = 0) => [X(reach[k * 4] + pose[0]), Y(reach[k * 4 + 1] + pose[1] + down)] as const;
    // Where it is the farthest to the side: until there it is drawn before the tower, which hides it, and from there over it.
    let side = 1;
    while (Math.abs(reach[side * 4 + 4] - 8) > Math.abs(reach[side * 4] - 8)) side++;
    for (const [more, color] of [[4, INK.outline], [0, INK.arm]] as const) for (let k = behind ? 1 : side + (more ? 2 : 0); k < (behind ? side + 4 : JOINTS); k++) r.line(...at(k - 1), ...at(k), reach[k * 4 + 3] * 2 * unit + more, color);
    if (behind) continue;
    for (let k = 14; k < JOINTS; k += 2) r.circle(...at(k, reach[k * 4 + 3] * 0.45), reach[k * 4 + 3] * 0.36 * unit, INK.armPale);
    if (!lookOf(world, i).shakes) continue;
    const { x, w } = MOVERS[i];
    const row = ROWS - topOf(i, world.state.steps);
    for (let k = 0; k < 12; k++) {
      const part = still ? (k * 0.31) % 1 : (world.clock * 1.5 + k * 0.31) % 1;
      r.circle(X(x + ((k * 0.618) % 1) * w), Y(k % 2 ? row + 0.7 + part * 1.3 : row - 0.1 - part * 1.1), k % 2 ? 2 : 2 + 3 * part, INK.foam, k % 2 ? undefined : { stroke: 1.4 });
    }
    const [mx, my, k] = [X(x + w / 2), Y(row + 1.35), Math.max(1, unit / 23)];
    r.poly([mx, my - 13 * k, mx + 13 * k, my + 10 * k, mx - 13 * k, my + 10 * k], INK.outline);
    r.poly([mx, my - 10 * k, mx + 10 * k, my + 8 * k, mx - 10 * k, my + 8 * k], INK.sign);
    r.rect(mx - 1.3 * k, my - 4 * k, 2.6 * k, 7 * k, INK.outline);
    r.circle(mx, my + 5.2 * k, 1.5 * k, INK.outline);
  }
}
