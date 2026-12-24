/** Colours of the tiles. The letters are those of pictures.ts. */
import { hex, mix } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Sheet } from '../../grids/game';
import { keptFor } from '../../grids/zones';
import { type Picture, readPicture, TILE } from './rules';
import { SHOWN } from './pictures';

export const TONES: Readonly<Record<string, Color>> = {
  r: hex(0xd8402f), o: hex(0xee8a2c), y: hex(0xf6c63f), g: hex(0x5fb04a), d: hex(0x2e7147), b: hex(0x3a78c2), c: hex(0x9ad4ee), n: hex(0x8a5a37),
  k: hex(0x3a3542), w: hex(0xfbf6ea), p: hex(0xf29ab4), v: hex(0x8a63bd), s: hex(0x9aa3ad), e: hex(0xefcf9b),
};
const PALE = Object.fromEntries(Object.entries(TONES).map(([letter, tone]) => [letter, mix(tone, hex(0xf6efe0), 0.52)]));
/**
 * A tile has its colour as soon as it is laid. One that is out of place takes the colour of the nearest tile of the picture: nothing tells it
 * from the others.
 */
const glazesOf = keptFor(({ columns, tones }: Picture): readonly Color[] => tones.map((_, at) => {
  let [nearest, best] = ['b', Infinity];
  tones.forEach((tone, other) => {
    const far = Math.hypot((at % columns) - (other % columns), Math.floor(at / columns) - Math.floor(other / columns));
    if (tone !== '.' && far < best) [nearest, best] = [tone, far];
  });
  const tone = LAID[nearest] ?? TONES[nearest];
  return mix(tone, (at * 7 + (at >> 3)) & 1 ? DARK : tone, 0.09);
}));
const DARK = hex(0x2c1a0f);
/** Cream and grey are near the mortar: they are stronger until the end. */
const LAID: Readonly<Record<string, Color>> = { e: hex(0xe3954a), s: hex(0x748596) };
export const glazeOf = (picture: Picture, at: number): Color => glazesOf(picture)[at];
export const BRUSH = hex(0x1f6f86);
/** The three colours that a picture has the most of, for the bowls. */
export const bowlsOf = keptFor(({ tones }: Picture): readonly Color[] => {
  const counts = new Map<string, number>();
  for (const tone of tones) if (tone !== '.') counts.set(tone, (counts.get(tone) ?? 0) + 1);
  const most = [...counts].sort((a, b) => b[1] - a[1]).map(([tone]) => tone);
  return [0, 1, 2].map((i) => TONES[most[i % most.length]]);
});

export const toneOf = ({ tones, ground }: Picture, at: number): Color => (tones[at] === '.' ? PALE[ground] : TONES[tones[at]]);

/** From 0 to 1 for each cell, once the picture is found: the tiles turn over in a wave, from a corner. */
export const TURN = 0.4;
export function turnOf({ finish, puzzle: { columns, rows } }: Pick<Sheet<Picture>, 'finish' | 'puzzle'>, at: number, calm: boolean): number {
  if (finish < 0) return 0;
  if (calm) return 1;
  const far = (at % columns) + Math.floor(at / columns);
  return Math.min(1, Math.max(0, (finish - 0.15 - (far / (columns + rows)) * 1.05) / TURN));
}

/** After the last tile has turned, a light goes over the picture: from 0 to 1 on a cell. */
export function shineOf({ finish, puzzle: { columns, rows } }: Pick<Sheet<Picture>, 'finish' | 'puzzle'>, at: number, calm: boolean): number {
  if (finish < 0 || calm) return 0;
  const far = ((at % columns) + rows - Math.floor(at / columns)) / (columns + rows);
  return Math.max(0, 1 - Math.abs((finish - 1.65) / 0.8 - far) * 5);
}

/** Small tiles that fly over the picture at the end: where they are, in cells from its middle, and how large. The same object each time. */
export const FLYING = 26;
const flying = { x: 0, z: 0, up: 0, size: 0, turn: 0 };
export function flyingAt(finish: number, i: number, columns: number) {
  const age = (finish - 1.1 - (i % 7) * 0.08) / 1.7;
  const angle = i * 2.4, far = columns * (0.12 + 0.46 * Math.max(0, age)) * (0.6 + 0.4 * ((i * 5) % 4) / 3);
  flying.x = Math.cos(angle) * far;
  flying.z = Math.sin(angle) * far;
  flying.up = age <= 0 ? 0 : columns * 0.62 * age * (1.25 - age);
  flying.size = age <= 0 || age >= 1 ? 0 : 0.34 * Math.min(1, 4 * (1 - age));
  flying.turn = age * 7 + i;
  return flying;
}
export const FLYING_TONES = ['r', 'y', 'g', 'c', 'p', 'o', 'v'].map((tone) => TONES[tone]);

/** The last picture found, or the one that is on show until then. */
export const shownPicture = ({ trophy }: Sheet<Picture>): Picture => trophy ?? (shown ??= readPicture(SHOWN, false));
let shown: Picture | null = null;

/** A finished picture, small. */
export function drawPicture(r: Renderer, puzzle: Picture, x: number, y: number, size: number): void {
  const { columns, solution } = puzzle;
  const side = size / columns;
  r.rect(x, y, size, size, PALE[puzzle.ground]);
  for (let at = 0; at < solution.length; at++) {
    if (solution[at] !== TILE) continue;
    let long = 1;
    // Tiles alike side by side are one box.
    while ((at + long) % columns !== 0 && puzzle.tones[at + long] === puzzle.tones[at]) long++;
    r.rect(x + (at % columns) * side, y + Math.floor(at / columns) * side, side * long, side, toneOf(puzzle, at));
    at += long - 1;
  }
}
