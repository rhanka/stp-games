import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { type Card, cardOf, PACK } from '../../patience/cards';
import { createPatience } from '../../patience/game';
import { type State, writeState } from '../../patience/rules';
import { CARD, cardY, planOf, SEEN, spotAt, stepsIn, VIEW } from '../../patience/table';
import { checkPatience } from '../../patience/testing/family';
import { signsOn } from '../../patience/view3d';
import { placeWide } from '../../shell/placeBoard';
import module, { patience } from './index';
import { COLUMNS, FIRST_COLUMN, FIRST_FAMILY, follows } from './rules';

checkPatience(patience, { shortest: 70, longest: 140 });

const { places } = patience;
const PILES = places.length;
const opened = (piles: Card[][], vue = '2d') => {
  const state: State = { piles, down: piles.map(() => 0), again: 0 };
  const game = createPatience(patience, { ...createTestContext({ seed: 1, meta: module.meta, options: { vue } }), prepared: `${writeState(state)}|.` });
  expect(game.state.piles).toEqual(piles);
  return game;
};
const emptyPiles = () => Array.from({ length: PILES }, (): Card[] => []);

/** Seven cards of a deal that nobody has moved, then a whole run on the eighth, from its king to its ace: no column gets longer. */
function longest(pile: number): Card[][] {
  const deal = [2, 4, 6, 8, 10, 12, 3].map((rank) => cardOf(2, rank));
  const run = Array.from({ length: 13 }, (_, i) => cardOf(i % 2 ? 1 : 0, 13 - i));
  const piles = emptyPiles();
  piles[pile] = [...deal, ...run];
  const others = Array.from({ length: COLUMNS }, (_, i) => FIRST_COLUMN + i).filter((other) => other !== pile);
  PACK.filter((card) => !piles[pile].includes(card)).forEach((card, i) => piles[others[i % others.length]].push(card));
  return piles;
}

describe('the longest column, of twenty cards', () => {
  it.each([[320, 568], [568, 320], [360, 640], [740, 360]])('keeps 12 px for the ends of its run and for the cards out of it on a screen of %i x %i, and never cuts a sign', (across, tall) => {
    const wide = across > tall;
    const flat = placeWide({ width: across - 24, height: tall - 24 }, module.meta.wide!.height, { width: 100, height: 228 });
    const shape = wide ? flat.shape : { ...VIEW, wide, over: { left: 0, right: 0 } };
    const pixels = wide ? flat.scale : (across - 24) / VIEW.width;
    const plan = planOf(places, shape, pixels);
    for (const pile of [FIRST_COLUMN, PILES - 1]) for (const vue of ['2d', '3d']) {
      const game = opened(longest(pile), vue);
      const cards = game.state.piles[pile];
      const [place, last] = [places[pile], cards.length - 1];
      expect(last).toBe(19);
      if (wide) game.fit!(shape);
      const r = Object.assign(createRecordingRenderer(shape), { pixels });
      game.render(r);
      advance(game, 4);
      const isInside = (i: number) => i > 0 && i < last && follows(cards[i], cards[i - 1]) && follows(cards[i + 1], cards[i]);
      expect(cards.filter((_, i) => isInside(i))).toHaveLength(11);
      const steps = stepsIn(place, cards, vue === '2d' ? SEEN.flat : SEEN.solid);
      const words = r.calls.filter(({ method, args }) => method === 'text' && Math.abs((args[1] as number) - plan.places[pile].x - 5.5) < 0.01);
      for (let i = 0; i < last; i++) {
        const name = `${vue} ${pile} ${i}`;
        if (vue === '2d') {
          const top = cardY(place, cards, i);
          if (!isInside(i)) expect(steps[i] * pixels, name).toBeGreaterThanOrEqual(12);
          const own = words.filter(({ args }) => (args[2] as number) > top && (args[2] as number) < top + steps[i]);
          if (!isInside(i)) expect(own, name).toHaveLength(1);
          for (const { args: [, , y, size] } of own as { args: number[] }[]) {
            expect(size * pixels, name).toBeGreaterThanOrEqual(11.99);
            // A capital has 0.72 of the size of its text.
            expect(y - 0.36 * size, name).toBeGreaterThanOrEqual(top);
            expect(y + 0.36 * size, name).toBeLessThanOrEqual(top + steps[i]);
          }
          expect(spotAt(plan.places, game.state, plan.places[pile].x + CARD.width / 2, top + steps[i] / 2), name).toEqual({ pile, index: i });
        } else {
          const at = game.solid.seenAt({ pile, index: i });
          const size = signsOn(steps[i], pixels);
          // What a finger finds of it, which is what is seen.
          let strip = 0;
          for (let y = at.y - 30; y < at.y + 30; y += 0.25) {
            const found = game.solid.touch(at.x, y);
            if ('pile' in found && found.pile === pile && found.index === i) strip += 0.25 * pixels;
          }
          expect(strip, name).toBeGreaterThan(2);
          if (!isInside(i)) expect(size, name).toBe(1);
          if (size > 0) expect(strip, name).toBeGreaterThanOrEqual(12);
        }
      }
    }
  });
});

