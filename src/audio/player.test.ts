import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMixer, CUT, MAX_VOICES, PAUSE, type Voice } from './mixer';
import { AHEAD, createPlayer, type Player } from './player';
import { createSamples } from './samples';
import type { Piece } from './score';
import { createTestAudio, measure } from './testing';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** One melody note per beat, a drum that comes with the tension, and a bass. */
const section = { chords: 'C | C', lines: { melody: 'C5q D5 E5 F5 | G5q F5 E5 C5' } };
const demo: Piece = {
  id: 'demo', title: 'Démo', tempo: 120, beats: 4, key: 'C', mode: 'major', gain: 1,
  tracks: {
    lead: { instrument: 'marimba', gain: 1 },
    low: { instrument: 'bass', gain: 0.5, low: 'C2', pattern: '1q 5 1 5' },
    drum: { instrument: 'wood', gain: 0.5, beat: 'xxxx', from: 0.5 },
  },
  sections: { a: section }, opening: { section: 'a', melody: 'lead' }, form: [{ section: 'a', melody: 'lead' }], turns: [2],
  figures: { won: { chords: 'C', lines: { lead: 'C6w' } }, lost: { chords: 'C', lines: { lead: 'C5w' } }, done: { chords: 'C', lines: { lead: 'E5w' } } },
};
/** Notes that are held, others that ring, on both sides: every kind of node. */
const wide: Piece = {
  ...demo, id: 'wide', title: 'Large', tempo: 80, beats: 3, gain: 0.7,
  tracks: {
    lead: { instrument: 'piano', gain: 0.5, pan: 0.2 },
    high: { instrument: 'bells', gain: 0.2, pan: -0.3, low: 'C5', pattern: 'rq a c' },
    pad: { instrument: 'pad', gain: 0.12, pan: -0.2, low: 'G3', pattern: '[a b c]h.' },
    low: { instrument: 'bass', gain: 0.35, low: 'F2', pattern: '1h 5q' },
  },
  sections: { a: { chords: 'C | F | G | C', lines: { melody: 'G5q E5 C5 | A4q C5 F5 | D5q B4 G4 | C5h rq' } } },
  figures: { won: { chords: 'C', lines: { lead: 'C6h.' } }, lost: { chords: 'C', lines: { lead: 'C5h.' } }, done: { chords: 'C', lines: { lead: 'E5h.' } } },
};
const BEAT = 0.5;
const START = 0.05;

function setup(piece = demo, pushes: number[] = []) {
  const { context, audio } = createTestAudio();
  const mixer = createMixer(audio);
  const samples = createSamples(audio, {});
  const voices: Voice[] = [];
  const watched = {
    ...mixer,
    nextMusic: () => {
      const take = mixer.nextMusic();
      return { ...take, play: (voice: Voice) => { voices.push(voice); take.play(voice); }, push: (at: number, share: number) => { pushes.push(at); take.push(at, share); } };
    },
  };
  const player: Player = createPlayer(audio, watched, samples, piece);
  player.go();
  const wait = (seconds: number) => {
    for (let left = Math.round(seconds / 0.05); left > 0; left--) {
      context.run(0.05, true);
      vi.advanceTimersByTime(50);
    }
  };
  /** Beats, from the start of the music. */
  const beats = (from = 0) => voices.slice(from).map(({ at }) => (at - START) / BEAT);
  /** What the engine does for a pause. */
  const pause = (seconds = PAUSE) => {
    player.rest();
    mixer.hush(seconds);
  };
  return { context, mixer, voices, player, wait, beats, pause };
}

const isDrum = ({ length }: Voice) => length === undefined;
const onBeat = (beat: number) => Math.abs(beat - Math.round(beat)) < 1e-6;

