import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import {
  advance, AIR, changeOf, comingOf, type Event, heightOf, isMoment, jumpersOf, lateOf, LEVELS, type Level, MOMENT, notesOf, periodOf, resume, savedOf, start, starsFor, type State, touch, turnOf,
} from './rules';
import { PHRASE, TUNES } from './tunes';

/** Goes on for `seconds` in pictures of `dt`, and gives all that happened. */
function run(state: State, seconds: number, dt = 1 / 60): { state: State; events: Event[] } {
  const events: Event[] = [];
  let now = state;
  for (let left = seconds; left > 1e-9; left -= dt) {
    const step = advance(now, Math.min(dt, left));
    now = step.state;
    events.push(...step.events);
  }
  return { state: now, events };
}
const turning = (level: Level, stars: number[] = []): State => touch(start(level, stars)).state;
const kinds = (events: readonly Event[]) => events.map(({ kind }) => kind);

/** Plays a whole tune: a touch at `aim(pass)` for each turn, one after a trip. Gives the notes that were heard and the seconds that it took. */
function play(level: Level, stars: number[], aim: (pass: number) => number, dt = 1 / 60) {
  let state = turning(level, stars);
  const heard: number[] = [];
  let seconds = 0;
  const take = (events: readonly Event[]) => { for (const event of events) if (event.kind === 'note') heard.push(event.note); };
  while (state.step !== 'sung') {
    if (seconds > 600) throw new Error('never ends');
    if (state.step === 'wait') state = touch(state).state;
    const { pass, trips, note } = state;
    const at = aim(pass);
    while (state.step === 'turn' && state.trips === trips && state.time < at) {
      const step = advance(state, Math.min(dt, at - state.time + 1e-9));
      state = step.state;
      take(step.events);
      seconds += dt;
    }
    if (state.step !== 'turn') continue;
    if (state.trips === trips && state.note === note) {
      const step = touch(state);
      state = step.state;
      take(step.events);
    }
    while (state.step === 'turn' && state.trips === trips && state.note === note) {
      const step = advance(state, dt);
      state = step.state;
      take(step.events);
      seconds += dt;
    }
  }
  return { state, heard, seconds };
}

