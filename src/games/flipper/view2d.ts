/**
 * The table seen from above, flat. What is seen is what is hit: every wall comes from the solids of `compile`. The view reads the round after each
 * update and never changes it. Sections 3.3 and 7.3 of docs/PINBALL.md.
 */
import type { Color, Renderer } from '../../gl/types';
import { type Brush, FLAT_TOOLS, type FlatTable, type FlatTools, type FlatView } from './flat';
import { hex } from './kit';
import {
  ARC, AXIS, BALL, type Ball, DISC, type Flipper, GATE, LOWER, mirror, PIVOT, type Rail, radians, SIDES, sincos, type Solid, THICK,
} from './physics';
import { type Arrow, arrowAt, type ArrowKind, arrowState, LANES, SAVER, STORY } from './lamps';
import { ENDED } from './motion';
import { ORIGIN, UNIT } from './place';
import { leftOf, riding, type Round } from './rules';
import type { Place } from './tables/types';

const TO_DO = hex('ffc400');
const BLUE = hex('35b2e0');
const VIOLET = hex('b05cff');
const DONE = hex('2fae66');
const TO_COME = hex('d9e2ea');
const SAVED = hex('ff9a4a');
const DARK = hex('20160e');
const WHITE = hex('ffffff');
const STEEL = hex('dfe6ee');
/** In the evening the lamp of the room is weaker than the window of the day, as for the flat boards of src/gl/wood.ts. What is around the table is out of its light. */
const NIGHT = hex('140700');
const DUSK = 0.2;
const AROUND = 0.5;

/** Seconds of each motion: section 7.4. */
const HIT = 0.16;
const LAMP = 0.25;
const REACHED = 0.4;
const PUSH = 0.18;
/** The trail: speed that asks for it, places kept, updates between two of them. */
const FAST = 22;
const TRAIL = 8;

export interface View2D {
  /** Reads what has just happened: after each update of the round. */
  see(): void;
  update(dt: number): void;
  /** The table has been pushed. */
  push(dx: number, dz: number): void;
  /** `pull`: 0 to 1 while the launcher is pulled. */
  render(r: Renderer, pull: number | null): void;
}

/** For a table that nobody has drawn yet; the others change what they need. */
const PLAIN: FlatTable = {
  far: hex('5f8fa8'), around: hex('cfd6d8'), floor: hex('f1e7cf'), ink: hex('2b2118'), frame: hex('4f3a2c'), trim: hex('dba94e'), shoulder: hex('7a5a44'),
  wall: hex('8a6042'), target: hex('d98f2a'), drop: hex('a86f1c'), door: hex('8c49a3'), bumper: hex('c75a34'), bumperTop: hex('f7d9a8'), sling: hex('1f6f78'),
  flipper: hex('2f63b8'), band: hex('fff4dc'), ramp: hex('3f86bd'), wire: hex('b8862f'), hole: hex('16202c'), spot: hex('f0cf62'), zone: hex('8fcfda'),
  trail: hex('ffb347'),
};

