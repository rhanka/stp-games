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
  '5,2,5,6,9,1,8,6,7,7,d,d,3,b,2,4,9,1,1,c,9,5,3,f,3,4,5,6,j,2,c,a,7,3,2,e,8,3,3,4,h,2,w,3,2,1,7,8,3,5,9,6,1,3,5,h,d,b,2,6,1,4,9,5,3,5', // facile
  '6,3,2,3,6,2,a,3,c,6,5,2,1,3,h,k,5,1,1,2,a,9,2,4,6,e,b,c,4,1,i,4,5,3,2,5,1,d,2,1,8,1,k,4,6,4,6,3,1,4,2,3,5,2,b,5,e,5,e,e,b,d,4,2,6,g,k', // moyen
  '2,e,1,c,1,4,9,3,q,7,9,2,7,3,4,a,1,b,7,7,4,4,3,m,f,5,4,3,3,j,5,2,b,1,g,2,2,3,5,s,1,4,3,9,1,5,7,3,2,7,4,5,6,9,a,5,1,7,1,2,6,3,4,6,3,f,a', // difficile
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
    // Aim at the exposed top band of JH so the tap picks up JH with KD riding on top.
    { ...step(1), start: scene(L2), target: { x: LEFT + 4 * PITCH, y: COLUMN_Y, width: CARD.width, height: 20 }, action: 'to-column' },
    { ...step(2), start: scene(L3), target: column(0, 2), action: 'to-column' },
    { ...step(3), start: scene(L4), target: column(0, 1), action: 'to-family' },
  ],
  cover: { box, seed: 1, area: { x: 0, y: 0, size: 360 }, play: ({ wait }) => wait(2) },
};

export default patienceGame(patience);
