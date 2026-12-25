import { rankOf } from '../../patience/cards';
import { type Patience, patienceGame } from '../../patience/game';
import { CARD, LEFT, PITCH, type Place, TOP } from '../../patience/table';
import { coveredBy, PYRAMID, rules, SPOTS, STOCK } from './rules';
import { box } from './box';
import { texts } from './texts';
import { drawThirteen, drawTurned, drawWait, look } from './view';
import { setting } from './view3d';

/** Of the rows: all the height that the table has. */
const STEP = 55;
const spot = (pile: number) => ({ x: 156 + (SPOTS[pile].column - SPOTS[pile].row / 2) * PITCH, y: 30 + SPOTS[pile].row * STEP });
const top = (index: number) => ({ x: LEFT + index * PITCH, y: TOP });

const places: Place[] = [
  ...SPOTS.map(({ row }, pile): Place => ({ name: 'card', ...spot(pile), bare: true, under: coveredBy(pile), lean: { level: row, step: STEP } })),
  { name: 'stock', ...top(0) },
  { name: 'waste', ...top(1), mark: drawTurned },
  { name: 'stone', ...top(2), rise: 0.12, mark: drawWait },
  { name: 'away', ...top(6), exit: true, mark: drawThirteen },
];

/** The first three rows, or less, then what the stock and the others hold. */
const lesson = (cards: string, rest: string) => {
  const pyramid = cards.split(' ');
  return { options: { vue: '2d' }, prepared: [...pyramid, ...Array(PYRAMID - pyramid.length).fill('-')].join('/') + rest };
};
const REST = '/4C 9D AC 6D*/-/-/-';
const target = ({ x, y }: { x: number; y: number }) => ({ x, y, width: CARD.width, height: CARD.height });
const step = (index: number) => ({ text: texts.tutorial[index][0], keys: texts.tutorial[index][1] });

export const patience: Patience = {
  id: 'pyramide-de-treize',
  words: {
    ...texts,
    noPair: (a, b) => texts.noPair(`${rankOf(a)} + ${rankOf(b)} = ${rankOf(a) + rankOf(b)}`),
    chosen: (card) => texts.chosen(rankOf(card)),
  },
  rules,
  places,
  look: { ...look, stock: STOCK },
  setting,
  decor: texts.camp,
  categories: ['cartes', 'calcul'],
  pairs: true,
  /** By the rounds that somebody wins without thinking: one in eight to one in three, up to one in eight, none. */
  deals: [
    '37,5,q,3,t,3,b,f,2t,2,3p,1h,2s,a,z,4r,e,8,1u,u,18,f,5o,t,1n,36,q,3,r,1p',
    '3,l,4,d,2,g,t,1a,f,5,6,1,1h,15,7,m,8,v,6,u,4,1o,1,3,8,4,9,5,7,9',
    '1c,5,m,3,l,b,2,2,2,4,3,3,x,6,j,2,r,14,3,1e,9,7,8,g,p,c,1o,g,7,1',
  ],
  suits: 'free',
  tutorial: [
    { ...step(0), start: lesson('TS 3H 7C 8S 2D 5H', REST), target: target(spot(3)), action: 'chosen' },
    { ...step(1), start: lesson('TS 3H 7C 8S 2D 5H', REST), target: target(spot(5)), action: 'to-card' },
    { ...step(2), start: lesson('TS 3H 7C 8S KD 5H', REST), target: target(spot(4)), action: 'to-away' },
    { ...step(3), start: lesson('9S 4H 6C', REST), target: target(top(0)), action: 'stock' },
    { ...step(4), start: lesson('AS 4H 6C', '/7C 9D*/QS/-/-'), target: target(top(1)), action: 'to-stone' },
  ],
  cover: { box, seed: 3, area: { x: 0, y: 0, size: 360 }, play: ({ wait }) => wait(2) },
};

export default patienceGame(patience);