it('plays each note once, on time, a little ahead of the clock', () => {
  const { voices, wait, beats, context, player } = setup();
  expect(Math.max(...voices.map(({ at }) => at))).toBeLessThan(AHEAD + BEAT);
  wait(4);
  const tunes = voices.filter(({ level }) => level > 0.5).map(({ at }) => (at - START) / BEAT);
  tunes.forEach((beat, index) => expect(beat).toBeCloseTo(index, 6));
  expect(tunes.length).toBeGreaterThanOrEqual(8);
  expect(voices.every(({ at }) => at <= context.currentTime + AHEAD + BEAT)).toBe(true);
  expect(beats().every(onBeat)).toBe(true);
  expect(player.transpose).toBe(2); // the form is written in the next key
});

it('takes the tension of the game at the next beat', () => {
  const { voices, wait, player, context } = setup();
  wait(0.8);
  expect(voices.some(isDrum)).toBe(false);
  const asked = context.currentTime;
  player.tension = 0.6;
  wait(1.5);
  const drums = voices.filter(isDrum).map(({ at }) => at);
  expect(drums[0]).toBeGreaterThan(asked);
  expect(drums[0]).toBeLessThan(asked + AHEAD + BEAT * 1.2);
  expect(drums.every((at) => onBeat((at - START) / BEAT))).toBe(true);
});

/** A game that acts on a beat, with its own clock: `late` seconds behind the context, and `rate` times as fast. */
const follows = (late = 0, rate = 1, tempo = 120, latency = 0) => {
  const made = setup({ ...demo, rush: 0.5 });
  Object.assign(made.context, { outputLatency: latency });
  made.pause();
  const first = made.voices.length;
  const clock = { base: made.context.currentTime + late, from: made.context.currentTime };
  const pulse = { tempo, now: () => ((made.context.currentTime - clock.from) * rate + clock.from - clock.base) * tempo / 60 };
  made.player.pulse = pulse;
  made.player.go();
  /** Seconds between each note that is heard and the nearest beat of the game. */
  const gaps = (from = first) => made.voices.slice(from).filter(({ level }) => level > 0.5).map(({ at }) => {
    const place = pulse.now() + ((at + latency - made.context.currentTime) * rate * tempo) / 60;
    return ((place - Math.round(place)) * 60) / tempo;
  });
  return { ...made, pulse, gaps, first, clock };
};

it.each([0, 0.13, 0.31, 0.47])('starts with a beat of the game, whatever its clock says: %s s', (late) => {
  const { wait, gaps, player } = follows(late);
  wait(6);
  expect(Math.max(...gaps().map(Math.abs))).toBeLessThan(0.002);
  // The place in the bar is that of the game, and it is heard: both say the same.
  expect(player.heard).toMatchObject({ beats: 4 });
});

it('takes the time that the device needs to be heard into account', () => {
  const { wait, player, pulse, gaps } = follows(0.2, 1, 120, 0.18);
  wait(5);
  expect(Math.max(...gaps().map(Math.abs))).toBeLessThan(0.002);
  const { place } = player.heard!;
  const now = ((pulse.now() % 4) + 4) % 4;
  expect(Math.abs(((place - now + 6) % 4) - 2)).toBeLessThan(0.02);
});

it('comes back to the beat of a game that has slowed down, little by little, and at its tempo whatever the tension', () => {
  const { voices, wait, gaps, player, first } = follows(0, 0.99, 132);
  player.tension = 1;
  wait(20);
  const from = voices.length;
  wait(6);
  expect(Math.max(...gaps(from).map(Math.abs))).toBeLessThan(0.03);
  const times = voices.slice(first).filter(({ level }) => level > 0.5).map(({ at }) => at);
  times.slice(1).forEach((at, i) => expect(Math.abs(at - times[i] - 60 / 132)).toBeLessThan((60 / 132) * 0.031));
});

it('jumps once with a game that was stuck', () => {
  const { voices, wait, gaps, clock, player, pulse } = follows();
  wait(4);
  clock.base += 0.65; // a beat and a part of one
  wait(3);
  const from = voices.length;
  wait(3);
  expect(Math.max(...gaps(from).map(Math.abs))).toBeLessThan(0.002);
  // The first beat of its bar is again that of the game.
  expect(player.heard!.place).toBeCloseTo(pulse.now() % 4, 1);
});

