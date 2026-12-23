/** The three first stories, that the game carries itself: the giraffe, the chick and the ghost. Those of the part are in the other files. docs/HOP_STORIES.md */
import type { Paint } from '../../../gl3d/toys/paints';
import { ball, block, cone, createToy, eye, rod, type Toy } from '../../../gl3d/toys/toy';
import { bar, HALF, range } from '../art';
import type { Book } from '../book';
import { add, arc, bounce, done, ended, fret, give, joy, light, part, rider, scene, sway, turns } from '../stage';
import { things, tray } from '../words';
import { DOT, steam } from './shared';

const toys: Record<string, Toy> = {
  scarf: createToy(
    rod('red', 0, 1, 0, 0.85, 0.3), rod('yellow', 0, 1, 0, 0.9, 0.09), block('red', -0.2, 0.5, 0.35, 0.3, 0.85, 0.1, 0.04, -0.1), block('red', 0.2, 0.6, 0.4, 0.3, 0.65, 0.1, 0.04, 0.15),
    block('yellow', -0.25, 0.3, 0.35, 0.3, 0.1, 0.15, 0.02, -0.1), block('yellow', 0.2, 0.45, 0.4, 0.3, 0.1, 0.15, 0.02, 0.15), range(3, (i) => rod('yellow', -0.35 + i * 0.1, 0.03, 0.35, 0.05, 0.15)),
  ),
  soup: createToy(
    ball('blue', 0, 0.4, 0, 1.3, 0.85, 1.1), rod('blue', 0, 0.06, 0, 0.6, 0.1), rod('white', 0, 0.6, 0, 1.35, 0.1), rod('orange', 0, 0.7, 0, 1.2, 0.05), range(3, (i) => ball('leaf', -0.3 + i * 0.3, 0.7, 0.2 - (i % 2) * 0.3, 0.15, 0.05, 0.15)),
    bar('grey', 0.3, 0.7, 0.7, 1.35, 0, 0.09), steam(-0.2, 1),
  ),
  tea: createToy(
    rod('red', 0, 0.05, 0, 1.25, 0.1), rod('white', 0, 0.5, 0, 0.85, 0.8), rod('red', 0, 0.55, 0, 0.88, 0.15), rod('walnut', 0, 0.85, 0, 0.7, 0.04),
    bar('white', 0.4, 0.7, 0.7, 0.65, 0, 0.1), bar('white', 0.7, 0.65, 0.65, 0.4, 0, 0.1), bar('white', 0.65, 0.4, 0.4, 0.3, 0, 0.1), steam(-0.1, 1.1),
  ),
  balloon: createToy(bar('ink', 0, 0, 0.05, 0.6, 0, 0.035), ball('red', 0, 1.15, 0, 1, 1.15, 1), cone('red', 0, 0.55, 0, 0.2, 0.15), ball('white', -0.25, 1.4, 0.4, 0.2, 0.3, 0.08, -0.4)),
  basket: createToy(
    rod('wood', 0, 0.35, 0, 1, 0.6), range(3, (i) => rod(i % 2 ? 'walnut' : 'pine', 0, 0.15 + i * 0.2, 0, 1.05, 0.08)), rod('walnut', 0, 0.65, 0, 1.1, 0.1),
    range(8, (i) => { const [a, b] = [i, i + 1].map((k) => (k / 8) * Math.PI); return bar(i % 2 ? 'pine' : 'walnut', Math.cos(a) * 0.5, 0.65 + Math.sin(a) * 0.7, Math.cos(b) * 0.5, 0.65 + Math.sin(b) * 0.7, 0, 0.1); }),
  ),
  kite: createToy(
    block('red', 0, 1.05, 0, 0.8, 0.8, 0.05, 0.02, Math.PI / 4), block('yellow', 0, 1.05, 0.02, 0.45, 0.45, 0.06, 0.02, Math.PI / 4), bar('walnut', 0, 0.5, 0, 1.6, 0.05, 0.05), bar('walnut', -0.55, 1.05, 0.55, 1.05, 0.05, 0.05),
    bar('blue', 0, 0.5, 0.15, 0.25, 0, 0.05), bar('blue', 0.15, 0.25, 0, 0.04, 0, 0.05), ball('green', 0.15, 0.25, 0, 0.25, 0.15, 0.08, 0.5), ball('green', 0, 0.06, 0, 0.25, 0.15, 0.08, -0.5),
  ),
  crane: createToy(
    block('ink', -0.4, 0.15, 0, 0.9, 0.3, 0.7, 0.1), block('yellow', -0.4, 0.5, 0, 0.7, 0.5, 0.6, 0.06), block('blue', -0.25, 0.55, 0.02, 0.3, 0.25, 0.6, 0.03), bar('yellow', -0.5, 0.7, 0.5, 1.75, 0, 0.15), rod('ink', 0.5, 1.35, 0, 0.05, 0.6),
    bar('grey', 0.5, 1.05, 0.5, 0.95, 0, 0.1), bar('grey', 0.5, 0.9, 0.7, 0.95, 0, 0.1),
  ),
  candle: createToy(rod('brass', 0, 0.06, 0, 0.95, 0.1), rod('cream', 0, 0.55, 0, 0.4, 0.9), ball('cream', 0.2, 0.85, 0.1, 0.15, 0.4, 0.15), rod('ink', 0, 1.05, 0, 0.05, 0.15), ball('orange', 0, 1.3, 0, 0.35, 0.55, 0.3), ball('yellow', 0, 1.25, 0.06, 0.2, 0.35, 0.25), bar('brass', 0.45, 0.1, 0.6, 0.25, 0, 0.1)),
  teddy: createToy(
    ball('wood', 0, 0.5, 0, 0.85, 0.9, 0.7), ball('pine', 0, 0.5, 0.2, 0.55, 0.6, 0.4), ball('wood', 0, 1.2, 0.02, 0.8, 0.7, 0.65), [-1, 1].map((s) => [ball('wood', s * 0.3, 1.5, 0, 0.3), ball('pink', s * 0.3, 1.5, 0.1, 0.15), ball('wood', s * 0.45, 0.65, 0.2, 0.25, 0.45, 0.25, s * 0.9), ball('wood', s * 0.3, 0.15, 0.25, 0.35, 0.3, 0.4)]).flat(2),
    ball('ink', -0.15, 1.25, 0.3, 0.1), ball('ink', 0.15, 1.25, 0.3, 0.1), ball('pine', 0, 1.05, 0.3, 0.3, 0.25, 0.15), ball('ink', 0, 1.1, 0.4, 0.1, 0.08, 0.06), ball('red', 0, 0.85, 0.35, 0.35, 0.15, 0.1),
  ),
  lantern: createToy(
    rod('red', 0, 0.08, 0, 0.85, 0.15), rod('yellow', 0, 0.55, 0, 0.6, 0.8), range(4, (i) => rod('red', [-0.35, 0.35, 0, 0][i], 0.55, [0, 0, 0.35, -0.35][i], 0.07, 0.8)), cone('red', 0, 1.15, 0, 1, 0.35), ball('orange', 0, 0.55, 0.25, 0.25, 0.4, 0.2),
    bar('ink', -0.25, 1.25, -0.15, 1.5, 0, 0.06), bar('ink', -0.15, 1.5, 0.15, 1.5, 0, 0.06), bar('ink', 0.15, 1.5, 0.25, 1.25, 0, 0.06),
  ),
};

