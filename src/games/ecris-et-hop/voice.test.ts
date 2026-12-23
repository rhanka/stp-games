import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { spokenFaults } from '../../voice/check';
import { createRound, drop, pick, start, type State } from './rules';
import { taskOf, voice } from './voice';
import { THINGS } from './words';

const answers = [...THINGS.fr, ...THINGS.en].map(({ word }) => word);

it('explains the game, and each moment of it, without the word nor a piece of it', () => {
  expect(spokenFaults(voice.start, answers)).toEqual([]);
  for (const lang of ['fr', 'en'] as const) {
    const first = start(createRound(createRandom(1), 'libre', lang));
    const heard = new Set<string>();
    for (let at = 0; at <= first.round.trays.length; at++) {
      const state: State = { ...first, at };
      for (const moment of at === first.round.trays.length ? [state] : [state, pick(state, 0)!]) {
        for (const used of [null, {}]) {
          const spoken = taskOf({ state: moment, used });
          expect(spokenFaults(spoken, answers)).toEqual([]);
          heard.add(spoken.fr.join(' '));
        }
      }
    }
    expect(heard.size).toBe(first.round.trays.length * 2 + 2);
  }
});

it('follows the word that is begun, then taken back', () => {
  const first = start(createRound(createRandom(1), 'libre', 'fr'));
  const begun = pick(first, 0)!;
  expect(taskOf({ state: begun, used: null })).not.toEqual(taskOf({ state: first, used: null }));
  expect(taskOf({ state: drop(begun, 0)!, used: null })).toEqual(taskOf({ state: first, used: null }));
});
