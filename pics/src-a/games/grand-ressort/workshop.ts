/** What stands still: the floors of the level, and the workshop behind, as large as a city. In models of some columns, drawn once each. */
import { chance } from '../../core/random';
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { type Mesh, plate } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { type Level, TILE, tileAt } from '../../platform';
import { INK } from './theme';
import { isWagon, railsOf } from './train';

/** Columns of one model, and half of the depth of a floor. */
const PART = 16;
export const DEEP = 1.5;

const gears = new Map<string, Mesh>();
/** A toothed wheel of radius 1 that faces the eye. */
export function gear(teeth: number, thick = 0.3): Mesh {
  const key = `${teeth},${thick}`;
  let mesh = gears.get(key);
  if (!mesh) {
    const points: [number, number][] = [];
    for (let i = 0; i < teeth; i++) for (const [part, radius] of [[0, 0.82], [0.22, 1], [0.5, 1], [0.72, 0.82]] as const) {
      const angle = ((i + part) / teeth) * Math.PI * 2;
      points.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
    }
    gears.set(key, (mesh = plate(points, thick, Math.min(0.05, thick / 4))));
  }
  return mesh;
}

function floors(r: Renderer3D, level: Level, from: number, to: number): void {
  const solid = (x: number, y: number) => (tileAt(level, x, y) & TILE.solid) !== 0;
  for (let y = 0; y < level.height; y++) for (let x = from; x < to; x++) {
    // One box for the tiles of a row that are alike, going down as far as all of them do.
    if (solid(x, y) && !solid(x, y + 1)) {
      let wide = 1;
      const belt = (at: number) => level.belts[y * level.width + at] ?? 0;
      while (x + wide < to && solid(x + wide, y) && !solid(x + wide, y + 1) && !belt(x + wide) === !belt(x)) wide++;
      let low = y;
      while (low > 0 && Array.from({ length: wide }, (_, i) => solid(x + i, low - 1)).every(Boolean)) low--;
      const bottom = low === 0 ? -9 : low;
      const [middle, tall] = [x + wide / 2, y + 0.8 - bottom];
      r.push();
      r.material('varnish', x * 7 + y);
      r.box(middle, bottom + tall / 2, -0.06, wide, tall, DEEP * 2 - 0.12, INK.body, 0.04);
      r.pop();
      if (belt(x)) {
        r.push(); r.material('rubber'); r.box(middle, y + 0.86, 0, wide, 0.28, DEEP * 2 + 0.1, INK.rubber, 0.12); r.pop();
        r.push(); r.material('enamel'); r.glow(0.25); r.box(middle, y + 0.95, DEEP + 0.02, wide, 0.09, 0.12, INK.belt, 0.03); r.pop();
      } else {
        r.push(); r.material('polish', x + y); r.glow(0.12); r.box(middle, y + 0.89, 0.04, wide + 0.12, 0.22, DEEP * 2 + 0.16, INK.edge, 0.06); r.pop();
      }
      // The front: drawers, some of them with a light inside, as the houses of a street.
      for (let at = 0; at + 2 <= wide; at += 2) for (let row = y - 1; row > Math.max(bottom, y - 9); row -= 1.6) {
        const dice = chance(x + at, Math.round(row * 3));
        r.push();
        r.material('polish', dice * 9);
        r.box(x + at + 1, row, DEEP - 0.1, 1.8, 1.36, 0.14, INK.panel, 0.05);
        r.pop();
        if (dice > 0.72) for (const side of [-0.42, 0.42]) { r.push(); r.glow(0.5); r.box(x + at + 1 + side, row + 0.05, DEEP, 0.42, 0.6, 0.06, INK.window, 0.03); r.pop(); }
        else { r.push(); r.material('brass'); r.sphere(x + at + 1, row, DEEP + 0.04, 0.1, INK.brass); r.pop(); }
      }
      x += wide - 1;
    }
  }
  for (let y = 0; y < level.height; y++) for (let x = from; x < to; x++) {
    const tile = tileAt(level, x, y);
    if (tile & TILE.solid && solid(x, y + 1) && !solid(x, y - 1) && y > 0) { r.push(); r.material('varnish', x); r.box(x + 0.5, y + 0.5, -0.06, 1, 1, DEEP * 2 - 0.12, INK.body, 0.02); r.pop(); }
    if (tile & TILE.ledge) {
      let wide = 1;
      while (x + wide < to && tileAt(level, x + wide, y) & TILE.ledge) wide++;
      // A folding rule laid on two brackets.
      r.push(); r.material('polish', x); r.glow(0.15); r.box(x + wide / 2, y + 0.88, 0, wide, 0.24, DEEP * 1.7, INK.ledge, 0.05); r.pop();
      for (let i = 0; i <= wide * 4; i++) r.box(x + Math.min(wide - 0.04, Math.max(0.04, i / 4)), y + 0.9, DEEP * 0.85 + 0.01, 0.035, i % 4 ? 0.1 : 0.18, 0.02, INK.eye, 0);
      r.push(); r.material('steel'); for (const side of [0.3, wide - 0.3]) r.box(x + side, y + 0.45, -DEEP * 0.75, 0.12, 0.7, 0.2, INK.iron, 0.03); r.pop();
      x += wide - 1;
    }
  }
  for (let y = 0; y < level.height; y++) for (let x = from; x < to; x++) if (tileAt(level, x, y) & TILE.danger) for (const z of [-0.8, 0, 0.8]) {
    // Points of tin, their tips red-hot.
    r.push(); r.material('steel'); r.cone(x + 0.5, y + 0.35, z, 0.3, 0.7, INK.steel); r.pop();
    r.push(); r.glow(0.8); r.cone(x + 0.5, y + 0.54, z + 0.01, 0.2, 0.44, INK.danger); r.pop();
  }
}