describe('the moment to jump', () => {
  /**
   * As on the page: the game is told of a touch between two pictures, and only knows the time of the first one. Seconds from the pass to the touches of the finger
   * that are jumps, with pictures of `dt`, wherever they fall.
   */
  const goodAt = (level: Level, dt: number) => {
    const good: number[] = [];
    for (let shift = 0; shift < 5; shift++) {
      let state = advance(turning(level), (shift / 5) * dt).state;
      while (state.step === 'turn') {
        for (const share of [0, 0.25, 0.5, 0.75, 0.999]) {
          const touched = touch(state, dt);
          if ([...touched.events, ...run(touched.state, 1.2, dt).events].some(({ kind }) => kind === 'note')) good.push(state.time + share * dt - state.pass);
        }
        state = advance(state, dt).state;
      }
    }
    return good.sort((a, b) => a - b);
  };

  it('is 600, 520 and 440 milliseconds wide', () => {
    expect(LEVELS.map((level) => Math.round((MOMENT[level].early + MOMENT[level].late) * 1000))).toEqual([600, 520, 440]);
  });

  it.each(LEVELS)('loses nothing of it at 15, 30, 60 and 144 pictures a second, at level %s', (level) => {
    const { early, late } = MOMENT[level];
    for (const pictures of [15, 30, 60, 144]) {
      const dt = 1 / pictures;
      const good = goodAt(level, dt);
      expect(good[0], `${pictures}`).toBeLessThanOrEqual(-early + dt / 4 + 1e-6);
      expect(good.at(-1)!, `${pictures}`).toBeGreaterThanOrEqual(late - dt / 4 - 1e-6);
      expect(good.at(-1)! - good[0], `${pictures}`).toBeGreaterThanOrEqual(early + late - dt / 4);
      // Nor does a slow screen give much more: one picture at each end.
      expect(good[0], `${pictures}`).toBeGreaterThanOrEqual(-early - dt - 1e-6);
      expect(good.at(-1)!, `${pictures}`).toBeLessThanOrEqual(late + dt + 1e-6);
      for (let i = 1; i < good.length; i++) expect(good[i] - good[i - 1], 'a hole in the moment').toBeLessThan(dt / 2);
    }
  });

  it('gives the note at the pass of the rope, on the beat, whether the touch is early or late', () => {
    for (const level of LEVELS) for (const at of [-0.2, -0.01, 0.01, MOMENT[level].late - 0.01]) {
      let state = turning(level);
      const { pass } = state;
      const heard: number[] = [];
      const take = (events: readonly Event[]) => { for (const { kind } of events) if (kind === 'pass') heard.push(state.time - pass); };
      const until = (time: number) => { while (state.time < time - 1e-9) { const step = advance(state, Math.min(0.01, time - state.time)); state = step.state; take(step.events); } };
      until(pass + at);
      const step = touch(state);
      state = step.state;
      expect(kinds(step.events)).not.toContain('pass');
      until(pass + 0.5);
      expect(heard, `${level} ${at}`).toHaveLength(1);
      expect(heard[0]).toBeGreaterThanOrEqual(0);
      expect(heard[0]).toBeLessThan(0.0101);
      // And the next rope is on the beat too.
      expect(state.pass - pass).toBeCloseTo(periodOf(level, 1));
    }
  });

  it('gives the same round for the same touches, however the time is cut', () => {
    const random = createRandom(4);
    for (const level of LEVELS) {
      const touches = Array.from({ length: 60 }, () => 0.2 + random() * 0.9);
      const go = (dt: number) => {
        let state = turning(level);
        const events: Event[] = [];
        for (const wait of touches) {
          const step = run(state, wait, dt);
          const after = touch(step.state);
          state = after.state;
          events.push(...step.events, ...after.events);
        }
        return { events, state };
      };
      const whole = go(10);
      for (const dt of [1 / 15, 1 / 60, 1 / 144]) {
        const other = go(dt);
        expect(other.events).toEqual(whole.events);
        expect(other.state.note).toBe(whole.state.note);
        expect(other.state.time).toBeCloseTo(whole.state.time, 6);
      }
    }
  });

  /** Whether the note of the rope that comes is won by a touch now, or already is. */
  const would = (state: State) => {
    const touched = touch(state);
    let now = touched.state;
    const events = [...touched.events];
    while (now.step === 'turn' && now.note === state.note) {
      const step = advance(now, 0.05);
      now = step.state;
      events.push(...step.events);
    }
    return events.some(({ kind }) => kind === 'note');
  };
  it.each(LEVELS)('is what the ground says, at level %s: it is lit exactly when a touch would do, after any jump over any note', (level) => {
    const { early, late } = MOMENT[level];
    let lit = 0;
    for (let tune = 0; tune < TUNES.length; tune++) for (const at of [-early + 0.01, -0.01, late - 0.01]) {
      let state = turning(level, Array.from({ length: tune }, () => 3));
      const count = notesOf(level, tune).length;
      for (let note = 0; note < count; note++) {
        const { pass } = state;
        while (state.step === 'turn' && state.time < pass + at - 1e-9) {
          expect(isMoment(state), `${tune} ${note} ${at} ${state.time - pass}`).toBe(would(state));
          if (isMoment(state)) lit++;
          state = advance(state, Math.min(0.0237, pass + at - state.time)).state;
        }
        state = touch(state).state;
        if (at < 0) {
          // Until the note is played.
          while (state.note === note) state = advance(state, 0.005).state;
        }
        expect([state.note, state.trips]).toEqual([note + 1, 0]);
      }
      expect(state.step).toBe('sung');
    }
    expect(lit).toBeGreaterThan(500);
  });
  it('stays dark for who has just jumped for nothing, until a touch would do again', () => {
    for (const level of LEVELS) for (let before = MOMENT[level].early + 0.01; before < 1.3; before += 0.0311) {
      const start = turning(level);
      let state = touch(advance(start, start.pass - before).state).state;
      while (state.step === 'turn') {
        expect(isMoment(state), `${level} ${before} ${state.time - state.pass}`).toBe(would(state));
        state = advance(state, 0.0137).state;
      }
    }
  });
  it('keeps a touch that comes in the air while the ground is lit: the next jump begins on landing', () => {
    let state = turning('difficile');
    // Up to the first of the notes that come two by two, each touch as late as it can be.
    const late = MOMENT.difficile.late - 0.01;
    while (state.note < 13) state = touch(advance(state, state.pass + late - state.time).state).state;
    const { jump, pass } = state;
    const lit = advance(state, pass - MOMENT.difficile.early + 0.001 - state.time).state;
    expect([isMoment(lit), heightOf(lit) > 0]).toEqual([true, true]);
    const kept = touch(lit);
    expect([kept.events, heightOf(kept.state)]).toEqual([[], heightOf(lit)]);
    const { state: after, events } = advance(kept.state, pass + 0.001 - lit.time);
    expect(kinds(events)).toEqual(['jump', 'pass', 'note']);
    expect(after.jump).toBeCloseTo(jump + AIR);
    expect(heightOf(after)).toBeGreaterThan(0.2);
  });
});

