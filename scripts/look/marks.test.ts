// What says something on the board has to be seen on it: chess.object.json says how much. The two older looks are in marks.woods.test.ts.
import { expect, it } from 'vitest';
import { weak } from './marks.mjs';

it.each(['assis', 'haut'].flatMap((camera) => [false, true].map((dark) => ({ camera, light: dark ? 'evening' : 'day', dark }))))('are seen in the look emo, $camera, $light', ({ camera, dark }) => {
  expect(weak('emo', dark, camera)).toEqual([]);
}, 120_000);
