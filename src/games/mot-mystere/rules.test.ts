import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import {
  buildRound, clearPlaced, createRound, guessLetter, isPlacedRealWord, isRevealed, isWrongOrder, MAX_MISTAKES, petalsLeft,
  plainForm, plainLetter, placedLetters, placedPlain, removeLast, revealedSlots, scrambleTray, scoreOf, toggleTile, wordsFor,
  type RoundState,
} from './rules';
import { en, fr, MAX_STATUS } from './texts';
import { WORDS_EN, WORDS_FR, type WordEntry } from './words';

const entry = (word: string): WordEntry => ({
  word,
  band: 'b57',
  theme: 'test',
  clue: 'Un indice sans le mot.',
  sentence: `Le mot est ${word}.`,
});

const containsWord = (text: string, word: string): boolean =>
  new RegExp(`(^|[^a-z])${plainForm(word)}([^a-z]|$)`).test(plainForm(text));

describe('word lists', () => {
  it.each([
    ['fr', WORDS_FR],
    ['en', WORDS_EN],
  ] as const)('has at least 300 clean %s words by band and theme', (_lang, words) => {
    expect(words.length).toBeGreaterThanOrEqual(300);
    const plains = words.map((item) => plainForm(item.word));
    expect(new Set(plains).size).toBe(plains.length);
    for (const item of words) {
      expect(plainForm(item.word), item.word).toMatch(/^[a-z]+$/);
      const length = [...item.word].length;
      expect(length, item.word).toBeGreaterThanOrEqual(3);
      expect(length, item.word).toBeLessThanOrEqual(10);
      expect(item.clue.trim(), item.word).not.toBe('');
      expect(containsWord(item.clue, item.word), `clue of ${item.word}`).toBe(false);
      expect(plainForm(item.sentence), item.word).toContain(plainForm(item.word));
    }
    for (const band of ['b57', 'b810', 'b11', 'adulte'] as const) {
      expect(words.filter((item) => item.band === band).length, band).toBeGreaterThanOrEqual(60);
    }
    expect(new Set(words.map((item) => item.theme)).size).toBeGreaterThanOrEqual(8);
  });

  it('keeps every part of a compound word out of its clue', () => {
    // Plain spellings of the parts of the compound words in the lists.
    const parts: Record<string, readonly string[]> = {
      hydravion: ['hydr', 'avion'],
      monorail: ['mono', 'rail'],
      parachute: ['para', 'chute'],
      autoroute: ['auto', 'route'],
      depression: ['pression'],
      football: ['foot', 'ball'],
      snowboard: ['snow', 'board'],
      classroom: ['class', 'room'],
      playground: ['play', 'ground'],
      notebook: ['note', 'book'],
      teacher: ['teach'],
      blackboard: ['black', 'board'],
      homework: ['home', 'work'],
      textbook: ['text', 'book'],
      bookstore: ['book', 'store'],
      crossing: ['cross'],
    };
    for (const words of [WORDS_FR, WORDS_EN]) {
      for (const item of words) {
        const own = parts[plainForm(item.word)];
        if (!own) continue;
        const clue = plainForm(item.clue);
        for (const part of own) expect(clue, `${item.word}: ${item.clue}`).not.toContain(part);
      }
    }
  });

  it('filters by language and band', () => {
    expect(wordsFor('fr', 'tous')).toHaveLength(WORDS_FR.length);
    expect(wordsFor('en', 'tous')).toHaveLength(WORDS_EN.length);
    expect(wordsFor('fr', 'b810').every((item) => item.band === 'b810')).toBe(true);
    expect(wordsFor('en', 'adulte').every((item) => /^[a-z]+$/.test(plainForm(item.word)))).toBe(true);
  });
});

