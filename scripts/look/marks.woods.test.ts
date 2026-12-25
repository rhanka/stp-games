// The same as marks.test.ts, for the two older looks: in a file of its own, for GitHub shares the files between its machines.
import { expect, it } from 'vitest';
import { weak } from './marks.mjs';

const VIEWS = ['classique', 'salon'].flatMap((look) => ['assis', 'haut'].flatMap((camera) => [false, true].map((dark) => ({ look, camera, light: dark ? 'evening' : 'day', dark }))));

it.each(VIEWS)('are seen in the look $look, $camera, $light', ({ look, camera, dark }) => {
  expect(weak(look, dark, camera)).toEqual([]);
}, 120_000);
