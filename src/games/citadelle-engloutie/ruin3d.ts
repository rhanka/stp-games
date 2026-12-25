/** What stands still in a room: cut stone, the wall behind with its window on the sea, weed and shells, and the rock of the citadel all around. One model, drawn once. */
import type { Color } from '../../gl/types';
import { lump } from '../../gl3d/surfaces';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { type Level, TILE, tileAt } from '../../platform';
import { INK, tone } from './theme';

/** Metres before and behind the feet: the front of the cut stone, and the wall at the back. */
export const [FRONT, BACK] = [0.95, -2.1];
/** Always the same number for the same place. */
export const chance = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

const rocks: Mesh[] = [];
const rock = (i: number): Mesh => (rocks[i % 3] ??= lump(i % 3 + 4, 7, 0.2));
let [round, spine]: (Mesh | undefined)[] = [];
/** A ball of few triangles: for what is small or half hidden. */
export const ball = (r: Renderer3D, x: number, y: number, z: number, radius: number, color: Color): void => {
  r.push(); r.translate(x, y, z); r.scale(radius); r.mesh((round ??= lump(1, 9, 0)), 0, 0, 0, color); r.pop();
};
/** Where the window is: over the middle of the room, away from what counts. */
export const WINDOW = { x: 10.4, radius: 1.45 } as const;
export const windowAt = ({ height }: Level): number => (height > 12 ? 13.4 : 7.4);

/** Light of their own for the spines of the urchins: they are what tells them from the stone, in the dark too. */
export const SPINE = 0.4;

/** What the rock does not fill: on an upright screen nobody sees it at the sides, and other rooms can be above and below. */
export interface Around { readonly sides: boolean; readonly above: boolean; readonly below: boolean }
const EVERYWHERE: Around = { sides: true, above: true, below: true };

/** A room where she is not: only its stones and its hollows, put out, in few triangles. */
export function drawAsleep(r: Renderer3D, level: Level): void {
  const { width, height } = level;
  const solid = (x: number, y: number) => (tileAt(level, x, y) & TILE.solid) !== 0;
  r.push(); r.material('stone', 5); r.box(width / 2, height / 2, BACK - 0.2, width, height, 0.4, tone(INK.wall, 0.42), 0); r.pop();
  r.push(); r.translate(WINDOW.x, windowAt(level), BACK + 0.05); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, WINDOW.radius + 0.2, 0.1, tone(INK.wall, 0.62)); r.cylinder(0, 0.06, 0, WINDOW.radius, 0.1, tone(INK.waterDeep, 0.72)); r.pop();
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

