import { describe, expect, it } from 'vitest';
import { createRandom, shuffled } from '../../core/random';
import { check, createRound, evidence, falseSentence, goalOf, isDone, isWon, type Level, LEVELS, LONGEST, missing, type Page, pageOf, PAGES, place, sentencesOf, start, type State, waysToSay, WINNING } from './rules';
import { ASIDES, CLUES, differs, factsOf, furnitureWords, isFeminine, type Lang, PAIRS, PEOPLE, placeWords, PLAIN_THINGS, say, type Sentence, type Spot, SPOTS, textOf, the, type Thing, THINGS, twinOf } from './words';

const LANGS = ['fr', 'en'] as const;
const texts = (page: Page, lang: Lang) => page.sentences.map((sentence) => textOf(say(sentence, lang)));

// A reader that knows only what a child reads: the words on the paper. It shares nothing with the generator. -----------

const NAMES: Record<Lang, Record<string, Thing>> = {
  fr: {
    'le ballon rayé': 'ballon-raye', 'le ballon à pois': 'ballon-pois', 'le grand cadeau': 'cadeau-grand', 'le petit cadeau': 'cadeau-petit', 'la grande voiture': 'voiture-grande', 'la petite voiture': 'voiture-petite',
    'le ballon': 'ballon', 'le livre': 'livre', 'le chapeau': 'chapeau', 'le parapluie': 'parapluie', 'le cadeau': 'cadeau', 'le chat': 'chat', 'le lapin': 'lapin', 'la clé': 'cle', 'la pomme': 'pomme', 'la fleur': 'fleur',
    'la voiture': 'voiture', 'la toupie': 'toupie',
  },
  en: {
    'the striped ball': 'ballon-raye', 'the spotted ball': 'ballon-pois', 'the big present': 'cadeau-grand', 'the small present': 'cadeau-petit', 'the big car': 'voiture-grande', 'the small car': 'voiture-petite',
    'the ball': 'ballon', 'the book': 'livre', 'the hat': 'chapeau', 'the umbrella': 'parapluie', 'the present': 'cadeau', 'the cat': 'chat', 'the rabbit': 'lapin', 'the key': 'cle', 'the apple': 'pomme', 'the flower': 'fleur',
    'the car': 'voiture', 'the spinning top': 'toupie',
  },
};
const PLACES: Record<Lang, Record<string, Spot>> = {
  fr: { 'sur l’étagère': 'etagere:sur', 'sur le lit': 'lit:sur', 'sous le lit': 'lit:sous', 'sur la table': 'table:sur', 'sous la table': 'table:sous', 'dans la boîte': 'boite:dans', 'à côté de la boîte': 'boite:cote', 'sur la chaise': 'chaise:sur', 'sous la chaise': 'chaise:sous' },
  en: { 'on the shelf': 'etagere:sur', 'on the bed': 'lit:sur', 'under the bed': 'lit:sous', 'on the table': 'table:sur', 'under the table': 'table:sous', 'in the box': 'boite:dans', 'next to the box': 'boite:cote', 'on the chair': 'chaise:sur', 'under the chair': 'chaise:sous' },
};
/** "dessous", after a piece of furniture that was named. */
const NEAR: Record<Lang, Record<string, string>> = { fr: { dessus: 'sur', dessous: 'sous', dedans: 'dans', 'à côté': 'cote' }, en: { 'on it': 'sur', 'under it': 'sous', 'in it': 'dans', 'next to it': 'cote' } };
const near = (lang: Lang, spot: Spot, word: string) => `${spot.split(':')[0]}:${NEAR[lang][word]}` as Spot;
const lower = (text: string) => text[0].toLowerCase() + text.slice(1);
const known = <T>(list: Record<string, T>, words: string): T => {
  const found = list[words];
  if (found === undefined) throw new Error(`not a name of the game: ${words}`);
  return found;
};
const thingIn = (lang: Lang, words: string) => known(NAMES[lang], lower(words));
const placeIn = (lang: Lang, words: string) => known(PLACES[lang], lower(words));
/** "un chat", "an apple": the article must go with the name. */
function oneIn(lang: Lang, words: string): Thing {
  const [, article, name] = /^(une?|an?) (.+)$/.exec(words) ?? [];
  if (lang === 'en') expect(article, words).toBe(/^[aeiou]/.test(name) ? 'an' : 'a');
  return thingIn(lang, `${lang === 'en' ? 'the' : article === 'une' ? 'la' : 'le'} ${name}`);
}
/** Whether a text has this name in it, without its article: "la pomme", "sa pomme". */
const names = (text: string, name: string) => new RegExp(`(?<!\\p{L})${name.replace(/^(?:l[ea] |l’|the )/, '')}(?!\\p{L})`, 'iu').test(text);
const partner = (thing: Thing) => PAIRS.flatMap(([a, b]) => (a === thing ? [b] : b === thing ? [a] : []))[0];

