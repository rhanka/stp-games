import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { type Card, cardOf, PACK } from '../../patience/cards';
import { createPatience, packOf, seedsOf } from '../../patience/game';
import { type State, writeState } from '../../patience/rules';
import { CARD, cardY, planOf, SEEN, spotAt, stepsIn, VIEW } from '../../patience/table';
import { middleOf, rehearse, rehearsed } from '../../patience/testing/rehearse';
import { checkPatience, seenAt } from '../../patience/testing/family';
import { SALON } from '../../patience/salon';
import { RING } from '../../patience/view';
import { INKS } from '../../patience/face3d';
import { project } from '../../gl3d/picking';
import { type Batch, INSTANCE_FLOATS } from '../../gl3d/scene';
import { RecordingRenderer3D } from '../../gl3d/testing';
import type { Color } from '../../gl/types';
import type { MutableVec3 } from '../../gl3d/types';
import { placeWide } from '../../shell/placeBoard';
import module, { patience } from './index';
import lampe from './parts/lampe';
import { texts } from './texts';
import { COLUMNS, FIRST_COLUMN, FIRST_FAMILY, follows } from './rules';

checkPatience(patience, { shortest: 70, longest: 140 }, lampe);

const { places } = patience;
const PILES = places.length;
/** `vue`: `lampe` for the 3D of that look. */
const opened = (piles: Card[][], vue = '2d') => {
  const state: State = { piles, down: piles.map(() => 0), again: 0 };
  const game = createPatience(patience, { ...createTestContext({ seed: 1, meta: module.meta, options: vue === 'lampe' ? { vue: '3d', decor: vue } : { vue } }), skin: vue === 'lampe' ? lampe : undefined, prepared: `${writeState(state)}|.` });
  expect(game.state.piles).toEqual(piles);
  return game;
};
const emptyPiles = () => Array.from({ length: PILES }, (): Card[] => []);

/** Where the inks of the cards are drawn, in the world: the middle of each, and from there to its far edge. */
class Inks extends RecordingRenderer3D {
  readonly inks: { middle: number[]; half: number[] }[] = [];
  protected override write(batch: Batch, ...values: [x: number, y: number, z: number, width: number, height: number, depth: number, radius: number, color: Color]) {
    super.write(batch, ...values);
    if (!Object.values(INKS).some((ink) => ink.every((part, i) => part === values[7][i]))) return;
    const m = batch.data.subarray((batch.count - 1) * INSTANCE_FLOATS, batch.count * INSTANCE_FLOATS);
    const along = Math.hypot(m[2], m[6], m[10]);
    // A suit is one metre high before it is scaled, and a capital of the ranks 0.72 of 26 units of 48.
    const high = along < 0.45 ? 0.5 : (0.72 * 26) / 48 / 2;
    this.inks.push({ middle: [m[3], m[7], m[11]], half: [m[2] * high, m[6] * high, m[10] * high] });
  }
}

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
      const [place, last] = [(vue === '2d' ? plan.places : places)[pile], cards.length - 1];
      expect(last).toBe(19);
      if (wide) game.fit!(shape);
      const r = Object.assign(createRecordingRenderer(shape), { pixels });
      game.render(r);
      advance(game, 4);
      const isInside = (i: number) => i > 0 && i < last && follows(cards[i], cards[i - 1]) && follows(cards[i + 1], cards[i]);
      expect(cards.filter((_, i) => isInside(i))).toHaveLength(11);
      const steps = stepsIn(place, cards, vue === '2d' ? SEEN.flat : SEEN.solid);
      const words = r.calls.filter(({ method, args }) => method === 'text' && Math.abs((args[1] as number) - plan.places[pile].x - 5.5) < 0.01);
      const inks = new Inks({ width: shape.width, height: shape.height });
      if (vue === '3d') inks.record(game);
      const seen: MutableVec3 = [0, 0, 0];
      const signs = inks.inks.map(({ middle: [x, y, z], half: [a, b, c] }) => {
        const [far, near] = [-1, 1].map((k) => (project(game.solid.camera, x + k * a, y + k * b, z + k * c, seen), seen[1]));
        project(game.solid.camera, x, y, z, seen);
        return { x: seen[0], y: seen[1], far, near };
      });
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
          const at = seenAt(game, { pile, index: i });
          // What a finger finds of it, which is what is seen.
          let strip = 0;
          let [top, bottom] = [Infinity, -Infinity];
          for (let y = at.y - 30; y < at.y + 30; y += 0.25) {
            const found = game.solid.touch(at.x, y);
            if ('pile' in found && found.pile === pile && found.index === i) {
              strip += 0.25 * pixels;
              [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
            }
          }
          expect(strip, name).toBeGreaterThan(2);
          // Its rank and its suit as they are drawn: whole on its strip, or not at all.
          const own = signs.filter(({ x, y }) => Math.abs(x - at.x) < CARD.width / 2 && y > top && y < bottom);
          expect(own.length, name).toBe(isInside(i) && strip < 12 ? 0 : 2);
          if (!isInside(i)) expect(strip, name).toBeGreaterThanOrEqual(12);
          for (const { far, near } of own) {
            expect((near - far) * pixels, name).toBeGreaterThanOrEqual(6);
            expect((top - far) * pixels, name).toBeLessThanOrEqual(0.5);
            expect((near - bottom) * pixels, name).toBeLessThanOrEqual(0.5);
          }
        }
      }
    }
  });
});

