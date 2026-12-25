// What a theme of the chess has to keep, whoever draws it: chess.object.json says the limits, and nothing here is a matter of taste.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import object from './chess.object.json';
import { faultsOf } from './form.mjs';
import * as measure from './theme.mjs';

const { triangles, contrast, silhouettes, weight } = object.constraints;
const { KINDS } = measure;
/** One fault in the file each time: the way to the key, what is put there, and the key that has to be named. */
const FAULTS: [name: string, spoil: (theme: any) => void, key: string][] = [
  ['a colour by its name', (theme) => { theme.palette.wax.color = 'red'; }, 'palette.wax.color'],
  ['a short colour', (theme) => { theme.camps[1].palette.coat.color = '#fff'; }, 'camps[1].palette.coat.color'],
  ['a matter that does not exist', (theme) => { theme.palette.wax.matter = 'gold'; }, 'palette.wax.matter'],
  ['a shape that does not exist', (theme) => { theme.camps[0].king.parts[2][0] = 'torus'; }, 'camps[0].king.parts[2]'],
  ['numbers that are missing', (theme) => { theme.camps[0].queen.parts[0].pop(); theme.camps[0].queen.parts[0].splice(3); }, 'camps[0].queen.parts[0]'],
  ['a colour in the light as numbers', (theme) => { theme.light.lamp.color = [0.9, 0.45, 0.2]; }, 'light.lamp.color'],
  ['a third camp', (theme) => { theme.camps.push(theme.camps[0]); }, 'camps'],
  ['a figure that is missing', (theme) => { delete theme.camps[1].rook; }, 'camps[1].rook'],
  ['a key that nothing reads', (theme) => { theme.camps[0].soft = true; }, 'camps[0].soft'],
  ['a line without a width on a wide screen', (theme) => { theme.line[1] = -0.022; }, 'line'],
  ['a light below nothing', (theme) => { theme.light.lamp.color.strength = -0.9; }, 'light.lamp.color.strength'],
  ['a share above all of it', (theme) => { theme.light.mood.shadow = 1.5; }, 'light.mood.shadow'],
  ['a picture without light', (theme) => { theme.light.mood.exposure = 0; }, 'light.mood.exposure'],
  ['colours beyond themselves', (theme) => { theme.light.mood.saturation = 3; }, 'light.mood.saturation'],
  ['corners that take no shade', (theme) => { theme.light.mood.occlusion.radius = -0.4; }, 'light.mood.occlusion.radius'],
  ['a halo without a size', (theme) => { theme.light.mood.backdrop.glow.radius = 0; }, 'light.mood.backdrop.glow.radius'],
  ['a colour that shines too much', (theme) => { theme.palette.wax.glow = 9; }, 'palette.wax.glow'],
  ['a light that comes from nowhere', (theme) => { theme.light.mood.key.direction = [0, 0, 0]; }, 'light.mood.key.direction'],
  ['a lamp that reaches nothing', (theme) => { theme.light.lamp.reach = 0; }, 'light.lamp.reach'],
  ['a lamp out of the room', (theme) => { theme.light.lamp.at[1] = 120; }, 'light.lamp.at'],
  ['a figure turned inside out', (theme) => { theme.camps[0].king.scale = -1; }, 'camps[0].king.scale'],
  ['a figure that turns without end', (theme) => { theme.camps[0].king.yaw = 90; }, 'camps[0].king.yaw'],
  ['a figure that lies down', (theme) => { theme.camps[1].pawn.lean = [1.6, 0, 0, 0]; }, 'camps[1].pawn.lean'],
  ['a colour that nothing draws', (theme) => { theme.palette.moon = { color: '#ffffff' }; }, 'palette.moon'],
];

/** One part of each shape, right as it is, and what makes it wrong: the place of the number after the colour, inside a list or not, and the number. */
const PARTS: [shape: string, numbers: (number | number[])[], spoils: [place: number, inside: number, value: number][]][] = [
  ['loft', [8, 0, [0, 0, 0, 0.2, 0.2], [1, 0, 0, 0.1, 0.1]], [[0, -1, 2], [1, -1, 9], [2, 0, 5], [3, 3, -0.1], [3, 4, 0]]],
  ['limb', [[0, 0, 0, 0.1], [0, 1, 0, 0.1]], [[0, 3, -0.1], [1, 1, 40]]],
  ['plate', [[0, 1, 0], [0, 0, 0], 0.02, 0, 0, 0.1, 0, 0, 0.1], [[0, 1, 9], [1, 0, 90], [2, -1, -0.02], [2, -1, 0], [5, -1, 12]]],
  ['ball', [0, 1, 0, 0.1, 0.1, 0.1], [[1, -1, 9], [3, -1, -0.1], [5, -1, 0]]],
  ['cone', [0, 1, 0, 0.1, 0.2, 0], [[0, -1, 9], [3, -1, -0.1], [4, -1, 0], [5, -1, 90]]],
  ['box', [0, 1, 0, 0.1, 0.1, 0.1, 0, 0, 0], [[2, -1, 9], [3, -1, -0.1], [5, -1, 0], [8, -1, 90]]],
];

describe.each(['emo'])('the theme %s of the chess', (name) => {
  const text = readFileSync(new URL(`../../src/games/echecs/themes/${name}.json`, import.meta.url), 'utf8');
  const theme = JSON.parse(text);

  it('has the form that the page trusts', () => {
    expect(faultsOf(theme, object)).toEqual([]);
    expect(gzipSync(text).length).toBeLessThan(weight.gzip);
  });

  it.each(FAULTS)('is refused with %s', (_, spoil, key) => {
    const spoiled = JSON.parse(text);
    spoil(spoiled);
    expect(faultsOf(spoiled, object).map((fault) => fault.split(': ')[0])).toContain(key);
  });

  it.each(PARTS)('is refused with a %s out of its limits', (shape, numbers, spoils) => {
    const told = (own: (number | number[])[]) => {
      const spoiled = JSON.parse(text);
      spoiled.things.push([shape, spoiled.things[0][1], ...own]);
      return faultsOf(spoiled, object).map((fault: string) => fault.split(': ')[0]);
    };
    expect(told(numbers)).toEqual([]);
    for (const [place, inside, value] of spoils) {
      const own = structuredClone(numbers);
      if (inside < 0) own[place] = value;
      else (own[place] as number[])[inside] = value;
      expect(told(own), `${shape} ${place} ${inside} ${value}`).toEqual([`things[${theme.things.length}]`]);
    }
  });

  it('stays light', () => {
    for (const camp of [0, 1]) for (const role of KINDS) expect(measure.trianglesOfFigure(theme, camp, role), role).toBeLessThan(triangles.figure);
    expect(measure.trianglesOfRound(theme)).toBeLessThan(triangles.aim);
  });

  it('is seen on both squares, from the chair, on a phone', () => {
    // Else a line does not count.
    expect(theme.line[0] * measure.farSquare()).toBeGreaterThanOrEqual(contrast.rimCssPixels);
    const all: any[] = measure.contrasts(theme);
    const tell = ({ camp, role, square, plain, point, alone }: any) => `${theme.camps[camp].name}, ${role} on ${square}: ${point.median.toFixed(2)} at each point, ${alone.median.toFixed(2)} for the line alone, ${plain.median.toFixed(2)} all together`;
    // The first number has to reach the floor. The two others are signals: the line without the body, then both mixed.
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