/** The rails of the trains, on their sleepers, with a post of tin under them where there is nothing. */
function rails(r: Renderer3D, level: Level, from: number, to: number): void {
  for (const one of level.movers ?? []) railsOf(one).forEach(([ax, ay, bx, by], i) => {
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
    const inside = (x: number, y: number) => tileAt(level, Math.floor(x), Math.floor(y + 0.5)) & TILE.solid;
    if (mx < from || mx >= to || (inside(ax, ay) && inside(bx, by))) return;
    const long = Math.hypot(bx - ax, by - ay);
    r.push(); r.translate(mx, my, 0); r.rotateZ(Math.atan2(by - ay, bx - ax));
    r.push(); r.material('steel'); for (const side of [-0.8, 0.95]) r.box(0, -0.06, side, long + 0.05, 0.12, 0.12, INK.steel, 0.02); r.pop();
    r.push(); r.material('varnish', i); for (let at = 0; at < 2; at++) r.box((at - 0.5) * long * 0.5, -0.2, 0.05, 0.34, 0.16, 2.5, INK.panel, 0.03); r.pop();
    r.pop();
    // Broken off: one rail bent up, one down, a sleeper that hangs.
    if (isWagon(one) && one.flight && bx - one.w / 2 > one.flight[0] - 2 && bx < one.flight[1]) {
      for (const side of [-0.8, 0.95]) { r.push(); r.material('steel'); r.translate(bx, by, side); r.rotateZ(side > 0 ? -0.7 : 0.75); r.rotateY(side * 0.3); r.box(0.4, -0.06, 0, 0.85, 0.12, 0.12, INK.steel, 0.02); r.pop(); }
      r.push(); r.material('varnish', 3); r.translate(bx + 0.35, by - 0.75, 0.2); r.rotateZ(1.1); r.rotateX(0.4); r.box(0, 0, 0, 0.34, 0.16, 1.7, INK.panel, 0.03); r.pop();
    }
    if (i % 3 === 0) { r.push(); r.material('steel'); r.box(mx, (my - 9.3) / 2, -0.5, 0.26, my + 8.7, 0.26, INK.iron, 0.04); r.pop(); }
  });
}