describe('texts', () => {
  it('has the same keys in both languages', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(fr).sort());
  });

  it('keeps every status within one line at 360 px', () => {
    const lines = [
      fr.startGuess, fr.startOrder, fr.found('Z'), fr.missed('Z', 7), fr.already('Z'), fr.invalid,
      fr.wonGuess, fr.lostGuess, fr.placed, fr.removed, fr.cleared, fr.wrongOrder, fr.wrongWord, fr.wonOrder,
    ];
    for (const line of lines) expect(line.length, line).toBeLessThanOrEqual(MAX_STATUS);
  });

  it('uses the singular for one petal left', () => {
    expect(fr.missed('Z', 1)).toContain('1 pétale.');
    expect(fr.missed('Z', 1)).not.toContain('1 pétales');
    expect(fr.petalsLeft(1, 8)).toBe('Pétale restant : 1/8.');
    expect(fr.petalsLeft(7, 8)).toBe('Pétales restants : 7/8.');
    expect(en.missed('Z', 1)).toContain('1 petal left');
    expect(en.missed('Z', 1)).not.toContain('1 petals');
    expect(en.petalsLeft(1, 8)).toBe('Petal left: 1/8.');
  });
});

describe('plain letters', () => {
  it('reads accented letters plain and shows them accented', () => {
    expect(plainForm('Éléphant')).toBe('elephant');
    expect(plainForm('Çà')).toBe('ca');
    expect(plainLetter('É')).toBe('e');
    expect(plainLetter(' ç ')).toBe('c');
    expect(plainLetter('1')).toBeNull();
    expect(plainLetter('')).toBeNull();
    expect(plainLetter('ab')).toBeNull();
  });
});

describe('guessing mode', () => {
  const round = (word: string) => buildRound(entry(word), 'fr', 'deviner', createRandom(1));

  it('reveals every occurrence of a found letter, accents included', () => {
    const state = round('zèbre');
    expect(guessLetter(state, 'E')).toBe('found');
    expect(revealedSlots(state)).toEqual([false, true, false, false, true]);
    expect(state.mistakes).toBe(0);
    expect(guessLetter(state, 'é')).toBe('already');
  });

  it('counts a miss once and ignores a repeated letter', () => {
    const state = round('chat');
    expect(guessLetter(state, 'z')).toBe('missed');
    expect(guessLetter(state, 'z')).toBe('already');
    expect(guessLetter(state, '9')).toBe('invalid');
    expect([state.mistakes, petalsLeft(state)]).toEqual([1, MAX_MISTAKES - 1]);
    expect(scoreOf(state)).toBe(0);
  });

  it('is won when every distinct letter is found', () => {
    const state = round('panda');
    for (const letter of ['p', 'a', 'n', 'd']) expect(guessLetter(state, letter)).toBe('found');
    expect(isRevealed(state)).toBe(true);
    expect([state.over, state.won]).toEqual([true, true]);
    expect(guessLetter(state, 'z')).toBe('over');
    expect(scoreOf(state)).toBe(4 * 10 + MAX_MISTAKES * 5);
  });

  it('is lost after eight misses, leaving every secret unrevealed', () => {
    const state = round('chat');
    for (const letter of ['e', 'f', 'g', 'j', 'k', 'u', 'v']) expect(guessLetter(state, letter)).toBe('missed');
    expect(state.over).toBe(false);
    expect(guessLetter(state, 'w')).toBe('missed');
    expect([state.over, state.won, petalsLeft(state)]).toEqual([true, false, 0]);
    expect(revealedSlots(state)).toEqual([false, false, false, false]);
  });
});

