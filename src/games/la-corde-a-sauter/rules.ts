/**
 * Two friends turn a rope and the others jump. Each jump in time plays the next note of a tune. Nothing is lost: a rope that touches the feet stops, waits for a
 * touch, and goes on at the same note. Nothing is drawn here, and all is counted in seconds, so that it is the same at any pace of pictures.
 */
import { PHRASE, TUNES } from './tunes';

export type Level = 'facile' | 'moyen' | 'difficile';
export const LEVELS: readonly Level[] = ['facile', 'moyen', 'difficile'];

/**
 * When a touch is a jump over the rope: from `early` seconds before it passes under the feet to `late` after. A child who learns to follow a beat is often late, and
 * touches when the rope is there: it then waits at the feet. The width does not depend on the pace of the rope, nor on that of the pictures.
 */
export const MOMENT: Readonly<Record<Level, { readonly early: number; readonly late: number }>> = {
  facile: { early: 0.42, late: 0.18 },
  moyen: { early: 0.36, late: 0.16 },
  difficile: { early: 0.3, late: 0.14 },
};
/** Seconds more that the rope waits at the feet for each time that it touched them at this very note, after the second one: nobody stays at a note for ever. */
const KINDER = 0.25;
const KINDEST = 1;
/** Seconds off the ground. */
export const AIR = 0.45;
/** Seconds after a jump for nothing, before another one: to touch all the time is not to jump in time. */
export const REST = 0.3;
/** Seconds of a turn of the rope, and how many of them before it comes under the feet for the first time. */
const PERIOD: Readonly<Record<Level, number>> = { facile: 1.35, moyen: 1.15, difficile: 1.05 };
export const LEAD = 2;
/** The pace of each phrase of a tune: the easy rope never changes it. */
const PACES: Readonly<Record<Level, readonly number[]>> = { facile: [1], moyen: [1, 1.2, 1, 0.85, 1], difficile: [1, 0.85, 1, 1.25, 0.85, 1] };
/** At the last level, the notes of a phrase that come quickly, two by two. */
const QUICK = [5, 6];
const QUICK_PERIOD = 0.75;

export interface State {
  readonly level: Level;
  /** Of the tunes; as many as there are once all are played. */
  readonly tune: number;
  /** Of the notes of this tune: the next one to be played. */
  readonly note: number;
  /** `wait`: the rope is still, a touch starts it. `sung`: the tune is over, a touch opens the next one. */
  readonly step: 'wait' | 'turn' | 'sung' | 'done';
  /** Seconds since this turning began. */
  readonly time: number;
  /** When the rope passes under the feet next. */
  readonly pass: number;
  /** When the last jump began, and whether it played a note. */
  readonly jump: number;
  readonly useful: boolean;
  /** Seconds before it when its touch may have come: see `touch`. */
  readonly slack: number;
  /** When the friends are down again, for a touch that came in the moment while they were still in the air: they jump again at once. */
  readonly landing: number | null;
  /** What was already said of the rope that comes: nothing, that it comes, or its note. */
  readonly told: 0 | 1 | 2;
  /** Ropes that touched the feet in this tune, and jumps in a row now. */
  readonly trips: number;
  /** Of them, those at this note. */
  readonly again: number;
  readonly run: number;
  /** For each tune that was played: one to three. */
  readonly stars: readonly number[];
}

const NOTES = LEVELS.map((_, level) => TUNES.map(({ phrases, form }): readonly number[] => form[level].flatMap((one) => phrases[one])));
/** The notes of a tune at this level, one after the other. */
export const notesOf = (level: Level, tune: number): readonly number[] => NOTES[LEVELS.indexOf(level)][tune];
/** Seconds between the note before this one and this one. */
export function periodOf(level: Level, note: number): number {
  if (level === 'difficile' && note >= PHRASE && QUICK.includes(note % PHRASE)) return QUICK_PERIOD;
  const paces = PACES[level];
  return PERIOD[level] * paces[Math.floor(note / PHRASE) % paces.length];
}
/** The rope will be quicker, or slower, at the next turn: 1, -1, or 0. The friends who turn it say so with their arms. */
export function changeOf({ level, tune, note, step }: State): -1 | 0 | 1 {
  if (step !== 'turn' || note + 1 >= notesOf(level, tune).length) return 0;
  const [now, next] = [periodOf(level, note), periodOf(level, note + 1)];
  return next < now ? 1 : next > now ? -1 : 0;
}