it.each([0.3, 0.9, 1.4, 2.3, 3.6, 5.2])('never plays again what has been heard when the page itself was stuck: %s s', (stuck) => {
  for (const before of [1.2, 2.7, 3.4, 5.1]) {
    const { voices, wait, player, pulse, context, first } = follows();
    wait(before);
    const from = voices.length;
    const last = voices.slice(first).filter(({ level }) => level > 0.5).length;
    context.run(stuck, true); // the clock of the sound goes on, no timer runs
    wait(3);
    // The melody of the demo has eight notes, all of them on a beat: it goes on forward, at the place of the game in its bar.
    expect(player.heard!.place).toBeCloseTo(pulse.now() % 4, 1);
    const tune = voices.slice(first).filter(({ level }) => level > 0.5);
    const keys = (list: Voice[]) => list.map(({ buffer, rate }) => `${buffer.length} ${rate.toFixed(4)}`);
    const whole = follows();
    whole.wait(20);
    const all = keys(whole.voices.slice(whole.first).filter(({ level }) => level > 0.5));
    const rest = keys(tune.slice(last));
    // At most one bar is left out, and nothing comes back.
    const skipped = [0, 1, 2, 3].filter((skip) => rest.every((key, i) => key === all[last + skip + i]));
    expect(skipped.length, `${before} s, then ${stuck} s`).toBeGreaterThan(0);
    expect(voices.length).toBeGreaterThan(from);
  }
});

it.each([['a clock that is not a number', 120, NaN], ['an endless one', 120, Infinity], ['no tempo', NaN, 1], ['a tempo of zero', 0, 1], ['a tempo that goes back', -120, 1], ['a tempo without end', Infinity, 1]])('goes on at its own tempo with %s', (_, tempo, now) => {
  const { player, voices, wait, beats } = setup();
  player.pulse = { tempo, now: () => now };
  wait(3);
  expect(beats().every((beat) => onBeat(beat * 2))).toBe(true);
  expect(voices.length).toBeGreaterThan(8);
  const { tempo: heard, place } = player.heard!;
  expect(heard).toBe(120);
  wait(0.5);
  expect(player.heard!.place).not.toBeCloseTo(place, 1);
});

it('waits at the next beat while it is late, and never goes back inside a bar', () => {
  const { player, wait, context } = setup();
  wait(1.8);
  const { place } = player.heard!;
  expect(place).toBeGreaterThan(3);
  context.run(3, true);
  expect(player.heard!.place).toBeGreaterThanOrEqual(place);
  expect(Number.isInteger(player.heard!.place)).toBe(true);
});

it('meets at the next beat a clock that has gone back, that of a game made again during its round', () => {
  const { voices, wait, context, player } = follows();
  wait(5.3);
  const [from, at] = [voices.length, context.currentTime];
  const again = { tempo: 120, now: () => ((context.currentTime - at) * 120) / 60 };
  player.pulse = again;
  wait(0.6);
  // Before the bar that was heard is over: its place is already the new one.
  expect(player.heard!.place).toBeCloseTo(again.now() % 4, 1);
  wait(0.9);
  const late = voices.slice(from).filter(({ level }) => level > 0.5).map((voice) => (voice.at - at) * 2);
  expect(late.length).toBeGreaterThan(1);
  for (const place of late) expect(Math.abs(place - Math.round(place))).toBeLessThan(0.005);
  expect(player.heard!.place).toBeCloseTo(again.now() % 4, 1);
});

it('says what is heard only while it is', () => {
  const { wait, player, pause } = setup();
  expect(player.heard).toBeNull();
  wait(0.3);
  expect(player.heard).toMatchObject({ tempo: 120, beats: 4 });
  expect(player.heard!.place).toBeCloseTo(0.5, 1);
  pause();
  expect(player.heard).toBeNull();
  player.go();
  wait(0.5);
  expect(player.heard).not.toBeNull();
  player.finish('won');
  expect(player.heard).toBeNull();
});

