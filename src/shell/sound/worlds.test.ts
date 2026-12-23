import { expect, it } from 'vitest';
import { WORLDS } from '../../audio/worlds';
import { worldOf } from './worlds';

it('gives a game a music that exists, and none to a game that is not listed', () => {
  const ids = Object.keys(import.meta.glob('../../games/*/index.ts')).map((path) => path.split('/').at(-2)!);
  const listed = ids.filter((id) => worldOf(id));
  expect(listed).toEqual(expect.arrayContaining(['dames', 'echecs', 'flipper', 'petit-saut']));
  for (const id of listed) expect(WORLDS[worldOf(id)!].id).toBe(worldOf(id));
  for (const id of ['nowhere', 'constructor']) expect(worldOf(id)).toBeUndefined();
});