/** The friends who jump: one more for each tune, all of them at the last one. */
export const jumpersOf = ({ tune }: State): number => Math.min(tune, TUNES.length - 1) + 1;

const STILL = { step: 'wait', time: 0, pass: 0, jump: -Infinity, useful: true, slack: 0, landing: null, told: 0, run: 0 } as const;
/** How long the rope waits at the feet now. */
export const lateOf = ({ level, again }: State): number => MOMENT[level].late + Math.min(KINDEST, KINDER * Math.max(0, again - 1));
export const start = (level: Level, stars: readonly number[] = []): State =>
  ({ ...STILL, level, tune: stars.length, note: 0, trips: 0, again: 0, stars, step: stars.length < TUNES.length ? 'wait' : 'done' });

/** Three stars with one rope at the feet at most, two up to four, and one for the whole tune, however it went. */
export const starsFor = (trips: number): number => (trips <= 1 ? 3 : trips <= 4 ? 2 : 1);

/**
 * What has just happened, for the ears and for the eyes. `comes`: the moment to jump begins. `pass`: the rope is at the feet, and its note is to be heard now, on the
 * beat, also for who jumps a little later. `note`: the friends have jumped over it, and the note is theirs.
 */
export type Event = { readonly kind: 'pass' | 'note'; readonly note: number } | { readonly kind: 'comes' | 'jump' | 'trip' | 'sung' };
export interface Step { readonly state: State; readonly events: readonly Event[] }

/** The note is played, and the rope goes on for the next one, from the time when it passed and not from the touch: the beat stays. */
function played(state: State): Step {
  const { level, tune, note, time, pass, run, trips, stars } = state;
  const notes = notesOf(level, tune);
  const events: Event[] = [{ kind: 'note', note: notes[note] }];
  // Who was waited for longer than usual comes down before the next one.
  const from = time > pass + MOMENT[level].late ? time : pass;
  if (note + 1 < notes.length) return { state: { ...state, note: note + 1, pass: from + periodOf(level, note + 1), again: 0, run: run + 1, useful: true, told: 0 }, events };
  return { state: { ...state, note: note + 1, again: 0, run: run + 1, useful: true, step: 'sung', stars: [...stars, starsFor(trips)] }, events: [...events, { kind: 'sung' }] };
}

/** No jump can begin: the friends are in the air, or get their breath back after a jump for nothing. */
const isBusy = ({ time, jump, useful }: State): boolean => time < jump + AIR + (useful ? 0 : REST);

/** Whether a jump that began at `jump` is over the rope that passes at `pass`. */
const isOver = ({ level, jump, slack, pass }: State): boolean => jump >= pass - MOMENT[level].early - slack;

/**
 * `picture`: seconds that the last picture of the game took. A touch comes between two of them, and the game knows it at the time of the first one: up to one picture
 * too early. On a slow tablet the moment opens that much earlier, so that no part of it is lost.
 */
export function touch(state: State, picture = 0): Step {
  const { level, step, time, pass, jump, useful, note, tune } = state;
  if (step === 'done') return { state, events: [] };
  if (step === 'sung') return { state: { ...STILL, level, tune: tune + 1, note: 0, trips: 0, again: 0, stars: state.stars, step: tune + 1 < TUNES.length ? 'wait' : 'done' }, events: [] };
  if (step === 'wait') return { state: { ...state, ...STILL, step: 'turn', pass: LEAD * periodOf(level, note) }, events: [] };
  if (isBusy(state)) {
    // The ground is lit: this touch counts, and its jump begins on landing. The notes that come two by two stay quick.
    const kept = useful && state.landing === null && time >= pass - MOMENT[level].early - picture;
    return { state: kept ? { ...state, landing: jump + AIR } : state, events: [] };
  }
  const jumps: State = { ...state, jump: time, useful: false, slack: picture };
  const events: Event[] = [{ kind: 'jump' }];
  if (time < pass) return { state: jumps, events };
  const { state: after, events: more } = played(jumps);
  return { state: after, events: [...events, ...more] };
}