export function drawRuin(r: Renderer3D, level: Level, detail: boolean, rocky = EVERYWHERE): void {
  const solid = (x: number, y: number) => (tileAt(level, x, y) & TILE.solid) !== 0;
  const { width, height } = level;
  // A high room has twice the stones: their edges are cut in the noses alone.
  const cut = height > 12 ? 0 : undefined;
  // The stones that one stands on or meets: laid in courses, no two alike, darker and wetter towards the bottom.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!solid(x, y)) continue;
    const top = !solid(x, y + 1) && y < height - 1;
    let wide = 1;
    const most = 1 + Math.floor(chance(x, y + 7) * 3);
    while (wide < most && x + wide < width && solid(x + wide, y) && (!solid(x + wide, y + 1) && y < height - 1) === top) wide++;
    const wet = Math.max(0.62, Math.min(1, 0.6 + y * 0.05));
    const shade = (0.5 + 0.14 * chance(x, y)) * wet;
    r.push(); r.material('stone', chance(y, x) * 40);
    r.box(x + wide / 2, y + (top ? 0.4 : 0.5), (FRONT + BACK) / 2 + 0.05 * (chance(x + 3, y) - 0.5), wide - 0.02, top ? 0.79 : 0.985, FRONT - BACK, tone(INK.stone, shade), cut);
    r.pop();
    if (top) {
      // Its nose: worn pale, and still wet.
      r.push(); r.material('stone', x * 3 + y); r.glow(0.1); r.box(x + wide / 2, y + 0.9, (FRONT + BACK) / 2 + 0.05, wide - 0.015, 0.2, FRONT - BACK + 0.12, tone(INK.stoneEdge, 0.86)); r.pop();
      if (detail) for (let i = 0; i < wide; i++) if (chance(x + i, y + 31) > 0.35) {
        r.push(); r.material('water', x + i); r.translate(x + i + 0.5 + 0.2 * chance(i, x), y + 1.001, -0.3 + chance(x + i, y) * 0.8); r.scale(1, 0.02, 0.55); ball(r, 0, 0, 0, 0.24 + 0.22 * chance(y, x + i), tone(INK.ledgeWet, 0.95)); r.pop();
      }
      // Weed that hangs over the edge, longer near the water.
      if (detail) for (let i = 0; i < wide * 3; i++) if (chance(x * 3 + i, y + 11) > 0.55) {
        const long = 0.12 + 0.34 * chance(i, x + y) * (1.2 - y / height);
        r.push(); r.material('leaf', i); r.box(x + (i + 0.5) / 3, y + 0.92 - long / 2, FRONT + 0.08, 0.05 + 0.05 * chance(x, i), long, 0.03, tone(INK.patina, 0.24 + 0.2 * chance(i, y)), 0); r.pop();
      }
    }
    x += wide - 1;
  }
  // The wall behind, with pillars; the window is set before it.
  for (let y = 0; y < height; y++) for (let x = y & 1 ? -1 : 0; x < width; x += 2) {
    r.push(); r.material('stone', chance(x, y) * 60);
    r.box(x + 1, y + 0.5, BACK - 0.25 + 0.08 * chance(y, x + 5), 1.975, 0.975, 0.5, tone(INK.wall, 1.25 + 0.6 * chance(x + 9, y)), detail ? cut : 0); r.pop();
  }
  for (const x of [5.2, 13.2]) {
    r.push(); r.material('stone', x); r.cylinder(x, height / 2, BACK + 0.12, 0.34, height, tone(INK.wall, 2.1)); r.pop();
    for (const y of [1.2, 9.6]) { r.push(); r.material('stone', x + y); r.box(x, y, BACK + 0.14, 0.92, 0.34, 0.86, tone(INK.wall, 2.5)); r.pop(); }
  }
  // The window: a ring of cut stones, bars of bronze, and the night over the sea beyond.
  r.push(); r.translate(WINDOW.x, windowAt(level), BACK + 0.2);
  for (let i = 0; i < 14; i++) { r.push(); r.rotateZ((i / 14) * Math.PI * 2); r.material('stone', i); r.box(0, WINDOW.radius + 0.16, 0, 0.7, 0.4, 0.5, tone(INK.wall, 2.3 + 0.7 * chance(i, 3))); r.pop(); }
  r.push(); r.glow(0.85); r.rotateX(Math.PI / 2); r.cylinder(0, -0.1, 0, WINDOW.radius + 0.1, 0.04, tone(INK.waterLine, 0.42)); r.pop();
  r.push(); r.material('brass'); for (const at of [-0.72, 0, 0.72]) r.box(at, 0, 0.02, 0.07, 2 * Math.sqrt(WINDOW.radius ** 2 - at * at), 0.07, tone(INK.patina, 0.55), 0.02); r.box(0, 0, 0.02, WINDOW.radius * 2, 0.07, 0.07, tone(INK.patina, 0.55), 0.02); r.pop();
  r.pop();
  // Shells that have grown in the joints.
  if (detail) for (let i = 0; i < 20; i++) {
    const [x, y] = [0.6 + chance(i, 1) * (width - 1.2), 0.5 + chance(i, 2) ** 2 * (height - 3)];
    const inside = solid(Math.floor(x), Math.floor(y));
    r.push(); r.material('ceramic'); r.translate(x, y, inside ? FRONT + 0.02 : BACK + 0.03); r.scale(1, 0.8, 0.45); ball(r, 0, 0, 0, 0.05 + 0.05 * chance(i, 3), tone(INK.stoneEdge, 0.4 + 0.3 * chance(i, 4))); r.pop();
  }
  // The rock goes on, on every side: nothing to stand on, so darker than all the rest.
  for (let y = -6; y < height + 6; y += 3) for (let x = -7.5; x < width + 8; x += 3) {
    const beside = x + 3 <= 0.5 || x >= width - 0.5;
    if (beside ? !rocky.sides : y + 3 <= 0.5 ? !rocky.below : y >= height - 0.5 ? !rocky.above : true) continue;
    const size = 2 + 0.4 * chance(x, y);
    r.push(); r.material('stone', chance(y, x) * 30); r.translate(x + 1.5 + 0.5 * (chance(x, y + 1) - 0.5), y + 1.5 + 0.5 * (chance(x + 1, y) - 0.5), BACK + 0.3); r.rotateZ(chance(x, y) * 3); r.scale(size, size, 1.1 + 0.8 * chance(x + 2, y)); r.mesh(rock(Math.floor(chance(x, y + 5) * 3)), 0, 0, 0, tone(INK.wall, 0.75 + 0.45 * chance(y + 2, x))); r.pop();
  }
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
        r.push(); r.rotateY(around); r.rotateZ(-Math.min(1.75, Math.max(0, up))); r.scale(1, long, 1); r.glow(SPINE); r.mesh((spine ??= lathe([[0, 0.12], [0.044, 0.15], [0, 0.52]], 4)), 0, 0, 0, tone(INK.urchin, shade)); r.pop();
      }
      r.pop();
    }
  }
}