/** `extra`: what the table adds, or the function that makes it with the tools of flat.ts. */
export function createView2D(round: Round, extra: Partial<FlatTable> | ((tools: FlatTools) => Partial<FlatTable>) = {}): View2D {
  const look: FlatTable = { ...PLAIN, ...(typeof extra === 'function' ? extra(FLAT_TOOLS) : extra) };
  const { sim } = round;
  const { world } = sim;
  const { table, parts, solids, byId } = world;
  /** For each part: 1 when it is hit, then down to 0. */
  const flash = parts.map(() => 0);
  /** For each part: seconds since something came to it, as in the view in 3D. */
  const ages = parts.map(() => ENDED);
  const reached = parts.map(() => ENDED);
  const rings: { x: number; z: number; age: number }[] = [];
  const trail: { x: number; z: number }[] = [];
  /** Places of the trail that wait to be used again. */
  const spare: { x: number; z: number }[] = [];
  const shake = { dx: 0, dz: 0, left: 0 };
  let time = 0;
  /** Seconds since the story was told, or -1. */
  let told = -1;
  /** Seconds since the step began. */
  let since = ENDED;
  let calm = false;
  /** How far the lamps have gone down once the last ball is lost. */
  let dim = 0;
  let lead: Ball | null = null;
  let trailBall: Ball | null = null;

  const view: FlatView = {
    hit: (id) => flash[byId[id].index],
    on: (id) => sim.on[byId[id].index],
    pace: world.level.pace, ball: () => sim.balls[0], balls: sim.balls,
    wide: false, carrier: 0, time: 0, step: 0, since: ENDED, told: -1,
    age: (id) => (calm ? ENDED : ages[byId[id].index]),
    reached: (id) => (calm ? ENDED : reached[byId[id].index]),
    left: (goal) => leftOf(round, goal),
    riding: (rail) => riding(sim, rail),
  };

  /** Where a part is, without its `aim`. For a ride, where it begins. */
  const centres = parts.map(({ def: { at, p, mouth, path } }): Place => {
    if (at) return at;
    if (!p && !mouth) return path ? [path[0][0], path[0][2]] : [0, 0];
    const [a, b] = (p ?? mouth)!;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  });
  const centre = (id: string): Place => centres[byId[id].index];

  // Colours made in a frame are written in the same arrays at the next one.
  const inks: [number, number, number, number][] = [];
  let used = 0;
  const mix = (from: Color, to: Color, amount: number): Color => {
    if (used === inks.length) inks.push([0, 0, 0, 0]);
    const ink = inks[used++];
    for (let i = 0; i < 4; i++) ink[i] = from[i] + (to[i] - from[i]) * amount;
    return ink;
  };
  const withAlpha = (color: Color, alpha: number): Color => {
    const ink = mix(color, color, 0) as [number, number, number, number];
    ink[3] = alpha;
    return ink;
  };

  // The brush. The shapes of a push move together.
  let r: Renderer;
  let ox: number = ORIGIN.x;
  let oy: number = ORIGIN.y;
  /** How much of the light of the day is missing: nothing for a lamp. */
  let shade = 0;
  const seen = (color: Color, missing = shade): Color => {
    if (missing === 0) return color;
    const ink = mix(color, NIGHT, missing) as [number, number, number, number];
    ink[3] = color[3];
    return ink;
  };
  const scratch: number[] = [];
  /** Corners of a shape that moves, before the brush places them. */
  const corners: number[] = [];
  const turned: [number, number] = [0, 0];
  const b: Brush = {
    mix, withAlpha,
    disc: (x, z, radius, color, stroke) => r.circle(ox + UNIT * x, oy + UNIT * z, UNIT * radius, seen(color), stroke ? { stroke: UNIT * stroke } : undefined),
    line: (x1, z1, x2, z2, width, color) => r.line(ox + UNIT * x1, oy + UNIT * z1, ox + UNIT * x2, oy + UNIT * z2, UNIT * width, seen(color)),
    poly(points, color) {
      scratch.length = points.length;
      for (let i = 0; i < points.length; i++) scratch[i] = (i % 2 ? oy : ox) + UNIT * points[i];
      r.poly(scratch, seen(color));
    },
  };

  // Shapes made once.
  /** Lines of an arc of a solid. */
  const arcLines = new Map<Solid, Place[]>();
  for (const s of solids) if (s.k === ARC) arcLines.set(s, arcPoints(s));
  const pocketOf = (m: (p: Place) => Place) => {
    const { c, r: radius, a } = SIDES.left;
    const from = m === mirror ? a[0] : table.sides.from ?? a[0];
    return Array.from({ length: 9 }, (_, i): Place => {
      const [s, k] = sincos(radians(from + ((a[1] - from) * i) / 8));
      return m([c[0] + k * radius, c[1] - s * radius]);
    });
  };
  const halves = [(p: Place) => p, mirror].map((m) => ({
    pocket: pocketOf(m).slice(1).map((to, i) => [...m([-5, 12.95]), ...pocketOf(m)[i], ...to]),
    shoulders: [[[-5, 12.7], [-4.25, 13.2], [-4.25, 16.65], [-5, 16.65]], [[-5, 16.65], [-4.25, 16.65], [-3.32, 18.33], [-3.5, 18.7], [-5, 19.2]]].map((points) => points.flatMap(([x, z]) => m([x, z]))),
    sling: LOWER.sling.map(m).flat(),
  }));
  const ribbons = new Map(world.rails.map((rail) => [rail, ribbonOf(rail)]));

  const FRAME = ([[0.56, look.ink], [0.5, look.frame], [0.28, look.trim], [0.22, look.frame], [0.05, look.ink], [0, look.floor]] as const).map(([grow, color]) =>
    ({ radius: 5 + grow, sides: [-5 - grow, 5, 5 + grow, 5, 5 + grow, 21.4 + grow, -5 - grow, 21.4 + grow], color }));
  const APRON = [[-5, 19.2, -3.7, 19.2, -1.9, 21.4, -5, 21.4], [4.2, 19.2, 2.9, 19.2, 1.1, 21.4, 4.2, 21.4], [-2.48, 20.7, 1.68, 20.7, 1.1, 21.4, -1.9, 21.4]];
  /** The arrow of each goal of a step: made again only when the goals change. */
  const arrows = new Map<string, Arrow>();
  const arrowOf = (id: string) => {
    let made = arrows.get(id);
    if (!made) arrows.set(id, (made = arrowAt(world, id)));
    return made;
  };
  const litArrows = new Map<string, ArrowKind>();
  let pulse = 1;
  let beat = 1;
  const drawArrow = (state: ArrowKind, id: string) => {
    const { x, z, dx, dz } = arrowOf(id);
    const goal = state === 'goal';
    const treasure = id === round.treasure && (goal || state === 'treasure');
    if (treasure) {
      b.disc(x, z, 1.35, withAlpha(VIOLET, 0.32 * beat));
      b.disc(x, z, 1.35, withAlpha(VIOLET, 0.85 * beat), 0.11);
      if (calm) b.disc(x, z, 1.75, withAlpha(VIOLET, 0.75), 0.09);
    }
    const size = goal || treasure ? 1 : 0.88;
    arrow(x, z, dx, dz, size * 1.3, DARK);
    arrow(x, z, dx, dz, size, lit(goal ? TO_DO : treasure ? VIOLET : BLUE, goal ? pulse : treasure ? beat : 1));
  };
  const LANE_LAMP = hex('6fc3d8');

  const lamps = () => 1 - 0.6 * dim;
  const lit = (color: Color, share = 1) => mix(mix(DARK, color, 0.25), color, share * lamps());

  function floorAndFrame() {
    const evening = shade;
    if (evening > 0) shade = AROUND;
    r.clear(seen(look.around));
    r.rect(0, 0, r.width, ORIGIN.y + UNIT * 5, seen(look.far));
    look.behind?.(b, view);
    shade = evening;
    for (const { radius, sides, color } of FRAME) {
      b.disc(0, 5, radius, color);
      b.poly(sides, color);
    }
    look.ground?.(b, view);
    for (const { pocket, shoulders, sling } of halves) {
      for (const points of pocket) b.poly(points, look.shoulder);
      for (const points of shoulders) b.poly(points, look.shoulder);
      b.poly(sling, look.sling);
    }
  }
  /** The plate of the near end, over a ball that is lost, with those that wait on the left and the lamp of the saver. */
  function plate(still: boolean) {
    for (const points of APRON) b.poly(points, look.shoulder);
    for (let i = 0; i < round.balls - 1; i++) ball(-4.62 + 0.62 * i, 20.95, 0.24);
    const evening = shade;
    shade = 0;
    if (round.save > 0 && !round.over) {
      lamp(SAVER, 0.26, lit(SAVED, still || round.save > 2 || round.save % 1 < 0.5 ? 1 : 0.2));
    }
    else lamp(SAVER, 0.26, lit(TO_COME, 0.2));
    shade = evening;
  }

  function lane(pull: number) {
    const head = 20.62 + 0.62 * pull;
    b.line(4.6, head, 4.6, 21.4, 0.16, look.ink);
    for (let i = 0; i < 4; i++) {
      const z = head + 0.12 + ((21.32 - head - 0.12) * i) / 3;
      b.line(4.36, z, 4.84, z - 0.06, 0.07, look.trim);
    }
    b.line(4.32, head, 4.88, head, 0.14, look.trim);
  }

  function lights(still: boolean) {
    pulse = still ? 1 : 0.85 + 0.15 * wave(time / 1.2);
    beat = still ? 1 : 0.55 + 0.45 * wave(time / 0.6);
    for (let i = 0; i < STORY.length; i++) {
      const done = round.told || i < round.step;
      lamp(STORY[i], 0.21, done ? lit(DONE) : i === round.step ? lit(TO_DO, pulse) : lit(TO_COME, 0.75));
      if (done) tick(STORY[i][0], STORY[i][1], 0.13, WHITE);
    }
    for (const [id, at] of LANES) lamp(at, 0.19, lit(LANE_LAMP, still ? 0.3 : 0.3 + 0.7 * view.hit(id)));
    // Goals breathe amber; other open ways stay steady blue during a chain.
    arrowState(world, round, litArrows);
    litArrows.forEach(drawArrow);
  }
  /** A brass ring, a dark ring, a glass. */
  function lamp([x, z]: Place, radius: number, color: Color) {
    b.disc(x, z, radius + 0.1, look.trim);
    b.disc(x, z, radius + 0.05, DARK);
    b.disc(x, z, radius, color);
  }
  function arrow(x: number, z: number, dx: number, dz: number, size: number, color: Color) {
    const head = 0.42 * size;
    const back = size > 1 ? 0.08 : 0;
    const at = (along: number, across: number) => {
      corners.push(x + dx * along - dz * across, z + dz * along + dx * across);
    };
    corners.length = 0;
    at(0.5 + back * 1.6, 0);
    at(0 - back, head + back);
    at(0 - back, -head - back);
    b.poly(corners, color);
    corners.length = 0;
    at(0, 0.19 * size);
    at(0, -0.19 * size);
    at(-0.42 - back, -0.19 * size);
    at(-0.42 - back, 0.19 * size);
    b.poly(corners, color);
  }
  function tick(x: number, z: number, size: number, color: Color) {
    b.line(x - size, z, x - size * 0.3, z + size * 0.7, size * 0.5, color);
    b.line(x - size * 0.3, z + size * 0.7, x + size, z - size * 0.7, size * 0.5, color);
  }

  /** What lies flat on a floor, then what stands on it. */
  function partsOf(floor: number) {
    for (const zone of world.zones) if (zone.floor === floor && sim.on[zone.part.index]) b.disc(zone.x, zone.z, zone.r, withAlpha(look.zone, 0.35 * look.zone[3]));
    for (const spot of world.spots) {
      if (spot.floor !== floor || !sim.on[spot.part.index]) continue;
      b.disc(spot.x, spot.z, spot.r + 0.06, look.ink);
      b.disc(spot.x, spot.z, spot.r, mix(look.spot, WHITE, 0.5 * flash[spot.part.index]));
    }
    for (const line of world.lines) {
      if (line.floor !== floor || line.rail || line.part.id === 'inL' || line.part.id === 'inR') continue;
      const color = line.part.kind === 'spinner' ? look.trim : withAlpha(look.ink, 0.3);
      if (line.part.kind === 'spinner') {
        if (floor > 0) spinner(line.a, line.b, sim.turns[line.part.index]); // on the first floor it hangs over the ball
      } else for (let i = 0.5; i < 5; i++) b.disc(line.a[0] + ((line.b[0] - line.a[0]) * i) / 5, line.a[1] + ((line.b[1] - line.a[1]) * i) / 5, 0.07, color);
    }
    for (const hole of world.holes) {
      if (hole.floor !== floor || !sim.on[hole.part.index]) continue;
      b.disc(hole.x, hole.z, hole.r + 0.08, look.ink);
      b.disc(hole.x, hole.z, hole.r, look.hole);
    }
    for (const s of solids) if (s.floor === floor) solid(s);
  }
  /** A wheel over its lane, seen from above: its plate gets thin as it turns. */
  function spinner(from: Place, to: Place, turns: number) {
    sincos(2 * Math.PI * (turns % 1), turned);
    const half = 0.08 + 0.22 * Math.abs(turned[1]);
    quad(from[0] + 0.15, from[1] - half, to[0] - 0.15, to[1] - half, to[0] - 0.15, to[1] + half, from[0] + 0.15, from[1] + half, turned[0] < 0 ? look.trim : look.band);
    b.line(from[0], from[1], to[0], to[1], 0.08, look.ink);
  }
  function quad(x1: number, z1: number, x2: number, z2: number, x3: number, z3: number, x4: number, z4: number, color: Color) {
    corners.length = 0;
    corners.push(x1, z1, x2, z2, x3, z3, x4, z4);
    b.poly(corners, color);
  }
  /** The lines of a row of places. */
  function row(places: readonly Place[], width: number, color: Color) {
    for (let i = 0; i + 1 < places.length; i++) b.line(places[i][0], places[i][1], places[i + 1][0], places[i + 1][1], width, color);
  }
  function solid(s: Solid) {
    const { part } = s;
    const there = !part || sim.on[part.index];
    if (s.k === DISC) {
      if (part?.kind === 'bumper') bumper(s.cx, s.cz, s.r, flash[part.index]);
      else if (there) b.disc(s.cx, s.cz, s.r + 0.05, look.trim);
      return;
    }
    if (s.k === ARC) {
      const points = arcLines.get(s)!;
      if (!there || s.r === 5 && s.cz === 5) return; // the arch is the edge of the floor
      row(points, 2 * THICK + 0.08, look.ink);
      row(points, 2 * THICK, look.wall);
      return;
    }
    if (!part) {
      if (s.k === GATE) b.line(s.ax, s.az, s.bx, s.bz, 0.07, withAlpha(look.trim, 0.8));
      else if (s.r > 0) bar(s, look.wall, 2 * THICK);
      return;
    }
    if (part.kind === 'sling') return bar(s, mix(look.band, WHITE, flash[part.index]), 2 * THICK + 0.04);
    const color = part.kind === 'wall' ? look.wall : part.kind === 'drop' ? look.drop : part.kind === 'door' ? look.door : look.target;
    // A plate that lies down leaves its trace.
    if (!there) return part.kind === 'drop' ? b.line(s.ax, s.az, s.bx, s.bz, 0.08, withAlpha(look.ink, 0.35)) : undefined;
    const wanted = round.wants(part.id);
    if (wanted) b.line(s.ax, s.az, s.bx, s.bz, 0.5, withAlpha(TO_DO, 0.55 * lamps()));
    bar(s, mix(color, WHITE, 0.7 * flash[part.index]), part.kind === 'wall' ? 2 * THICK : 0.2);
  }
  function bar(s: Solid, color: Color, width: number) {
    b.line(s.ax, s.az, s.bx, s.bz, width + 0.08, look.ink);
    b.line(s.ax, s.az, s.bx, s.bz, width, color);
  }
  function bumper(x: number, z: number, radius: number, hit: number) {
    const size = radius * (1 + 0.07 * hit);
    b.disc(x, z, size, look.ink);
    b.disc(x, z, size - 0.05, mix(look.bumper, WHITE, 0.4 * hit));
    b.disc(x, z, size * 0.8, look.trim, 0.06);
    b.disc(x, z, size * 0.66, look.bumperTop);
  }

  function flipper(f: Flipper) {
    capsule(f, look.ink, 0.04);
    capsule(f, look.band, 0);
    capsule(f, look.flipper, -0.09);
    b.disc(f.x, f.z, f.base * 0.42, look.trim);
  }
  /** Two circles and the band between them, as `strike` sees it. */
  function capsule({ x, z, ux, uz, len, base, tip }: Flipper, color: Color, grow: number) {
    const r0 = base + grow;
    const r1 = tip + grow;
    const tx = x + ux * len;
    const tz = z + uz * len;
    b.disc(x, z, r0, color);
    b.disc(tx, tz, r1, color);
    quad(x - uz * r0, z + ux * r0, tx - uz * r1, tz + ux * r1, tx + uz * r1, tz - ux * r1, x + uz * r0, z - ux * r0, color);
  }

  /** `high`: how far from it its shadow falls, for a ball that flies. */
  function ball(x: number, z: number, radius: number, high = 0) {
    b.disc(x + radius * 0.22 + high * 0.22, z + radius * 0.3 + high * 0.3, radius * 1.06, withAlpha(DARK, 0.35));
    b.disc(x, z, radius, DARK);
    b.disc(x, z, radius * 0.88, STEEL);
    b.disc(x - radius * 0.24, z - radius * 0.28, radius * 0.42, WHITE);
  }
  const nearestBall = (freeOnly: boolean): Ball | null => {
    let best: Ball | null = null;
    let least = Infinity;
    for (let i = 0; i < sim.balls.length; i++) {
      const q = sim.balls[i];
      if (!q.live || (freeOnly && (q.rail || q.hole))) continue;
      const d = (q.x - AXIS) * (q.x - AXIS) + (q.z - PIVOT.z) * (q.z - PIVOT.z);
      if (d < least) {
        least = d;
        best = q;
      }
    }
    return best;
  };
  const ballRing = (q: Ball, nearest: Ball | null) => {
    if (!round.loose || !q.live) return;
    const alpha = q === nearest ? 0.85 : 0.425;
    const size = q.r * (q.rail ? 1 + 0.06 * q.y : 1) * 1.6;
    b.disc(q.x, q.z, size, withAlpha(WHITE, alpha * 0.25));
    b.disc(q.x, q.z, size, withAlpha(look.trail, alpha), 0.1);
  };

  const { colors: strips, share: shown } = look.stripes ?? { colors: [look.ramp], share: () => 1 };
  /** One piece of a ramp: strips side by side, or a single colour. */
  function piece(a: Place, c: Place, d: Place, e: Place, full: boolean) {
    const wide = 1 / strips.length;
    for (let k = 0; k < strips.length; k++) {
      const [s, t] = [k * wide, (k + 1) * wide];
      const color = mix(look.ink, strips[k], shown(view, k) * (full ? 0.7 : 1));
      quad(a[0] + (c[0] - a[0]) * s, a[1] + (c[1] - a[1]) * s, d[0] + (e[0] - d[0]) * s, d[1] + (e[1] - d[1]) * s, d[0] + (e[0] - d[0]) * t, d[1] + (e[1] - d[1]) * t, a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, color);
    }
  }
  /** Ramps and wires pass over the ball that is on the floor. */
  function rails() {
    for (const rail of world.rails) {
      if (rail.ride || !sim.on[rail.part.index] || look.drawRail?.(b, rail.part.id)) continue;
      const { left, right } = ribbons.get(rail)!;
      const ramp = rail.sides.length > 0;
      // A ball rolls under the glass; where it has no room, the ramp is full.
      for (let i = 0; ramp && i + 1 < left.length; i++) {
        piece(left[i], right[i], left[i + 1], right[i + 1], i + 1 < rail.sides[0].length);
      }
      const end = rail.sides[2];
      for (let i = 1; ramp && i < end.length; i++) b.line(end[i - 1][0], end[i - 1][1], end[i][0], end[i][1], 2 * THICK, look.ink);
      const color = ramp ? look.ramp : look.wire;
      row(left, ramp ? 0.09 : 0.07, color);
      row(right, ramp ? 0.09 : 0.07, color);
      const thin = withAlpha(color, ramp ? 0.7 : 0.5);
      for (let i = 1; i < left.length; i += 2) b.line(left[i][0], left[i][1], right[i][0], right[i][1], 0.04, thin);
    }
  }

  return {
    see() {
      for (const e of sim.events) {
        const part = byId[e.id];
        if (!part || (e.type !== 'hit' && e.type !== 'pass' && e.type !== 'catch' && e.type !== 'arrive')) continue;
        ages[part.index] = 0;
        if (e.type !== 'arrive') flash[part.index] = 1;
      }
      for (const e of round.events) {
        if (e.type === 'told') told = 0;
        else if (e.type === 'restart') { told = -1; since = 0; }
        if (e.type === 'step' && !round.told) since = 0;
        if (e.type !== 'goal') continue;
        reached[byId[e.id].index] = 0;
        const [x, z] = centre(e.id);
        rings.push({ x, z, age: 0 });
      }
    },
    push(dx, dz) {
      shake.dx = dx;
      shake.dz = dz;
      shake.left = PUSH;
    },
    update(dt) {
      time += dt;
      since += dt;
      for (let i = 0; i < ages.length; i++) {
        ages[i] += dt;
        reached[i] += dt;
      }
      if (told >= 0) told += dt;
      for (let i = 0; i < flash.length; i++) if (flash[i] > 0) flash[i] = Math.max(0, flash[i] - dt / (parts[i].kind === 'lane' ? LAMP : HIT));
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].age += dt) > REACHED) rings.splice(i, 1);
      shake.left = Math.max(0, shake.left - dt);
      if (round.over) dim = Math.min(1, dim + dt / 0.6);
      const first = nearestBall(true);
      if (first !== trailBall) {
        trailBall = first;
        while (trail.length) spare.push(trail.pop()!);
      }
      const speed = first ? Math.sqrt(first.vx * first.vx + first.vz * first.vz) : 0;
      if (first && speed > FAST) {
        const place = spare.pop() ?? { x: 0, z: 0 };
        place.x = first.x;
        place.z = first.z;
        trail.push(place);
      }
      if (trail.length > (speed > FAST ? TRAIL : 0)) spare.push(trail.shift()!);
      const carried = look.carries && riding(sim, look.carries.rail);
      if (carried) view.carrier = carried.s / carried.rail!.len;
      else if (look.carries) view.carrier = Math.max(0, view.carrier - dt / look.carries.back);
    },
    render(renderer, pull) {
      r = renderer;
      used = 0;
      const still = (calm = r.reducedMotion);
      view.wide = !!r.wide;
      view.time = still ? 0 : time;
      view.step = round.step;
      view.since = still ? ENDED : since;
      view.told = still && told >= 0 ? ENDED : told;
      const push = still ? 0 : 4 * wave(1 - shake.left / PUSH);
      ox = ORIGIN.x + (shake.left > 0 ? push * shake.dx : 0);
      oy = ORIGIN.y + (shake.left > 0 ? push * shake.dz : 0);
      shade = r.theme.dark ? DUSK : 0;
      floorAndFrame();
      const evening = shade;
      shade = 0;
      lights(still);
      shade = evening;
      lane(pull ?? 0);
      partsOf(0);
      look.things?.(b, view);
      for (const goal of round.left) {
        if (goal.count > 0 || goal.by || !byId[goal.id]) continue;
        const [x, z] = centre(goal.id);
        b.disc(x, z, 0.3, DARK);
        b.disc(x, z, 0.25, DONE);
        tick(x, z, 0.14, WHITE);
      }
      sim.flippers.forEach((f, i) => f.floor === 0 && (i > 1 && look.paddle ? look.paddle(b, f) : flipper(f)));
      lead = nearestBall(false);
      if (!still) for (let i = 0; i < trail.length; i++) b.disc(trail[i].x, trail[i].z, 0.34 * ((i + 1) / trail.length), withAlpha(look.trail, 0.12 + (0.4 * i) / trail.length));
      for (const q of sim.balls) if (!q.rail && q.floor === 0) { ballRing(q, lead); ball(q.x, q.z, q.hole ? q.r * 0.86 : q.r); }
      // From here on, all that stands higher than a ball on the floor.
      for (const { part, floor, a, b: end } of world.lines) if (part.kind === 'spinner' && floor === 0 && sim.on[part.index] && !look.floorSpinners) spinner(a, end, sim.turns[part.index]);
      look.over?.(b, view);
      plate(still);
      rails();
      if (sim.balls.some((q) => q.floor === 1 && !q.rail)) upperFloor();
      look.carriers?.(b, view);
      for (const q of sim.balls) if (q.rail && q.rail.part.id !== look.inside) { ballRing(q, lead); ball(q.x, q.z, q.r * (1 + 0.06 * q.y), q.rail.part.def.beats ? q.y : 0); }
      if (round.waitAt) {
        const [wx, wy, wz] = round.waitAt;
        const halo = still ? 1 : 0.72 + 0.28 * wave(time / 1.2);
        b.disc(wx, wz, 0.9 * halo, withAlpha(TO_DO, 0.35 * halo), 0.08);
        ball(wx, wz, BALL * (1 + 0.06 * wy));
      }
      look.roofs?.(b, view);
      if (!still) for (const { x, z, age } of rings) b.disc(x, z, 0.4 + 2 * (age / REACHED), withAlpha(DONE, 0.9 * (1 - age / REACHED)), 0.14);
    },
  };

  /** A second floor hides the far end while a ball is on it. */
  function upperFloor() {
    const edge = table.arcs?.find((a) => a.floor === 1);
    if (edge) b.disc(edge.c[0], edge.c[1], edge.r, withAlpha(look.floor, 0.92));
    partsOf(1);
    for (const f of sim.flippers) if (f.floor === 1) flipper(f);
    for (const q of sim.balls) if (!q.rail && q.floor === 1) { ballRing(q, lead); ball(q.x, q.z, q.r); }
  }
}