it('is silent in a pause, runs no timer there, and goes on from the start of the bar', () => {
  const { voices, wait, player, context, pause } = setup();
  wait(3.4); // beat 6 of 8, in the second bar
  expect(vi.getTimerCount()).toBe(1);
  pause();
  expect(vi.getTimerCount()).toBe(0);
  const before = voices.length;
  context.run(PAUSE, true);
  expect(context.sources.size).toBe(0);
  const [silent] = context.run(5);
  expect(measure(silent).peak).toBe(0);
  expect(voices.length).toBe(before);
  const back = context.currentTime;
  player.go();
  player.go(); // only one music
  expect(vi.getTimerCount()).toBe(1);
  wait(1.5);
  const tune = voices.slice(before).filter(({ level }) => level > 0.5);
  expect(tune[0].at).toBeCloseTo(back + START, 6);
  // The second bar again: G5, then F5.
  const second = voices.filter(({ level }) => level > 0.5)[4];
  expect(tune[0].buffer).toBe(second.buffer);
  expect(tune[0].rate).toBe(second.rate);
});

it('leaves no node behind after many pauses, cuts and rounds, also when the context has stopped first', () => {
  const { context, mixer, wait, player, pause } = setup(wide);
  const effect = () => mixer.effects.play({ buffer: createSamples(context as never, {}).note('bells', 72).buffer, at: context.currentTime, level: 0.1, rate: 1, pan: 0.3 });
  pause();
  wait(1);
  const before = context.nodes;
  for (let i = 0; i < 12; i++) {
    player.go();
    effect();
    wait(1.2);
    if (i % 3 === 2) context.state = i % 2 ? 'interrupted' : 'suspended';
    pause(i % 2 ? CUT : PAUSE);
    if (i % 3 === 2) expect(context.nodes).toBe(before);
    context.state = 'running';
    wait(0.5);
  }
  expect(context.nodes).toBe(before);
  // A round that ends leaves nothing either.
  for (let i = 0; i < 5; i++) {
    const next = createPlayer(context as never, mixer, createSamples(context as never, {}), demo);
    next.go();
    wait(1);
    next.finish('won');
    wait(6);
  }
  expect(context.nodes).toBe(before);
  expect(context.sources.size).toBe(0);
});

describe('at the end', () => {
  it('plays a short figure from the next beat, then nothing', () => {
    const { voices, wait, player, mixer, context } = setup();
    wait(1.3);
    const before = voices.length;
    player.finish('won');
    player.finish('lost'); // only one end
    const figure = voices.slice(before);
    expect(figure).toHaveLength(1);
    expect(onBeat((figure[0].at - START) / BEAT)).toBe(true);
    expect(figure[0].at - context.currentTime).toBeLessThan(AHEAD + BEAT);
    wait(6);
    expect(voices.length).toBe(before + 1);
    expect(mixer.voices).toBe(0);
    expect(context.sources.size).toBe(0);
  });

  it('plays its figure at the pace of the clock that it follows', () => {
    const lengths = [120, 90].map((tempo) => {
      const { voices, wait, context, player } = setup(wide);
      player.pulse = { tempo, now: () => (context.currentTime * tempo) / 60 };
      wait(3);
      const before = voices.length;
      player.finish('won');
      return voices[before].length!;
    });
    expect(lengths[1] / lengths[0]).toBeCloseTo(120 / 90, 6);
  });

  it('fades when the round is left', () => {
    const { voices, wait, player, mixer, context } = setup();
    wait(1.3);
    player.close();
    const before = voices.length;
    wait(1.5);
    expect(voices.length).toBe(before);
    expect(mixer.voices).toBe(0);
    expect(context.sources.size).toBe(0);
  });
});

it('goes on from now after the page was busy, instead of playing the late notes together', () => {
  const { voices, context } = setup();
  const before = voices.length;
  context.run(3, true);
  vi.advanceTimersByTime(60);
  const late = voices.slice(before);
  expect(late.every(({ at }) => at >= context.currentTime)).toBe(true);
  expect(late.length).toBeLessThanOrEqual(4);
});

