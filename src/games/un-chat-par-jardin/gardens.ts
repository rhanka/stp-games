/** What makes each garden and each cat its own: a ground, a plant with its own shape, a coat. A garden is never told by its colour alone. */
import { hex } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Sheet } from '../../grids/game';
import { bordersOf, keptFor, outlineOf } from '../../grids/zones';
import { CAT, type Village } from './rules';

export type Plant = 'daisies' | 'lavender' | 'pebbles' | 'roses' | 'slabs' | 'pumpkins' | 'lettuces' | 'snow';
export interface Garden { readonly ground: Color; readonly plant: Plant; readonly tint: Color; readonly heart: Color }
export const GARDENS: readonly Garden[] = [
  { ground: hex(0x86b64c), plant: 'daisies', tint: hex(0xfffaf0), heart: hex(0xf0b429) },
  { ground: hex(0xb9a5dc), plant: 'lavender', tint: hex(0x5b3f9e), heart: hex(0x5d7a45) },
  { ground: hex(0xeacb73), plant: 'pebbles', tint: hex(0xa6884a), heart: hex(0xfff0c4) },
  { ground: hex(0xe79a9d), plant: 'roses', tint: hex(0xb3202f), heart: hex(0x2f6b34) },
  { ground: hex(0x7fb0d2), plant: 'slabs', tint: hex(0x4b7796), heart: hex(0xb9d8ea) },
  { ground: hex(0xe08d45), plant: 'pumpkins', tint: hex(0xa83f0c), heart: hex(0x46651f) },
  { ground: hex(0xa8794f), plant: 'lettuces', tint: hex(0x8fd05a), heart: hex(0xd4f29a) },
  { ground: hex(0xefeade), plant: 'snow', tint: hex(0x7f8f9c), heart: hex(0xc9d3da) },
];

export interface Coat { readonly fur: Color; readonly chest: Color; readonly mark: Color; readonly eyes: Color }
const coat = (fur: number, chest: number, mark: number, eyes: number): Coat => ({ fur: hex(fur), chest: hex(chest), mark: hex(mark), eyes: hex(eyes) });
/** One for each garden. The first six settle on the wall one after the other: Caramel, Réglisse, Flocon, Brume, Moustache, Pépite. */
export const COATS: readonly Coat[] = [
  coat(0xe08a35, 0xfdf0d8, 0xa9540f, 0x2f7d3a), coat(0x2f2a33, 0x3d3743, 0x191720, 0xf2c230), coat(0xfaf4e8, 0xffffff, 0xd9cbb4, 0x3b8fd0), coat(0x8b93a3, 0xe6e9ef, 0x596273, 0xe5a526),
  coat(0x35313b, 0xffffff, 0x1d1a22, 0x6fbf4a), coat(0xf1c98a, 0xfff6e2, 0xd29a4c, 0x3e8f5c), coat(0x8e6a45, 0xe9d3b0, 0x4a3320, 0x9ccc3c), coat(0xf0dfc4, 0xfbf3e4, 0x54392b, 0x4aa3df),
];
export const HEDGE = hex(0x3f6b2c);
export const EYE = hex(0x1c1512);
export const NOSE = hex(0xe58a8a);
export const TWIG = hex(0x5a3a1e);
export const PAW = hex(0x6b5138);
export const LIT = hex(0xffd76a);
export const UNLIT = hex(0x6a6f76);
export const POST = hex(0x3a3532);

/** Kept with a village: its hedges, the first cell of each garden, where its lantern stands, and the outline of each part. */
export const hedgesOf = keptFor((village: Village) => bordersOf(village.columns, village.rows, (a, b) => a >= 0 && b >= 0 && village.garden[a] !== village.garden[b]));
export const lanternsOf = keptFor(({ garden, columns }: Village) => Array.from({ length: columns }, (_, own) => garden.indexOf(own)));
export const outlinesOf = keptFor(({ columns, rows, parts }: Village) => parts.map((cells) => outlineOf(columns, rows, cells)));

/** The cells that a cat rules out now, for its steps. The same array from one frame to the next. */
const steps = new Uint8Array(64);
export function stepsIn({ puzzle: { seen }, values }: Sheet<Village>): Uint8Array {
  steps.fill(0);
  for (let at = 0; at < values.length; at++) if (values[at] === CAT) for (const other of seen[at]) steps[other] = 1;
  return steps;
}