describe('a tune', () => {
  it.each(LEVELS)('is heard whole by who jumps in time, at level %s, and all the tunes follow', (level) => {
    let state = start(level);
    for (let tune = 0; tune < TUNES.length; tune++) {
      expect(jumpersOf(state)).toBe(tune + 1);
      const round = play(level, [...state.stars], (pass) => pass - 0.1);
      expect(round.heard).toEqual(notesOf(level, tune));
      expect(round.state.stars.at(-1)).toBe(3);
      state = touch(round.state).state;
      expect([state.tune, state.note, state.step]).toEqual([tune + 1, 0, tune + 1 < TUNES.length ? 'wait' : 'done']);
    }
    expect(touch(state)).toEqual({ state, events: [] });
  });

  it('is heard whole too by who misses often: each rope that stops goes on at the same note', () => {
    const random = createRandom(7);
    for (const level of LEVELS) {
      const { early, late } = MOMENT[level];
      const round = play(level, [], (pass) => pass + (random() < 0.3 ? late + 1 : -early + 0.02 + random() * (early + late - 0.04)));
      expect(round.heard).toEqual(notesOf(level, 0));
      expect(round.state.trips).toBeGreaterThan(4);
      expect(round.state.stars).toEqual([1]);
    }
  });

  it('waits for ever once the rope has touched the feet, and costs nothing meanwhile', () => {
    const { state, events } = run(turning('facile'), 300);
    expect(kinds(events)).toEqual(['comes', 'pass', 'trip']);
    expect([state.step, state.trips, state.note]).toEqual(['wait', 1, 0]);
    expect(run(turning('facile'), 2.2).events).toEqual([]);
  });

  it('lasts long enough for a sitting of five to ten minutes in all', () => {
    for (const level of LEVELS) {
      let seconds = 0;
      const stars: number[] = [];
      for (let tune = 0; tune < TUNES.length; tune++) {
        const round = play(level, stars, (pass) => pass);
        // The end of a tune, and the friend who comes in.
        seconds += round.seconds + 8;
        stars.push(3);
      }
      expect(seconds / 60, level).toBeGreaterThan(4.9);
      expect(seconds / 60, level).toBeLessThan(10);
    }
  });

  it('is of our own: eight notes a phrase, small steps, an end at home, and no phrase in two tunes', () => {
    const all = TUNES.flatMap(({ phrases }) => phrases.map((phrase) => phrase.join()));
    expect(new Set(all).size).toBe(all.length);
    TUNES.forEach(({ id, phrases }, tune) => {
      for (const phrase of phrases) expect(phrase, id).toHaveLength(PHRASE);
      for (const level of LEVELS) {
        const notes = notesOf(level, tune);
        expect(notes.every((note) => Number.isInteger(note) && note >= 0 && note <= 10)).toBe(true);
        expect(Math.max(...notes.slice(1).map((note, i) => Math.abs(note - notes[i]))), `${id} ${level}`).toBeLessThanOrEqual(5);
        expect(notes.at(-1)! % 5, `${id} ends`).toBe(0);
      }
    });
  });
});

describe('who does not jump in time', () => {
  /** Touches all the time, `pace` seconds apart. */
  const masher = (level: Level, pace: number) => {
    let state = turning(level);
    for (let i = 0; i < 20000 && state.step !== 'sung'; i++) state = advance(touch(state).state, pace).state;
    return state;
  };
  it('has the tune, and one star: to touch all the time is not to jump', () => {
    for (const level of LEVELS) for (const pace of [0.07, 0.13, 0.21]) {
      const state = masher(level, pace);
      expect(state.step, `${level} ${pace}`).toBe('sung');
      expect(state.stars, `${level} ${pace} ${state.trips}`).toEqual([1]);
    }
  });
  it('is waited for a little longer after two ropes at the same note, and the next note asks for the same as before', () => {
    let state = turning('difficile');
    const waits: number[] = [];
    for (let i = 0; i < 8; i++) {
      waits.push(lateOf(state));
      state = touch(run(state, 6).state).state;
    }
    expect(waits.map((wait) => Math.round(wait * 100))).toEqual([14, 14, 39, 64, 89, 114, 114, 114]);
    const slow = touch(advance(state, state.pass + 1).state);
    expect(kinds(slow.events)).toEqual(['jump', 'note']);
    expect(lateOf(slow.state)).toBe(MOMENT.difficile.late);
    // Down again before the next moment.
    expect(slow.state.pass - MOMENT.difficile.early).toBeGreaterThanOrEqual(slow.state.time + AIR - 1e-9);
  });
  it('gets a star more for each step towards the beat', () => {
    expect([0, 1, 2, 4, 5, 40].map(starsFor)).toEqual([3, 3, 2, 2, 1, 1]);
  });
});

