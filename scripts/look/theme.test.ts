// What a theme of the chess has to keep, whoever draws it: chess.object.json says the limits, and nothing here is a matter of taste.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import object from './chess.object.json';
import * as measure from './theme.mjs';

const { triangles, contrast, silhouettes, weight } = object.constraints;
const { KINDS } = measure;
const inParts = (parts: any[]): string[] => parts.map((part) => part[1]);
const namesIn = (value: any): string[] => (value && typeof value === 'object' ? ('name' in value ? [value.name] : Object.values(value).flatMap(namesIn)) : []);
/** Colours of a light that are numbers and not a name of the palette. */
const numbersIn = (value: any, key = ''): string[] => {
  if (!value || typeof value !== 'object') return [];
  return /color|sky|bounce|top|middle|bottom/.test(key) && Array.isArray(value) ? [key] : Object.entries(value).flatMap(([name, inner]) => numbersIn(inner, name));
};

describe.each(['emo'])('the theme %s of the chess', (name) => {
  const text = readFileSync(new URL(`../../src/games/echecs/themes/${name}.json`, import.meta.url), 'utf8');
  const theme = JSON.parse(text);

  it('is data that names its colours, for the roles of the object', () => {
    expect(numbersIn(theme.light)).toEqual([]);
    for (const color of [...object.colors, ...inParts(theme.things), ...namesIn(theme.light)]) expect(theme.palette, color).toHaveProperty(color);
    expect(theme.camps).toHaveLength(object.camps);
    for (const camp of theme.camps) {
      for (const role of Object.keys(object.roles)) for (const color of inParts([...camp.base, ...camp[role].parts])) expect(camp.palette, `${role} ${color}`).toHaveProperty(color);
      for (const color of [camp.rim.color, camp.token.color, camp.token.line]) expect(camp.palette).toHaveProperty(color);
    }
    expect(gzipSync(text).length).toBeLessThan(weight.gzip);
  });

  it('stays light', () => {
    for (const camp of [0, 1]) for (const role of KINDS) expect(measure.trianglesOfFigure(theme, camp, role), role).toBeLessThan(triangles.figure);
    expect(measure.trianglesOfRound(theme)).toBeLessThan(triangles.aim);
  });

  it('is seen on both squares, from the chair, on a phone', () => {
    // Else a line does not count.
    expect(theme.line[0] * measure.farSquare()).toBeGreaterThanOrEqual(contrast.rimCssPixels);
    const all: any[] = measure.contrasts(theme);
    const tell = ({ camp, role, square, plain, point }: any) => `${theme.camps[camp].name}, ${role} on ${square}: ${point.median.toFixed(2)} at each point, ${plain.median.toFixed(2)} all together`;
    // The second number is a signal only: it mixes the line with the body.
    if (process.env.TELL) console.log(all.map(tell).join('\n'));
    expect(all.filter(({ point }) => point.median < contrast.outlineMedian || point.share < contrast['outlineShareAbove1.3']).map(tell)).toEqual([]);
    const [one, other] = [0, 1].map((camp) => all.filter((figure) => figure.camp === camp).reduce((sum, { light }) => sum + light / KINDS.length / 2, 0.05));
    if (process.env.TELL) console.log('between the camps', Math.max(one, other) / Math.min(one, other));
    expect(Math.max(one, other) / Math.min(one, other)).toBeGreaterThan(contrast.betweenCamps);
  });

  it('has six shapes that differ, from the chair and from above', () => {
    for (const camp of [0, 1]) for (const high of [false, true]) {
      const pairs = measure.overlaps(theme, camp, high) as [string, number][];
      if (process.env.TELL) console.log(theme.camps[camp].name, high ? 'from above' : 'from the chair', pairs.slice(0, 4).map(([pair, share]) => `${pair} ${share.toFixed(2)}`).join(', '));
      for (const [pair, share] of pairs) expect(share, pair).toBeLessThan(silhouettes.greatestOverlap);
    }
  });
});