/** Reads one sentence after the other. Moves are done in their order; what is said to be is true at the end. */
function read(sentences: readonly string[], lang: Lang): { facts: [Thing, Spot][]; moves: [Thing, Spot][] } {
  const facts: [Thing, Spot][] = [];
  const moves: [Thing, Spot][] = [];
  let last: { who: string; thing: Thing } | null = null;
  for (const sentence of sentences) {
    let m: RegExpExecArray | null;
    const fr = lang === 'fr';
    if ((m = (fr ? /^(.+) est (.+) et l’autre est (.+)\.$/ : /^(.+) is (.+) and the other one is (.+)\.$/).exec(sentence))) {
      const thing = thingIn(lang, m[1]);
      facts.push([thing, placeIn(lang, m[2])], [partner(thing), near(lang, placeIn(lang, m[2]), m[3])]);
    } else if ((m = (fr ? /^(.+) n’est pas (.+) : (il|elle) est (.+)\.$/ : /^(.+) is not (.+) (but) (.+)\.$/).exec(sentence))) {
      if (fr) expect(m[3], sentence).toBe(m[1].startsWith('La ') ? 'elle' : 'il');
      const spot = near(lang, placeIn(lang, m[2]), m[4]);
      expect(spot).not.toBe(placeIn(lang, m[2]));
      facts.push([thingIn(lang, m[1]), spot]);
    } else if ((m = (fr ? /^(.+), il y a (.+)\.$/ : /^There is (an? (?:spinning top|\w+)) (.+)\.$/).exec(sentence))) {
      facts.push(fr ? [oneIn(lang, m[2]), placeIn(lang, m[1])] : [oneIn(lang, m[1]), placeIn(lang, m[2])]);
    } else if ((m = (fr ? /^(Léo|Mia|Puis il|Puis elle) (?:pose|met|range) (l[ea] .+?) ((?:sur|sous|dans|à côté de) .+)\.$/ : /^(Léo|Mia|Then he|Then she) puts (the .+?) ((?:on|under|in|next to) .+)\.$/).exec(sentence))) {
      const who: string = PEOPLE.includes(m[1] as 'Léo') ? m[1] : last!.who;
      if (who !== m[1]) expect(/il$|he$/.test(m[1]) && !/elle$|she$/.test(m[1]), sentence).toBe(who === 'Léo');
      last = { who, thing: thingIn(lang, m[2]) };
      moves.push([last.thing, placeIn(lang, m[3])]);
    } else if ((m = (fr ? /^(Léo|Mia) (l[ea]) prend et (l[ea]) met (.+)\.$/ : /^(Léo|Mia) takes (it) and puts (it) (.+)\.$/).exec(sentence))) {
      expect(last, sentence).not.toBeNull();
      expect(m[1], sentence).not.toBe(last!.who);
      if (fr) expect([m[2], m[3]], sentence).toEqual(isFeminine(last!.thing) ? ['la', 'la'] : ['le', 'le']);
      last = { who: m[1], thing: last!.thing };
      moves.push([last.thing, placeIn(lang, m[4])]);
    } else if ((m = (fr ? /^(Léo|Mia) (?:prend|retrouve) (l[ea] .+) et (l[ea]) met (.+)\.$/ : /^(Léo|Mia) (?:takes|finds) (the .+) and puts (it) (.+)\.$/).exec(sentence))) {
      last = { who: m[1], thing: thingIn(lang, m[2]) };
      if (fr) expect(m[3], sentence).toBe(m[2].slice(0, 2));
      moves.push([last.thing, placeIn(lang, m[4])]);
    } else if ((m = (fr ? /^(.+?) (?:est assis|se cache|est cachée?|a roulé|est) ((?:sur|sous|dans|à côté de) .+)\.$/ : /^(.+?) (?:is sitting|is hiding|is hidden|rolled|is) ((?:on|under|in|next to) .+)\.$/).exec(sentence))) {
      if (/ caché/.test(sentence)) expect(sentence.includes(' cachée '), sentence).toBe(m[1].startsWith('La '));
      facts.push([thingIn(lang, m[1]), placeIn(lang, m[2])]);
    } else throw new Error(`cannot be read: ${sentence}`);
  }
  return { facts, moves };
}

