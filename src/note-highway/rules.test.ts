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
