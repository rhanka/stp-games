/** The water of a room in volumes, and all that goes with it: a door and its float, wheels, tablets, urchins. The first room has none of them: they come with later.ts, and so do the rooms where she is not. */
import { lathe, type Mesh } from '../../gl3d/shapes';
import { sheet, tube } from '../../gl3d/surfaces';
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { type Level, type State, TILE, tileAt } from '../../platform';
import type { Cues } from './cues';
import type { Jet } from './breath';
import { type Dive, diverOf, jetWater, seaOf, surfaceOf } from './dive';
import { BACK, ball, chance, FRONT, WINDOW, windowAt, windowScale, windowX } from './ruin3d';
import { LIGHT, spray, vents } from './spray';
import { BRASS, faint, GOAL, INK, tone, VEIL } from './theme';

/** The spines of the urchins are dark, to be read on the pale stone; a pink line behind each of them has a light of its own, and is read before the water and in the dark. */
export const SPINE = 1.2;
/** Light of its own for the tablet, a thing to find, through the water too. Its lines are dark. */
export const TABLET = 1.8;
/** Metres over the floor of its basin where the chain holds the float as long as the water is under it: it hides no urchin. */
export const HELD = 1.35;

let spine: Mesh | undefined;
/** One metre of the skin of the water, and of its front edge. Both ends are at the same height, so that metres join. */
const swell = (u: number) => 0.022 * Math.sin(u * Math.PI * 2) + 0.01 * Math.sin(u * Math.PI * 4);
let shapes: { wheel: Mesh; skin: Mesh; rim: Mesh } | undefined;
const made = () => (shapes ??= { wheel: tube(Array.from({ length: 22 }, (_, i) => { const angle = (i / 22) * Math.PI * 2; return [Math.cos(angle) * 0.46, Math.sin(angle) * 0.46, 0] as const; }), 0.055, 7, true),
  // The back of the skin is a little higher than it would be: from the side, one still sees it from above.
  skin: sheet((u, v) => [u, swell(u) * (1 - 0.6 * v) + 0.13 * v, FRONT - 0.03 - 1.5 * v], 5, 1),
  rim: sheet((u, v) => [u, swell(u) + 0.018 - 0.045 * (1 - v), FRONT - 0.02], 5, 1) });

/** A room where she is not: only its stones and its hollows, put out, in few triangles. */
export function drawAsleep(r: Renderer3D, level: Level): void {
  const { width, height } = level;
  const solid = (x: number, y: number) => (tileAt(level, x, y) & TILE.solid) !== 0;
  r.push(); r.material('stone', 5); r.box(width / 2, height / 2, BACK - 0.2, width, height, 0.4, tone(INK.wall, 0.42), 0); r.pop();
  r.push(); r.translate(windowX(level), windowAt(level), BACK + 0.05); r.scale(windowScale(level), windowScale(level), 1); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, WINDOW.radius + 0.2, 0.1, tone(INK.wall, 0.62)); r.cylinder(0, 0.06, 0, WINDOW.radius, 0.1, tone(INK.waterDeep, 0.72)); r.pop();
  for (const x of [5.2, 13.2]) r.box(x, height / 2, BACK + 0.1, 0.6, height, 0.4, tone(INK.wall, 0.55), 0);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!solid(x, y)) continue;
    const top = !solid(x, y + 1) && y < height - 1;
    let wide = 1;
    while (wide < 4 && x + wide < width && solid(x + wide, y) && (!solid(x + wide, y + 1) && y < height - 1) === top) wide++;
    r.push(); r.material('stone', x + y * 7); r.box(x + wide / 2, y + 0.5, (FRONT + BACK) / 2, wide - 0.03, 0.97, FRONT - BACK, tone(INK.stone, top ? 0.3 : 0.2 + 0.05 * chance(x, y)), 0); r.pop();
    x += wide - 1;
  }
  // The wheels, the only things that one knows again from here.
  for (const { name, x, y } of level.marks) if (name === 'wheel') { r.box(x, y + 0.45, -0.75, 0.16, 0.9, 0.16, tone(INK.patina, 0.3), 0); for (let k = 0; k < 8; k++) { r.push(); r.translate(x, y + 1.12, -0.5); r.rotateZ((k * Math.PI) / 4); r.box(0, 0.45, 0, 0.38, 0.09, 0.09, tone(INK.bronze, 0.42), 0); r.box(0, 0.22, 0, 0.05, 0.44, 0.05, tone(INK.bronze, 0.36), 0); r.pop(); } }
}