/** Every way to put these things in the room. */
function* arrangements(count: number, taken: readonly Spot[] = []): Generator<readonly Spot[]> {
  if (taken.length === count) yield taken;
  else for (const spot of SPOTS) if (!taken.includes(spot)) yield* arrangements(count, [...taken, spot]);
}
/** Those that the text allows. */
function allowed(page: Page, lang: Lang): (readonly Spot[])[] {
  const { facts, moves } = read(texts(page, lang), lang);
  const ends = new Map(moves);
  return [...arrangements(page.things.length)].filter((spots) =>
    facts.every(([thing, spot]) => spots[page.things.indexOf(thing)] === spot) && [...ends].every(([thing, spot]) => spots[page.things.indexOf(thing)] === spot));
}

describe('the words', () => {
  it('names every thing and every place as the reader knows them', () => {
    for (const lang of LANGS) {
      expect(THINGS.map((thing) => the(thing, lang)).sort()).toEqual(Object.keys(NAMES[lang]).sort());
      expect(SPOTS.map((spot) => placeWords(spot, lang)).sort()).toEqual(Object.keys(PLACES[lang]).sort());
      for (const thing of THINGS) expect(NAMES[lang][the(thing, lang)]).toBe(thing);
      for (const spot of SPOTS) expect(PLACES[lang][placeWords(spot, lang)]).toBe(spot);
    }
  });

  it('writes every sentence of every kind, for every thing at every place, so that it is read as it was meant', () => {
    let count = 0;
    const reads = (sentences: Sentence[], facts: [Thing, Spot][], moves: [Thing, Spot][]) => {
      for (const lang of LANGS) {
        const written = sentences.map((one) => textOf(say(one, lang)));
        expect(read(written, lang), written.join(' ')).toEqual({ facts, moves });
        for (const text of written) {
          count++;
          expect(text).toMatch(/^[A-ZÀÉ][^.]*\.$/);
          // No elision is missing, no contraction, no double space, no straight apostrophe.
          if (lang === 'fr') expect(text).not.toMatch(/\b(le|la|de|que|ne|se) [aeiouéèêh]|de le |à le |de les /i);
          expect(text).not.toMatch(/ {2}|'|undefined|null/);
        }
      }
    };
    for (const spot of SPOTS) {
      for (const thing of PLAIN_THINGS) {
        for (const how of waysToSay(thing, spot)) reads([how === 'there' ? { kind: 'there', thing, spot } : { kind: 'is', how, thing, spot }], [[thing, spot]], []);
        if (twinOf(spot)) reads([{ kind: 'not', thing, spot }], [[thing, spot]], []);
      }
      for (const [one, two] of PAIRS) {
        for (const [thing, other] of [[one, two], [two, one]]) {
          reads([{ kind: 'is', how: 'est', thing, spot }], [[thing, spot]], []);
          if (twinOf(spot)) reads([{ kind: 'both', thing, other, spot }], [[thing, spot], [other, twinOf(spot)!]], []);
        }
      }
      for (const thing of PLAIN_THINGS.filter((one) => one !== 'chat' && one !== 'lapin')) {
        for (const who of PEOPLE) {
          const put: Sentence = { kind: 'put', thing, spot: 'lit:sur', who, then: false, verb: 'pose' };
          const other = PEOPLE.find((one) => one !== who)!;
          for (const verb of ['pose', 'met', 'range'] as const) reads([put, { kind: 'put', thing, spot, who, then: true, verb }], [], [[thing, 'lit:sur'], [thing, spot]]);
          for (const named of ['it', 'the', 'found'] as const) reads([put, { kind: 'take', thing, spot, who: other, named }], [], [[thing, 'lit:sur'], [thing, spot]]);
        }
      }
    }
    expect(count).toBeGreaterThan(3000);
  });

  it('gives clues that never name the place, nor offer two things that fit: there is always something to work out', () => {
    for (const [index, { fits, fr, en }] of CLUES.entries()) {
      expect(fr.length).toBe(en.length);
      for (const lang of LANGS) {
        const segments = fr.flatMap((_, part) => say({ kind: 'clue', index, part }, lang));
        const text = textOf(segments);
        expect(text).not.toMatch(/[{}[\]']/);
        for (const place of SPOTS) expect(names(text, furnitureWords(place, lang)), text).toBe(false);
        // Another thing that is named is not on the tray, or its name would mislead.
        for (const thing of PLAIN_THINGS) if (names(text, the(thing, lang))) expect(fits, text).toContain(thing);
        for (const role of ['clue', 'spot']) expect(segments.some((segment) => segment.role === role), text).toBe(true);
      }
      expect(new Set(fits).size).toBe(fits.length);
      expect(PLAIN_THINGS.filter((thing) => !fits.includes(thing) && isFeminine(thing) === isFeminine(fits[0])).length).toBeGreaterThanOrEqual(2);
    }
    expect(ASIDES.fr.length).toBe(ASIDES.en.length);
  });

  it('finds the words that differ between two places', () => {
    const cut = (a: string, b: string) => a.slice(...differs(a, b));
    expect(cut('sur le lit', 'sous le lit')).toBe('sur');
    expect(cut('sous la table', 'sous la chaise')).toBe('table');
    expect(cut('à côté de la boîte', 'dans la boîte')).toBe('à côté de');
    expect(cut('sur l’étagère', 'sous la chaise')).toBe('sur l’étagère');
  });
});

describe('the pages', () => {
  it.each(LEVELS)('have one right arrangement and no other, at level %s, in both languages', (level) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const round = createRound(createRandom(seed), level);
      expect(round).toHaveLength(PAGES);
      for (const page of round) {
        const { things, goal, sentences, aside } = page;
        expect(new Set(things).size).toBe(things.length);
        const spots = goal.filter((spot) => spot !== null);
        expect(new Set(spots).size).toBe(spots.length);
        for (const thing of things) seen.add(thing);
        for (const lang of LANGS) {
          expect(texts(page, lang).join(' ').length).toBeLessThanOrEqual(LONGEST);
          if (aside) expect([textOf(say(aside, lang)), ...texts(page, lang)].join(' ').length).toBeLessThanOrEqual(LONGEST);
        }
        if (level === 'indices') {
          const { index } = sentences[0] as { index: number };
          expect(things.filter((thing) => CLUES[index].fits.includes(thing as 'cle'))).toHaveLength(1);
          expect(goal[things.indexOf(CLUES[index].fits[0])]).toBe(CLUES[index].spot);
          // "il" or "elle" does not tell which one it is.
          expect(new Set(things.map(isFeminine)).size).toBe(1);
          expect(spots).toHaveLength(1);
        } else if (seed <= 60) for (const lang of LANGS) expect(allowed(page, lang), texts(page, lang).join(' ')).toEqual([goal]);
        else for (const lang of LANGS) {
          const { facts, moves } = read(texts(page, lang), lang);
          const ends = new Map([...facts, ...moves]);
          expect(things.map((thing) => ends.get(thing))).toEqual(goal);
        }
      }
    }
    expect(seen.size).toBe(level === 'details' ? THINGS.length : level === 'histoire' ? 10 : level === 'phrase' ? 12 : seen.size);
  });

  it('tell stories where every step can be done, and where the end is not the beginning', () => {
    for (let seed = 1; seed <= 400; seed++) {
      for (const { things, goal, sentences } of createRound(createRandom(seed), 'histoire')) {
        expect(isFeminine(things[0])).not.toBe(isFeminine(things[1]));
        const room = new Map<Thing, Spot>();
        for (const { thing, spot } of sentences.flatMap(factsOf)) {
          expect([...room.values()]).not.toContain(spot);
          room.set(thing, spot);
        }
        // Whoever stops at the first place of each thing is wrong.
        const early = new Map<Thing, Spot>();
        for (const { thing, spot } of sentences.flatMap(factsOf)) if (!early.has(thing)) early.set(thing, spot);
        expect(things.map((thing) => early.get(thing))).not.toEqual(goal);
      }
    }
  });

  it('are the same with the same seed, and change with another', () => {
    for (const level of LEVELS) {
      expect(createRound(createRandom(5), level)).toEqual(createRound(createRandom(5), level));
      expect(createRound(createRandom(5), level)).not.toEqual(createRound(createRandom(6), level));
    }
  });

  it('never ask for the same clue, thing or place twice in a round', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const round = createRound(createRandom(seed), 'indices');
      expect(new Set(round.map(({ goal }) => goal.find(Boolean))).size).toBe(PAGES);
      expect(new Set(round.map(({ goal, things }) => things[goal.findIndex(Boolean)])).size).toBe(PAGES);
    }
  });
});

