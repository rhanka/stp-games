import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { ask, boxesOf, clear, createRound, drop, evidence, type Help, HINT_AFTER, helpful, hop, isDone, isOpen, isWon, makesSense, pick, piecesOf, rethink, start, type State, thoughtOf, wait, wanted, wordsOf, write } from './rules';
import { accentOf, bare, joined, type Lang, OBSTACLES, partsOf, spells, THINGS, thingOf, TOY_NAMES, TRAYS, trayOf } from './words';

const LANGS = ['fr', 'en'] as const;
const LEVELS = ['images', 'libre', 'deux'] as const;

function orders(pieces: readonly string[]): string[][] {
  const all: string[][] = [];
  const grow = (word: string[]) => {
    if (word.length > 0) all.push(word);
    if (word.length < 3) for (const piece of pieces) if (!word.includes(piece)) grow([...word, piece]);
  };
  grow([]);
  return all;
}

describe.each(LANGS)('the words in %s', (lang) => {
  it.each(OBSTACLES)('%s: every order of one to three pieces gives what is listed, and nothing else gives a thing', (obstacle) => {
    const tray = trayOf(lang, obstacle);
    const found: Record<string, Set<string>> = { helps: new Set(), appears: new Set(), real: new Set(), rare: new Set() };
    for (const order of orders([...tray.pieces, tray.extra])) {
      const { kind, word, thing } = write(lang, tray, order);
      expect(Boolean(thing)).toBe(kind === 'helps' || kind === 'appears');
      found[kind]?.add(word);
    }
    const plain = (list: readonly string[]) => list.map((word) => thingOf(lang, word.replaceAll('-', ''))!.word).sort();
    expect([...found.helps].sort()).toEqual(plain(tray.helps));
    expect([...found.appears].sort()).toEqual(plain(tray.appears));
    expect([...found.real].sort()).toEqual([...tray.real, ...tray.more].sort());
    expect([...found.rare].sort()).toEqual([...tray.rare].sort());
    for (const word of [...tray.helps, ...tray.appears]) for (const part of partsOf(word)) expect(tray.pieces).toContain(part);
  });

  it('gives two ways at least past each obstacle, seven or eight pieces without a double, and one more', () => {
    for (const { helps, pieces, extra, more } of TRAYS[lang]) {
      expect(helps.length).toBeGreaterThanOrEqual(2);
      expect([7, 8]).toContain(pieces.length);
      expect(new Set([...pieces, extra]).size).toBe(pieces.length + 1);
      for (const word of more) expect(orders([...pieces, extra]).some((order) => order.includes(extra) && spells(joined(order), word))).toBe(true);
    }
  });

  it('has no tile in capitals, and no accent to add but those of château and râteau', () => {
    const added = new Set<string>();
    for (const { pieces, extra, helps, appears } of TRAYS[lang]) {
      for (const piece of [...pieces, extra]) expect(piece).toMatch(/^[a-zéèêàâôîûç]+$/);
      // What helps is written exactly, accents included.
      for (const word of helps) expect(THINGS[lang].map((one) => one.word)).toContain(joined(partsOf(word)));
      for (const word of appears) if (thingOf(lang, joined(partsOf(word)))!.word !== joined(partsOf(word))) added.add(thingOf(lang, joined(partsOf(word)))!.word);
    }
    expect([...added].sort()).toEqual(lang === 'fr' ? ['château', 'râteau'] : []);
  });

  it('never offers together two pieces that make a rude word', () => {
    for (const { pieces, extra } of TRAYS[lang]) {
      const all = [...pieces, extra];
      expect(all.includes('c') && all.includes('oon')).toBe(false);
      expect(all.includes('p') && all.includes('orn')).toBe(false);
      expect(all.includes('ch') && all.includes('ie')).toBe(false);
    }
  });
});

/**
 * Cuts a French word in written syllables, as at school: one group of vowels each, the final e too, and a cut between two consonants, double
 * ones too, but never inside ch, ph, gn, th or a consonant before l or r. It knows the vowels that these words join: "ion", "oi", "au", "ui".
 */