it('reaches each card of the longest run with the arrows', () => {
  const game = opened(longest(FIRST_COLUMN));
  advance(game, 3);
  for (let i = 0; i < 9; i++) press(game, 'left');
  for (let count = 2; count <= 13; count++) {
    press(game, 'up');
    expect(game.status.value).toBe(`${count} cartes`);
  }
});

describe('the four families', () => {
  const filled = (counts: readonly number[]) => {
    const piles = emptyPiles();
    counts.forEach((count, suit) => { piles[FIRST_FAMILY + suit] = Array.from({ length: count }, (_, i) => cardOf(suit as 0, i + 1)); });
    PACK.filter((card) => !piles.flat().includes(card)).forEach((card, i) => piles[FIRST_COLUMN + (i % COLUMNS)].push(card));
    return piles;
  };
  const drawn = (counts: readonly number[]) => {
    const r = createRecordingRenderer(VIEW);
    opened(filled(counts)).render(r);
    return r.calls.filter(({ method, args }) => method === 'text' && (args[2] as number) < places[FIRST_FAMILY].y + CARD.height).map(({ args }) => args[0]);
  };

  it('show the rank of each last card, alone or side by side', () => {
    expect(drawn([5, 0, 0, 0])).toHaveLength(1);
    expect(drawn([5, 10, 7, 13])).toHaveLength(4);
  });

  it('lay each card over the empty place beside it, and only under the card of the next one', () => {
    for (const counts of [[1, 0, 0, 0], [0, 1, 0, 0], [1, 0, 1, 0], [2, 3, 4, 5]]) {
      const game = opened(filled(counts), '3d');
      advance(game, 4);
      counts.forEach((count, suit) => {
        if (!count) return;
        const pile = FIRST_FAMILY + suit;
        const { x, y } = game.solid.seenAt({ pile, index: count - 1 });
        const { width } = game.solid.frame(pile);
        const next = counts[suit + 1] ? pile + 1 : pile;
        expect(game.solid.touch(x + width * 0.36, y)).toMatchObject({ pile: next });
        expect(game.solid.touch(x - width * 0.2, y)).toMatchObject({ pile });
      });
    }
  });

  it('only say which card is there when they are touched', () => {
    const game = opened(filled([3, 0, 0, 0]));
    const { state } = game;
    advance(game, 3);
    tap(game, places[FIRST_FAMILY].x + 12, 40);
    expect(game.state).toBe(state);
    const still = createRecordingRenderer(VIEW);
    game.render(still);
    advance(game, 0.05);
    const later = createRecordingRenderer(VIEW);
    game.render(later);
    const ranks = (r: typeof still) => r.calls.filter(({ method }) => method === 'text').map(({ args }) => args.slice(0, 3));
    expect(ranks(later)).toEqual(ranks(still));
    expect(game.status.value).toContain('3 de pique');
  });
});

it('sends a card in the way to a cell, and to an empty column once the four cells are taken', () => {
  const worth = (cells: number) => {
    const piles = emptyPiles();
    const kings = [0, 1, 2, 3].map((suit) => cardOf(suit as 0, 13));
    for (let i = 0; i < cells; i++) piles[i] = [kings[i]];
    const rest = PACK.filter((card) => !piles.flat().includes(card) && card !== cardOf(0, 9)).reverse();
    rest.forEach((card, i) => piles[FIRST_COLUMN + 1 + (i % (COLUMNS - 1))].push(card));
    // The nine of spades has no red ten to go to.
    piles[FIRST_COLUMN + 1].push(cardOf(0, 9));
    const game = opened(piles);
    advance(game, 3);
    const pile = game.state.piles[FIRST_COLUMN + 1];
    tap(game, places[FIRST_COLUMN + 1].x + 24, cardY(places[FIRST_COLUMN + 1], pile, pile.length - 1) + 30);
    return game.state.piles.findIndex((cards) => cards.at(-1) === cardOf(0, 9));
  };
  expect(worth(0)).toBe(0);
  expect(worth(3)).toBe(3);
  expect(worth(4)).toBe(FIRST_COLUMN);
});
