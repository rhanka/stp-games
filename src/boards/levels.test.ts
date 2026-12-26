/**
 * The levels against each other. A quick look with the other tests; the true measure takes minutes:
 * MATCH=moulin ROUNDS=60 npx vitest run --reporter=verbose src/boards/levels.test.ts
 */
import { describe, expect, it } from 'vitest';

import family from '../../docs/BOARD_FAMILY.md?raw';
import { createRandom, randomInt } from '../core/random';
import { NODES_PER_STEP, strengthOf } from './game';
import { Thinker } from './search';
import { type Player, boardGames, faultsOf, measure } from './testing';

const { MATCH, ROUNDS = '60', SEED = '1' } = process.env;
const PAIRS: readonly (readonly [Player, Player])[] = [['enfant', 'facile'], ['enfant', 'moyen'], ['moyen', 'facile'], ['difficile', 'moyen'], ['difficile', 'difficile']];

/** The document is in English, and names the games in French. */
const titles: Readonly<Record<string, string>> = { moulin: 'Le moulin', renard: 'Le renard et les oies', mare: 'Les nénuphars', 'le-roi-s-echappe': 'Le roi s’échappe' };

describe.each(boardGames.map((game) => [game.id, game] as const))('%s', (id, game) => {
  it('takes every move back, and tells its moves apart', () => {
    expect(faultsOf(game.start, 12)).toEqual([]);
  });

  it('gives the frame back in time at the hard level', () => {
    const random = createRandom(3);
    for (let round = 0; round < 3; round++) {
      const position = game.start();
      for (let i = 0; i < 60 && !position.end(); i++) {
        const moves = position.moves();
        position.play(moves[randomInt(random, moves.length)]);
        if (i % 6 !== 5 || position.end()) continue;
        const search = new Thinker(position, { ...strengthOf(game, 'difficile', position.turn), nodes: 6000 }, random);
        for (let ends = false, before = 0; !ends; before = search.count) {
          ends = search.run(NODES_PER_STEP);
          expect(search.count - before).toBeLessThan(1.25 * NODES_PER_STEP);
        }
      }
    }
  });

  // Always the same rounds: the margin is for a smaller number of them than in the document.
  it.each([['facile', 0], ['moyen', 1]] as const)('leaves a child the share that docs/BOARD_FAMILY.md says, at the level %s', (level, column) => {
    const line = family.split('\n').find((text) => text.startsWith(`| ${titles[id]} |`))!;
    const said = Number(line.split('|')[column + 2]) / 100;
    const { share } = measure(game, 'enfant', level, 100, 1);
    expect(Math.abs(share - said), `${share} for ${said}`).toBeLessThanOrEqual(0.12);
  }, 120_000);

  it.runIf(MATCH === id)('measures its levels', () => {
    for (const [strong, weak] of PAIRS) console.log(id, strong, weak, JSON.stringify(measure(game, strong, weak, Number(ROUNDS), Number(SEED))));
  }, 3_600_000);
});
