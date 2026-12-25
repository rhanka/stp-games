import { expect, it } from 'vitest';
import { testTheme } from '../../core/testing';
import { contrast, luminance } from '../../gl/color';
import type { Color } from '../../gl/types';
import { woodsOf } from '../../gl/wood';
import values from './games.css?raw';
import css from './round.css?raw';
import { sidesOf } from './sides';

const hex = (text: string): Color => [...[1, 3, 5].map((at) => parseInt(text.slice(at, at + 2), 16) / 255), 1] as unknown as Color;

/** Of the house, then of each age that has its own. */
const grounds = [/\.g-token\.g-now \{[^}]*background: var\([\w-]+, (#[\da-f]{6})\);/.exec(css)!, ...values.matchAll(/--st-semantic-game-turn-ground: (#[\da-f]{6});/g)].map((match) => hex(match[1]));

it.each(['aligne-4', 'dames', 'echecs', 'la-percee', 'le-morpion-gigogne', 'mare', 'moulin', 'paires', 'renard', 'reversi'])('shows both pawns of %s at 3:1 or more on the ground of who plays', (id) => {
  for (const [side, pair] of sidesOf(id).entries()) {
    for (const color of pair) {
      for (const ground of grounds) expect(contrast(hex(color), ground), `side ${side}, ${color}`).toBeGreaterThanOrEqual(3);
    }
  }
});

it('gives the pawns the colours of the pieces that the canvas draws', () => {
  const { red, yellow, ebony, ivory } = woodsOf(testTheme);
  expect(sidesOf('aligne-4').map(([, shade]) => hex(shade))).toEqual([red.face, yellow.face]);
  // In reversi the first side has the black discs, the second one those of ivory.
  const [dark, light] = sidesOf('reversi').map(([pawn]) => luminance(hex(pawn)));
  expect(light > dark).toBe(luminance(ivory.face) > luminance(ebony.face));
  // White against black in the games of wood, and the general colours for a game without pieces.
  for (const id of ['echecs', 'dames', 'reversi']) expect(contrast(hex(sidesOf(id)[0][0]), hex(sidesOf(id)[1][0])), id).toBeGreaterThanOrEqual(3);
  expect(sidesOf('paires')).toEqual(sidesOf('another'));
});
