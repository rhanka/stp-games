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
  '5,2,4,1,f,1,e,j,l,3,6,5,2,4,4,5,1,8,5,6,4,1,3,1,1,g,3,4,5,6,j,2,1,b,a,2,1,4,5,e,8,3,3,l,1,1,8,o,3,2,8,8,3,e,6,1,3,5,e,3,d,1,c,6,1,d', // facile
  '4,2,8,8,e,b,1,1,4,5,2,4,7,a,k,3,4,5,g,q,b,7,5,4,1,i,4,5,3,2,4,3,6,6,2,1,8,1,g,8,6,h,1,3,3,1,3,1,1,8,3,2,3,a,4,3,2,1,d,e,i,6,c,2,4,a,d', // moyen
  '2,7,7,1,1,b,1,2,2,9,3,n,3,g,2,7,3,7,3,5,b,7,1,8,2,4,3,11,5,2,5,3,n,1,2,b,1,8,8,4,3,5,h,4,8,4,d,5,7,3,i,6,9,a,3,3,7,3,6,3,1,3,4,2,c,6,a', // difficile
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
