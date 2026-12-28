import { describe, expect, it } from 'vitest';
import type { GameContext } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { rankOf } from '../../patience/cards';
import { createPatience, packOf, seedsOf } from '../../patience/game';
import { isWhole, parseState, play, type State, stepsOf, targetsOf, writeState } from '../../patience/rules';
import { measure } from '../../patience/testing/measure';
import { VIEW } from '../../patience/table';
import { RING } from '../../patience/view';
import { texts as shared } from '../../patience/texts';
import { patience } from './index';
import { coveredBy, HILLS, neighboursOf, OPEN, rules, SIZES, SPOTS, STOCK } from './rules';
import { texts } from './texts';

/** The first cards of the hills, from the summits, then the stock and the open cards. */
const table = (cards: string, rest: string) => {
  const hills = cards.split(' ');
  return parseState(`${[...hills, ...Array(HILLS - hills.length).fill('-')].join('/')}/${rest}`);
};

describe('the hills', () => {
  it('lie in four rows of 2, 4, 6 and 7 cards, each under two others', () => {
    expect([0, 1, 2, 3].map((row) => SPOTS.filter((spot) => spot.row === row).length)).toEqual([2, 4, 6, 7]);
    SPOTS.forEach(({ row }, pile) => expect(coveredBy(pile)).toHaveLength(row < 3 ? 2 : 0));
    // Both hills hold the middle of the lowest row.
    expect(coveredBy(8)).toEqual([14, 15]);
    expect(coveredBy(9)).toEqual([15, 16]);
  });

  it('give a free card to its neighbour, one more or one less, and go round from the king to the ace', () => {
    for (const [open, wanted] of [['7S', [6, 8]], ['AS', [13, 2]], ['KS', [12, 1]], ['QS', [11, 13]]] as const) {
      const state = table('9H 9C', `-/${open}`);
      expect(neighboursOf(state)).toEqual(wanted);
    }
    const state = table('9H 5C 6D 8S', '-/7S');
    // The summits are under other cards, or are no neighbours.
    expect([0, 1, 2, 3].map((pile) => targetsOf(rules, state, pile, 1).length)).toEqual([0, 0, 1, 1]);
    const next = play(rules, state, { from: 2, count: 1, to: OPEN })!;
    expect(rankOf(next.piles[OPEN].at(-1)!)).toBe(6);
    expect(play(rules, table('KH', '-/AS'), { from: 0, count: 1, to: OPEN })).not.toBeNull();
    expect(play(rules, table('7H', '-/7S'), { from: 0, count: 1, to: OPEN })).toBeNull();
  });

  it.each([0, 1, 2])('are dealt whole at level %i, and the stock goes by once', (level) => {
    let state: State = rules.deal(packOf(seedsOf(patience.deals[level])[0]), level);
    expect(new Set(state.piles.flat()).size).toBe(52);
    expect(state.piles.slice(0, HILLS).flat()).toHaveLength(SIZES[level].hills);
    expect(state.down[OPEN]).toBe(state.piles[OPEN].length - 1);
    expect(rules.placed(state)).toBe(0);
    let drawn = 0;
    for (let next = rules.stock!(state); next; next = rules.stock!(state)) [state, drawn] = [next, drawn + 1];
    expect(drawn).toBe(SIZES[level].stock);
    expect(state.piles[STOCK]).toEqual([]);
  });

  it('leave a real choice at more than one turn in three where a card fits', () => {
    patience.deals.forEach((list, level) => {
      const shares = seedsOf(list).map((seed) => {
        let state = rules.deal(packOf(seed), level);
        let [turns, wide] = [0, 0];
        for (const move of measure(rules, state)!.answer) {
          const fits = stepsOf(rules, state).length;
          if (fits > 0) turns++;
          if (fits > 1) wide++;
          state = play(rules, state, move)!;
        }
        return wide / turns;
      });
      expect(shares.reduce((sum, share) => sum + share, 0) / shares.length).toBeGreaterThan(1 / 3);
    });
  });
});