describe('ordering mode', () => {
  const round = (word: string, seed = 4) => buildRound(entry(word), 'fr', 'ordonner', createRandom(seed));

  /** Tray tile indices that spell the word in order, accents included. */
  const solution = (state: RoundState): number[] => {
    const used = new Set<number>();
    return [...state.letters].map((letter) => {
      const index = state.tray.findIndex((tile, i) => tile.letter === letter && !used.has(i));
      used.add(index);
      return index;
    });
  };

  it('shuffles a tray that is a permutation in a different order', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const state = round('grenouille', seed);
      expect([...state.tray.map((tile) => tile.plain)].sort()).toEqual([...state.plain].sort());
      expect(state.tray.map((tile) => tile.plain).join('')).not.toBe(state.plain);
      const again = round('grenouille', seed);
      expect(again.tray).toEqual(state.tray);
    }
    expect(scrambleTray(createRandom(3), ['a', 'b', 'c'])).toHaveLength(3);
  });

  it('is won by placing the tiles in word order', () => {
    const state = round('chat');
    const order = solution(state);
    order.forEach((tile, i) => {
      expect(toggleTile(state, tile)).toBe('placed');
      if (i < order.length - 1) expect(state.over).toBe(false);
    });
    expect([state.over, state.won, placedPlain(state)]).toEqual([true, true, 'chat']);
    expect(toggleTile(state, order[0])).toBe('over');
  });

  it('reports a full wrong order without ending the round', () => {
    const state = round('chat');
    for (const tile of [...solution(state)].reverse()) toggleTile(state, tile);
    expect(placedPlain(state)).toBe('tahc');
    expect(isWrongOrder(state)).toBe(true);
    expect(state.over).toBe(false);
    expect(removeLast(state)).toBe(true);
    expect(isWrongOrder(state)).toBe(false);
    expect(state.removals).toBe(1);
  });

  it('refuses a word with turned accents in ordering mode', () => {
    const state = round('tête');
    const used = new Set<number>();
    for (const letter of 'tetê') {
      const index = state.tray.findIndex((tile, i) => tile.letter === letter && !used.has(i));
      used.add(index);
      toggleTile(state, index);
    }
    expect([state.over, state.won]).toEqual([false, false]);
    expect(isWrongOrder(state)).toBe(true);
    expect(isPlacedRealWord(state)).toBe(false);
  });

  it('does not take unaccented genie for the real word génie', () => {
    const state = round('neige');
    const used = new Set<number>();
    for (const letter of 'genie') {
      const index = state.tray.findIndex((tile, i) => tile.plain === letter && !used.has(i));
      used.add(index);
      toggleTile(state, index);
    }
    expect(placedLetters(state).join('')).toBe('genie');
    expect(isWrongOrder(state)).toBe(true);
    expect(isPlacedRealWord(state)).toBe(false);
  });

  it('recognises another real word made from the tiles', () => {
    const state = round('arbre');
    const used = new Set<number>();
    for (const letter of 'barre') {
      const index = state.tray.findIndex((tile, i) => tile.letter === letter && !used.has(i));
      used.add(index);
      toggleTile(state, index);
    }
    expect(isWrongOrder(state)).toBe(true);
    expect(isPlacedRealWord(state)).toBe(true);
  });

  it('takes a placed tile back and clears the answer', () => {
    const state = round('panda');
    const order = solution(state);
    toggleTile(state, order[0]);
    toggleTile(state, order[1]);
    expect(toggleTile(state, order[0])).toBe('removed');
    expect(state.placed).toEqual([order[1]]);
    expect(clearPlaced(state)).toBe(true);
    expect(state.placed).toEqual([]);
    expect(clearPlaced(state)).toBe(false);
    expect(removeLast(state)).toBe(false);
    expect(state.removals).toBe(2);
  });
});

describe('picking a word', () => {
  it('is seeded and stays in the chosen language and band', () => {
    const first = createRound(createRandom(7), 'fr', 'b810', 'deviner');
    const second = createRound(createRandom(7), 'fr', 'b810', 'deviner');
    expect(second.entry).toEqual(first.entry);
    expect(first.entry.band).toBe('b810');
    expect(wordsFor('fr', 'b810')).toContain(first.entry);
    const english = createRound(createRandom(7), 'en', 'tous', 'ordonner');
    expect(wordsFor('en', 'tous')).toContain(english.entry);
    expect(english.tray.length).toBe(english.letters.length);
  });

  it('refuses the other mode\'s gesture', () => {
    const guessing = buildRound(entry('chat'), 'fr', 'deviner', createRandom(1));
    expect(toggleTile(guessing, 0)).toBe('wrong-mode');
    const ordering = buildRound(entry('chat'), 'fr', 'ordonner', createRandom(1));
    expect(guessLetter(ordering, 'c')).toBe('wrong-mode');
  });
});