export function drawUrchins(r: Renderer3D, level: Level, detail: boolean): void {
  // Urchins, as the sea leaves them: none like its neighbour, in heaps or alone, spines of all lengths, some broken. Nothing else in the citadel has points.
  for (const { name, x, y } of level.marks) if (name === 'urchin') {
    const count = detail && chance(x, 41) > 0.45 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const size = k ? 0.55 + 0.3 * chance(x, 44) : 0.86 + 0.5 * chance(x, 42);
      const shade = 0.9 + 0.1 * chance(x + k, 45);
      r.push(); r.translate(x + (k ? 0.36 : 0.22) * (chance(x + k, 43) * 2 - 1), y + 0.15 * size, k ? -0.85 + 0.3 * chance(x, 46) : 0.1 + 0.5 * chance(x, 47)); r.rotateZ(0.5 * (chance(x + k, 48) - 0.5)); r.scale(size);
      r.push(); r.material('ceramic'); r.scale(1.12, 0.84, 1); ball(r, 0, 0, 0, 0.2, tone(INK.urchin, 0.26 * shade)); r.pop();
      for (let i = 0; i < 15; i++) {
        const [up, around] = [Math.acos(1 - (i + 0.5) / 13) + 0.34 * (chance(i, x + k) - 0.5), i * 2.4 + x + 0.9 * chance(x + k, i)];
        const long = chance(i + 3, x - k) < 0.16 ? 0.42 : 0.68 + 0.62 * chance(i, x + 9 + k);
        const needle = (wide: number, tall: number, color: Color) => { r.rotateY(around); r.rotateZ(-Math.min(1.75, Math.max(0, up))); r.scale(wide, tall, wide); r.mesh((spine ??= lathe([[0.044, 0.13], [0, 0.52]], 4)), 0, 0, 0, color); };
        r.push(); needle(1, long, tone(INK.spine, shade)); r.pop();
        r.push(); r.translate(0, 0, -0.08); r.glow(SPINE); needle(1.9, long * 1.07, tone(INK.urchin, shade)); r.pop();
      }
      r.pop();
    }
  }
}

/** Water with light through it: a body that one sees into, a skin that moves and takes the light of the lamp, and its edge at the front that tells its height. */
const water = (r: Renderer3D, x: number, w: number, low: number, top: number, time: number, detail: boolean, hero: { readonly x: number; readonly y: number }) => {
  const { skin, rim } = made();
  const deep = FRONT - BACK - 0.06;
  r.push(); r.material('water', 3);
  r.box(x + w / 2, (low + top) / 2, (FRONT + BACK) / 2, w - 0.01, top - low, deep, faint(tone(INK.waterDeep, 1.5), VEIL), 0);
  r.pop();
  // Whole metres, stretched to the walls; the swell goes to and fro.
  const count = Math.max(1, Math.round(w));
  const heave = 0.8 + 0.35 * Math.sin(time * 1.1);
  r.push(); r.translate(x + 0.005, top, 0); r.scale((w - 0.01) / count, 1, 1);
  for (let i = 0; i < count; i++) {
    r.push(); r.translate(i, 0, 0); r.scale(1, i % 2 ? heave : 1.6 - heave, 1);
    r.push(); r.material('water', i); r.mesh(skin, 0, 0, 0, faint(tone(INK.waterLine, 0.62), 0.72)); r.pop();
    r.glow(0.16); r.mesh(rim, 0, 0, 0, tone(INK.waterLine, 0.86)); r.pop();
  }
  r.pop();
  // The lamp in the water: warm strokes under her, wider and fainter from higher up.
  const high = hero.y + 0.8 - top;
  if (high > -0.4 && high < 5 && hero.x > x - 0.5 && hero.x < x + w + 0.5) {
    r.push(); r.glow(0.9);
    for (let k = 0; k < 4; k++) {
      const long = Math.min(w - 0.2, (0.5 + 0.22 * high) * (1 - k * 0.17) * (1 + 0.15 * Math.sin(time * 2.3 + k * 1.9)));
      const at = Math.min(x + w - long / 2 - 0.05, Math.max(x + long / 2 + 0.05, hero.x + 0.12 * Math.sin(time * 1.3 + k * 2.4)));
      r.box(at, top + 0.035 + k * 0.026, FRONT - 0.2 - k * 0.3, long, 0.014, 0.05, faint(INK.lantern, 0.62 - k * 0.09 - Math.max(0, high) * 0.05), 0);
    }
    r.pop();
  }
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
    for (const [part, light, wide] of [[0.5, 0.024, 0.4], [0.66, 0.022, 0.8], [0.83, 0.02, 1.25], [1, 0.017, 1.7]] as const) { r.push(); r.glow(1); r.translate(at - 0.16 * long * part, top - (long * part) / 2 - 0.05, -0.9 + chance(i, 4)); r.rotateZ(-0.31); r.box(0, 0, 0, (0.24 + 0.3 * chance(i, 6)) * wide, long * part, 0.02, faint(INK.foam, light + 0.006 * Math.sin(time * 0.9 + i * 2)), 0); r.pop(); }
  }
};

