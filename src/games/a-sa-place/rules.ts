/**
 * À sa place ! : five pages. Each one has a text, and things to put where the text says. Things move as often as the player wants, nothing is
 * lost, and every page is understood in the end. A page that is right at its first check gives a star.
 */
import { randomInt, shuffled } from '../../core/random';
import {
  ASIDES, CLUES, factsOf, furnitureOf, type How, isAnimal, isFeminine, PAIRS, PEOPLE, PLAIN_THINGS, type PlainThing, say, type Sentence, type Spot, SPOTS, textOf, type Thing, twinOf, wayOf,
} from './words';

export type Level = 'phrase' | 'details' | 'histoire' | 'indices';
export const LEVELS: readonly Level[] = ['phrase', 'details', 'histoire', 'indices'];
/** 2 is the most help: the sentence of the thing that is picked is lit. At 0, one more sentence is true and useless. */
export type Help = 0 | 1 | 2;

export const PAGES = 5;
/** Stars that win a round: more than half of the pages. Every round comes to its end without them too. */
export const WINNING = 3;
/** Letters of a text, in each language: five lines of the paper. */
export const LONGEST = 160;

export interface Page {
  readonly level: Level;
  /** In the order of the tray. */
  readonly things: readonly Thing[];
  /** Where the text puts each thing; null for a thing that the text does not speak of. */
  readonly goal: readonly (Spot | null)[];
  readonly sentences: readonly Sentence[];
  /** Read first, by a player who needs no help. */
  readonly aside: Sentence | null;
}

const LANGS = ['fr', 'en'] as const;
const pickOne = <T>(random: () => number, list: readonly T[]): T => list[randomInt(random, list.length)];
const lengthOf = (sentences: readonly Sentence[]) => Math.max(...LANGS.map((lang) => sentences.map((one) => textOf(say(one, lang))).join(' ').length));

const HIDDEN = (spot: Spot) => wayOf(spot) === 'sous' || wayOf(spot) === 'dans';
const ROUND: readonly Thing[] = ['ballon', 'pomme', 'toupie'];
/** The ways to say where this thing is that are natural for it. */
export function waysToSay(thing: Thing, spot: Spot): readonly (How | 'there')[] {
  const ways: (How | 'there')[] = ['est', 'there'];
  if (isAnimal(thing)) ways.push('assis');
  if (HIDDEN(spot)) ways.push(isAnimal(thing) ? 'cache' : 'cachee');
  if (ROUND.includes(thing) && wayOf(spot) === 'sous') ways.push('roule');
  return ways;
}

type Draft = Pick<Page, 'things' | 'sentences'> & { goal?: Page['goal'] };

/** Two things, a sentence for each. Now and then on and under the same piece of furniture: the small word is all that counts. */
function phrases(random: () => number, at: number, next: () => PlainThing): Draft {
  const things = [next(), next()];
  const spots = shuffled(random, SPOTS).slice(0, 2);
  const twin = twinOf(spots[0]);
  if (at > 0 && twin && random() < 0.5) spots[1] = twin;
  return {
    things,
    sentences: things.map((thing, i): Sentence => {
      const how = at === 0 ? 'est' : pickOne(random, waysToSay(thing, spots[i]));
      return how === 'there' ? { kind: 'there', thing, spot: spots[i] } : { kind: 'is', how, thing, spot: spots[i] };
    }),
  };
}

const TWINS = SPOTS.filter(twinOf);
/** Two things of a kind told apart by one word, and a third one that is not where one could think. */
function details(random: () => number, at: number, first: number, next: (not: PlainThing) => PlainThing): Draft {
  const [one, two, kind] = PAIRS[(first + at) % PAIRS.length];
  const [thing, other] = shuffled(random, [one, two]);
  const third = next(kind);
  const joint = at % 2 === 1;
  const spots = shuffled(random, TWINS);
  const spot = spots[0];
  // The furniture of the pair is full when one sentence speaks of both.
  const away = joint ? spots.find((free) => furnitureOf(free) !== furnitureOf(spot))! : spots[1];
  const pair: Sentence[] = joint ? [{ kind: 'both', thing, other, spot }] : [{ kind: 'is', how: 'est', thing, spot }, { kind: 'is', how: 'est', thing: other, spot: shuffled(random, SPOTS).find((free) => free !== spot && free !== away)! }];
  const not: Sentence = { kind: 'not', thing: third, spot: away };
  return { things: [one, two, third], sentences: random() < 0.3 ? [not, ...pair] : [...pair, not] };
}

