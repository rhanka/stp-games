// What the browser tests of a game cost, and the limits that they must respect. selection.ts sizes the parallel jobs with it.
// Node runs it without any dependency. docs/VISUAL_QA.md shows the sums; cost.unit.ts checks them.

/** What the cost of a game depends on. */
export interface GameShape {
  id: string;
  /** 2 for a game with a 3D view. */
  views: number;
  /** It has a play.e2e.ts. */
  script: boolean;
  /** Seconds of its full round, when it is a long one: `round` in its checks.json. */
  long?: number;
  /** Seconds of each of the two looks at every step of its still picture: `kept` in its checks.json. */
  kept?: number;
  /** Places of a story where something is done: words.spec.ts has one test for each, per language. */
  places?: number;
  /** Seconds of the tests that are needed once, which its job also runs: see ONCE. */
  once?: number[];
}

/** The parts of a browser job. The release workflow only runs the first one, and the two others only report. */
export const STEPS = ['check', 'ergonomics', 'film'] as const;
export type Step = (typeof STEPS)[number];

/**
 * Seconds of each test: the slowest one seen in the CI runs 51196232278 (every step), 51198079241, 51199920886, 51203003122 and 51203292249
 * (game check), rounded up. The summary of each run compares its jobs with their plan: raise a value when a job goes past it.
 */
export const COST = {
  /** For each view, then the full round of a script. */
  check: { phone: 31, desktop: 19, script: 20 },
  /** The short check, for each view, which it opens twice: an estimate, two thirds of the phone test, until a run of the CI gives its times. */
  short: { flat: 22, solid: 30 },
  /** The first words of a round, in each language: 3.3 s on a page that is open (runs 51398758220 and 51401242198), and the opening. */
  words: 5,
  /** In a story, for each language: the touches of one place, and the notebook beside a full bag. The slowest job of run 51646226483 took 43 s for each place, and 15 s. */
  place: 45,
  bag: 15,
  /** Its second file, slow and then without a connection: an estimate, until a run gives its times. */
  second: 25,
  /** What the 3D view of a game adds to its checks. */
  solid: { phone: 19, desktop: 9, ergonomics: 5 },
  /** For each view. */
  ergonomics: 80,
  /** For each view. A script plays on the two touch screens. */
  film: { phone: 60, desktop: 50, small: 25, script: 30 },
};

/**
 * Seconds of a full round whose script raises its time limit (`setTimeout`), when the game does not say how long it is in its checks.json.
 * The film and the ergonomics checker cut the long rounds at their own limits.
 */
export const LONG_ROUND = 200;

/**
 * Seconds of the tests that a whole run needs once, by file of e2e/: the slowest time in runs 51396150289 and 51362771675. The job that plays the
 * witness runs them.
 */
export const ONCE: Record<string, number[]> = {
  'catalogue.spec.ts': [13, 7, 4, 3, 2, 1],
  'debugger.spec.ts': [5, 3],
  'games.spec.ts': [7, 1],
  'language.spec.ts': [4, 4, 3],
  'learning.spec.ts': [16, 1],
  'loading.spec.ts': [20, 12, 6, 3, 3, 2],
  'ratings.spec.ts': [23, 5, 2, 2, 2],
  'sound.spec.ts': [29, 15],
  'view.spec.ts': [17],
  'voice.spec.ts': [5],
};
/** For a new file of shared tests, until its times are written above. */
export const NEW_SPEC = 30;
/** Before the first test: installation, build, browser. */
export const SETUP_SECONDS = 50;
/** The first and the last job of a run, together. */
export const AROUND_SECONDS = 60;
/** The slowest runner seen took 36 s where the usual one takes 23 s (runs 51181087084 and 51179885993). */
export const SLOW = 1.6;

/** Tests that run at the same time in a job. */
export const WORKERS = 2;
/** Jobs of a run that are meant to go at the same time: 20 to 40 places are free. With only 20 a run of every game lasts two minutes more, and with 40 four minutes less, than in 20 jobs. */
export const PARALLEL = 40;

/** Limits of the parts of a browser job, in minutes. Together they stay within `timeout-minutes` in .github/workflows/ci.yml. */
export const MINUTES = { setup: 3, check: 10, ergonomics: 10, film: 15, upload: 2 };

/** Milliseconds. A film ends by itself, and says what it leaves out: no limit of Playwright is ever reached because it is slow. */
export const FILM = {
  /** A full-round script may take 60 s to end the round (docs/VISUAL_QA.md), after it has chosen its options and started. */
  scriptMs: 70_000,
  /** One film: a slow runner needs 75 s before the end of the round, then the script. */
  limitMs: 150_000,
  /** Limit of Playwright for the same test, with the opening of the browser. */
  testMs: 180_000,
};
/** Server start, opening of the browsers and reports. */
const SPARE_SECONDS = 60;
/** What a report does before its own limit starts, and after it: the page opens, its record is written. */
const OPENING_SECONDS = 10;
/** No film starts later than this after the start of its step: the last one still ends within the limit of the step. */
export const LAST_FILM_MS = MINUTES.film * 60_000 - FILM.testMs - 30_000;

