import { suitOf } from '../../patience/cards';
import { drawSuit } from '../../patience/figures';
import { type Patience, patienceGame } from '../../patience/game';
import { CARD, LEFT, PITCH, type Place, TOP } from '../../patience/table';
import { box } from './box';
import { CELLS, COLUMNS, FAMILIES, FIRST_COLUMN, FIRST_FAMILY, follows, rules } from './rules';
import { texts } from './texts';
import { drawWick, look } from './view';
import { setting } from './view3d';

const COLUMN_Y = 76;
/** The four families share the width of three columns: a card that is home lies over the empty place beside it, and leaves the rank and a large suit of the one before it. */
const FAMILY = { x: LEFT + CELLS * PITCH, step: 34 };

const places: Place[] = [
  ...Array.from({ length: CELLS }, (_, i): Place => ({ name: 'cell', x: LEFT + i * PITCH, y: TOP, rise: 0.06, mark: drawWick })),
  ...Array.from({ length: FAMILIES }, (_, i): Place => ({
    name: 'family', x: FAMILY.x + i * FAMILY.step, y: TOP, home: true, rise: 0.06 + i * 0.004,
    mark: (pen, cx, cy, color) => drawSuit(pen, suitOf(i * 13), cx + [-7, 0, 0, 7][i], cy, 20, color),
    zone: { x: FAMILY.x, y: 0, width: 150, height: 72 },
  })),
  ...Array.from({ length: COLUMNS }, (_, i): Place => ({ name: 'column', x: LEFT + i * PITCH, y: COLUMN_Y, column: follows })),
];

/** The last sixteen cards, each ten under another one. */
const LESSON = '-/-/-/-/^9S/^9H/^9C/^9D/TS KH/TH QS/TC KD/TD QC/JD KC JH/JS QH/KS QD JC';
const start = { options: { vue: '2d' }, prepared: LESSON };
const column = (index: number, count: number) => ({ x: LEFT + index * PITCH, y: COLUMN_Y, width: CARD.width, height: CARD.height + (count - 1) * 30 });
const step = (index: number) => ({ text: texts.tutorial[index][0], keys: texts.tutorial[index][1] });

export const patience: Patience = {
  id: 'quatre-cases-libres',
  words: texts,
  rules,
  places,
  look,
  setting,
  decor: texts.porch,
  categories: ['cartes', 'reflexion'],
  // Its family, else another card, else a cell, and an empty column last: it is the dearest place.
  worth: ({ piles }, { to }) => (to >= FIRST_COLUMN ? (piles[to].length > 0 ? 2 : 0) : to >= FIRST_FAMILY ? 3 : 1),
  /** By the number of cells that are enough: two, three, and all four. rules.test.ts */
  deals: [
    'i,1q,5,c,1,f,2,8,7,4,o,p,d,6,1,1m,f',
    'a,1,1,4,b,a,3,1,4,7,2,5,7,1,4,1,6,1,c,2,1,2,b,9,4,5,6,1,4,4',
    '1,6,6,1,1,8,3,2,7,1,2,1,7,4,1,7,4,3,3,e,7,1,b,1,2,5,2,3,4,1',
  ],
  suits: 'colours',
  tutorial: [
    { ...step(0), start, target: column(4, 3), action: 'to-column' },
    { ...step(1), start, target: column(0, 2), action: 'to-cell' },
    { ...step(2), start: { ...start, prepared: LESSON.replace('-/', 'KH/').replace('TS KH', 'TS') }, target: column(0, 1), action: 'to-family' },
  ],
  cover: { box, seed: 5, area: { x: 0, y: 0, size: 360 }, play: ({ wait }) => wait(2) },
};

export default patienceGame(patience);