/** Time goes on. What happens in these seconds happens at its own time, not at the end of them. */
export function advance(state: State, seconds: number): Step {
  let now = state;
  const events: Event[] = [];
  const end = state.time + seconds;
  while (now.step === 'turn') {
    if (now.landing !== null) {
      if (now.landing > end) break;
      events.push({ kind: 'jump' });
      now = { ...now, jump: now.landing, useful: false, slack: 0, landing: null };
    }
    const { told, pass, level, tune, note } = now;
    const at = told === 0 ? pass - MOMENT[level].early : told === 1 ? pass : pass + lateOf(now);
    if (at > end) break;
    if (told === 0) {
      events.push({ kind: 'comes' });
      now = { ...now, told: 1 };
      continue;
    }
    if (told === 1) {
      events.push({ kind: 'pass', note: notesOf(level, tune)[note] });
      now = { ...now, told: 2 };
      if (!isOver(now)) continue;
    } else {
      events.push({ kind: 'trip' });
      return { state: { ...now, ...STILL, trips: now.trips + 1, again: now.again + 1 }, events };
    }
    const next = played({ ...now, time: Math.max(now.time, at) });
    events.push(...next.events);
    now = next.state;
  }
  return { state: { ...now, time: end }, events };
}

/** For the eyes ------------------------------------------------------------------------------------------------------- */

/** Where the rope is in its turn: 0 or 1 at the feet, one half over the heads. It waits at the feet for who is late. */
export function turnOf({ level, step, time, pass, note }: State): number {
  if (step !== 'turn') return 0;
  const period = periodOf(level, note);
  const left = (pass - time) / period;
  return left <= 0 ? 1 : 1 - (left % 1 || 1);
}
/** Whether a touch now is a jump over the rope, or one already is: the ground lights, which says it without any motion. It stays dark for who has just jumped for nothing. */
export const isMoment = (state: State): boolean =>
  state.step === 'turn' && state.time >= state.pass - MOMENT[state.level].early && state.time <= state.pass + lateOf(state) && (state.useful || isOver(state) || !isBusy(state));
/** From 0 to 1 while the rope comes, for an arc that fills where nothing may move: it is full when the rope is at the feet. */
export const comingOf = ({ level, step, time, pass, note }: State): number =>
  (step === 'turn' ? Math.min(1, Math.max(0, 1 - (pass - time) / periodOf(level, note))) : 0);
/** How high the friends are, from 0 to 1. */
export function heightOf({ time, jump }: State): number {
  const at = (time - jump) / AIR;
  return at >= 0 && at < 1 ? 4 * at * (1 - at) : 0;
}

/** A round that is kept: the level, the stars of the tunes that were played, then in the tune that goes on the notes, the ropes at the feet and those at this note, "1|323.12.3.1". */
export const savedOf = ({ level, stars, step, note, trips, again }: State): string => {
  const [notes, ropes, here] = step === 'sung' ? [0, 0, 0] : [note, Math.min(trips, 9), Math.min(again, 9)];
  return stars.length + notes + ropes === 0 ? '' : `${LEVELS.indexOf(level)}|${stars.join('')}.${notes}.${ropes}.${here}`;
};
export function resume(text: string): State | null {
  const found = /^([012])\|([123]{0,6})\.(\d|[1-9]\d)\.(\d)\.(\d)$/.exec(text);
  if (!found) return null;
  const [level, note, trips, again] = [LEVELS[Number(found[1])], Number(found[3]), Number(found[4]), Number(found[5])];
  const state = start(level, [...found[2]].map(Number));
  // All was played, and the player left before the result: it is still to be given.
  if (state.step === 'done') return note + trips + again === 0 ? state : null;
  return note < notesOf(level, state.tune).length && again <= trips ? { ...state, note, trips, again } : null;
}