/** The wall projects up to 0.08 m. Sink the brass into it and put the slot on its face. */
export function drawVents(r: Renderer3D, jets: readonly Jet[]): void {
  vents(jets, (x, y, end, top, width, color) => {
    const brass = color === INK.bronze;
    const depth = brass ? 0.05 : color === INK.outline ? 0.15 : 0.09;
    r.push();
    r.translate((x + end) / 2, (y + top) / 2, BACK + depth);
    r.rotateZ(Math.atan2(top - y, end - x));
    if (brass) { r.material('brass'); r.glow(BRASS.air); }
    else if (color === INK.ledgeWet) r.material('stone');
    r.box(0, 0, 0, Math.hypot(end - x, top - y), width, brass ? 0.16 : 0.02, color, 0);
    r.pop();
  });
}

// Nearly flat front faces only. Ten triangles for the dark disc, twenty for the ring.
let disc: Mesh | undefined;
let ring: Mesh | undefined;
function drawSpray(r: Renderer3D, jets: readonly Jet[], steps: number, sea: number, time: number): void {
  for (const bright of [false, true]) {
    r.push();
    if (bright) r.glow(LIGHT);
    else r.material('cloth');
    spray(jets, steps, sea, time, (x, y, end, _top, width, color) => {
      if ((color === INK.jet) !== bright) return;
      const depth = bright ? 0.09 : color === INK.waterDeep ? 0.13 : 0.05;
      r.box((x + end) / 2, y, FRONT + depth, Math.abs(end - x), width, 0.03, color, 0);
    }, (x, y, radius) => {
      r.push();
      r.translate(x, y, FRONT + (bright ? 0.09 : 0.05));
      r.rotateX(Math.PI / 2);
      r.scale(bright ? radius : radius + 0.07);
      if (bright) r.mesh((ring ??= lathe([[1, 0], [0.55, 0.01]], 10)), 0, 0, 0, INK.jet);
      else r.mesh((disc ??= lathe([[1, 0], [0, 0.01]], 10)), 0, 0, 0, INK.outline);
      r.pop();
    });
    r.pop();
  }
}