function syllables(word: string): string[] {
  const groups = word.match(/[aeiouyàâéèêëîïôûù]+|[^aeiouyàâéèêëîïôûù]+/g)!;
  // An é stands alone before another vowel.
  const parts: string[] = [];
  let open = '';
  groups.forEach((group, i) => {
    if (/^[aeiouyàâéèêëîïôûù]/.test(group)) {
      open += group;
      return;
    }
    const last = i === groups.length - 1;
    if (i === 0 || last) {
      open += group;
      return;
    }
    const whole = /(?:ch|ph|gn|th|[bcdfgptv][lr])$/.exec(group)?.[0] ?? group.slice(-1);
    parts.push(open + group.slice(0, group.length - whole.length));
    open = whole;
  });
  return [...parts, open];
}

describe('the pieces of a word', () => {
  it('cuts a word in written syllables', () => {
    const cut = (words: string) => words.split(' ').map((word) => syllables(word).join('-')).join(' ');
    expect(cut('échelle pomme ballon voiture table chimpanzé montagne été sapin école quatre')).toBe('é-chel-le pom-me bal-lon voi-tu-re ta-ble chim-pan-zé mon-ta-gne é-té sa-pin é-co-le qua-tre');
  });

  it('are its written syllables, for every French word of the list, without an exception', () => {
    const listed = TRAYS.fr.flatMap(({ helps, appears }) => [...helps, ...appears]);
    for (const dashed of listed) {
      // "cha-teau" gets its accent when it appears: the cut is that of château.
      const { word } = thingOf('fr', joined(partsOf(dashed)))!;
      expect(partsOf(dashed).map(bare)).toEqual(syllables(word).map(bare));
    }
    expect(new Set(listed.map((dashed) => thingOf('fr', joined(partsOf(dashed)))!.word))).toEqual(new Set(THINGS.fr.map(({ word }) => word)));
  });

  it('are the first sound and the rest of a word in English, and only in English: the skills say so', () => {
    for (const { helps, appears } of TRAYS.en) {
      for (const dashed of [...helps, ...appears]) {
        const [first, rest, ...more] = partsOf(dashed);
        expect(first, dashed).toMatch(/^[^aeiouy]+$/);
        expect(rest, dashed).toMatch(/^[aeiou]/);
        expect(more).toEqual([]);
      }
    }
    const skills = (lang: Lang) => evidence(river('libre', lang)).map(({ skill }) => skill).join(' ');
    expect(skills('fr')).toContain('syllables');
    expect(skills('en')).not.toContain('syllable');
    expect(skills('en')).toContain('first_sound');
  });
});

it('draws every thing', () => {
  const drawn = new Set(LANGS.flatMap((lang) => THINGS[lang].map(({ toy }) => toy)));
  expect([...drawn].sort()).toEqual([...TOY_NAMES].sort());
});