/** Things that a person carries: not the animals. */
const CARRIED = PLAIN_THINGS.filter((thing) => !isAnimal(thing));
/** Two things are moved in turn, and never on the same spot at the same time. In French, "le" and "la" tell which one is taken. */
function story(random: () => number, at: number): Draft {
  const [a, ...others] = shuffled(random, CARRIED);
  const b = others.find((thing) => isFeminine(thing) !== isFeminine(a))!;
  const [first, second] = shuffled(random, PEOPLE);
  const [from, to, beside, last] = shuffled(random, SPOTS);
  const put = (thing: Thing, spot: Spot, who: (typeof PEOPLE)[number], then = false): Sentence =>
    ({ kind: 'put', thing, spot, who, then, verb: (spot === 'boite:dans' || spot === 'etagere:sur') && random() < 0.6 ? 'range' : !HIDDEN(spot) && random() < 0.6 ? 'pose' : 'met' });
  const take = (thing: Thing, spot: Spot, who: (typeof PEOPLE)[number], named: 'it' | 'the' | 'found' = 'it'): Sentence => ({ kind: 'take', thing, spot, who, named });
  const long = at >= 2;
  const which = random() < 0.5;
  const sentences = long
    ? which
      ? [put(a, from, first), take(a, to, second), put(b, beside, second, true), take(a, last, first, 'found')]
      : [put(a, from, first), put(b, to, second), take(b, beside, first, 'the'), put(a, last, first, true)]
    : which
      ? [put(a, from, first), take(a, to, second), put(b, beside, second, true)]
      : [put(a, from, first), put(b, to, first, true), take(a, beside, second, 'the')];
  return { things: [a, b], sentences };
}

function clue(random: () => number, index: number): Draft {
  const { fits, spot, fr } = CLUES[index];
  const [thing] = fits;
  // All three are "il", or all three "elle": this word tells nothing.
  const others = shuffled(random, PLAIN_THINGS.filter((other) => !fits.includes(other) && isFeminine(other) === isFeminine(thing))).slice(0, 2);
  const things = shuffled<Thing>(random, [thing, ...others]);
  return { things, goal: things.map((one) => (one === thing ? spot : null)), sentences: fr.map((_, part) => ({ kind: 'clue', index, part })) };
}

/** Where every thing is once all the sentences are true, or done. */
export function goalOf(things: readonly Thing[], sentences: readonly Sentence[]): (Spot | null)[] {
  const goal = things.map((): Spot | null => null);
  for (const { thing, spot } of sentences.flatMap(factsOf)) goal[things.indexOf(thing)] = spot;
  return goal;
}

export function createRound(random: () => number, level: Level): Page[] {
  /** No thing comes back before all the others have been seen. */
  let left: PlainThing[] = [];
  const next = (not?: PlainThing): PlainThing => {
    if (!left.some((thing) => thing !== not)) left = shuffled(random, PLAIN_THINGS);
    return left.splice(left.findIndex((thing) => thing !== not), 1)[0];
  };
  const first = randomInt(random, PAIRS.length);
  const clues: number[] = [];
  for (const index of shuffled(random, CLUES.map((_, i) => i))) if (!clues.some((other) => CLUES[other].fits[0] === CLUES[index].fits[0] || CLUES[other].spot === CLUES[index].spot)) clues.push(index);
  const asides = shuffled(random, ASIDES.fr.map((_, i) => i));
  return Array.from({ length: PAGES }, (_, at): Page => {
    let draft: Draft;
    // A text that is too long for the paper is written again.
    do draft = level === 'phrase' ? phrases(random, at, next) : level === 'details' ? details(random, at, first, next) : level === 'histoire' ? story(random, at) : clue(random, clues[at]);
    while (lengthOf(draft.sentences) > LONGEST);
    const things = level === 'indices' ? draft.things : shuffled(random, draft.things);
    const aside: Sentence = { kind: 'aside', index: asides[at % asides.length] };
    return {
      level, things, sentences: draft.sentences, goal: draft.goal ?? goalOf(things, draft.sentences),
      aside: level !== 'indices' && lengthOf([aside, ...draft.sentences]) <= LONGEST ? aside : null,
    };
  });
}

export interface State {
  readonly pages: readonly Page[];
  readonly at: number;
  /** Where the player has put each thing of the page; null: in the tray. */
  readonly placed: readonly (Spot | null)[];
  /** The last arrangement that was checked and is not right: to check it again costs nothing. */
  readonly checked: readonly (Spot | null)[] | null;
  readonly misses: number;
  readonly help: Help;
  /** This page begins with its useless sentence. It keeps it until the next page, whatever the help becomes. */
  readonly longer: boolean;
  readonly streak: number;
  readonly stars: number;
  readonly tries: number;
  readonly helps: number;
}

const empty = (page: Page) => page.things.map(() => null);
export const start = (pages: readonly Page[]): State =>
  ({ pages, at: 0, placed: empty(pages[0]), checked: null, misses: 0, help: 1, longer: false, streak: 0, stars: 0, tries: 0, helps: 0 });
