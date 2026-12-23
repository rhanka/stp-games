import design from '@sentropic/design-system-themes/css/sent-tech.css?raw';
import { expect, it } from 'vitest';
import { contrast, mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import reader from '../../gl/theme.ts?raw';
import css from './round.css?raw';
import { sidesOf } from './sides';

const hex = (text: string): Color => [...[1, 3, 5].map((at) => parseInt(text.slice(at, at + 2), 16) / 255), 1] as unknown as Color;
/** From https://bottosson.github.io/posts/oklab, to sRGB. */
function oklch(lightness: number, chroma: number, hue: number): Color {
  const [a, b] = [chroma * Math.cos((hue * Math.PI) / 180), chroma * Math.sin((hue * Math.PI) / 180)];
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const encode = (value: number) => Math.min(1, Math.max(0, value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055));
  return [
    encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), 1,
  ];
}
function read(value: string): Color {
  if (value.startsWith('#')) return hex(value);
  const [, l, c, h] = /^oklch\(([.\d]+)% ([.\d]+) ([.\d]+)\)$/.exec(value)!;
  return oklch(Number(l) / 100, Number(c), Number(h));
}
/** A colour of the capsule by day, then in the evening. */
function resolve(color: string): Color[] {
  const mixed = /^color-mix\(in srgb, (.*), #fff (\d+)%\)$/.exec(color);
  if (mixed) return resolve(mixed[1]).map((base) => mix(base, [1, 1, 1, 1], Number(mixed[2]) / 100));
  const name = /^var\((--[\w-]+)\)$/.exec(color)?.[1];
  if (!name) return [hex(color)];
  const values = [...design.matchAll(new RegExp(`${name}: ([^;]*);`, 'g'))].map((match) => match[1]);
  expect(values.length, name).toBeGreaterThan(1);
  return [read(values[0]), read(values.at(-1)!)];
}

const ground = hex(/\.g-token\.g-now \{[^}]*background: (#[\da-f]{6});/.exec(css)![1]);

it.each(['echecs', 'dames', 'reversi', 'aligne-4', 'paires'])('shows both pawns of %s at 3:1 or more on the ground of who plays', (id) => {
  for (const [side, pair] of sidesOf(id).entries()) {
    for (const color of pair) {
      for (const shown of resolve(color)) expect(contrast(shown, ground), `side ${side}, ${color}`).toBeGreaterThanOrEqual(3);
    }
  }
});

it('gives the pawns the colours of the pieces that the canvas draws', () => {
  // The first two of `theme.pieces`, which reversi and aligne-4 give to their two sides.
  const [, pieces] = /pieces: \[([^\]]*)\]/.exec(reader)!;
  const names = [...pieces.matchAll(/color\('([\w-]+)'\)/g)].map((match) => `var(--st-semantic-${match[1]})`);
  for (const id of ['reversi', 'aligne-4']) expect(sidesOf(id).map(([, shade]) => shade), id).toEqual(names.slice(0, 2));
  // White against black in the games of wood, and the general colours for a game without pieces.
  for (const id of ['echecs', 'dames']) expect(contrast(hex(sidesOf(id)[0][0]), hex(sidesOf(id)[1][0])), id).toBeGreaterThanOrEqual(3);
  expect(sidesOf('paires')).toEqual(sidesOf('another'));
});
