import { expect, it } from 'vitest';
import { hint, LEAD, onBeat, period, play, replay, seat, singing, start, type State, tick, type Tune, undo } from './rules';

const tune: Tune = { beats: [[1], [1], [2]], first: 2, stones: 4, reverse: false, rotate: false, rhythm: false, period: 72 };
function wait(s: State, ticks: number) {
  for (let i = 0; i < ticks; i++) s = tick(s);
  return s;
}
function listen(s: State) {
  while (s.phase === 'listen' || s.phase === 'move') s = tick(s);
  return s;
}
it('accepts fast repeats, grows by one and stops at the last note', () => {
  const s = listen(start(tune, 'river'));
  expect(play(s, -1)).toBe(s);
  const grown = play(play(s, 1), 1);
  expect(grown).toMatchObject({ length: 3, phase: 'listen', count: 0 });
  const end = [1, 1, 2].reduce(play, listen(grown));
  expect(end.phase).toBe('won');
  expect(play(tick(end), 1)).toBe(end);
});
it('never queues a practice note, even in the last tick of the crossing', () => {
  let s = start({ ...tune, rotate: true }, 'slow');
  expect(period(s)).toBe(120);
  expect(singing(wait(s, LEAD))).toEqual([1]);
  while (s.phase !== 'answer') {
    expect(play(s, 1)).toBe(s);
    s = tick(s);
  }
  expect([s.count, seat(s, 1)]).toEqual([0, 2]);
});
it('keeps the prefix through any number of retries and plays it slower', () => {
  let s = listen(start(tune, 'quick'));
  for (let i = 0; i < 5; i++) {
    s = play(play(s, 1), 3);
    expect(s).toMatchObject({ phase: 'listen', count: 0, length: 2 });
    expect(period(s)).toBeGreaterThan(60);
    s = listen(s);
  }
  expect(undo(play(s, 1))).toEqual(s);
  expect(replay(s).slower).toBe(true);
});
it('takes both halves once in either order, backwards', () => {
  const s = listen(start({ ...tune, reverse: true, beats: [[2], [0, 3]] }, 'river'));
  for (const id of [0, 3]) {
    const half = play(s, id);
    expect(hint(half)).toEqual([3 - id]);
    expect(undo(half)).toEqual(s);
    expect(play(half, id)).toBe(half);
    expect(play(play(half, 3 - id), 2).phase).toBe('won');
  }
});
it('ignores a double-tap of the stone just played', () => {
  const first = play(listen(start({ ...tune, beats: [[0], [2]] }, 'river')), 0);
  expect(play(first, 0)).toBe(first);
});
it('keeps the slower pace when the phrase grows after a miss', () => {
  const missed = listen(play(listen(start(tune, 'quick')), 3));
  expect(play(play(missed, 1), 1)).toMatchObject({ length: 3, slower: true });
});
it('waits for the first beat, accepts both edges, ignores early presses and replays missed beats', () => {
  const s = play(wait(listen(start({ ...tune, rhythm: true }, 'quick')), 600), 1);
  for (const t of [38, 39, 60, 81, 82]) {
    const at = wait(s, t);
    if (t <= 81) expect(onBeat(at)).toBe(t >= 39);
    if (t === 38) expect(play(at, 1)).toBe(at);
    else expect(play(at, 1).slower).toBe(t > 81);
  }
});