/** The label of a choice of the option `vue`. */
export type View = '2D' | '3D';
/** The languages of the site. The places of a story have one unit for each: with its whole check, they do not fit in one job. */
export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
/** What a job runs in one piece: the tests of one step for a game, or for one of its views. */
export interface Unit {
  step: Step;
  game: string;
  /** The short check, in place of the whole one. */
  short?: true;
  /** The places of a story, in this language, and nothing else of the game. */
  language?: Language;
  /** Null: every view of the game. */
  view: View | null;
  /** Seconds of each test. */
  tests: number[];
}

export const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** The whole check of a game, or only the short one. */
export function checkOf({ id: game, views, script, long, kept, once = [] }: GameShape, short = false): Unit {
  const { check, solid } = COST;
  const words = [COST.words, COST.words];
  if (short) return { step: 'check', game, short, view: null, tests: [COST.short.flat, ...(views > 1 ? [COST.short.solid] : []), ...words] };
  return { step: 'check', game, view: null, tests: [
    check.phone, check.desktop, ...(views > 1 ? [check.phone + solid.phone, check.desktop + solid.desktop] : []), ...(script ? [long ?? check.script] : []), ...(kept ? [kept, kept] : []), ...words, ...once,
  ] };
}

/** The places of a story, in each language: beside its check, whole or short. None for the other games. */
export const placesUnits = ({ id: game, places = 0 }: GameShape): Unit[] =>
  (places > 0 ? LANGUAGES.map((language): Unit => ({ step: 'check', game, language, view: null, tests: [...Array.from({ length: places }, () => COST.place), COST.bag, COST.second] })) : []);

/** What only reports, for each view of a game: the ergonomics checker, then the films. */
export function reportsOf({ id: game, views, script, long }: GameShape): Unit[] {
  const { solid, ergonomics, film } = COST;
  // With a long round, a film lasts until the script is cut, and the ergonomics checker until its own limit.
  const ending = long ? FILM.scriptMs / 1000 + 10 : script ? film.script : 0;
  const checker = long ? FILM.limitMs / 1000 + 5 : ergonomics;
  const own: (View | null)[] = views > 1 ? ['2D', '3D'] : [null];
  return [
    ...own.map((view): Unit => ({ step: 'ergonomics', game, view, tests: [!long && view === '3D' ? checker + solid.ergonomics : checker] })),
    ...own.map((view): Unit => ({ step: 'film', game, view, tests: [film.phone + ending, film.desktop, film.small + ending] })),
  ];
}

/** Time of tests that take `total` seconds together, and `longest` for the longest one. */
export const wallOf = (total: number, longest: number) => (total - longest) / WORKERS + longest;

/**
 * Longest time that each step can take: with tests given in turn to the free worker, the last one starts at the latest when the others
 * are shared evenly.
 */
export function stepSeconds(units: readonly Unit[]): Record<Step, number> {
  const wall = (step: Step) => {
    const own = units.filter((unit) => unit.step === step).flatMap(({ tests }) => tests);
    return wallOf(sum(own), Math.max(0, ...own));
  };
  return { check: wall('check'), ergonomics: wall('ergonomics'), film: wall('film') };
}

/** Longest time that a job plays, without its installation. */
export const playSeconds = (units: readonly Unit[]) => sum(Object.values(stepSeconds(units)));

/** The tests of a step on the slowest runner seen, in seconds: what a job keeps of them while games are dealt. */
export interface Load { total: number; longest: number; shortest: number }
export const NOTHING: Load = { total: 0, longest: 0, shortest: Infinity };
/** A report stops by itself at `FILM.limitMs`, and leaves the rest out: a slow runner makes it no longer. A game check has no such limit. */
const slowest = (step: Step, seconds: number) => (step === 'check' ? seconds * SLOW : Math.min(seconds * SLOW, FILM.limitMs / 1000 + OPENING_SECONDS));
export function add({ total, longest, shortest }: Load, { step, tests }: Unit): Load {
  const slow = tests.map((seconds) => slowest(step, seconds));
  return { total: total + sum(slow), longest: Math.max(longest, ...slow), shortest: Math.min(shortest, ...slow) };
}
/** Whether a step holds even on the slowest runner seen: it ends before its limit. For the films, the last one starts in time: it does when the others are shared evenly. */
export const holds = (step: Step, { total, longest, shortest }: Load) => total === 0 ||
  (step === 'film' ? (total - shortest) / WORKERS <= LAST_FILM_MS / 1000 - SPARE_SECONDS : wallOf(total, longest) <= MINUTES[step] * 60 - SPARE_SECONDS);
export const fits = (units: readonly Unit[]) => STEPS.every((step) => holds(step, units.filter((unit) => unit.step === step).reduce(add, NOTHING)));

/** Time of a whole run: each job goes to the first free place, after the installation. `pace` is 1 at the cost of the table. */
export function runSeconds(jobs: readonly { seconds: number }[], pace = 1): number {
  const places = Array.from({ length: PARALLEL }, () => 0);
  for (const { seconds } of jobs) {
    const first = places.indexOf(Math.min(...places));
    places[first] += SETUP_SECONDS + seconds * pace;
  }
  return AROUND_SECONDS + Math.max(...places);
}
