/** The first shadow of the theatre, which comes with the game: turn a teapot and a stool. walls.ts has the others. */
import type { Translated } from '../../core/i18n';
import { between, type Stage } from '../../shadows/shadow';
import { arc, bar, bars, box, round } from '../../shadows/solids';

export const both = (fr: string, en: string): Translated<string> => ({ fr, en });

/** The turns of a thing with something at one side, the first one at the left. */
const looks = (fr: string, en: string) => [
  ['à gauche', 'to the left'], ['à gauche, un peu vers le mur', 'to the left, a little towards the wall'], ['vers le mur', 'towards the wall'], ['à droite, un peu vers le mur', 'to the right, a little towards the wall'],
  ['à droite', 'to the right'], ['à droite, un peu vers toi', 'to the right, a little towards you'], ['vers toi', 'towards you'], ['à gauche, un peu vers toi', 'to the left, a little towards you'],
].map(([a, b]) => both(`${fr} ${a}.`, `${en} ${b}.`));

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
    { kind: 'turn', name: both('La théière', 'The teapot'), says: looks('Bec', 'Spout'), draws: [teapot], loose: true },
    // Its string is at the right as it is built.
    { kind: 'turn', name: both('Le tabouret', 'The stool'), says: string.map((_, i) => string[(i + 4) % 8]), draws: [stool], loose: true },
    {
      kind: 'slide', name: both('La lampe', 'The lamp'), loose: true,
      ends: [both('Tout près : grandes ombres', 'Very near: large shadows'), both('Loin : petites ombres', 'Far: small shadows')],
      says: [both('Tout près.', 'Very near.'), both('Près.', 'Near.'), both('Au milieu.', 'Half way.'), both('Loin.', 'Far.'), both('Très loin.', 'Very far.')],
    },
  ],
  scene: ([pot, seat, lamp]) => ({
    lamps: [[0, 40, between(NEAR, lamp)]],
    things: [{ solids: teapot, at: [-19, 36, 90], turn: pot }, { solids: stool, at: [20, 0, 40], turn: seat }],
  }),
  wall: { left: -130, bottom: -19, width: 260, height: 152 },
  start: [2, 2, 2],
  goal: [0, 0, 1],
  shape: both('un éléphant', 'an elephant'),
  outline: both(
    'À gauche, une longue pointe monte. À côté, il y a une grosse boule. À droite, un corps long tient sur deux pieds. Tout à droite, un fil pend.',
    'On the left, a long point goes up. Beside it is a big ball. On the right, a long body stands on two feet. At the far right, a thread hangs.',
  ),
  shade: ([pot, seat, lamp], control) => [
    aside(pot) === 2 ? both('L’ombre de la théière est ronde, sans pointe.', 'The shadow of the teapot is round, without a point.')
      : toLeft(pot) ? (aside(pot) ? both('Une pointe courte sort à gauche.', 'A short point comes out on the left.') : both('Une longue pointe sort à gauche.', 'A long point comes out on the left.'))
        : aside(pot) ? both('Une pointe courte sort à droite.', 'A short point comes out on the right.') : both('Une longue pointe sort à droite.', 'A long point comes out on the right.'),
    [both('L’ombre du tabouret est longue. Ses pieds sont écartés.', 'The shadow of the stool is long. Its feet are apart.'), both('L’ombre du tabouret est moins longue.', 'The shadow of the stool is not as long.'), both('L’ombre du tabouret est étroite. Ses pieds sont serrés.', 'The shadow of the stool is narrow. Its feet are close together.')][aside(seat)],
    [both('Les ombres sont très grandes.', 'The shadows are very large.'), both('Les ombres sont grandes.', 'The shadows are large.'), both('Les ombres sont moyennes.', 'The shadows are middling.'), both('Les ombres sont petites.', 'The shadows are small.'), both('Les ombres sont très petites.', 'The shadows are very small.')][lamp],
  ][control],
};
