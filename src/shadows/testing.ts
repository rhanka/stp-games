/** One puzzle to try and to measure the shadows: a teapot and a stool make an elephant. */
import type { Point, Stage, Thing } from './shadow';
import { bar, bars, box, round } from './solids';

/** The turns of a thing with something at one side: what `it` looks at. */
const looks = (fr: string, en: string) => [
  ['à gauche', 'to the left'], ['à gauche, un peu vers le mur', 'to the left, a little towards the wall'], ['vers le mur', 'towards the wall'], ['à droite, un peu vers le mur', 'to the right, a little towards the wall'],
  ['à droite', 'to the right'], ['à droite, un peu vers toi', 'to the right, a little towards you'], ['vers toi', 'towards you'], ['à gauche, un peu vers toi', 'to the left, a little towards you'],
].map(([a, b]) => ({ fr: `${fr} ${a}`, en: `${en} ${b}` }));

const arc = (x: number, y: number, radius: number, from: number, to: number, parts: number): Point[] =>
  Array.from({ length: parts + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / parts;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), 0];
  });

const teapot: Thing = {
  id: 'teapot',
  name: { fr: 'La théière', en: 'The teapot' },
  at: [-19, 36, 90],
  solids: [
    round(0, 0, [[8, 0], [13, 5], [14, 11], [11, 18], [6, 21]], 0.62),
    round(0, 0, [[6, 21], [2, 24]], 0.8),
    round(0, 0, [[2.4, 24], [2.4, 27]], 0.4),
    bar([-10, 7, 0], [-22, 10, 0], 4.4, 3.2, 0.7),
    bar([-22, 10, 0], [-31, 23, 0], 3.2, 2.6, 0.75),
    ...bars(arc(10, 12, 5, 1.9, -1.9, 5), 1.6, 0.45),
  ],
  faces: looks('Bec', 'Spout'),
};

const stool: Thing = {
  id: 'stool',
  name: { fr: 'Le tabouret', en: 'The stool' },
  at: [20, 0, 40],
  solids: [
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(x * 24, 0, z * 8, 8, 34, 7, 0.4))),
    round(-14, 0, [[12, 32], [18, 38], [18, 50], [12, 56]], 0.62),
    round(14, 0, [[12, 32], [18, 38], [18, 50], [12, 56]], 0.62),
    box(0, 32, 0, 34, 24, 26, 0.66),
    ...bars([[31, 50, 0], [38, 46, 0], [40, 34, 0], [39, 24, 0]], 1.4, 0.8),
  ],
  faces: looks('Ficelle', 'String'),
};
// The string of the stool is at the right as it is built.
const turned = <T>(list: readonly T[], by: number) => list.map((_, i) => list[(i + by) % list.length]);

export const elephant: Stage = {
  things: [teapot, { ...stool, faces: turned(stool.faces, 4) }],
  lamp: { x: 0, y: 40, far: [150, 175, 210, 260, 340] },
  wall: { left: -130, bottom: -19, width: 260, height: 152 },
  start: { lamp: 2, turns: [2, 2] },
  goal: { lamp: 1, turns: [0, 0] },
  shape: { fr: 'un éléphant', en: 'an elephant' },
};