/** A thing of the workshop, seen as a house of a town by night: its foot is under what is seen. */
function thing(r: Renderer3D, kind: number, x: number, y: number, z: number, wide: number, tall: number, color: Color, seed: number): void {
  const top = y + tall;
  r.push();
  r.material('matte', seed);
  r.translate(x, 0, z);
  if (kind === 0) { // a tool box
    r.box(0, y + tall / 2, 0, wide, tall, wide * 0.6, color, 0.2);
    r.box(0, top + 0.5, 0, wide * 0.5, 0.35, 0.4, color, 0.1);
    for (const side of [-1, 1]) r.box(side * wide * 0.23, top + 0.2, 0, 0.35, 0.9, 0.4, color, 0.1);
  } else if (kind === 1) { // a jar and its lid
    r.cylinder(0, y + tall / 2, 0, wide * 0.42, tall, color);
    r.cylinder(0, top + 0.35, 0, wide * 0.46, 0.7, color);
  } else if (kind === 2) { // books, one on the other
    for (let i = 0, at = y; at < top; i++) { const h = 1.1 + chance(seed, i) * 1.1; r.push(); r.translate((chance(i, seed) - 0.5) * wide * 0.16, at + h / 2, 0); r.box(0, 0, 0, wide * (0.8 + 0.2 * chance(seed + 3, i)), h - 0.1, wide * 0.55, color, 0.08); r.pop(); at += h; }
  } else if (kind === 3) { // pencils in a pot
    r.cylinder(0, y + tall * 0.36, 0, wide * 0.4, tall * 0.72, color);
    for (let i = 0; i < 4; i++) { const at = (i - 1.5) * wide * 0.17; r.push(); r.translate(at, y + tall * 0.6, 0); r.rotateZ(-at * 0.05); r.cylinder(0, tall * (0.12 + 0.1 * chance(seed, i)), 0, 0.32, tall * 0.5, color); r.cone(0, tall * (0.37 + 0.1 * chance(seed, i)) + 0.5, 0, 0.32, 1, color); r.pop(); }
  } else { // a clock on its case
    r.box(0, y + tall / 2, 0, wide * 0.7, tall, wide * 0.5, color, 0.3);
    r.push(); r.translate(0, top - wide * 0.4, wide * 0.27); r.rotateX(Math.PI / 2); r.cylinder(0, 0, 0, wide * 0.27, 0.12, INK.dial); r.pop();
    // Marks of the hours, and two hands: never the same time.
    const hand = (turn: number, from: number, long: number, thick: number) => { r.push(); r.translate(0, top - wide * 0.4, wide * 0.29); r.rotateZ(-turn * Math.PI * 2); r.box(0, wide * (from + long / 2), 0, thick, wide * long, 0.06, INK.window, 0); r.pop(); };
    for (let hour = 0; hour < 12; hour++) hand(hour / 12, 0.21, hour % 3 ? 0.025 : 0.045, 0.09);
    const time = chance(seed, 41);
    hand(time, 0, 0.12, 0.16); hand((time * 12) % 1, 0, 0.19, 0.1);
    r.cone(0, top + wide * 0.2, 0, wide * 0.42, wide * 0.4, color);
  }
  r.pop();
  if (kind === 0 || kind === 2) {
    r.push(); r.glow(0.55);
    for (let i = 0; i < 7; i++) if (chance(seed + i, 5) > 0.45) r.box(x + (((i * 7) % 5) - 2) * wide * 0.13, y + tall * (0.3 + 0.09 * i), z + wide * 0.31, 0.34, 0.5, 0.06, INK.window, 0.04);
    r.pop();
  }
}

/** Three streets of them, at these metres behind; the further, the darker, the taller and the wider apart. */
const STREETS = [{ z: -11, step: 7, wide: 4.6, tall: 7, color: INK.far }, { z: -24, step: 10, wide: 7, tall: 15, color: INK.far }, { z: -44, step: 16, wide: 11, tall: 26, color: INK.farther }] as const;

/** `streets`: how many of them, the nearest first. A slow device gives them up before anything that one stands on. */
export function drawWorkshop(r: Renderer3D, level: Level, x: number, half: number, streets: number): void {
  for (let part = Math.max(-1, Math.floor((x - half) / PART)); part <= Math.min(Math.ceil(level.width / PART), Math.floor((x + half) / PART)); part++) {
    r.still(`${level.id}:${part}`, bake, (r3) => {
      floors(r3, level, Math.max(0, part * PART), Math.min(level.width, (part + 1) * PART));
      rails(r3, level, part * PART, (part + 1) * PART);
      // Before the start and after the end, the workbench goes on.
      if (part === -1 || (part + 1) * PART > level.width) { const from = part === -1 ? -PART : level.width; let y = 0; while (tileAt(level, part === -1 ? 0 : level.width - 1, y) & TILE.solid) y++; r3.push(); r3.material('varnish'); r3.box(from + PART / 2, (y - 9.2) / 2, -0.06, PART, y + 8.8, DEEP * 2 - 0.12, INK.body, 0.04); r3.pop(); r3.push(); r3.material('polish'); r3.glow(0.12); r3.box(from + PART / 2, y - 0.11, 0.04, PART, 0.22, DEEP * 2 + 0.16, INK.edge, 0.06); r3.pop(); }
    });
  }
  STREETS.slice(0, streets).forEach(({ z, step, wide, tall, color }, street) => {
    const reach = half * (1 - z / 30);
    const long = step * 5;
    for (let part = Math.floor((x - reach) / long); part <= Math.floor((x + reach) / long); part++) r.still(`street${street}:${part}`, bake, (r3) => {
      for (let i = 0; i < 5; i++) {
        const seed = part * 5 + i;
        const [a, b, c] = [chance(seed, street), chance(seed, street + 9), chance(seed, street + 17)];
        thing(r3, Math.floor(a * 5), part * long + (i + 0.5 + (b - 0.5) * 0.4) * step, -10, z, wide * (0.75 + 0.45 * b), 10 + tall * (0.45 + 0.6 * c), color, seed + street * 100);
      }
    });
  });
}