/** Its head can be anywhere: high up, or down in a bowl. */
const giraffe = (hx: number, hy: number) => createToy(
  [[0.55, 0.15], [0.55, -0.15], [-0.1, 0.15], [-0.1, -0.15]].map(([x, z]) => [rod('yellow', x, 0.45, z, 0.15, 0.9), rod('walnut', x, 0.06, z, 0.2, 0.1)]).flat(), ball('yellow', 0.2, 1, 0, 1.15, 0.65, 0.6), bar('yellow', -0.1, 1.1, hx + 0.1, hy - 0.15, 0, 0.25),
  [[0.4, 1.1, 0.25], [0.08, 1.05, 0.25], [0.6, 0.9, 0.2], ...[0.25, 0.55, 0.8].map((k) => [-0.1 + (hx + 0.2) * k, 1.1 + (hy - 1.25) * k, 0.15])].map(([x, y, s]) => ball('orange', x, y, x > 0 ? 0.25 : 0.1, s, s, 0.15)),
  ball('yellow', hx, hy, 0, 0.6, 0.4, 0.4), ball('cream', hx - 0.25, hy - 0.08, 0, 0.35, 0.3, 0.3), ball('yellow', hx + 0.35, hy + 0.1, 0, 0.3, 0.15, 0.1, 0.3), [-1, 1].map((s) => [bar('walnut', hx + 0.08, hy + 0.15, hx + 0.1, hy + 0.4, s * 0.09, 0.06), ball('walnut', hx + 0.1, hy + 0.4, s * 0.09, 0.15)]).flat(), eye(hx - 0.06, hy + 0.08, 0.15, 0.15), bar('walnut', 0.8, 1.1, 0.9, 0.7, 0, 0.06), ball('walnut', 0.95, 0.65, 0, 0.15),
);
const [UP, DOWN] = [giraffe(-0.6, 2.25), giraffe(-0.9, 1)];
/** The chick, its mother, and in other colours a parrot and a pigeon. */
export const bird = (body: Paint, wing: Paint) => createToy(
  ball(body, 0, 0.35, 0, 0.75, 0.7, 0.65), cone('orange', -0.4, 0.4, 0.06, 0.2, 0.25, HALF), eye(-0.2, 0.5, 0.25, 0.15), eye(0.1, 0.5, 0.25, 0.15), ball(wing, 0.35, 0.3, 0.1, 0.2, 0.4, 0.35, -0.5), range(3, (i) => bar(wing, 0, 0.65, -0.08 + i * 0.08, 0.85, 0, 0.05)), bar('orange', -0.1, 0.04, -0.1, 0.08, 0.08, 0.08), bar('orange', 0.1, 0.04, 0.1, 0.08, 0.08, 0.08),
);
const [CHICK, MOTHER] = [bird('yellow', 'orange'), bird('blue', 'red')];
/** A tree with a nest on its branch, at 1.6 metres. */
const TREE = createToy(
  rod('walnut', 0.5, 1.1, 0, 0.35, 2.2), bar('walnut', 0.5, 1.2, -0.5, 1.5, 0, 0.2), ball('leaf', 0.5, 2.5, -0.1, 1.5, 1.1, 1), ball('green', 0.15, 2.2, 0.15, 0.8, 0.65, 0.7), ball('green', 1, 2.3, 0.1, 0.7, 0.6, 0.6),
  ball('wood', -0.5, 1.6, 0, 0.9, 0.35, 0.8), range(5, (i) => bar(i % 2 ? 'walnut' : 'pine', -0.9 + i * 0.15, 1.55, -0.7 + i * 0.15, 1.75, 0.35 - Math.abs(i - 2) * 0.05, 0.06)),
);