describe('write', () => {
  const river = trayOf('fr', 'riviere');
  it('adds a missing accent, sees a word read backwards, and knows what is not a word', () => {
    expect(write('fr', river, ['cha', 'teau'])).toMatchObject({ kind: 'appears', word: 'château', accentAdded: true });
    expect(write('fr', river, ['ba', 'teau'])).toMatchObject({ kind: 'helps', word: 'bateau', accentAdded: false });
    expect(write('fr', trayOf('fr', 'mur'), ['é', 'chel', 'le'])).toMatchObject({ kind: 'helps', word: 'échelle', accentAdded: false });
    expect(write('fr', river, ['teau', 'ba'])).toEqual({ kind: 'backwards', word: 'teauba', text: 'teauba', accentAdded: false });
    expect(write('fr', river, ['ba', 'peau']).kind).toBe('nothing');
    expect(write('fr', river, ['peau'])).toMatchObject({ kind: 'real', word: 'peau' });
    expect(write('en', trayOf('en', 'riviere'), ['b', 'r', 'idge'])).toMatchObject({ kind: 'helps', word: 'bridge' });
  });

  it('forgives a missing accent, and refuses a wrong one or one out of its place', () => {
    const wall = trayOf('fr', 'mur');
    const night = trayOf('fr', 'nuit');
    expect(write('fr', wall, ['cor', 'de', 'é'])).toMatchObject({ kind: 'nothing', word: 'cordeé' });
    expect(write('fr', night, ['lam', 'pe', 'é']).kind).toBe('nothing');
    expect(write('fr', night, ['ne', 'é']).kind).toBe('nothing');
    expect(write('fr', night, ['toi', 'le', 'é']).kind).toBe('nothing');
    expect(write('fr', trayOf('fr', 'route'), ['vé', 'au']).kind).toBe('nothing');
    expect(write('fr', wall, ['de', 'cor'])).toMatchObject({ kind: 'real', word: 'décor', text: 'decor', accentAdded: true });
    expect([spells('chateau', 'château'), spells('château', 'chateau'), spells('châteaú', 'château'), spells('Château', 'château')]).toEqual([true, false, false, false]);
    expect([...'éèâçïa'].map(accentOf)).toEqual(['´', '`', '^', '¸', '¨', '']);
  });

  it('does not read "ca" as "ça", and has no parasol that would not help in the rain', () => {
    for (const obstacle of ['riviere', 'route'] as const) expect(write('fr', trayOf('fr', obstacle), ['ca'])).toMatchObject({ kind: 'nothing', word: 'ca' });
    expect([spells('ca', 'ça'), spells('ça', 'ça'), spells('recu', 'reçu')]).toEqual([false, true, false]);
    expect(write('fr', trayOf('fr', 'pluie'), ['pa', 'ra', 'ton']).kind).toBe('nothing');
    expect(write('fr', trayOf('fr', 'pluie'), ['cha', 'ton'])).toMatchObject({ kind: 'appears', word: 'chaton' });
    expect(LANGS.flatMap((lang) => THINGS[lang].map(({ word }) => word))).not.toContain('parasol');
  });

  it('tells a rare word from the ones that a child knows', () => {
    expect(write('fr', river, ['ca', 'cha'])).toMatchObject({ kind: 'rare', word: 'cacha' });
    expect(write('fr', river, ['ra', 'ba', 'cha'])).toMatchObject({ kind: 'rare', word: 'rabâcha', accentAdded: true });
    // Read backwards, it is not worth an arrow.
    expect(write('fr', river, ['cha', 'ca']).kind).toBe('nothing');
    const rare = LANGS.flatMap((lang) => TRAYS[lang].flatMap((tray) => tray.rare));
    for (const word of ['bâcha', 'rabâcha', 'râpa', 'topa', 'cacha', 'modela', 'corsa', 'pêne', 'para', 'coure']) expect(rare).toContain(word);
    for (const lang of LANGS) for (const { real, more, rare: apart } of TRAYS[lang]) for (const word of apart) expect([...real, ...more]).not.toContain(word);
  });
});

describe('createRound', () => {
  it.each(LEVELS)('gives at level %s the six obstacles, that can all be passed, and grows', (level) => {
    for (const lang of LANGS) {
      for (let seed = 1; seed <= 500; seed++) {
        const round = createRound(createRandom(seed), level, lang);
        expect(createRound(createRandom(seed), level, lang)).toEqual(round);
        expect(new Set(round.trays.map(({ obstacle }) => obstacle)).size).toBe(OBSTACLES.length);
        expect(wordsOf(round)).toBe(level === 'deux' ? 12 : 11);
        round.trays.forEach(({ obstacle, pieces, helps }, i) => {
          expect(new Set(pieces).size).toBe(pieces.length);
          const whole = trayOf(lang, obstacle).pieces.length;
          expect(pieces).toHaveLength(level === 'images' ? (i < 2 ? 5 : 6) : level === 'libre' && i < 2 ? 6 : whole);
          expect(helps.filter((word) => partsOf(word).every((part) => pieces.includes(part))).length).toBeGreaterThanOrEqual(round.snails[i]);
          // Five pieces at least make a word with the others: none can be set aside without reading.
          if (seed <= 50) expect(pieces.filter((piece) => makesSense(lang, round.trays[i], pieces, piece)).length).toBeGreaterThanOrEqual(5);
          if (i > 0) expect(round.snails[i]).toBeGreaterThanOrEqual(round.snails[i - 1]);
        });
      }
    }
  });

  it('has at the first level two words that the pieces can make', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { trays, shown } = createRound(createRandom(seed), 'images', 'fr');
      shown.forEach((words, i) => {
        expect(new Set(words).size).toBe(2);
        for (const word of words) for (const part of partsOf(word)) expect(trays[i].pieces).toContain(part);
      });
    }
  });
});

