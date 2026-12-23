import { expect, it } from 'vitest';
import { TABLE_NAMES, TABLES } from './index';
import { READY } from './ready';

const reference = import.meta.glob('../../../../docs/design/pinball/tables/*.mjs', { import: 'default', eager: true });
const byName = Object.fromEntries(Object.entries(reference).map(([path, table]) => [path.split('/').at(-1)!.replace('.mjs', ''), table]));

it('has the ten tables of the reference, and no other', () => {
  expect(Object.keys(byName)).toHaveLength(10);
  expect([...TABLE_NAMES].sort()).toEqual(Object.keys(byName).sort());
});

it.each(TABLE_NAMES)('%s is the table of the reference', (name) => {
  expect(TABLES[name]).toEqual(byName[name]);
  // The order of the parts is the order in which the ball meets them.
  expect(Object.keys(TABLES[name].parts)).toEqual(Object.keys((byName[name] as typeof TABLES[typeof name]).parts));
});

it('gives each table its own value of the option, and offers what is ready', () => {
  expect(new Set(TABLE_NAMES.map((name) => TABLES[name].id)).size).toBe(10);
  expect(READY.map(({ table }) => table)).toContain(TABLES['treasure-island']);
});