export interface Moving { readonly dive: Dive; readonly state: State; readonly time: number; readonly still: boolean; readonly detail: boolean; readonly cues?: Cues }
export function drawWaterworks(r: Renderer3D, { dive, state, time, still, detail, cues }: Moving): void {
  const { room, level } = dive;
  const { hero, steps } = state;
  const diver = diverOf(state);
  const { pools } = room.waters;
  const sea = seaOf(dive, steps);
  if (room.jets) drawSpray(r, room.jets, steps, jetWater(dive, steps), time);
  pools.forEach((pool, i) => {
    const top = pool.y + state.own[i] / pool.w;
    if (top - pool.y > 0.03 && top > sea) water(r, pool.x, pool.w, pool.y, top, time, detail, hero);
  });
  if (sea > 0) {
    water(r, 0.98, level.width - 1.96, 1, sea, time, detail, hero);
    // Its line in the stone of the two walls.
    r.push(); r.glow(0.16); for (const x of [0.5, level.width - 0.5]) r.box(x, sea - 0.01, FRONT + 0.05, 0.98, 0.045, 0.03, tone(INK.waterLine, 0.86), 0); r.pop();
  }

  // Brass under the water has more light of its own: the water takes it back.
  const brass = (x: number, y: number, over: number) => BRASS.air + (BRASS.water - BRASS.air) * Math.min(1, Math.max(0, surfaceOf(dive, state, x, y) - y - over + 0.5));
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
    r.push(); r.material('brass'); r.glow(brass(x + 0.5, y, 1)); for (const side of [-0.2, 0.2]) r.box(side, 0, 0.77, 0.06, 1.96, 0.05, INK.bronze, 0); for (const at of [-0.7, 0, 0.7]) { r.box(0, at, 0.78, 0.44, 0.13, 0.06, INK.bronze, 0.03); ball(r, 0, at, 0.84, 0.06, INK.bronze); } r.pop();
    r.pop();
    // The float, its chain over two pulleys, and the mark that it has to reach.
    const at = pool.x + pool.w - 0.5;
    const floats = pool.y + Math.max(HELD, deep) + 0.02 * Math.sin(time * 1.7);
    const front = FRONT + 0.1;
    r.push(); r.material('brass'); r.glow(BRASS.air);
    // Pushed, the door pulls on its chain, and the chain on the float.
    r.push(); r.translate(at, y + 2.55, front); r.rotateZ(0.09 * shake); r.cylinder(0, (floats - y - 2.55) / 2, 0, 0.026, y + 2.55 - floats, INK.bronze); r.pop();
    r.box((at + x + 0.5) / 2, y + 2.6 + 0.05 * shake, front, x + 0.5 - at, 0.045, 0.045, INK.bronze, 0);
    // Down to the top of the door, as long as it is not up.
    if (lift < 0.5) r.box(x + 0.5, y + 2.3 + lift / 2, front, 0.045, 0.6 - lift, 0.045, INK.bronze, 0);
    r.push(); r.rotateX(Math.PI / 2); for (const pulley of [at, x + 0.5]) r.cylinder(pulley, front, -(y + 2.52), 0.13, 0.08, tone(INK.bronze, 0.8)); r.pop();
    r.pop(); r.push();
    // The float is before the urchins, so that the eye goes from it to the door.
    r.glow(0.35); r.material('stone', 4); ball(r, at, floats, 0.78, 0.31, INK.patina); r.material('brass'); r.push(); r.translate(at, floats, 0.78); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, 0.325, 0.06, INK.bronze); r.pop();
    r.pop();
    // A light runs along the chain, from the door to the float.
    if (cues && cues.knock > 0) { const far = still ? 1 : 1 - cues.knock; r.halo(x + 0.5 + (at - x - 0.5) * Math.min(1, far * 1.6), far < 0.62 ? y + 2.6 : y + 2.6 + ((floats - y - 2.6) * (far - 0.62)) / 0.38, FRONT, 1.4, faint(INK.lantern, 0.5)); }
    r.push(); r.glow(0.3); for (const side of [pool.x + 0.22, pool.x + pool.w - 0.22]) r.box(side, pool.y + door.deep, FRONT + 0.04, 0.44, 0.07, 0.05, GOAL, 0.02); r.pop();
  }

  let wheels = 0;
  level.marks.forEach(({ name, x, y }, i) => {
    if (name === 'wheel') {
      const { from, speed } = room.waters.wheels[wheels++];
      r.push(); r.translate(x, y, -0.75);
      r.push(); r.material('stone', 6); r.cylinder(0, 0.08, 0, 0.3, 0.16, tone(INK.patina, 0.6)); r.pop();
      r.push(); r.material('brass'); r.cylinder(0, 0.5, 0, 0.09, 1, tone(INK.patina, 0.7)); r.pop();
      if (cues && cues.knock > 0) r.halo(0, 1.12, 0.4, 2.2, faint(INK.lantern, 0.55 * Math.min(1, cues.knock * 3)));
      // It turns as long as the water flows.
      r.translate(0, 1.12, 0.22);
      // What one has to find: never the darkest thing of the room, with a gleam on its rim.
      r.push(); r.glow(1.5); for (const angle of [1.95, 2.2, 2.45]) { r.push(); r.rotateZ(angle); r.translate(0.46, 0, 0.06); r.box(0, 0, 0, 0.03, 0.12, 0.02, INK.foam, 0); r.pop(); } r.pop();
      r.glow(brass(x, y, 1.1)); r.rotateZ((state.own[from] / speed) * 1.6);
      r.push(); r.material('brass'); r.mesh(made().wheel, 0, 0, 0, INK.bronze); for (let k = 0; k < 3; k++) { r.push(); r.rotateZ((k * Math.PI) / 3); r.box(0, 0, 0, 0.9, 0.06, 0.05, INK.bronze, 0.02); r.pop(); } ball(r, 0, 0, 0.02, 0.1, INK.bronze); r.pop();
      r.pop();
    } else if (name === 'piece' && !state.taken[i]) {
      r.push(); r.translate(x, y + 0.42, -0.1); r.rotateY(still ? 0.2 : 0.35 * Math.sin(time)); r.material('stone', 11);
      r.push(); r.glow(TABLET); r.box(0, 0, 0, 0.5, 0.74, 0.12, INK.ledgeWet, 0.05); r.pop();
      for (const [dy, w] of [[0.18, 0.28], [0.04, 0.2], [-0.1, 0.28]] as const) r.box(0, dy, 0.065, w, 0.05, 0.02, INK.outline, 0);
      r.pop();
      r.halo(x, y + 0.42, 0.1, 1.5, faint(INK.waterLine, 0.2));
    }
  });

  const flow = cues?.flow;
  if (!flow) return;
  r.push(); r.glow(0.8);
  // Arrows on the front of the water: down in the basin that empties, up in the one that fills.
  for (const [pool, way] of [[pools[flow.out], -1], [pools[flow.into], 1]] as const) for (const row of [0, 1]) {
    const [x, y] = [pool.x + pool.w / 2, pool.y + pool.h / 2 + way * (row * 0.42 - 0.2 + (still ? 0 : 0.1 * Math.sin(time * 4)))];
    for (const side of [-1, 1]) { r.push(); r.translate(x + side * 0.19, y, FRONT + 0.12); r.rotateZ(-side * way * 0.75); r.box(0, 0, 0, 0.56, 0.11, 0.05, INK.foam, 0); r.pop(); }
  }
  r.pop();
}
