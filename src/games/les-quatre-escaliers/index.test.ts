import { describe, expect, it } from 'vitest';
import { advance, createTestContext, tap } from '../../core/testing';
import { createPatience, patienceGame } from '../../patience/game';
import { cardY } from '../../patience/table';
import { checkPatience } from '../../patience/testing/family';
import { texts } from '../../patience/texts';
import { patience } from './index';
import { FIRST_STAIR, FIRST_WAIT } from './rules';

checkPatience(patience, { shortest: 95, longest: 190, choices: 2 });

describe('Les quatre escaliers interactions', () => {
  const { meta } = patienceGame(patience);
  const open = (prepared: string) =>
    createPatience(patience, { ...createTestContext({ seed: 1, meta, options: { vue: '2d' } }), prepared, did: () => {} });

  it('announces staircases as home and refuses buried waiting cards', () => {
    const game = open('AS/2H/3C/4D/9S KD/-/-/-/-/5C@0|.');
    advance(game, 1);
    const stair = patience.places[FIRST_STAIR];
    tap(game, stair.x + 20, stair.y + 30);
    expect(game.status.value).toBe(texts.home('As de pique'));
    const wait = patience.places[FIRST_WAIT];
    const before = game.state;
    tap(game, wait.x + 20, cardY(wait, before.piles[FIRST_WAIT], 0) + 4);
    expect(game.state).toEqual(before);
    expect(game.status.value).toBe(texts.covered);
  });
});
