/** The look for grown-ups: src/patience/lampe.ts, for the places of this game. */
import { drawTable, LAMP, lampLook } from '../../../patience/lampe';
import { drawInk } from '../../../patience/realCards3d';
import { rankLabel } from '../names';
import { rankOf, SUITS, suitOf } from '../rules';
import type { Skin } from '../view3d';

const lampe: Skin = {
  ...LAMP,
  shelf: { tilt: 0, foot: 0 },
  upright: { left: -6, pitch: 54, tableau: 82, bottom: 446, open: 32, hidden: { most: 13, least: 7.6 }, beside: 24.4 },
  wide: { bottom: 428, hidden: { most: 13, least: 3 }, read: 21 },
  aside: 82.5,
  lookOf: (look, dark) => ({ ...look, ...lampLook('solitaire', dark), lamp: undefined }),
  ink: (r3, card, part, left) => drawInk(r3, rankOf(card), suitOf(card), rankLabel(rankOf(card)), part === 'strip' ? left : 99, part === 'side'),
  table(r3, slots) {
    const [stock, waste] = slots.map(({ pose }) => pose.x);
    drawTable(r3, slots.map(({ pose }) => pose), (i) => ({ suit: SUITS[i - 2] }), waste - stock > 54.5 / 48);
  },
};

export default lampe;