describe('the longest column under the lamp', () => {
  it.each([[320, 568], [568, 320], [360, 640], [740, 360], [1280, 800]])('answers a finger up to the edges of each card, as they are drawn, on a screen of %i x %i', (across, tall) => {
    const wide = across > tall;
    const flat = placeWide({ width: across - 24, height: tall - 24 }, module.meta.wide!.height, { width: 100, height: 228 });
    const shape = wide ? flat.shape : { ...VIEW, wide, over: { left: 0, right: 0 } };
    for (const pile of [FIRST_COLUMN, PILES - 1]) {
      const game = opened(longest(pile), 'lampe');
      if (wide) game.fit!(shape);
      game.render(Object.assign(createRecordingRenderer(shape), { pixels: wide ? flat.scale : (across - 24) / VIEW.width }));
      advance(game, 4);
      const { shape: { width, length, thickness } } = lampe;
      const point: MutableVec3 = [0, 0, 0];
      // The boards of the cards, one for each: the y of their mesh goes along the card, to its far edge.
      const boards = new RecordingRenderer3D({ width: shape.width, height: shape.height }).record(game).shapes('mesh').filter(({ color }) => SALON.card.side.every((part, i) => Math.abs(part - color[i]) < 1e-5));
      expect(boards).toHaveLength(52);
      /** Where a point of the face of a card is seen, in shares of the card from its middle. */
      const seen = ({ position: [x, y, z], up: [, rise, away] }: (typeof boards)[number], right: number, far: number) => {
        project(game.solid.camera, x + right * width, y + far * length * rise - (thickness / 2) * away, z + far * length * away + (thickness / 2) * rise, point);
        return { x: point[0], y: point[1] };
      };
      const middle = seenAt(game, { pile, index: 0 }).x;
      const column = boards.filter((board) => Math.abs(seen(board, 0, 0.5).x - middle) < CARD.width / 2).filter(({ position }) => position[2] > boards.reduce((least, { position: [, , z] }) => Math.min(least, z), Infinity) - 1).sort((a, b) => a.position[2] - b.position[2]);
      const last = game.state.piles[pile].length - 1;
      expect(column).toHaveLength(last + 1);
      const found = ({ x, y }: { x: number; y: number }, down = 0) => game.solid.touch(x, y + down);
      const NEAR = 0.35;
      column.forEach((board, index) => {
        const name = `${pile} ${index}`;
        for (const right of [-0.44, 0, 0.44]) {
          expect(found(seen(board, right, 0.5), NEAR), name).toEqual({ pile, index });
          if (index < last) expect(found(seen(column[index + 1], right, 0.5), -NEAR), name).toEqual({ pile, index });
          else expect(found(seen(board, right, -0.5), -NEAR), name).toEqual({ pile, index });
        }
      });
      // Beside the last card, and before it, there is only the cloth.
      for (const [right, far] of [[-0.515, 0], [0.515, 0], [0, -0.52]]) expect(found(seen(column[last], right, far)), `${right} ${far}`).not.toMatchObject({ pile, index: last });
      for (const right of [-0.49, 0.49]) expect(found(seen(column[last], right, 0)), `${right}`).toEqual({ pile, index: last });
    }
  });
});