export const isDone = ({ at, pages }: State): boolean => at >= pages.length;
export const isWon = ({ stars }: State): boolean => stars >= WINNING;
/** The page of now, or the last one once the round is done. */
export const pageOf = ({ pages, at }: State): Page => pages[Math.min(at, pages.length - 1)];
/** The sentences to read, in their order. */
export const sentencesOf = (state: State): readonly Sentence[] => {
  const { aside, sentences } = pageOf(state);
  return state.longer && aside ? [aside, ...sentences] : sentences;
};

/** Things that the text places. */
const wanted = ({ goal }: Page) => goal.filter((spot) => spot !== null).length;
export const missing = (state: State): number => Math.max(0, wanted(pageOf(state)) - state.placed.filter((spot) => spot !== null).length);

/**
 * Puts a thing on a spot, or back in the tray with null. What was there takes the place that is left. Where the text speaks of one thing only,
 * there is room for one: the other goes back to the tray.
 */
export function place(state: State, index: number, spot: Spot | null): State {
  const from = state.placed[index];
  if (isDone(state) || from === spot) return state;
  const alone = wanted(pageOf(state)) === 1 && spot !== null;
  return { ...state, placed: state.placed.map((now, i) => (i === index ? spot : alone ? null : spot !== null && now === spot ? from : now)) };
}

export type Verdict = 'missing' | 'again' | 'right' | 'wrong';
export interface Answer {
  readonly verdict: Verdict;
  /** What is not at its place: the first one that the text speaks of. -1 when all is right. */
  readonly thing: number;
  /** It has been there in the story, before the end. */
  readonly early: boolean;
  readonly star: boolean;
}

/** The first sentence, in the order of `sentencesOf`, that is not true in the room; -1 when there is none. Not for a story, nor for a clue. */
export function falseSentence(state: State): number {
  const { things } = pageOf(state);
  return sentencesOf(state).findIndex((sentence) => factsOf(sentence).some(({ thing, spot }) => state.placed[things.indexOf(thing)] !== spot));
}

const wrongThing = (state: State): number => {
  const { goal, things, sentences, level } = pageOf(state);
  const wrong = goal.map((spot, i) => (state.placed[i] !== spot ? i : -1)).filter((i) => i >= 0);
  // Of a clue: the thing that is in the room, right or not.
  if (level === 'indices') return wrong.find((i) => state.placed[i] !== null) ?? -1;
  return wrong.length === 0 ? -1 : things.indexOf(sentences.flatMap(factsOf).find(({ thing }) => wrong.includes(things.indexOf(thing)))!.thing);
};

const NONE = { thing: -1, early: false, star: false } as const;
export function check(state: State): { state: State; answer: Answer } {
  if (isDone(state) || missing(state) > 0) return { state, answer: { ...NONE, verdict: 'missing' } };
  const page = pageOf(state);
  const thing = wrongThing(state);
  if (thing >= 0) {
    const early = page.level === 'histoire' && page.sentences.flatMap(factsOf).some((fact) => fact.thing === page.things[thing] && fact.spot === state.placed[thing]);
    if (state.checked?.every((spot, i) => spot === state.placed[i])) return { state, answer: { verdict: 'again', thing, early, star: false } };
    return {
      state: { ...state, checked: state.placed, misses: state.misses + 1, tries: state.tries + 1, streak: 0, help: Math.min(2, state.help + 1) as Help },
      answer: { verdict: 'wrong', thing, early, star: false },
    };
  }
  const star = state.misses === 0;
  const streak = star ? state.streak + 1 : 0;
  const help = streak === 2 ? (Math.max(0, state.help - 1) as Help) : state.help;
  const at = state.at + 1;
  return {
    state: {
      ...state, at, placed: at < state.pages.length ? empty(state.pages[at]) : state.placed, checked: null, misses: 0, help, longer: help === 0, streak: streak % 2,
      stars: state.stars + (star ? 1 : 0), tries: state.tries + 1, helps: state.helps + state.help,
    },
    answer: { ...NONE, verdict: 'right', star },
  };
}

export interface Evidence { readonly skill: string; readonly tries: number; readonly firstTry: number; readonly help: number }
const SKILLS: Readonly<Record<Level, readonly string[]>> = {
  phrase: ['skill_sentence_literal', 'skill_small_words'],
  details: ['skill_sentence_literal', 'skill_small_words', 'skill_pronouns'],
  histoire: ['skill_sentence_literal', 'skill_pronouns', 'skill_event_order'],
  indices: ['skill_inference'],
};
/** What the round showed: counts only. */
export function evidence({ pages, at, tries, stars, helps }: State): Evidence[] {
  const help = at ? Math.round(helps / at) : 1;
  return SKILLS[pages[0].level].map((skill) => ({ skill, tries, firstTry: stars, help }));
}
