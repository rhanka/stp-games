import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { spokenFaults } from '../../voice/check';
import { createRound, drop, pick, piecesOf, rethink, start, type State, thoughtOf } from './rules';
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

it('says nothing of a touch: the player may have a keyboard', () => {
  const first = start(createRound(createRandom(1), 'libre', 'fr'));
  let full = first;
  while (full.picked.length < thoughtOf(first).pieces) full = pick(full, piecesOf(full).findIndex((_, i) => !full.picked.includes(i)))!;
  for (const { fr, en } of [voice.start, ...[first, pick(first, 0)!, full].map((state) => taskOf({ state, used: null }))]) {
    expect([...fr, ...en].join(' ')).not.toMatch(/touch|clique|click|tape|\btap\b/i);
  }
});

it('follows the word that is begun, then taken back', () => {
  const first = start(createRound(createRandom(1), 'libre', 'fr'));
  const begun = pick(first, 0)!;
  expect(taskOf({ state: begun, used: null })).not.toEqual(taskOf({ state: first, used: null }));
  expect(taskOf({ state: drop(begun, 0)!, used: null })).toEqual(taskOf({ state: first, used: null }));
});

it('says to go on only while a box is empty, and to begin again with another thought', () => {
  for (const lang of ['fr', 'en'] as const) {
    let rethought = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const first = start(createRound(createRandom(seed), 'libre', lang));
      for (let at = 0; at < first.round.trays.length; at++) {
        const empty: State = { ...first, at };
        const told = (state: State) => taskOf({ state, used: null })[lang][1];
        let state = empty;
        for (let laid = 1; laid <= thoughtOf(empty).pieces; laid++) {
          state = pick(state, piecesOf(state).findIndex((_, i) => !state.picked.includes(i)))!;
          expect(told(state).startsWith(lang === 'fr' ? 'Continue' : 'Go on')).toBe(laid < thoughtOf(empty).pieces);
          expect(spokenFaults(taskOf({ state, used: null }), answers)).toEqual([]);
        }
        const other = rethink(state);
        if (!other || other.picked.length > 0) continue;
        rethought++;
        expect(told(other)).toBe(told(empty));
      }
    }
    expect(rethought).toBeGreaterThan(0);
  }
});
