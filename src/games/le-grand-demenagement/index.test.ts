import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, tap } from '../../core/testing';
import { PACK, parseCards } from '../../patience/cards';
import { createPatience, packOf, patienceGame } from '../../patience/game';
import { type State, writeState } from '../../patience/rules';
import { LIMIT, solve } from '../../patience/search';
import { BUTTON, cardY, planOf, VIEW } from '../../patience/table';
import { checkPatience } from '../../patience/testing/family';
import { texts } from '../../patience/texts';
import { patience } from './index';
import { FIRST_COLUMN, rules } from './rules';

// Average solution length is around 98 moves with 6.4 choices per decision across the three levels.
checkPatience(patience, { shortest: 60, longest: 150, choices: 4 });

describe('Le grand déménagement interactions', () => {
  const { meta } = patienceGame(patience);
  const open = (state: State) =>
    createPatience(patience, { ...createTestContext({ seed: 1, meta, options: { vue: '2d' } }), prepared: `${writeState(state)}|.` });

  it('never says stuck or shows Stop when the search stops at its limit', () => {
    let unknown: State | undefined;
    for (let seed = 1; seed <= 100 && !unknown; seed++) {
      const deal = rules.deal(packOf(seed), 0);
      if (solve(rules, deal, LIMIT).answer === undefined) unknown = deal;
    }
    expect(unknown).toBeDefined();
    const game = open(unknown!);
    const { x, y } = planOf([], { ...VIEW, wide: false }).buttons.hint;
    tap(game, x + BUTTON.width / 2, y + BUTTON.height / 2);
    for (let i = 0; i < 200; i++) game.update(0.05);
    expect(game.status.value).not.toBe(texts.stuck);
    expect(game.status.value).toBe(texts.noIdea);
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    expect(r.calls.some(({ method, args }) => method === 'text' && args[0] === texts.buttons.stop)).toBe(false);
  }, 10_000);

  it('takes only the touched card, never a hidden card or a neighbour stack', () => {
    const [eightS, fiveD, sevenH, fourC, twoS] = parseCards('8S 5D 7H 4C 2S');
    const rest = PACK.filter((card) => ![eightS, fiveD, sevenH, fourC, twoS].includes(card));
    const piles = [...Array.from({ length: FIRST_COLUMN }, () => []), [eightS], [fiveD, sevenH, fourC], [...rest, twoS], [], [], [], []];
    const down = [...Array(FIRST_COLUMN).fill(0), 0, 1, rest.length, 0, 0, 0, 0];
    const game = open({ piles, down, again: 0 });
    const before = game.state;
    const place = patience.places[FIRST_COLUMN + 1];
    const pile = before.piles[FIRST_COLUMN + 1];
    tap(game, place.x + 20, cardY(place, pile, 0) + 4);
    expect(game.state).toEqual(before);
    expect(game.status.value).toBe(texts.covered);
    tap(game, place.x + 20, cardY(place, pile, 2) + 30);
    expect(game.state).toEqual(before);
    tap(game, place.x + 20, cardY(place, pile, 1) + 4);
    expect(game.state.piles[FIRST_COLUMN]).toEqual([eightS, sevenH, fourC]);
  });
});
