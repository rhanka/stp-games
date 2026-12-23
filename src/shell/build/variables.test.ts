import { expect, it } from 'vitest';
import css from '@sentropic/design-system-themes/css/sent-tech.css?raw';
import values from '../theme/games.css?raw';
import { keepUsed, readSources } from './variables';
import { themeFromCss } from './theme';

const sources = await readSources('src');
const short = keepUsed(css, sources);
/** The sheet as a list of blocks: the first line of each one, and its variables. */
const blocks = (sheet: string) => sheet.split('{\n').map((block) => new Map([...block.matchAll(/^\s*(--st-[\w-]+): ([^;]*);$/gm)].map(([, name, value]) => [name, value])));

it('keeps every variable that a script or a sheet names, with the same value in each light', () => {
  const [all, kept] = [blocks(css), blocks(short)];
  expect(kept).toHaveLength(all.length);
  const read = new Set([...sources.values()].flatMap((text) => text.match(/--st-[\w-]+/g) ?? []));
  expect(read.size).toBeGreaterThan(50);
  all.forEach((block, index) => {
    for (const name of read) expect(kept[index].get(name), name).toBe(block.get(name));
    // What they refer to is there too.
    for (const value of kept[index].values()) for (const name of value.match(/--st-[\w-]+/g) ?? []) expect(kept[index].get(name), name).toBe(block.get(name));
  });
  expect(short.length).toBeLessThan(css.length / 5);
});

it('keeps the colours of the games, whose names are built by a script', () => {
  for (const dark of [false, true]) {
    expect(themeFromCss(short, dark)).toEqual(themeFromCss(css, dark));
    expect(themeFromCss(`${short}\n${values}`, dark)).toEqual(themeFromCss(`${css}\n${values}`, dark));
  }
});

it('stops when it cannot tell what a script reads, or when the theme is written in another way', () => {
  const sheet = ':root {\n  --st-a-one: 1px;\n  --st-a-two: var(--st-b);\n  --st-b: 2px;\n  --st-c: 3px;\n}';
  expect(keepUsed(sheet, new Map([['a.css', 'width: var(--st-a-two)']]))).toBe(':root {\n  --st-a-two: var(--st-b);\n  --st-b: 2px;\n}');
  expect(keepUsed(sheet, new Map([['a.ts', "read(`--st-a-${name}`); name = 'one'"]]))).toBe(':root {\n  --st-a-one: 1px;\n}');
  expect(() => keepUsed(sheet, new Map([['a.ts', 'read(`--st-a-${name}`)']]))).toThrow('a.ts builds the names --st-a-');
  expect(() => keepUsed(':root{--st-a:1px}', new Map())).toThrow('one variable on each line');
});