/** From 0 up to 1 and back, once for each unit. */
const wave = (t: number) => 0.5 - 0.5 * sincos(2 * Math.PI * (t % 1), waved)[1];
const waved: [number, number] = [0, 0];

function arcPoints(s: Solid): Place[] {
  // From the end to the start, so that the angle grows: `compile` keeps arcs under 170 degrees.
  const cos = s.sx * s.ex + s.sz * s.ez;
  const steps = 12;
  const total = Math.acos(Math.max(-1, Math.min(1, cos)));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const [sin, cosine] = sincos((-total * i) / steps);
    return [s.cx + s.r * (s.sx * cosine - s.sz * sin), s.cz + s.r * (s.sx * sin + s.sz * cosine)];
  });
}

/** The two edges of a rail, seen from above. */
function ribbonOf(rail: Rail): { left: Place[]; right: Place[] } {
  const { pts } = rail;
  const half = (rail.part.def.wide ?? 0.62) / 2;
  const mouth = rail.part.def.mouth;
  const wide = mouth ? Math.sqrt((mouth[0][0] - mouth[1][0]) ** 2 + (mouth[0][1] - mouth[1][1]) ** 2) / 2 : half;
  const left: Place[] = [];
  const right: Place[] = [];
  for (let i = 0; i < pts.length; i += 2) {
    const n = Math.min(i, pts.length - 1);
    const [after, before] = [pts[Math.min(pts.length - 1, n + 1)], pts[Math.max(0, n - 1)]];
    const [ex, ez] = [after[0] - before[0], after[2] - before[2]];
    const length = Math.sqrt(ex * ex + ez * ez) || 1;
    const g = wide + (half - wide) * Math.min(1, rail.s[n] / 1.2);
    left.push([pts[n][0] + (ez / length) * g, pts[n][2] - (ex / length) * g]);
    right.push([pts[n][0] - (ez / length) * g, pts[n][2] + (ex / length) * g]);
  }
  return { left, right };
}
