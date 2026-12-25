import { type Patience, patienceGame } from '../../patience/game';
import { CARD, LEFT, PITCH, type Place } from '../../patience/table';
import type { State } from '../../patience/rules';
import { box } from './box';
import { coveredBy, HILLS, neighboursOf, rules, SPOTS, STOCK } from './rules';
import { texts } from './texts';
import { drawOpened, look } from './view';
import { setting } from './view3d';

/** Of the rows. */
const STEP = 50;
const spot = (pile: number) => ({ x: LEFT + SPOTS[pile].column * PITCH, y: 5 + SPOTS[pile].row * STEP });
const low = (column: number) => ({ x: LEFT + column * PITCH, y: 233 });

const places: Place[] = [
  ...SPOTS.map(({ row }, pile): Place => ({ name: 'card', ...spot(pile), bare: true, under: coveredBy(pile), lean: { level: row, step: STEP } })),
  { name: 'stock', ...low(1.5) },
  { name: 'open', ...low(3), mark: drawOpened },
];

const names = (state: State) => neighboursOf(state).map((rank) => texts.ranks[rank] ?? String(rank)).reduce(texts.or);

/** The first six cards of the left hill, by their place, then the stock and the open card. */
const lesson = (summit: string, left: string, right: string, rest: string) => {
  const hills = Array<string>(HILLS).fill('-');
  [hills[0], hills[2], hills[3]] = [summit, left, right];
  return { options: { vue: '2d' }, prepared: `${hills.join('/')}/${rest}` };
};
const target = ({ x, y }: { x: number; y: number }) => ({ x, y, width: CARD.width, height: CARD.height });
const step = (index: number) => ({ text: texts.tutorial[index][0], keys: texts.tutorial[index][1] });

export const patience: Patience = {
  id: 'les-collines',
  words: {
    ...texts,
    // The easy level tells the two values each time: the order is learnt by playing.
    next: (state, level, row) => [row > 1 ? texts.row(row) : '', level === 0 && !rules.isWon(state) ? texts.look(names(state)) : ''].filter(Boolean).join(' '),
    noPlace: (_, state) => texts.needs(names(state)),
  },
  rules,
  places,
  look: { ...look, stock: STOCK },
  setting,
  decor: texts.meadow,
  categories: ['cartes', 'reflexion'],
  rows: true,
  /** By what somebody wins without thinking, and by the turns where two cards fit or more: rules.test.ts. */
  deals: [
    '4u2,z5,301,er,4r7,1t8,165,c9l,2w3,1ix,3w,1ag,28w,395,2kt,21h,3sv,ji,6u6,8p,17r,11o,1,48r,30d,1i5,2ut,7e4',
    'k9,86,1pe,r2,t6,17u,cb,yo,16s,e1,8o,ix,ju,y6,a8,2bm,up,xc,b4,1lw,p,1u,cp,nw,ae,1pj,at,b9,142,a',
    '7h,mn,nx,41,7e,l5,7e,190,3af,13q,1c9,jg,17y,8v,xo,23g,184,98,dm,3x,he,1w8,1f1,32,1co,fb,24n,t4,5i',
  ],
  suits: 'free',
  tutorial: [
    { ...step(0), start: lesson('9S', '6H', '2C', '4C JD*/7D'), target: target(spot(2)), action: 'to-open' },
    { ...step(1), start: lesson('5S', '9H', 'KC', '4C JD*/AH'), target: target(spot(3)), action: 'to-open' },
    { ...step(2), start: lesson('9S', '6H', 'TC', '4C JD*/3S'), target: target(low(1.5)), action: 'stock' },
  ],
  cover: { box, seed: 3, area: { x: 0, y: 0, size: 360 }, play: ({ wait }) => wait(2) },
};

export default patienceGame(patience);
