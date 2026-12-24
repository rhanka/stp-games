/** The first shadow of the theatre, which comes with the game: turn a teapot and a stool. walls.ts has the others. */
import { between, type Stage } from '../../shadows/shadow';
import { arc, bar, bars, box, round } from '../../shadows/solids';

/** The turns of a thing with something at one side, the first one at the left. */
const looks = (fr: string, en: string) => [
  { fr: 'à gauche', en: 'to the left' }, { fr: 'à gauche, un peu vers le mur', en: 'to the left, a little towards the wall' }, { fr: 'vers le mur', en: 'towards the wall' }, { fr: 'à droite, un peu vers le mur', en: 'to the right, a little towards the wall' },
  { fr: 'à droite', en: 'to the right' }, { fr: 'à droite, un peu vers toi', en: 'to the right, a little towards you' }, { fr: 'vers toi', en: 'towards you' }, { fr: 'à gauche, un peu vers toi', en: 'to the left, a little towards you' },
].map((way) => ({ fr: `${fr} ${way.fr}.`, en: `${en} ${way.en}.` }));

const teapot = [
  round(0, 0, [[8, 0], [13, 5], [14, 11], [11, 18], [6, 21]], 0.62),
  round(0, 0, [[6, 21], [2, 24]], 0.8),
  round(0, 0, [[2.4, 24], [2.4, 27]], 0.4),
  bar([-10, 7, 0], [-22, 10, 0], 4.4, 3.2, 0.7),
  bar([-22, 10, 0], [-31, 23, 0], 3.2, 2.6, 0.75),
  ...bars(arc(10, 12, 5, 1.9, -1.9, 5), 1.6, 0.45),
];
const stool = [
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(x * 24, 0, z * 8, 8, 34, 7, 0.4))),
  round(-14, 0, [[12, 32], [18, 38], [18, 50], [12, 56]], 0.62),
  round(14, 0, [[12, 32], [18, 38], [18, 50], [12, 56]], 0.62),
  box(0, 32, 0, 34, 24, 26, 0.66),
  ...bars([[31, 50, 0], [38, 46, 0], [40, 34, 0], [39, 24, 0]], 1.4, 0.8),
];
const string = looks('Ficelle', 'String');
const NEAR = [150, 175, 210, 260, 340];
/** By how far a thing is from showing its side: 0, 1 or 2 steps. */
const aside = (turn: number) => Math.min(turn % 4, 4 - (turn % 4));
const toLeft = (turn: number) => turn < 2 || turn > 6;

export const elephant: Stage = {
  controls: [
    { kind: 'turn', name: { fr: 'La théière', en: 'The teapot' }, says: looks('Bec', 'Spout'), draws: [teapot], loose: true },
    // Its string is at the right as it is built.
    { kind: 'turn', name: { fr: 'Le tabouret', en: 'The stool' }, says: string.map((_, i) => string[(i + 4) % 8]), draws: [stool], loose: true },
    {
      kind: 'slide', name: { fr: 'La lampe', en: 'The lamp' }, loose: true,
      ends: [{ fr: 'Tout près : grandes ombres', en: 'Very near: large shadows' }, { fr: 'Loin : petites ombres', en: 'Far: small shadows' }],
      says: [{ fr: 'Tout près.', en: 'Very near.' }, { fr: 'Près.', en: 'Near.' }, { fr: 'Au milieu.', en: 'Half way.' }, { fr: 'Loin.', en: 'Far.' }, { fr: 'Très loin.', en: 'Very far.' }],
    },
  ],
  scene: ([pot, seat, lamp]) => ({
    lamps: [[0, 40, between(NEAR, lamp)]],
    things: [{ solids: teapot, at: [-19, 36, 90], turn: pot }, { solids: stool, at: [20, 0, 40], turn: seat }],
  }),
  wall: { left: -130, bottom: -19, width: 260, height: 152 },
  start: [2, 2, 2],
  goal: [0, 0, 1],
  rest: 0.01, // the string of the stool: on the other side, it is not the tail
  shape: { fr: 'un éléphant', en: 'an elephant' },
  outline: { fr: 'À gauche, une longue pointe monte. À côté, il y a une grosse boule. À droite, un corps long tient sur deux pieds. Tout à droite, un fil pend.', en: 'On the left, a long point goes up. Beside it is a big ball. On the right, a long body stands on two feet. At the far right, a thread hangs.' },
  shade: ([pot, seat, lamp], control) => [
    aside(pot) === 2 ? { fr: 'L’ombre de la théière est ronde, sans pointe.', en: 'The shadow of the teapot is round, without a point.' }
      : toLeft(pot) ? (aside(pot) ? { fr: 'Une pointe courte sort à gauche.', en: 'A short point comes out on the left.' } : { fr: 'Une longue pointe sort à gauche.', en: 'A long point comes out on the left.' })
        : aside(pot) ? { fr: 'Une pointe courte sort à droite.', en: 'A short point comes out on the right.' } : { fr: 'Une longue pointe sort à droite.', en: 'A long point comes out on the right.' },
    [{ fr: 'L’ombre du tabouret est longue. Ses pieds sont écartés.', en: 'The shadow of the stool is long. Its feet are apart.' }, { fr: 'L’ombre du tabouret est moins longue.', en: 'The shadow of the stool is not as long.' }, { fr: 'L’ombre du tabouret est étroite. Ses pieds sont serrés.', en: 'The shadow of the stool is narrow. Its feet are close together.' }][aside(seat)],
    [{ fr: 'Les ombres sont très grandes.', en: 'The shadows are very large.' }, { fr: 'Les ombres sont grandes.', en: 'The shadows are large.' }, { fr: 'Les ombres sont moyennes.', en: 'The shadows are middling.' }, { fr: 'Les ombres sont petites.', en: 'The shadows are small.' }, { fr: 'Les ombres sont très petites.', en: 'The shadows are very small.' }][lamp],
  ][control],
};
