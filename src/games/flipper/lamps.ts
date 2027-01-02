/** The lamps in the floor: section 7.3 of docs/PINBALL.md. The flat view and the one in 3D use the same places. */
import type { Color } from '../../gl/types';
import { INSTANCE_FLOATS as FLOATS, type Scene } from '../../gl3d/scene';
import { type Mesh, plate } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { arcOf, cutOf, dim, hex, type Pen, PLATE, times, topOf, TURN } from './kit';
import { soup } from '../../gl3d/surfaces';
import { breath, left, TIME } from './motion';
import { CLEAR } from './order3d';
import { AXIS, PIVOT, type World } from './physics';
import { chainId, isWay, middle, type Round } from './rules';
import type { Colors, TableView } from './scenes/types';
import type { Place } from './tables/types';

/** Discs on each other, flat, of radius 1 at most. */
function veils(sides: number, rings: number): Mesh {
  const points: number[] = [];
  const indices: number[] = [];
  for (let k = 0; k < rings; k++) for (let i = 0; i < sides; i++) {
    const [a, radius] = [(-i * TURN) / sides, 1 - k / rings];
    points.push(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    if (i > 1) indices.push(k * sides, k * sides + i - 1, k * sides + i);
  }
  return soup(points, points.map((_, axis) => (axis % 3 === 1 ? 1 : 0)), indices);
}
/** How much of the floor they cover, one by one. */
const covered = (sides: number, rings: number) => times(rings, (k) => (1 - k / rings) ** 2).reduce((sum, area) => sum + area) * (sides / 2) * Math.sin(TURN / sides);
/**
 * A glow that also shows on a light floor, where a halo adds nothing: for the lamps and the trail. For each cut, one mesh for every round: 84, 40 and
 * 24 triangles, more than twenty times in a busy picture. `strong`: multiplies its alpha, so that fewer discs give as much light.
 */
export const VEILS = ([[16, 6], [12, 4], [10, 3]] as const).map(([sides, rings]) => ({ mesh: veils(sides, rings), strong: covered(16, 6) / covered(sides, rings) }));

export const STORY: readonly Place[] = [[-1.3, 14.15], [-0.7, 13.98], [-0.1, 13.98], [0.5, 14.15]];
/** On the plate of the near end. */
export const SAVER: Place = [-0.4, 21.1];
export const LANES: readonly (readonly [id: string, at: Place])[] = [['inL', [-3.77, 14.75]], ['inR', [2.97, 14.75]]];

export interface Arrow { x: number; z: number; dx: number; dz: number }
/** Place and direction of the arrow of a goal: 1.3 units before it, on the line from the flippers. `goal`: the part to shoot at. */
export function arrowAt(world: World, goal: string): Arrow {
  const to = middle(world, goal);
  const [x, z] = [to.x - AXIS, to.z - PIVOT.z];
  const length = Math.sqrt(x * x + z * z) || 1;
  const [dx, dz] = [x / length, z / length];
  return { x: to.x - 1.3 * dx, z: to.z - 1.3 * dz, dx, dz };
}

/** Darker than they look: the sun is on them, and too much light would turn them pale. Then as they look, for a device without lights. */
const [SUNNY, BARE] = [true, false].map((sun) => {
  const paint = (color: string, light: number) => (sun ? dim(hex(color), light) : hex(color));
  return { AMBER: paint('ffe600', 0.36), GREEN: paint('1fc26a', 0.4), ORANGE: paint('ffa02a', 0.45), BLUE: paint('35b2e0', 0.45), VIOLET: paint('b05cff', 0.42) };
});
const TICK = hex('fffaf0');
const GLASS_DARK = hex('2a1710');

/** Half-size 1, along -z: the way of the shot. */
const ARROW: readonly Place[] = [[0, 1.15], [0.95, 0.05], [0.42, 0.05], [0.42, -0.95], [-0.42, -0.95], [-0.42, 0.05], [-0.95, 0.05]];
/** Of `count` corners. */
const disc = (count: number) => arcOf([0, 0], 1, 0, 360 - 360 / count, count - 1);
const SIZE = 0.34;
/** Lit glass, made once for every round: one mesh for the arrows, so one call. Their dark edge is the same one, larger. */
const GLASS = topOf(plate(ARROW.map(([x, z]) => [x * SIZE * 0.84, z * SIZE * 0.84]), 0.02, 0));
const EDGE = 1.2 / 0.84;

/** How bright each lamp of the floor is lit, and how far its light goes. */
const LIT = 0.3;
const HALO = 3.1;

/**
 * A lamp may stand where balls roll: its light would come before a ball that hides it. So the light of a lamp behind a ball comes to the middle of the ball at
 * most, that of a lamp in the ball stays in its place, and only in front of the ball does it come out again. What it leaves out of `CLEAR` is its `phase`,
 * read by order3d.ts. All that a frame has drawn is there: a ball is what has the seed of `steelSeed`.
 */
export function hold({ batches, camera }: Pick<Scene, 'batches' | 'camera'>) {
  if (!camera) return;
  const { view } = camera.views[0];
  const { data: lights, count } = batches.find(({ shape }) => shape === 'shadow')!;
  for (const { mesh, data, count: balls } of batches) for (let b = 0; mesh && b < balls * FLOATS; b += FLOATS) for (let i = 0; i < count * FLOATS; i += FLOATS) {
    if (data[b + 21] < 32768 || lights[i + 23] !== 2) continue;
    let x = 0;
    let y = 0;
    let nearer = 0;
    for (let k = 0; k < 12; k += 4) {
      const way = data[b + k + 3] - lights[i + k + 3];
      x += view[k] * way;
      y += view[k + 1] * way;
      nearer += view[k + 2] * way;
    }
    const size = lights[i + 12];
    // Beside the ball the light has its whole way again. `data[b]` is the radius.
    const way = Math.max(0, nearer, -nearer - data[b]) + Math.max(0, Math.hypot(x, y) - size / 2 - data[b]);
    lights[i + 21] = Math.max(lights[i + 21], Math.min(size, CLEAR) - way);
  }
}

export type ArrowKind = 'goal' | 'treasure' | 'blue';

/** Fills `out` with up to 5 lit arrows: active goals, then the treasure, then steady blue open ways while a chain runs. */
export function arrowState(world: World, round: Round, out: Map<string, ArrowKind>): void {
  out.clear();
  if (round.over || (round.told && !round.loose && round.final <= 0)) return;
  const { byId, parts } = world;
  for (let i = 0; i < round.left.length && out.size < 5; i++) {
    const g = round.left[i];
    const id = g.by ?? g.id;
    if (g.count > 0 && round.wants(g.id) && !byId[id].def.floor) out.set(id, 'goal');
  }
  if (round.loose) {
    const t = round.treasure;
    if (t && out.size < 5 && !out.has(t) && !byId[t].def.floor) out.set(t, 'treasure');
    return;
  }
  if (round.window <= 0) return;
  for (let i = 0; i < parts.length && out.size < 5; i++) {
    const p = parts[i];
    if (isWay(p) && round.sim.on[p.index] && chainId(p) !== round.last && !out.has(p.id) && !(p.def.swap && out.has(p.def.swap))) out.set(p.id, 'blue');
  }
}

export function createLamps(world: World, round: Round, { brass, quiet, arrowGlow = 1, goalLight = 1 }: Colors) {
  const { table, byId } = world;
  /** Every story goal way and every open floor way, once. */
  const ways = [
    ...new Set([...table.story.flatMap(({ goals }) => goals.map(({ id, by }) => by ?? id)), ...world.parts.filter(isWay).map((p) => p.id)]),
  ].filter((id) => !byId[id].def.floor);
  const arrows = ways.map((id) => ({ id, ...arrowAt(world, id) }));
  /** Smaller where two of them are close to each other. */
  const sizes = arrows.map((a) => (arrows.some((b) => b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 0.95) ? 0.23 : SIZE));
  const turns = arrows.map(({ dx, dz }) => Math.atan2(-dx, -dz));
  const halo: [number, number, number, number] = [0, 0, 0, 0];
  const litArrows = new Map<string, ArrowKind>();

  const shine = (r: Renderer3D, x: number, z: number, size: number, color: Color, on: number) => {
    if (on <= 0.02) return;
    for (let i = 0; i < 3; i++) halo[i] = color[i];
    const { mesh, strong } = VEILS[cutOf(r.level)];
    halo[3] = 0.12 * on * strong;
    r.push();
    r.translate(x, 0.07, z);
    r.scale(size * HALO, 1, size * HALO);
    r.material('matte');
    r.glow(0.4);
    r.mesh(mesh, 0, 0, 0, halo);
    r.pop();
  };
  const lit = (r: Renderer3D, [x, z]: Place, radius: number, color: Color, on: number, high = 0) => {
    if (on <= 0.02) return;
    r.push();
    r.translate(0, high, 0);
    r.push();
    r.glow(LIT * on);
    r.cylinder(x, 0.04, z, radius * 0.84, 0.02, color);
    r.pop();
    shine(r, x, z, radius, color, on);
    r.pop();
  };
  const stroke = (r: Renderer3D, x: number, z: number, long: number, thick: number, turn: number) => {
    r.push();
    r.translate(x, 0.07, z);
    r.rotateY(turn);
    r.box(0, 0, 0, long, 0.02, thick, TICK);
    r.pop();
  };
  const tick = (r: Renderer3D, x: number, z: number, size: number) => {
    r.push();
    r.glow(0.4);
    stroke(r, x - 0.6 * size, z + 0.3 * size, 1.15 * size, 0.4 * size, -Math.PI / 4);
    stroke(r, x + 0.35 * size, z, 1.95 * size, 0.4 * size, 0.82);
    r.pop();
  };

  return {
    /** Rings of brass, dark rings and dark glasses. */
    still(w: Pen) {
      const DISC = disc(w.few(20));
      // In the simplest drawing the upper side alone: a flat socket of 0.02 units is half a pixel thick on a phone.
      const slab = (outline: readonly Place[], y: number, height: number, bevel: number) => w.slab(outline, y, height, bevel, w.cut > 1 ? 0.5 : undefined);
      const ring = (outline: readonly Place[], x: number, z: number, radius: number, turn: number, color: Color, high = 0) => {
        const grown = (k: number) => outline.map(([a, b]): Place => [a * radius * k, -b * radius * k]);
        w.at(x, high, z, () => {
          w.use('brass', brass, 1);
          slab(grown(1.17), 0.012, 0.02, 0.006);
          w.use('glass', GLASS_DARK, 2);
          slab(grown(1.06), 0.02, 0.02, 0.006);
          w.use('glass', color, 2);
          slab(grown(0.84), 0.028, 0.02, 0.006);
        }, turn);
      };
      arrows.forEach(({ x, z }, i) => ring(ARROW, x, z, sizes[i], turns[i], quiet));
      for (const [x, z] of STORY) ring(DISC, x, z, 0.21, 0, hex('6f757c'));
      for (const [, [x, z]] of LANES) ring(DISC, x, z, 0.19, 0, hex('1d4c5c'));
      ring(DISC, ...SAVER, 0.26, 0, hex('6a3a1c'), PLATE);
    },
    /** `lost`: from 0 to 1 once the last ball is gone. */
    draw(r: Renderer3D, view: TableView, calm: boolean, lost: number) {
      const strong = 1 - 0.6 * lost;
      const { AMBER, GREEN, ORANGE, BLUE, VIOLET } = r.level === 'plain' ? BARE : SUNNY;
      const pulse = calm ? 1 : breath(view.time);
      const beat = calm ? 1 : 0.55 + 0.45 * Math.cos((2 * Math.PI * view.time) / 0.6);
      r.push();
      r.material('matte');
      for (let i = 0; i < STORY.length; i++) {
        const done = round.told || i < round.step;
        // The four of them light in a wave at the end of the story.
        const wave = round.told && !calm ? 0.5 + 0.5 * left(Math.abs(view.told - 0.3 - i * 0.2), 0.3) : 0.8;
        if (done) lit(r, STORY[i], 0.21, GREEN, wave * strong);
        else if (i === round.step) lit(r, STORY[i], 0.21, AMBER, pulse * strong);
        if (done) tick(r, STORY[i][0], STORY[i][1], 0.1);
      }
      // It blinks slowly in the last two seconds.
      if (round.save > 0 && !round.over) {
        lit(r, SAVER, 0.26, ORANGE, (calm || round.save > 2 || round.save % 1 < 0.5 ? 0.85 : 0.1) * strong, PLATE);
      }
      for (const [id, at] of LANES) lit(r, at, 0.19, BLUE, left(view.age(id), TIME.lamp) * strong);
      arrowState(world, round, litArrows);
      for (let i = 0; i < arrows.length; i++) {
        const { id, x, z } = arrows[i];
        const state = litArrows.get(id);
        const green = left(view.reached(id), TIME.reached);
        if (!state && green <= 0) continue;
        const wanted = state === 'goal';
        const treasure = id === round.treasure && (wanted || state === 'treasure');
        const blue = state === 'blue';
        const color = wanted ? AMBER : treasure ? VIOLET : blue ? BLUE : GREEN;
        const on = (wanted ? pulse : treasure ? beat : blue ? 0.85 : green) * strong;
        const grow = (sizes[i] / SIZE) * (wanted || treasure ? 1.25 : 1);
        r.push();
        r.translate(x, 0.04, z);
        r.rotateY(turns[i]);
        r.rotateX(-Math.PI / 2);
        r.scale(grow, grow, 1);
        r.push();
        r.scale(EDGE, EDGE, 1);
        r.mesh(GLASS, 0, 0, 0, GLASS_DARK);
        r.pop();
        r.glow(LIT * on * (wanted ? goalLight : 1));
        r.mesh(GLASS, 0, 0, 0.012, color);
        r.pop();
        if (treasure) {
          for (let k = 0; k < 3; k++) halo[k] = VIOLET[k];
          halo[3] = (calm ? 0.85 : 0.7 * beat) * strong;
          r.halo(x, 0.07, z, sizes[i] * 2.2 * HALO, halo, true);
          if (calm) {
            halo[3] = 0.55 * strong;
            r.halo(x, 0.07, z, sizes[i] * 2.9 * HALO, halo, true);
          }
        } else if (!blue) shine(r, x, z, sizes[i] * arrowGlow, color, on);
      }
      r.pop();
    },
  };
}