const perfect = (state: State) => pageOf(state).goal.reduce<State>((now, spot, i) => (spot ? place(now, i, spot) : now), state);
const swap = (state: State) => {
  const { goal } = pageOf(state);
  const free = SPOTS.find((spot) => !goal.includes(spot))!;
  return place(state, goal.findIndex(Boolean), free);
};
const round = (level: Level, seed = 1) => start(createRound(createRandom(seed), level));

describe('a page', () => {
  it('gives its star at the first check only, and is understood in the end', () => {
    for (const level of LEVELS) {
      let state = round(level);
      const right = check(perfect(state));
      expect(right.answer).toMatchObject({ verdict: 'right', star: true });
      expect(right.state).toMatchObject({ at: 1, stars: 1 });
      const wrong = check(swap(perfect(state)));
      expect(wrong.answer.verdict).toBe('wrong');
      state = check(perfect(wrong.state)).state;
      expect(state).toMatchObject({ at: 1, stars: 0, misses: 0 });
    }
  });

  it('says what is missing, and costs nothing for a check that changes nothing', () => {
    const first = round('details');
    expect(missing(first)).toBe(3);
    expect(check(first).answer.verdict).toBe('missing');
    expect(check(first).state).toBe(first);
    const wrong = check(swap(perfect(first)));
    const again = check(wrong.state);
    expect(again.answer.verdict).toBe('again');
    expect(again.state).toBe(wrong.state);
  });

  it('points at the first sentence that is false in the room', () => {
    for (let seed = 1; seed < 40; seed++) {
      const state = perfect(round('phrase', seed));
      expect(falseSentence(state)).toBe(-1);
      const { sentences, things } = pageOf(state);
      for (const [i, sentence] of sentences.entries()) {
        const { thing } = factsOf(sentence)[0];
        const free = SPOTS.find((spot) => !state.placed.includes(spot))!;
        const moved = place(state, things.indexOf(thing), free);
        expect(falseSentence(moved)).toBe(i);
        expect(check(moved).answer.thing).toBe(things.indexOf(thing));
      }
    }
  });

  it('swaps two things, and keeps one in the room where the text speaks of one', () => {
    const state = perfect(round('phrase'));
    const [a, b] = state.placed;
    expect(place(state, 0, b).placed).toEqual([b, a]);
    expect(place(state, 0, null).placed).toEqual([null, b]);
    const clue = place(place(round('indices'), 0, 'lit:sur'), 1, 'table:sur');
    expect(clue.placed).toEqual([null, 'table:sur', null]);
  });

  it('knows a place of the middle of the story', () => {
    let found = 0;
    for (let seed = 1; seed < 30; seed++) {
      const state = round('histoire', seed);
      const { things, sentences, goal } = pageOf(state);
      const first = sentences.flatMap(factsOf).find(({ thing, spot }) => spot !== goal[things.indexOf(thing)])!;
      const index = things.indexOf(first.thing);
      const placed = goal.map((spot, i) => (i === index ? first.spot : spot));
      if (new Set(placed).size < 2) continue;
      expect(check({ ...state, placed }).answer).toMatchObject({ verdict: 'wrong', thing: index, early: true });
      found++;
    }
    expect(found).toBeGreaterThan(10);
  });

  it('helps more after a mistake, less after two pages in a row, and then adds a useless sentence', () => {
    let state = round('phrase', 3);
    expect(state.help).toBe(1);
    state = check(swap(perfect(state))).state;
    expect(state.help).toBe(2);
    state = check(perfect(state)).state;
    for (let i = 0; i < 2; i++) state = check(perfect(state)).state;
    expect(state.help).toBe(1);
    const strong = [0, 1].reduce((now) => check(perfect(now)).state, round('phrase', 3));
    expect(strong).toMatchObject({ help: 0, longer: true });
    expect(sentencesOf(strong)).toHaveLength(3);
    expect(factsOf(sentencesOf(strong)[0])).toEqual([]);
  });

  it('counts what was tried, and names no player', () => {
    let state = round('histoire');
    state = check(swap(perfect(state))).state;
    while (!isDone(state)) state = check(perfect(state)).state;
    for (const one of evidence(state)) {
      expect(Object.keys(one)).toEqual(['skill', 'tries', 'firstTry', 'help']);
      expect(one).toMatchObject({ tries: PAGES + 1, firstTry: PAGES - 1 });
    }
    expect(evidence(state).map(({ skill }) => skill)).toEqual(['skill_sentence_literal', 'skill_pronouns', 'skill_event_order']);
    expect(goalOf(['cle'], [])).toEqual([null]);
  });
});

