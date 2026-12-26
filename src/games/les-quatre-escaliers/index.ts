import { PACK, parseCards } from '../../patience/cards';
import { type Patience, patienceGame } from '../../patience/game';
import { writeState } from '../../patience/rules';
import { CARD } from '../../patience/table';
import { box } from './box';
import { FIRST_STAIR, FIRST_WAIT, rules, STOCK, WASTE } from './rules';
import { SEEDS } from './seeds';
import { texts } from './texts';
import { look, PLACES } from './view';
import { setting } from './view3d';

const lesson = (waste: string, wait0 = '-', stockTop = '2C'): string => {
  const fixed = parseCards(`AS 2H 3C 4D ${waste === '-' ? '' : waste} ${wait0 === '-' ? '' : wait0} ${stockTop}`);
  const rest = PACK.filter((card) => !fixed.includes(card));
  const stock = [...rest, ...parseCards(stockTop)];
  const piles = [
    parseCards('AS'), parseCards('2H'), parseCards('3C'), parseCards('4D'),
    wait0 === '-' ? [] : parseCards(wait0), [], [], [], stock, waste === '-' ? [] : parseCards(waste),
  ];
  return writeState({ piles, down: piles.map((_, i) => (i === STOCK ? stock.length : 0)), again: 1 });
};
const scene = (prepared: string) => ({ options: { vue: '2d' }, prepared });
const boxOf = (pile: number) => ({ x: PLACES[pile].x, y: PLACES[pile].y, width: CARD.width, height: CARD.height });
const step = (index: number) => ({ text: texts.tutorial[index][0], keys: texts.tutorial[index][1] });

export const patience: Patience = {
  id: 'les-quatre-escaliers',
  words: texts,
  rules,
  places: PLACES,
  look,
  setting,
  categories: ['cartes', 'reflexion'],
  // Staircase first, then a non-empty waiting pile, then an empty waiting pile.
  worth: ({ piles }, { to }) => (to < FIRST_WAIT ? 3 : piles[to].length > 0 ? 1 : 0),
  deals: SEEDS,
  suits: 'free',
  tutorial: [
    { ...step(0), start: scene(lesson('-', '-', '2C')), target: boxOf(STOCK), action: 'stock' },
    { ...step(1), start: scene(lesson('2C', '-', '5S')), target: boxOf(WASTE), action: 'to-stair' },
    { ...step(2), start: scene(lesson('KD', '-', '5S')), target: boxOf(WASTE), action: 'to-wait' },
    { ...step(3), start: scene(lesson('-', '4S', '5S')), target: boxOf(FIRST_WAIT), action: 'to-stair' },
  ],
  cover: { box, seed: 1, area: { x: 0, y: 0, size: 360 }, play: ({ wait }) => wait(2) },
};

export { FIRST_STAIR };
export default patienceGame(patience);
