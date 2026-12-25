import { suitOf } from '../../patience/cards';
import { drawSuit } from '../../patience/figures';
import { type Patience, patienceGame } from '../../patience/game';
import { CARD, LEFT, PITCH, type Place, TOP } from '../../patience/table';
import { box } from './box';
import { COLUMNS, FAMILIES, FIRST_COLUMN, follows, rules } from './rules';
import { texts } from './texts';
import { drawCrown, look } from './view';
import { setting } from './view3d';

const COLUMN_Y = 76;
const FAMILY_X = 80;

const places: Place[] = [
  ...Array.from({ length: FAMILIES }, (_, i): Place => ({
    name: 'family', x: FAMILY_X + i * PITCH, y: TOP, home: true, rise: 0.06,
    mark: (pen, cx, cy, color) => drawSuit(pen, suitOf(i * 13), cx, cy, 24, color),
  })),
  ...Array.from({ length: COLUMNS }, (_, i): Place => ({
    name: 'column', x: LEFT + i * PITCH, y: COLUMN_Y, column: follows, mark: drawCrown,
  })),
];

/** Filled by the tool: see find-seeds.ts. */
const SEEDS: readonly string[] = [
  '7,5,4,3,6,3,3,8,1,9,2,6,8,7,1,4,2,3,1,9,3,9,7,a,2,7,e,2,d,4,3,2,7,5,6,7,9,3,3,4,u,5,7,6,h,4,b,o,4,2,2,1,4,3,2,18,4,3,5,g,h,8,2,8,4,5', // facile
  '1,1,2,9,2,b,4,2,3,8,1,2,h,3,8,e,1,5,3,3,6,g,g,3,2,s,2,9,y,2,7,2,4,4,a,7,g,3,d,g,4,12,2,3,2,1,6,5,1,4,7,a,3,1,5,2,3,3,c,7,1,1,5,1,c,7,6', // moyen
  '6,f,3,3,q,5,3,6,d,5,2,3,6,7,5,6,1,2,2,1a,5,6,i,2,f,6,4,2,3,d,5,2,2,1,4,2,e,9,8,4,4,1,1,3,a,2,2,x,5,2,1,6,3,2,2,4,1,h,6,3,1,4,l,1,h,1,4', // difficile
];

const BASE = '^9S/^9H/^9C/^9D/';
const L1 = `${BASE}KS TC/TD QD KH/KC TS/QS/JD JH/KD QH TH/QC JC JS`;
const L2 = `${BASE}KS TC/TD QD KH/KC JC/QS/JH KD/QH TH/QC JS JD TS`;
const L3 = `${BASE}TC KH/TD QD KS/-/QS JH/KC KD/QH TH JC/QC JS JD TS`;
const L4 = `${BASE}TS/TD QD KH/KC JC/QS JH/KS KD/QH TH/QC JS JD TC`;
const scene = (prepared: string) => ({ options: { vue: '2d' }, prepared });
const column = (index: number, count: number) => ({ x: LEFT + index * PITCH, y: COLUMN_Y, width: CARD.width, height: CARD.height + (count - 1) * 30 });
const step = (index: number) => ({ text: texts.tutorial[index][0], keys: texts.tutorial[index][1] });

export const patience: Patience = {
  id: 'le-grand-demenagement',
  words: texts,
  rules,
  places,
  look,
  setting,
  categories: ['cartes', 'reflexion'],
  // Family first, then another column card, and an empty column last.
  worth: ({ piles }, { to }) => (to < FIRST_COLUMN ? 3 : piles[to].length > 0 ? 2 : 0),
  deals: SEEDS,
  suits: 'colours',
  tutorial: [
    { ...step(0), start: scene(L1), target: column(4, 2), action: 'to-column' },
    { ...step(1), start: scene(L2), target: column(4, 2), action: 'to-column' },
    { ...step(2), start: scene(L3), target: column(0, 2), action: 'to-column' },
    { ...step(3), start: scene(L4), target: column(0, 1), action: 'to-family' },
  ],
  cover: { box, seed: 1, area: { x: 0, y: 0, size: 360 }, play: ({ wait }) => wait(2) },
};

export default patienceGame(patience);