it('says that the fox wakes up only where there is one', () => {
  const suits = [0, 1, 2, 3].map((suit) => Array.from({ length: 13 }, (_, i) => cardOf(suit as 0, i + 1)));
  const piles = emptyPiles();
  suits.forEach((cards, suit) => { piles[FIRST_FAMILY + suit] = suit === 3 ? cards.slice(0, 12) : cards; });
  piles[FIRST_COLUMN] = [suits[3][12]];
  for (const [vue, isFlat, said] of [['3d', false, texts.won], ['lampe', false, texts.real.won], ['lampe', true, texts.won]] as const) {
    const game = opened(piles, vue);
    if (isFlat) game.view!.show('2d');
    advance(game, 3);
    const { x, y } = isFlat ? { x: places[FIRST_COLUMN].x + 20, y: places[FIRST_COLUMN].y + 30 } : seenAt(game, { pile: FIRST_COLUMN, index: 0 });
    tap(game, x, y);
    expect(game.status.value, `${vue} ${isFlat}`).toBe(said);
  }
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
        const { x, y } = seenAt(game, { pile, index: count - 1 });
        const { width } = game.solid.frame(pile);
        const next = counts[suit + 1] ? pile + 1 : pile;
        expect(game.solid.touch(x + width * 0.36, y)).toMatchObject({ pile: next });
        expect(game.solid.touch(x - width * 0.2, y)).toMatchObject({ pile });
      });
    }
  });

  it('answer on all that is seen of a card, over the empty place beside it too', () => {
    const at = (counts: readonly number[], x: number) => spotAt(places, opened(filled(counts)).state, places[FIRST_FAMILY].x + x, 40);
    expect(at([3, 0, 0, 0], 45)).toEqual({ pile: FIRST_FAMILY, index: 2 });
    expect(at([3, 0, 0, 0], 55)).toEqual({ pile: FIRST_FAMILY + 1, index: -1 });
    // The card of the next family covers that edge.
    expect(at([3, 2, 0, 0], 45)).toEqual({ pile: FIRST_FAMILY + 1, index: 1 });
    const game = opened(filled([3, 0, 0, 0]));
    advance(game, 3);
    tap(game, places[FIRST_FAMILY].x + 45, 40);
    expect(game.status.value).toContain('3 de pique');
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

it.each([['2d'], ['3d']])('presses the last column together on the smallest phone held flat, so that no card is under the button of the view: %s', (vue) => {
  const column = { width: 100, height: 228 };
  const { shape, scale } = placeWide({ width: 544, height: 296 }, 436, column, true, 162);
  const last = PILES - 1;
  // Six cards of the deal, then the longest run that there is.
  const loose = [2, 4, 6, 8, 10, 12].map((rank) => cardOf(2, rank));
  const run = Array.from({ length: 13 }, (_, i) => cardOf(i % 2 ? 1 : 0, 13 - i));
  for (const count of [0, 1, 5, 13]) {
    const piles = emptyPiles();
    piles[last] = [...loose, ...run.slice(0, count)];
    PACK.filter((card) => !piles[last].includes(card)).forEach((card, i) => piles[FIRST_COLUMN + (i % (COLUMNS - 1))].push(card));
    const game = opened(piles, vue);
    game.fit!(shape);
    game.render(Object.assign(createRecordingRenderer(shape), { pixels: scale }));
    advance(game, 3);
    const place = planOf(places, shape, scale).places[last];
    const { length } = piles[last];
    const foot = vue === '3d' ? game.solid.frame(last) : { y: cardY(place, piles[last], length - 1), height: CARD.height };
    expect(foot.y + foot.height, String(count)).toBeLessThanOrEqual(shape.over.right - 58 / scale + (vue === '3d' ? RING : 0));
    // The six first ones still say what they are, and every card can be reached.
    if (vue === '2d') {
      const steps = stepsIn(place, piles[last]);
      expect(Math.min(...steps.slice(0, 6)) * scale).toBeGreaterThanOrEqual(12);
      expect(Math.min(...steps)).toBeGreaterThanOrEqual(4);
      piles[last].forEach((_, index) => expect(spotAt(planOf(places, shape, scale).places, game.state, place.x + 20, cardY(place, piles[last], index) + 1)).toEqual({ pile: last, index }));
    }
  }
});

describe('the script of the full round', () => {
  it('knows beforehand what each hint says for a seed', () => {
    const texts = (seed: number) => rehearsed(patience, module.meta, seed).map(({ idea }) => idea).join('\n');
    expect(texts(1)).toBe(texts(1));
    expect(new Set([1, 2, 3, 4, 5].map(texts)).size).toBe(5);
  });

  it.each(seedsOf(patience.deals[0]))('wins the easy deal %i by the hints, then with the button that finishes', (seed) => {
    const position = `${writeState(patience.rules.deal(packOf(seed), 0))}|.`;
    const game = createPatience(patience, { ...createTestContext({ seed: 1, meta: module.meta }), prepared: position });
    const hints = rehearse(game);
    // Each sentence can be told from the ones around it: a round that has gone another way does not pass for this one.
    expect(hints.length).toBeGreaterThan(60);
    expect(new Set(hints.map(({ idea }) => idea)).size).toBeGreaterThan(hints.length * 0.7);
    expect(hints.filter(({ done }) => done.includes('Ranger'))).toEqual([hints.at(-1)]);
    tap(game, middleOf('middle').x, middleOf('middle').y);
    advance(game, 15);
    expect(game.outcome.value?.result).toBe('won');
  });
});