describe('the rope', () => {
  it('keeps one pace at the easy level, and says each change one turn before at the others', () => {
    const changes = LEVELS.map((level) => {
      const state = turning(level);
      return notesOf(level, 0).filter((_, note) => changeOf({ ...state, note }) !== 0).length;
    });
    expect(changes[0]).toBe(0);
    expect(changes[1]).toBeGreaterThanOrEqual(3);
    expect(changes[2]).toBeGreaterThan(changes[1]);
    for (const level of LEVELS) for (let note = 0; note + 1 < notesOf(level, 0).length; note++) {
      expect(Math.sign(periodOf(level, note) - periodOf(level, note + 1))).toBe(changeOf({ ...turning(level), note }));
    }
  });

  it('is at the feet when it passes, over the heads half a turn before, and waits there for who is late', () => {
    const state = turning('facile');
    const at = (time: number) => turnOf({ ...state, time });
    const period = periodOf('facile', 0);
    expect(at(state.pass - period / 2)).toBeCloseTo(0.5);
    expect(at(state.pass - 0.001)).toBeGreaterThan(0.99);
    expect([at(state.pass), at(state.pass + 0.1)]).toEqual([1, 1]);
    expect(comingOf({ ...state, time: state.pass - period / 2 })).toBeCloseTo(0.5);
    expect([comingOf({ ...state, time: 0 }), comingOf({ ...state, time: state.pass + 0.1 })]).toEqual([0, 1]);
  });

  it('passes under feet that are off the ground, for a touch in the first half of the moment', () => {
    for (const level of LEVELS) for (const before of [0.05, 0.15, MOMENT[level].early - 0.001]) {
      const state = turning(level);
      const jumps = touch(advance(state, state.pass - before).state).state;
      expect(heightOf({ ...jumps, time: state.pass }), `${level} ${before}`).toBeGreaterThan(0.2);
    }
    expect(heightOf(start('facile'))).toBe(0);
  });
});

describe('a round that was left', () => {
  it('is kept after each tune, and goes on with the next one', () => {
    const { state } = play('moyen', [3, 1], (pass) => pass);
    expect(savedOf(state)).toBe('1|313.0.0.0');
    expect(resume('1|313.0.0.0')).toEqual(touch(state).state);
    expect(savedOf(start('facile'))).toBe('');
    // The result is still to be given.
    expect(resume(savedOf(start('facile', [1, 2, 3, 1, 2, 3])))).toEqual(start('facile', [1, 2, 3, 1, 2, 3]));
  });
  it('is kept at each note, and goes on at the same one: who leaves in the middle of a tune loses nothing', () => {
    const state = resume('0|.12.3.1')!;
    expect(state).toMatchObject({ level: 'facile', tune: 0, note: 12, trips: 3, again: 1, step: 'wait' });
    const turns = touch(state).state;
    const next = touch(advance(turns, turns.pass - turns.time).state).state;
    expect(savedOf(next)).toBe('0|.13.3.0');
  });
  it('keeps the rope that waits longer: who comes back is helped as before', () => {
    let state = turning('difficile');
    for (let i = 0; i < 4; i++) state = touch(run(state, 6).state).state;
    expect(lateOf(resume(savedOf(state))!)).toBe(lateOf(state));
    expect(lateOf(state)).toBeGreaterThan(MOMENT.difficile.late + 0.7);
  });
  it('is refused when it is damaged', () => {
    for (const text of ['', '1|', '3|1.0.0.0', '1|313.', '1|303.0.0.0', '1|123123.1.0.0', '1|123123.0.1.1', '1|1231231.0.0.0', '1|3 1.0.0.0', '1|3.99.0.0', '1|3.01.0.0', '1|3.4.0.1', '1|3.4', 'x']) expect(resume(text), text).toBeNull();
  });
});