describe('a round', () => {
  const start = (prepared: string, niveau = 'facile') => {
    const heard: unknown[][] = [];
    const sound: GameContext['sound'] = (...one) => { heard.push(one); };
    const game = createPatience(patience, { ...createTestContext({ seed: 1, options: { vue: '2d', niveau }, sound }), prepared, did: () => {} });
    advance(game, 1);
    return { game, heard };
  };
  // On the left hill 6 and 8 lie on the 9, on the right hill nothing is a neighbour.
  const HILL = `9S/-/8H/7C/${Array(HILLS - 4).fill('-').join('/')}/2D QD*/6D`;

  it('goes up by one note for each card of a row, and starts again after the stock, without a sad sound', () => {
    const { game, heard } = start(HILL);
    press(game, 'primary'); // 7 on 6
    expect(game.status.value).toBe('7 de trèfle sur 6 de carreau. Cherche : 6 ou 8.');
    press(game, 'primary');
    expect(game.status.value).toBe('8 de cœur sur 7 de trèfle. 2 à la suite ! Cherche : 7 ou 9.');
    expect(heard).toEqual([['low', 0, 0], ['low', 0, 1]]);
    game.input({ type: 'action', action: 'secondary', phase: 'down' });
    expect(game.state.piles[2]).toHaveLength(1);
    // The stock: the usual sound of a card.
    for (let i = 0; i < 3; i++) press(game, 'down');
    press(game, 'primary');
    expect(heard.map(([name]) => name)).not.toContain('error');
  });

  it('does not go on from a kept deal without an open card, or with two cards on one place, and says so', () => {
    const open = (prepared: string) => createPatience(patience, { ...createTestContext({ seed: 1, options: { vue: '2d', niveau: 'facile' } }), prepared });
    const kept = open('').saves;
    expect(kept!.value).toBe('');
    const whole = writeState(rules.deal(packOf(seedsOf(patience.deals[0])[0]), 0));
    expect(open(`${whole}|.`).status.value).toBe(texts.start);
    const [piles, again] = whole.split('@');
    const parts = piles.split('/');
    const [stock, under] = [parts[STOCK], parts[OPEN]];
    const noOpen = [...parts.slice(0, STOCK), `${under.replace('*', ' ').trim()} ${stock}`, '-'].join('/');
    const twice = [`${parts[0]} ${parts[1]}`, '-', ...parts.slice(2)].join('/');
    for (const text of [noOpen, twice]) {
      expect(isWhole(`${text}@${again}`, HILLS + 2), text).toBe(true);
      const game = open(`${text}@${again}|.`);
      expect(game.status.value).toBe(shared.damaged);
      expect(game.state.piles[OPEN].length).toBeGreaterThan(0);
      advance(game, 4);
      press(game, 'up');
      expect(game.status.value).not.toContain('NaN');
      // What is kept now is sound: nothing is said the next time.
      expect(open(game.saves!.value).status.value).toBe(texts.start);
    }
  });

  it('keeps the sign out of the open card, however the table is turned', () => {
    const game = createPatience(patience, { ...createTestContext({ seed: 1, options: { vue: '3d', niveau: 'facile' } }), prepared: HILL, did: () => {} });
    advance(game, 3);
    const seen = new Set<string>();
    for (let turn = 0; turn < 24; turn++) {
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      const sign = r.calls.find(({ method, args }) => method === 'text' && args[0] === '5 ou 7')!;
      const [, x, y] = sign.args as unknown as [string, number, number];
      seen.add(`${Math.round(x)} ${Math.round(y)}`);
      // The board around the words, then the card without the frame of a lesson.
      const boards = r.calls.flatMap(({ method, args }) => (method === 'rect' ? [args as unknown as number[]] : [])).filter(([left, top, width, height]) => left < x && x < left + width && top < y && y < top + height);
      const [left, top, width, height] = boards.sort((a, b) => b[2] - a[2])[0];
      const frame = game.solid.frame(OPEN);
      const card = { x: frame.x + RING, y: frame.y + RING, width: frame.width - 2 * RING, height: frame.height - 2 * RING };
      const isOver = left < card.x + card.width && card.x < left + width && top < card.y + card.height && card.y < top + height;
      expect(isOver, `turn ${turn}: ${[left, top, width, height]} over ${JSON.stringify(card)}`).toBe(false);
      game.view!.turn({ key: 'right', phase: 'down' });
      advance(game, 0.15);
      game.view!.turn({ key: 'right', phase: 'up' });
      advance(game, 1);
    }
    // The table did turn.
    expect(seen.size).toBeGreaterThan(6);
  });

  it('keeps a card that has nowhere to go framed after its shake, until the stock is touched', () => {
    const { game } = start(HILL.replace('7C', 'KC'));
    // The king of clubs (row 1, column 2): no neighbour of the 6. The shake is over after a second, but the frame stays.
    tap(game, 129, 88);
    expect(game.status.value).toBe(texts.needs('5 ou 7'));
    advance(game, 1);
    const framed = () => {
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      return r.calls.some(({ method, args }) => method === 'rect' && args[0] === 105 && (args[5] as { stroke?: number })?.stroke === 3.5);
    };
    expect(framed()).toBe(true);
    tap(game, 103, 266); // the stock: the refusal is spent
    expect(framed()).toBe(false);
  });

  it('says what a card needs, and shows the two values on the easy level only', () => {
    for (const [niveau, said] of [['facile', ' Cherche : 6 ou 8.'], ['moyen', '']] as const) {
      const { game } = start(HILL, niveau);
      press(game, 'primary');
      expect(game.status.value).toBe(`7 de trèfle sur 6 de carreau.${said}`);
    }
    const { game } = start(HILL.replace('7C', 'KC'));
    press(game, 'primary');
    expect(game.status.value).toBe(texts.needs('5 ou 7'));
  });
});