const GHOST = createToy(
  ball('white', 0, 1.1, 0, 1.05, 1.05, 0.8), rod('white', 0, 0.7, 0, 1, 0.85), range(4, (i) => ball('white', -0.4 + i * 0.25, 0.3, 0.1, 0.3, 0.35, 0.5)), ball('white', -0.55, 0.85, 0.15, 0.45, 0.25, 0.25, -0.5), ball('white', 0.55, 0.85, 0.15, 0.45, 0.25, 0.25, 0.5),
  ball('ink', -0.2, 1.2, 0.35, 0.15, 0.25, 0.1), ball('ink', 0.2, 1.2, 0.35, 0.15, 0.25, 0.1), ball('pink', -0.35, 1, 0.35, 0.15, 0.1, 0.06), ball('pink', 0.35, 1, 0.35, 0.15, 0.1, 0.06),
);

export const start: Book = {
  toys,
  things: {
    fr: [...things('Une', 'écharpe:scarf soupe:soup tisane:tea bougie:candle lanterne:lantern'), ...things('Un', 'ballon:balloon panier:basket nounours:teddy')],
    en: [...things('A', 'scarf kite crane bear:teddy'), ...things('Some', 'soup tea')],
  },
  stories: [
    {
      id: 'girafe',
      trays: {
        fr: tray('girafe', 'é char pe sou ti sa ne', 'sou-pe é-char-pe ti-sa-ne', '', 'ne sa sou char sape *pesa *pêne *écharné *soupesa *tisa *satî *satine', 'gie'),
        en: tray('girafe', 'sc s t m arf oup ea ouse', 't-ea s-oup sc-arf', 'm-ouse', 'sea seat seam team meat teas east eat eats scarfs *mouses *souse', 'ird'),
      },
      told: { fr: ['La girafe a un rhume !', 'Que lui donner ?', 'Atchoum ! L’escargot s’envole !'], en: ['The giraffe has a cold!', 'What can help her?', 'Achoo! The snail flies away!'] },
      play() {
        const { got, end, how } = scene;
        const sick = got < 0;
        // Before the last sneeze, she lifts her head.
        const blow = part(end, 0.5, 0.9);
        const drinks = how === 'soup' && got >= 0 && got < 1.5;
        add(drinks ? DOWN : UP, 1.75, -0.55, joy(0.2), 1, sick ? sway(7, 0.02) : end >= 0 && blow < 1 ? -0.1 * blow : blow >= 1 && end < 1.4 ? 0.1 : 0);
        if (sick || (end >= 0 && end < 1.6)) add(DOT.red, 0.75, -0.3, 1.65, 0.25);
        if (sick) for (let i = 0; i < 2; i++) add(DOT.water, 0.7 - i * 0.15, -0.2, 1.5 - (turns(0.7, i * 0.5) * 1.1), 0.1);
        if (how === 'scarf') give(1.35, -0.4, 0.9, 0.6);
        else if (how === 'soup') give(0.6, -0.3, 0, 0.7);
        else give(0.6, -0.1, 1.2, 0.8, 0.2);
        // The tea warms her: her cheek is red, and she steams.
        if (how === 'tea' && got >= 0 && got < 2.2) for (let i = 0; i < 3; i++) add(DOT.white, 1.35 + i * 0.15, -0.5, 2.5 + turns(0.5, i * 0.4) * 0.5, 0.2);
        if (blow >= 1 && end >= 0) {
          const gone = ended(0.9, 2.6);
          for (let i = 0; i < 5; i++) if (gone < 0.5) add(DOT.white, 0.5 - gone * (3 + i), 0.2, 1.7 - i * 0.15 - gone, 0.3 + gone * 0.6);
          rider.x = -1.7 - gone * 1.1;
          rider.lift = arc(gone) * 2.3 + gone * 0.4;
          rider.turn = gone * Math.PI * 4;
        }
      },
    },
    {
      id: 'oisillon',
      trays: {
        fr: tray('oisillon', 'é chel le bal lon pa nier', 'bal-lon pa-nier é-chel-le', '', 'le bal balle pale nier *pa *épale *palonnier', 'gla'),
        en: tray('oisillon', 'st k cr ch air ite ane', 'k-ite cr-ane st-air', 'ch-air', 'air', 'orse'),
      },
      told: { fr: ['Un oisillon est tombé du nid !', 'Comment remonter ?', 'La maman couve… l’escargot !'], en: ['A chick fell from its nest!', 'How can it go up?', 'Its mum sits on… the snail!'] },
      play() {
        const { got, end, how, t } = scene;
        const up = done(0.05, 1.1);
        const stairs = how === 'ladder' || how === 'stair';
        add(TREE, 2.3, -0.9, 0);
        const [x, z] = [0.95 + up * 0.85, -0.35 - up * 0.5];
        const lift = up * 1.7 + (stairs ? Math.abs(Math.sin(up * Math.PI * 4)) * 0.2 : 0);
        if (how === 'ladder') give(1.5, -0.45, 0, 0.85, -0.1);
        else if (how === 'stair') give(1.3, -0.4, 0, 0.9);
        else if (how === 'basket') give(x, z, lift - 0.1, 0.7);
        else if (how === 'crane') give(x - 0.6, z, lift * 0.6, 0.9);
        else if (how) give(x, z, lift + 0.6 - part(up, 0.9, 1) * -1.6, 0.7, 0);
        add(CHICK, x, z + 0.02, lift + (t < 0 || got < 0 ? bounce(5, 0.15) : 0) + (up >= 1 ? joy(0.15, 2) : 0), 0.8, fret(9, 0.05));
        if (end >= 0) {
          const land = ended(0.2, 1);
          add(MOTHER, 3.6 - land * 5.45, 0.9, 3 - land * 1.85 + (land < 1 ? sway(20, 0.05) : 0), 1.15);
          rider.lift = land >= 1 ? sway(6, 0.02) : 0;
          if (rider.x > -1.6) rider.x = -1.7;
        }
      },
    },
    {
      id: 'fantome',
      sky: 'ink',
      trays: {
        fr: tray('fantome', 'bou gie nou nours lan ter ne', 'bou-gie nou-nours lan-ter-ne', '', 'ne terne *ter *bouter', 'chel'),
        en: tray('fantome', 'l b st c amp ear ar', 'l-amp st-ar b-ear', 'c-ar', 'bar camp clear ear arc stamp clamp *amp *earl', 'idge'),
      },
      told: { fr: ['Un fantôme a peur du noir !', 'Que lui apporter ?', 'Bouh ! Il se fait peur tout seul !'], en: ['A ghost is afraid of the dark!', 'What can help it?', 'Boo! It scares itself!'] },
      play() {
        const { got, end, how } = scene;
        const afraid = got < 0;
        const boo = arc(part(end, 0.4, 1.1));
        const hidden = ended(1.2, 1.5);
        const glow = how === 'teddy' ? 0.35 : 1;
        light(1.2, done(0, 0.5) * glow);
        add(GHOST, 1.45 + (afraid || hidden > 0 ? sway(26, 0.035) : 0), -0.5, (afraid ? 0 : 0.2 + sway(3, 0.08)) * (1 - hidden) + joy(0.2) + boo * 0.8, (1 + boo * 0.35), 0, 1 + hidden * 0.2, 1 - hidden * 0.45);
        if (how === 'star') give(1.5, -1.6, 2.4 + sway(2, 0.06), 0.8);
        else if (how === 'teddy') give(1.45, 0, 0.3, 0.6);
        else if (how) give(0.55, 0.1, how === 'lantern' ? 0.5 + sway(3, 0.06) : 0, 0.8);
        if (how === 'teddy' && got >= 0 && got < 2) for (let i = 0; i < 3; i++) add(DOT.pink, 1 + i * 0.45, 0, 1.7 + (((scene.got * 0.8 + i * 0.35) % 1) * 0.7), 0.15);
      },
    },
  ],
};
