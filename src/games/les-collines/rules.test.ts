import { describe, expect, it } from 'vitest';
import type { GameContext } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { hex } from '../../gl/color';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { rankOf } from '../../patience/cards';
import { PAPER, SHADED } from '../../patience/face3d';
import { createPatience, packOf, seedsOf } from '../../patience/game';
import { isWhole, parseState, play, type State, stepsOf, targetsOf, writeState } from '../../patience/rules';
import { measure } from '../../patience/testing/measure';
import { planOf, VIEW } from '../../patience/table';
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
  const ALARM = hex(0xa5110a);
  const sameColor = (a: readonly number[], b: readonly number[]) => a.every((value, i) => Math.abs(value - b[i]) < 1e-4);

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
      return r.calls.some(({ method, args }) => method === 'rect' && args[0] === 107.5 && (args[5] as { stroke?: number })?.stroke === 1.6 && sameColor(args[4] as readonly number[], ALARM));
    };
    expect(framed()).toBe(true);
    tap(game, 103, 266); // the stock: the refusal is spent
    expect(framed()).toBe(false);
  });

  it('does not answer a swipe that starts on a card nothing can take', () => {
    const { game, heard } = start(HILL.replace('7C', 'KC'));
    // The 9 of spades: covered by the 8 and the king, no source at all.
    const place = planOf(patience.places, { ...VIEW, wide: false }).places[0];
    game.input({ type: 'pointer', phase: 'down', x: place.x + 24, y: place.y + 6 });
    game.input({ type: 'pointer', phase: 'move', x: place.x + 24, y: place.y + 90 });
    game.input({ type: 'pointer', phase: 'up', x: place.x + 24, y: place.y + 90 });
    expect(heard.map(([name]) => name)).not.toContain('error');
    expect(game.status.value).toBe(texts.start);
  });

  it('frames a chosen card otherwise than a refused one in 2D', () => {
    const rectsOf = (game: ReturnType<typeof start>['game']) => {
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      return r.calls.filter(({ method }) => method === 'rect').map(({ args }) => args);
    };
    const refusedGame = start(HILL.replace('7C', 'KC')).game;
    tap(refusedGame, 129, 88);
    advance(refusedGame, 1);
    const refused = rectsOf(refusedGame).filter((args) => (args[5] as { stroke?: number })?.stroke === 1.6 && sameColor(args[4] as readonly number[], ALARM));
    expect(refused).toHaveLength(1);
    // A finger down on the 7 of clubs holds it: the frame of the cards about to move.
    const { game } = start(HILL);
    game.input({ type: 'pointer', phase: 'down', x: 129, y: 88 });
    const chosen = rectsOf(game).filter((args) => args[0] === 105 && (args[5] as { stroke?: number })?.stroke === 3.5);
    expect(chosen).toHaveLength(1);
    expect(chosen[0][4]).toEqual(hex(0x45b8f0));
    // Thinner, inset from the edge, in the colour of an error: not the frame of a chosen card.
    expect(refused[0][2]).toBe((chosen[0][2] as number) - 5);
    expect(refused[0][0]).toBe(107.5);
  });

  it('keeps a covered refused card shaded in 3D, framed thin until the next press', () => {
    const game = createPatience(patience, { ...createTestContext({ seed: 1, options: { vue: '3d', niveau: 'facile' } }), prepared: HILL, did: () => {} });
    advance(game, 2);
    const counts = () => {
      const meshes = new RecordingRenderer3D(VIEW).record(game).shapes('mesh');
      const of = (color: readonly number[]) => meshes.filter(({ color: seen }) => sameColor(seen, color)).length;
      return { open: of(PAPER), shaded: of(SHADED), alarm: meshes.filter(({ color: seen }) => sameColor(seen, ALARM)).length };
    };
    const before = counts();
    expect(before.shaded).toBeGreaterThan(0);
    // The 9 of spades lies under the 8 and the 7: tap the strip that is seen of it.
    const frame = game.solid.frame(0);
    tap(game, frame.x + frame.width / 2, frame.y + RING + 6);
    expect(game.status.value).toBe(shared.covered);
    const refused = counts();
    expect(refused.open).toBe(before.open);
    expect(refused.shaded).toBe(before.shaded);
    expect(refused.alarm).toBeGreaterThan(0);
    const stock = game.solid.frame(STOCK);
    tap(game, stock.x + stock.width / 2, stock.y + stock.height / 2);
    expect(counts().alarm).toBe(0);
  });

  it('draws a chosen card otherwise than a refused one in 3D', () => {
    const MEANT = hex(0xf6e7c8);
    const solid = (prepared: string) => {
      const game = createPatience(patience, { ...createTestContext({ seed: 1, options: { vue: '3d', niveau: 'facile' } }), prepared, did: () => {} });
      advance(game, 2);
      return game;
    };
    const rings = (game: ReturnType<typeof solid>) => {
      const meshes = new RecordingRenderer3D(VIEW).record(game).shapes('mesh');
      return {
        alarm: meshes.filter(({ color }) => sameColor(color, ALARM)),
        strong: meshes.filter(({ color, scale }) => sameColor(color, MEANT) && scale[0] > 1.1),
        rim: meshes.filter(({ color, scale }) => sameColor(color, MEANT) && scale[0] <= 1.1),
      };
    };
    // A finger down on the 7 of clubs: chosen, lifted, ringed strong.
    const chosenGame = solid(HILL);
    const seven = chosenGame.solid.frame(3);
    chosenGame.input({ type: 'pointer', phase: 'down', x: seven.x + seven.width / 2, y: seven.y + RING + 6 });
    const chosen = rings(chosenGame);
    expect(chosen.alarm).toHaveLength(0);
    expect(chosen.strong.length).toBeGreaterThan(0);
    // The king that has nowhere to go: a thin ring of error, close in, never the strong one.
    const refusedGame = solid(HILL.replace('7C', 'KC'));
    const king = refusedGame.solid.frame(2);
    tap(refusedGame, king.x + king.width / 2, king.y + king.height / 2);
    const refused = rings(refusedGame);
    expect(refused.alarm.length).toBeGreaterThan(0);
    expect(refused.alarm.every(({ scale }) => scale[0] < 1.1)).toBe(true);
    expect(refused.strong).toHaveLength(0);
    expect(refused.rim.length).toBeGreaterThan(0);
    // The red ring lies lifted over the ivory one: at the same height, drawn after it with depth LESS, it would never show inside it.
    for (const red of refused.alarm) for (const rim of refused.rim) expect(red.position[1]).toBeGreaterThan(rim.position[1] + 0.002);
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