/** The end: a hop that goes from one row to the next. From 0, on the ground, to 1. */
export const hopOf = (finish: number, row: number, calm: boolean): number => {
  if (finish < 0 || calm) return 0;
  const time = finish - 0.25 - row * 0.13;
  return time <= 0 || time > 1.1 ? 0 : Math.abs(Math.sin((time / 0.55) * Math.PI)) * (time > 0.55 ? 0.5 : 1);
};

/** How a cat feels, and how it moves then. The same object each time. */
export interface Mood { face: 'calm' | 'happy' | 'cross'; hop: number; turn: number; lean: number; side: number; tall: number; wide: number; heart: number }
const mood: Mood = { face: 'calm', hop: 0, turn: 0, lean: 0, side: 0, tall: 1, wide: 1, heart: -1 };
export const HAPPY = 1.5;

/**
 * Each cat has its own way: when its garden is lit, one hops, one turns round, one sways, one stretches. When two of them cannot live so, one
 * shakes its head, one puffs itself up, one looks away, one crouches. With reduced motion only the faces and the still poses are left.
 */
export function moodOf({ puzzle: { garden, columns }, right, wrong, since, time, finish }: Sheet<Village>, at: number, calm: boolean): Mood {
  const own = garden[at];
  const way = own % 4;
  Object.assign(mood, STILL);
  if (wrong?.cells?.includes(at)) {
    mood.face = 'cross';
    let youngest = 1;
    for (const cell of wrong.cells) youngest = Math.min(youngest, since[cell]);
    const fresh = calm ? 0 : Math.max(0, 1 - youngest / 0.9);
    if (way === 0) mood.turn = Math.sin(time * 26) * 0.4 * fresh;
    else if (way === 1) {
      mood.wide = 1.16 + Math.sin(time * 30) * 0.03 * fresh;
      mood.tall = 1.08;
    } else if (way === 2) mood.turn = 0.75;
    else {
      mood.tall = 0.8;
      mood.wide = 1.12;
      mood.side = Math.sin(time * 34) * 0.03 * fresh;
    }
    return mood;
  }
  const age = right[2 * columns + own];
  if (finish >= 0) mood.face = 'happy';
  if (calm || finish >= 0 || age < 0 || age >= HAPPY) return mood;
  mood.face = 'happy';
  mood.heart = age / HAPPY;
  // Once it has landed.
  const share = Math.min(1, Math.max(0, (age - 0.35) / 0.9));
  const wave = Math.sin(share * Math.PI);
  if (way === 0) mood.hop = Math.abs(Math.sin(share * Math.PI * 2)) * 0.26;
  else if (way === 1) mood.turn = share * share * (3 - 2 * share) * 2 * Math.PI;
  else if (way === 2) mood.lean = Math.sin(share * Math.PI * 4) * 0.2 * wave;
  else {
    mood.tall = 1 + wave * 0.24;
    mood.wide = 1 - wave * 0.1;
  }
  return mood;
}
const STILL: Mood = { ...mood };

/** A heart that rises over a happy cat. `share`: of its time. */
export function drawHeart(r: Renderer, x: number, y: number, size: number, share: number): void {
  if (share < 0.2) return;
  const age = (share - 0.2) / 0.8;
  const own = size * 0.13 * Math.min(1, age * 6) * Math.min(1, (1 - age) * 4);
  const up = y - size * (0.42 + age * 0.28);
  for (const [grown, color] of [[own * 1.35, WHITE], [own, HEART]] as const) {
    r.circle(x - grown * 0.52, up, grown * 0.62, color);
    r.circle(x + grown * 0.52, up, grown * 0.62, color);
    r.poly([x - grown * 1.08, up + grown * 0.26, x + grown * 1.08, up + grown * 0.26, x, up + grown * 1.4], color);
  }
}
const HEART = hex(0xe2364f);
const WHITE = hex(0xffffff);

/** The village on its stone of the path. */
export function drawPlan(r: Renderer, { columns, garden, solution }: Village, x: number, y: number, size: number): void {
  const side = size / columns;
  for (let at = 0; at < garden.length; at++) {
    let long = 1;
    while ((at + long) % columns !== 0 && garden[at + long] === garden[at]) long++;
    r.rect(x + (at % columns) * side, y + Math.floor(at / columns) * side, side * long, side, GARDENS[garden[at]].ground);
    at += long - 1;
  }
  for (let at = 0; at < garden.length; at++) if (solution[at] === CAT) r.circle(x + ((at % columns) + 0.5) * side, y + (Math.floor(at / columns) + 0.5) * side, side * 0.34, EYE);
}
