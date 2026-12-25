// What says something on the board has to be seen on it: chess.object.json says how much.
import { expect, it } from 'vitest';
import object from './chess.object.json';
import { LOOKS, marks } from './marks.mjs';

const { least } = object.constraints.marks;
// The two older looks from the chair, where the last move was hardest to see; from above too with TELL.
const views = Object.keys(LOOKS).flatMap((look) => (look === 'emo' || process.env.TELL ? ['assis', 'haut'] : ['assis']).flatMap((camera) => [false, true].map((dark) => ({ look, camera, light: dark ? 'evening' : 'day', dark }))));

it.each(views)('are seen in the look $look, $camera, $light', ({ look, camera, dark, light }) => {
  const all: { sign: string; square: string; ground: number; itself: number; best: number }[] = marks(look, dark, camera);
  const tell = ({ sign, square, ground, itself }: (typeof all)[number]) => `${sign}, ${square}: ${ground.toFixed(2)} on its ground, ${itself.toFixed(2)} in itself`;
  if (process.env.TELL) console.log([`${look} ${camera} ${light}`, ...all.map(tell)].join('\n'));
  expect(all.filter(({ sign, best }) => best < least && (look === 'emo' || sign === 'last move')).map(tell)).toEqual([]);
}, 120_000);
