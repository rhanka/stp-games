import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { spokenFaults } from '../../voice/check';
import { ask, boxesOf, createRound, drop, pick, piecesOf, rethink, start, type State, thoughtOf } from './rules';
import { taskOf, voice } from './voice';
import { THINGS } from './words';

const answers = [...THINGS.fr, ...THINGS.en].map(({ word }) => word);

it('explains the game, and each moment of it before the hint, without the word nor a piece of it', () => {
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

it('names the thing once the bubble is open, in the language of the words only, and no other thing', () => {
  for (const lang of ['fr', 'en'] as const) {
    for (let seed = 1; seed <= 20; seed++) {
      const first = start(createRound(createRandom(seed), 'libre', lang));
      for (let at = 0; at < first.round.trays.length; at++) {
        let state = ask({ ...first, at })!;
        for (;;) {
          const { word } = thoughtOf(state).thing;
          const spoken = taskOf({ state, used: null });
          expect(spokenFaults(spoken, answers.filter((one) => one !== word))).toEqual([]);
          expect(spoken[lang][1]).toContain(` ${word}`);
          expect(spoken[lang === 'fr' ? 'en' : 'fr'].join(' ')).not.toContain(word);
          expect(spoken[lang][0]).toBe(taskOf({ state: { ...first, at }, used: null })[lang][0]);
          if (state.picked.length === boxesOf(state)) break;
          state = pick(state, piecesOf(state).findIndex((_, i) => !state.picked.includes(i)))!;
        }
      }
    }
  }
  expect(taskOf({ state: ask(start(createRound(createRandom(1), 'libre', 'fr')))!, used: null }).fr[1]).toMatch(/^Il pense à (?:une?|du) \p{L}+ : écris ce mot\.$/u);
});

it('says nothing of a touch: the player may have a keyboard', () => {
  const first = start(createRound(createRandom(1), 'libre', 'fr'));
  let full = first;
  while (full.picked.length < boxesOf(first)) full = pick(full, piecesOf(full).findIndex((_, i) => !full.picked.includes(i)))!;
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

it('says to go on only while a box is empty, and to begin again with another thought, open or closed', () => {
  for (const lang of ['fr', 'en'] as const) {
    let rethought = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const first = start(createRound(createRandom(seed), 'libre', lang));
      for (let at = 0; at < first.round.trays.length; at++) {
        const told = (state: State) => taskOf({ state, used: null })[lang][1];
        const lay = (empty: State) => {
          let state = empty;
          for (let laid = 1; laid <= boxesOf(empty); laid++) {
            state = pick(state, piecesOf(state).findIndex((_, i) => !state.picked.includes(i)))!;
            expect(/continue le mot|go on with the word/i.test(told(state))).toBe(laid < boxesOf(empty));
          }
          return state;
        };
        lay({ ...first, at });
        const other = rethink(lay(ask({ ...first, at })!));
        if (!other || other.picked.length > 0) continue;
        rethought++;
        expect(told(other)).toMatch(/écris ce mot|write this word/);
      }
    }
    expect(rethought).toBeGreaterThan(0);
  }
});