const wordOf = (state: State, word: string): State => partsOf(word).reduce((now, part) => pick(now, piecesOf(now).indexOf(part))!, state);
const river = (level: 'libre' | 'deux' = 'libre', lang: Lang = 'fr'): State =>
  start({ lang, level, trays: [trayOf(lang, 'riviere'), trayOf(lang, 'mur'), trayOf(lang, 'nuit')], shown: [[], [], []], snails: level === 'deux' ? [2, 2, 2] : [1, 1, 1] });

describe('a round', () => {
  it('uses a piece once, three at most, and takes any of them back', () => {
    const one = pick(river(), 0)!;
    expect(pick(one, 0)).toBeNull();
    const three = pick(pick(one, 1)!, 2)!;
    expect(pick(three, 3)).toBeNull();
    expect(drop(three, 1)!.picked).toEqual([0, 2]);
    expect(drop(three, 3)).toBeNull();
    expect(drop(pick(one, 1)!, 1)).toEqual(one);
    expect(clear(three).picked).toEqual([]);
    expect(hop(river()).answer.kind).toBe('empty');
  });

  it('keeps every thing written, once', () => {
    let state = hop(wordOf(river(), 'cha-teau')).state;
    expect(state.at).toBe(0);
    const again = hop(wordOf(state, 'cha-teau'));
    expect(again.answer.kind).toBe('again');
    expect(again.state.tries).toBe(1);
    state = hop(wordOf(again.state, 'ba-teau')).state;
    expect([state.at, state.here, state.written.map(({ word }) => word)]).toEqual([1, [], ['château', 'bateau']]);
  });

  it('gives help back after a wrong word: the word under the thing, then the first piece in its place', () => {
    let state = river();
    expect(thoughtOf(state)).toMatchObject({ thing: { word: 'bateau' }, written: false });
    const helps: [Help, boolean, number][] = [];
    for (let i = 0; i < 4; i++) {
      state = hop(clearAll(state, 'ba-peau')).state;
      expect(thoughtOf(state).thing.word).toBe('bateau');
      helps.push([state.help, thoughtOf(state).written, state.picked.length]);
    }
    expect(helps).toEqual([[2, true, 0], [2, true, 0], [2, true, 1], [2, true, 1]]);
    expect(piecesOf(state)[state.picked[0]]).toBe('ba');
    expect(clear(pick(state, 1)!).picked).toEqual(state.picked);
    state = hop(pick(state, piecesOf(state).indexOf('teau'))!).state;
    expect([state.at, state.firstTry, state.misses, state.picked]).toEqual([1, 0, 0, []]);
  });

  it('asks for two different things at level deux, then adds a piece when no help is needed', () => {
    let state = river('deux');
    state = hop(wordOf(state, 'ba-teau')).state;
    expect([state.at, state.passed]).toEqual([0, 1]);
    expect(hop(wordOf(state, 'ba-teau')).answer.kind).toBe('again');
    expect(wanted(state)).toBe('ra-deau');
    state = hop(wordOf(state, 'ra-deau')).state;
    expect([state.at, state.passed, state.help]).toEqual([1, 0, 0]);
    expect(piecesOf(state)).toEqual([...trayOf('fr', 'mur').pieces, trayOf('fr', 'mur').extra]);
    // The tray does not change in front of an obstacle, even when help comes back.
    const missed = hop(wordOf(state, 'sa-pin')).state;
    expect(missed.help).toBe(1);
    expect(piecesOf(missed)).toEqual(piecesOf(state));
  });

  it('thinks no more of what is already there, and writes it from the start at the first level only', () => {
    let state = start({ ...river().round, level: 'images', shown: [['ba-teau', 'ra-deau'], [], []], snails: [2, 1, 1] });
    expect(thoughtOf(state)).toMatchObject({ thing: { word: 'bateau' }, written: true });
    expect(LEVELS.map((level) => thoughtOf(start({ ...state.round, level })).written)).toEqual([true, false, false]);
    state = hop(wordOf(state, 'ba-teau')).state;
    expect([state.at, thoughtOf(state).thing.word, wanted(state)]).toEqual([0, 'radeau', 'ra-deau']);
  });

  it('thinks of each thing that would help, in turn, and never of another one', () => {
    for (const lang of LANGS) {
      for (const level of LEVELS) {
        for (let seed = 1; seed <= 20; seed++) {
          let state = start(createRound(createRandom(seed), level, lang));
          while (!isDone(state)) {
            const words = helpful(state);
            expect(words.length).toBeGreaterThan(0);
            const seen: string[] = [];
            expect(rethink(state)).toBeNull(); // closed
            let now = ask(state)!;
            for (let i = 0; i < words.length; i++) {
              seen.push(wanted(now));
              expect(thoughtOf(now)).toMatchObject({ pieces: partsOf(wanted(now)).length, others: words.length > 1 });
              expect(hop(wordOf(now, wanted(now))).answer.kind).toBe('helps');
              now = rethink(now) ?? now;
            }
            expect([...seen].sort()).toEqual([...words].sort());
            expect(wanted(now)).toBe(wanted(state));
            state = hop(wordOf(state, wanted(state))).state;
          }
          expect(rethink(state)).toBeNull();
        }
      }
    }
  });

  it('keeps the pieces in place when the new word begins with them, and costs nothing', () => {
    const wall = start({ ...river().round, trays: [trayOf('fr', 'mur'), trayOf('fr', 'riviere'), trayOf('fr', 'nuit')] });
    const laid = pick(ask(wall)!, trayOf('fr', 'mur').pieces.indexOf('cor'))!;
    const rope = rethink(laid)!;
    expect([wanted(rope), rope.picked]).toEqual(['cor-de', laid.picked]);
    const ladder = rethink(rope)!;
    expect([wanted(ladder), ladder.picked]).toEqual(['é-chel-le', []]);
    expect({ ...ladder, ideas: {} }).toEqual(wall);
    // With the most help, the first piece of the new word comes in place of the other one.
    const late = clear({ ...ask(wall)!, help: 2, late: 2 });
    expect([late, rethink(late)!].map((state) => state.picked.map((i) => piecesOf(state)[i]))).toEqual([['é'], ['cor']]);
    // One way left: nothing else to think of.
    const second = ask(hop(wordOf(start({ ...wall.round, snails: [2, 1, 1] }), 'cor-de')).state)!;
    expect([wanted(second), thoughtOf(second).others, rethink(second)]).toEqual(['é-chel-le', false, null]);
  });

  it('takes any word that helps, longer or shorter than the one of the thought, and lets the others appear', () => {
    const rain = start({ ...river().round, trays: [trayOf('fr', 'pluie'), trayOf('fr', 'mur'), trayOf('fr', 'nuit')] });
    expect([thoughtOf(rain).pieces, hop(wordOf(rain, 'pa-ra-pluie')).answer.kind]).toEqual([2, 'helps']);
    const wall = start({ ...river().round, trays: [trayOf('fr', 'mur'), trayOf('fr', 'riviere'), trayOf('fr', 'nuit')] });
    expect([thoughtOf(wall).pieces, hop(wordOf(wall, 'cor-de')).answer.kind, hop(wordOf(wall, 'la-pin')).answer.kind]).toEqual([3, 'helps', 'appears']);
    expect(hop(wordOf(rethink(ask(wall)!)!, 'sa-la-de')).answer.kind).toBe('appears');
  });

  it('opens the bubble after ten seconds, for whoever asks or after a mistake, until a word helps', () => {
    let state = river('deux');
    expect([isOpen(state), boxesOf(state)]).toEqual([false, 2]);
    for (let i = 1; i < HINT_AFTER * 60; i++) state = wait(state, 1 / 60);
    expect(isOpen(state)).toBe(false);
    // A piece does not stop the time, nor start it again.
    state = wait(pick(state, 0)!, 1 / 60);
    expect(isOpen(state)).toBe(true);
    expect([wait(state, 5), ask(state)]).toEqual([state, null]);
    const next = hop(wordOf(clear(state), 'ba-teau')).state;
    expect([next.passed, isOpen(next), next.waited, next.wrong, next.firstTry]).toEqual([1, false, 0, false, 1]);
    // To ask changes nothing else; a mistake asks, and a word that is already there, or a piece alone, does not.
    const asking = ask(next)!;
    expect({ ...asking, ideas: next.ideas }).toEqual(next);
    expect([isOpen(asking), hop(wordOf(asking, 'ra-deau')).state.stars]).toEqual([true, 1]);
    expect(isOpen(hop(wordOf(next, 'ba-peau')).state)).toBe(true);
    expect([hop(wordOf(next, 'ba-teau')), hop(wordOf(next, 'peau'))].map(({ answer, state }) => [answer.kind, isOpen(state)])).toEqual([['again', false], ['alone', false]]);
  });

  it('has as many boxes for every word before the hint, then those of the word', () => {
    const wall = start({ ...river().round, trays: [trayOf('fr', 'mur'), trayOf('fr', 'riviere'), trayOf('fr', 'nuit')] });
    expect([thoughtOf(wall).pieces, boxesOf(wall), boxesOf(ask(wall)!), boxesOf(river())]).toEqual([3, 2, 3, 2]);
  });

  it('gives the star of an obstacle passed without a wrong word, by all its snails, and wins with two of them', () => {
    const play = (...words: string[]) => words.reduce((now, word) => hop(clearAll(now, word)).state, river('deux'));
    const stars = (...words: string[]) => play(...words).stars;
    expect(stars('ba-teau')).toBe(0);
    expect(stars('ba-teau', 'ra-deau')).toBe(1);
    // The same word again costs nothing; a thing that does not help, a real word or no word do.
    expect(stars('ba-teau', 'ba-teau', 'ra-deau')).toBe(1);
    for (const wrong of ['ca-deau', 'ba-peau', 'teau-ba']) {
      expect(stars(wrong, 'ba-teau', 'ra-deau')).toBe(0);
      expect(stars('ba-teau', wrong, 'ra-deau')).toBe(0);
      expect(stars(wrong, 'ba-teau', 'ra-deau', 'cor-de', 'é-chel-le')).toBe(1);
    }
    expect([isWon(play('ba-teau', 'ra-deau')), isWon(play('ba-teau', 'ra-deau', 'cor-de', 'é-chel-le'))]).toEqual([false, true]);
  });

  it('costs nothing the first time for one piece that is a word, then as any wrong word', () => {
    const first = hop(wordOf(river(), 'peau'));
    expect(first.answer.kind).toBe('alone');
    // Nothing else has changed: the piece is still there, for another one to be joined to it.
    expect(first.state).toEqual({ ...wordOf(river(), 'peau'), told: true });
    const joinedTo = hop(pick(pick({ ...first.state, picked: [] }, 0)!, 1)!);
    expect([joinedTo.answer.kind, joinedTo.state.stars, joinedTo.state.told]).toEqual(['helps', 1, true]);
    const second = hop(first.state);
    expect([second.answer.kind, second.state.wrong, second.state.help, second.state.tries]).toEqual(['real', true, 2, 1]);
    // A piece that is no word is read again, as before.
    const nothing = hop(wordOf(river(), 'ba'));
    expect([nothing.answer.kind, nothing.state.wrong, nothing.state.told]).toEqual(['nothing', true, false]);
  });

  it('never takes help below 1 with one snail, and ends', () => {
    let state = river();
    while (!isDone(state)) state = hop(wordOf(state, wanted(state))).state;
    expect([state.help, state.firstTry, state.served, piecesOf(state).length]).toEqual([1, 3, 3, 7]);
    expect(evidence(state)).toHaveLength(4);
    expect(evidence(state)[0]).toEqual({ skill: 'skill_read_syllables', tries: 3, firstTry: 3, help: 1 });
    expect(pick(state, 0)).toBeNull();
  });
});

/** Writes a word whatever is already in place. */
function clearAll(state: State, word: string): State {
  return wordOf({ ...state, picked: [] }, word);
}
