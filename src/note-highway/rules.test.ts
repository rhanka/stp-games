import { expect, it, vi } from 'vitest';
import { highway, LEVELS, type Note } from './rules';
import { tunes } from './scores';

const notes: Note[] = [
  { pitch: 60, lane: 0, label: 'C', at: 0, hold: 0 },
  { pitch: 62, lane: 1, label: 'D', at: 0.5, hold: 0 },
];

it('waits for each right lane in Learn mode without dropping notes', () => {
  const judge = vi.fn();
  const game = highway(notes, LEVELS[0], true, judge);
  expect(game.press(0, 0)).toBeUndefined();
  game.advance(20);
  expect(game.clock).toBe(0);
  expect(game.waiting).toBe(true);
  expect(game.press(1, 0)).toBeUndefined();
  game.advance(20);
  expect(game.press(0, 0)).toBe(notes[0]);
  game.advance(20);
  expect(game.clock).toBe(0.5);
  expect(game.press(1, 1)).toBe(notes[1]);
  expect(judge.mock.calls).toEqual([[notes[0], 'wrong'], [notes[0], 'hit'], [notes[1], 'hit']]);
  expect(game.misses).toBe(0);
});

it('narrows the timing windows across the three levels and clears missed notes', () => {
  for (const [index, level] of LEVELS.entries()) {
    const game = highway(notes, level, false, vi.fn());
    game.advance(2.15 - 0.20);
    expect(Boolean(game.press(0, 0))).toBe(index === 0);
    game.advance(2);
    expect(game.hits + game.misses).toBe(notes.length);
    expect(game.current).toBeUndefined();
  }
});

it('keeps eight playable charts with strictly increasing onsets and no overlapping voices', () => {
  expect(Object.keys(tunes)).toHaveLength(8);
  for (const { tones } of Object.values(tunes)) {
    expect(tones.length).toBeGreaterThanOrEqual(8);
    expect(tones[0].beat).toBe(0);
    for (const [i, tone] of tones.entries()) {
      expect(tone.pitch).toBeGreaterThanOrEqual(36);
      expect(tone.pitch).toBeLessThanOrEqual(91);
      expect(tone.beats).toBeGreaterThan(0);
      expect(tone.beat + tone.beats).toBeLessThanOrEqual(tones[i + 1]?.beat ?? Infinity);
    }
  }
});

it('scores a timed hold only after it finishes and gives a dropped practice hold another try', () => {
  const long = [{ ...notes[0], hold: 1 }];
  const timed = highway(long, LEVELS[0], false, vi.fn());
  timed.advance(2.15);
  timed.press(0, 0);
  timed.advance(0.5);
  expect(timed.hits).toBe(0);
  timed.release(0, false);
  timed.advance(0.12);
  expect(timed.misses).toBe(1);

  const learn = highway(long, LEVELS[0], true, vi.fn());
  learn.advance(4);
  learn.press(0, 0);
  learn.advance(0.5);
  learn.release(0, false);
  learn.advance(0.12);
  expect(learn.waiting).toBe(true);
  expect(learn.misses).toBe(0);
  learn.press(0, 1);
  learn.advance(1);
  expect(learn.hits).toBe(1);
});

it('leaves the next quick note playable when its predecessor was missed', () => {
  const quick = [notes[0], { ...notes[1], at: 0.12 }];
  const game = highway(quick, LEVELS[2], false, vi.fn(), true);
  game.advance(2.15);
  game.advance(0.12);
  expect(game.misses).toBe(1);
  expect(game.press(0, 0)).toBeUndefined();
  expect(game.wrongs).toBe(0);
  expect(game.press(2, 0)).toBeUndefined();
  expect(game.wrongs).toBe(1);
  expect(game.press(1, 0)).toBe(quick[1]);
});

it.each([true, false])('subtracts wrong lanes before the beat and during a hold (Learn: %s)', (learn) => {
  const chart = [{ ...notes[0], hold: 0.25 }, notes[1]];
  const game = highway(chart, LEVELS[0], learn, vi.fn(), true);
  game.press(1, 1);
  expect(game.score).toBe(0);
  game.advance(2.15);
  game.press(0, 0);
  game.press(1, 1);
  game.advance(0.5);
  game.press(1, 1);
  expect(game.hits).toBe(2);
  expect(game.wrongs).toBe(2);
  expect(game.misses).toBe(0);
  expect(game.score).toBe(0);
});

it('awards one fewer point for one wrong tap even after every note is hit', () => {
  const game = highway(notes, LEVELS[0], true, vi.fn(), true);
  game.advance(2.15);
  game.press(1, 1);
  game.press(0, 0);
  game.advance(0.5);
  game.press(1, 1);
  expect(game.hits).toBe(2);
  expect(game.score).toBe(1);
});