/** Plays a round: `put` gives the places that this robot believes in. A page that is not understood is tried again, 300 times at most. */
function play(seed: number, level: Level, put: (state: State, random: () => number) => readonly (Spot | null)[]): State {
  const random = createRandom(seed * 7919);
  let state = start(createRound(createRandom(seed), level));
  for (let tries = 0; tries < 300 && !isDone(state); tries++) state = check({ ...state, placed: put(state, random) }).state;
  return state;
}
const share = (count: number, wins: (seed: number) => boolean) => Array.from({ length: count }, (_, i) => wins(i + 1)).filter(Boolean).length / count;
/** The things that the text speaks of, on any spots. For a clue: any thing, anywhere. */
const chance = ({ pages, at }: State, random: () => number): (Spot | null)[] => {
  const { goal } = pages[at];
  const spots = shuffled(random, SPOTS);
  if (goal.every(Boolean)) return goal.map((_, i) => spots[i]);
  const one = Math.floor(random() * goal.length);
  return goal.map((_, i) => (i === one ? spots[0] : null));
};

describe('robots', () => {
  it.each(LEVELS)('chance wins less than one round in twenty at level %s', (level) => {
    expect(share(400, (seed) => isWon(play(seed, level, chance)))).toBeLessThan(0.05);
  });

  it.each(LEVELS)('one that reads, and is wrong one time in five, ends every round at level %s', (level) => {
    const knows = (state: State, random: () => number) => (random() < 0.2 ? swap(perfect(state)).placed : pageOf(state).goal);
    const states = Array.from({ length: 400 }, (_, i) => play(i + 1, level, knows));
    expect(states.every(isDone)).toBe(true);
    expect(states.filter(isWon).length / states.length).toBeGreaterThan(0.9);
  });

  it('one that reads the names and not the small words does not win: they are what is learnt', () => {
    /** Right piece of furniture, and either of its spots. */
    const nouns = (state: State, random: () => number) => {
      const { goal } = pageOf(state);
      const placed: Spot[] = [];
      for (const spot of goal) {
        const twin = twinOf(spot!);
        const [first, second] = twin && random() < 0.5 ? [twin, spot!] : [spot!, twin ?? spot!];
        placed.push(placed.includes(first) ? second : first);
      }
      return placed;
    };
    for (const level of ['phrase', 'details', 'histoire'] as const) expect(share(400, (seed) => isWon(play(seed, level, nouns)))).toBeLessThan(0.35);
    /** Stops at the first place of each thing. */
    const first = (state: State, random: () => number) => {
      const { things, sentences } = pageOf(state);
      if (state.misses > 0) return chance(state, random);
      const facts = sentences.flatMap(factsOf);
      return things.map((thing) => facts.find((fact) => fact.thing === thing)!.spot);
    };
    expect(share(100, (seed) => isWon(play(seed, 'histoire', first)))).toBe(0);
  });

  it('one that knows every word of a clue, and works nothing out, does not win', () => {
    /** Takes the thing that is named, or one that "il" or "elle" may be; goes where a name of the room leads, or anywhere. */
    const literal = (state: State, random: () => number): (Spot | null)[] => {
      const { things, goal } = pageOf(state);
      const text = texts(pageOf(state), 'fr').join(' ');
      const any = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
      const alike = things.filter((thing) => isFeminine(thing) === isFeminine(things[goal.findIndex(Boolean)]));
      const thing = things.find((one) => names(text, the(one, 'fr'))) ?? any(alike);
      const told = SPOTS.filter((spot) => names(text, furnitureWords(spot, 'fr')));
      const spot = told.find((one) => text.toLowerCase().includes(placeWords(one, 'fr'))) ?? any(told.length > 0 ? told : SPOTS);
      return things.map((one) => (one === thing ? spot : null));
    };
    expect(share(400, (seed) => isWon(play(seed, 'indices', literal)))).toBeLessThan(0.03);
  });

  it('wins with three stars', () => {
    expect(WINNING).toBe(3);
  });
});