it('never plays more sounds together than a phone can bear', () => {
  const { context, audio } = createTestAudio();
  const mixer = createMixer(audio);
  const buffer = createSamples(audio, {}).note('bells', 72).buffer;
  for (let i = 0; i < MAX_VOICES + 20; i++) mixer.effects.play({ buffer, at: 0, level: 0.1, rate: 1 });
  expect(mixer.voices).toBe(MAX_VOICES);
  context.run(3, true);
  expect(mixer.voices).toBe(0);
});

it('stops everything in a few hundredths of a second, without a click', () => {
  const { context, mixer, wait, voices, pause } = setup(wide);
  wait(3);
  expect(voices.length).toBeGreaterThan(0);
  const [before] = context.run(0.1);
  expect(measure(before).peak).toBeGreaterThan(0.01);
  pause(CUT);
  const [after] = context.run(0.05);
  expect(mixer.voices).toBe(0);
  const steps = (samples: Float32Array) => samples.reduce((most, value, i) => Math.max(most, i ? Math.abs(value - samples[i - 1]) : 0), 0);
  expect(steps(after)).toBeLessThanOrEqual(steps(before) * 1.5);
  expect(measure(after.subarray(after.length / 2)).peak).toBeLessThan(0.001);
  expect(context.sources.size).toBe(0);
  expect(measure(context.run(1)[0]).peak).toBe(0);
});

it('climbs once for the last lap: at the next bar, by a short step, then higher until the end', () => {
  const { voices, player, wait } = setup({ ...demo, turns: [0], rise: { from: 0.9, step: { section: 'b', melody: 'lead' }, up: 2, then: 0 }, sections: { a: section, b: { chords: 'G', lines: { melody: 'G5w' } } } });
  wait(4.6); // the opening, then one beat
  player.tension = 1;
  wait(6);
  player.tension = 0;
  wait(1);
  player.tension = 1;
  wait(6);
  const lead = voices.filter(({ level }) => level > 0.5);
  const climb = lead.findIndex(({ at }, i) => i > 0 && at - lead[i - 1].at > BEAT * 3);
  expect((lead[climb - 1].at - START) / BEAT).toBeCloseTo(12, 6); // the bar that had begun is finished
  expect(lead.filter(({ at }, i) => i > 0 && at - lead[i - 1].at > BEAT * 2)).toHaveLength(1);
  expect(player.transpose).toBe(2);
});

it('sends an echo to the other side, and lowers what yields at each hit of the kick', () => {
  const pushes: number[] = [];
  const { voices, wait } = setup({
    ...demo,
    tracks: { lead: { instrument: 'marimba', gain: 1, pan: 0.5, echo: [0.75, 0.4] }, low: { ...demo.tracks.low, yields: true }, drum: { instrument: 'punch', gain: 0.5, beat: 'x...', push: 0.5 } },
  }, pushes);
  wait(3);
  const [first, echo] = [0.5, -0.5].map((side) => voices.filter(({ pan }) => pan === side)[0]);
  expect((echo.at - first.at) / BEAT).toBeCloseTo(0.75, 6);
  expect(echo.level / first.level).toBeCloseTo(0.4, 6);
  expect(voices.filter(({ yields }) => yields).length).toBeGreaterThan(3);
  expect(pushes.slice(0, 2).map((at) => Math.round((at - START) / BEAT))).toEqual([0, 4]);
});

it('has tracks for a moment apart: some are heard at full tension only, others never then', () => {
  const { voices, player, wait } = setup({
    ...demo,
    tracks: { ...demo.tracks, low: { ...demo.tracks.low, aloft: true }, drum: { instrument: 'wood', gain: 0.5, beat: 'xxxx', aloft: false } },
  });
  const perBeat = () => {
    const from = voices.length;
    wait(4);
    const heard = voices.slice(from);
    const beats = new Set(heard.map(({ at }) => at)).size;
    return [heard.length / beats, heard.filter(isDrum).length / beats];
  };
  expect(perBeat()).toEqual([2, 1]); // the lead and the drum
  player.tension = 1;
  expect(perBeat()).toEqual([2, 0]); // the lead and the bass
  player.tension = 0.9;
  expect(perBeat()).toEqual([2, 1]);
});
