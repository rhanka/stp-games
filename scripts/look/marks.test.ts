// What says something on the board has to be seen on it: chess.object.json says how much.
import { expect, it } from 'vitest';
import object from './chess.object.json';
import { LOOKS, marks } from './marks.mjs';

const { least } = object.constraints.marks;
const [first, second] = (process.env.TELL ?? process.env.CI) ? ['classique', 'salon'] : [];
const looks = Object.keys(LOOKS).filter((look) => look === first || look === second || look === 'emo');
const views = looks.flatMap((look) => ['assis', 'haut'].flatMap((camera) => [false, true].map((dark) => ({ look, camera, light: dark ? 'evening' : 'day', dark }))));

it.each(views)('are seen in the look $look, $camera, $light', ({ look, camera, dark, light }) => {
  const all: { sign: string; square: string; ground: number; itself: number; best: number }[] = marks(look, dark, camera);
  const tell = ({ sign, square, ground, itself }: (typeof all)[number]) => `${sign}, ${square}: ${ground.toFixed(2)} on its ground, ${itself.toFixed(2)} in itself`;
  if ((process.env.TELL ?? process.env.CI)) console.log([`${look} ${camera} ${light}`, ...all.map(tell)].join('\n'));
  if (look === 'emo') expect(all.filter(({ best }) => best < least).map(tell)).toEqual([]);
}, 120_000);
