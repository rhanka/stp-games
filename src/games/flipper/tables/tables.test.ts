import { expect, it } from 'vitest';
import { TABLE_NAMES, TABLES } from './index';
import { PARTS } from '../testing/parts';
import { READY } from './ready';

const reference = import.meta.glob('../../../../docs/design/pinball/tables/*.mjs', { import: 'default', eager: true });
const byName = Object.fromEntries(Object.entries(reference).map(([path, table]) => [path.split('/').at(-1)!.replace('.mjs', ''), table]));

it('has the thirteen tables of the reference, and no other', () => {
  expect(Object.keys(byName)).toHaveLength(13);
  expect([...TABLE_NAMES].sort()).toEqual(Object.keys(byName).sort());
});

it.each(TABLE_NAMES)('%s is the table of the reference', (name) => {
  expect(TABLES[name]).toEqual(byName[name]);
  // The order of the parts is the order in which the ball meets them.
  expect(Object.keys(TABLES[name].parts)).toEqual(Object.keys((byName[name] as typeof TABLES[typeof name]).parts));
});

it('gives each table its own value of the option, and offers those that have a part', () => {
  expect(new Set(TABLE_NAMES.map((name) => TABLES[name].id)).size).toBe(13);
  expect(READY.map(({ value }) => value).sort()).toEqual(Object.keys(PARTS).sort());
  // The game knows the value and the title of a story before its part is loaded.
  for (const { value, label } of READY) {
    expect(TABLE_NAMES.map((name) => TABLES[name])).toContain(PARTS[value].table);
    expect([PARTS[value].table.id, PARTS[value].story.title]).toEqual([value, label]);
  }
});
