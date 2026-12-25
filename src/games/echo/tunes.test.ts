import { expect, it } from 'vitest';
import { hint, period, play, seat, start, type State, tick } from './rules';
import { paces, resume, save, tunes } from './tunes';

it('has sixty different contours even after renaming stones', () => {
  const contours = tunes.map(t => {
    const names = new Map<number, number>();
    expect(t.first).toBeLessThan(t.beats.length);
    for (const id of t.beats.flat()) expect(id >= 0 && id < t.stones).toBe(true);
    const shape = t.beats.map(b => b.map(id => {
      if (!names.has(id)) names.set(id, names.size);
      return names.get(id);
    }).join(''));
    expect(shape.some((v, i) => v === shape[i + 1] && v === shape[i + 2])).toBe(false);
    return shape.join('.');
  });
  expect(new Set(contours).size).toBe(60);
});

function listen(s: State) {
  while (s.phase !== 'answer') s = tick(s);
  return s;
}
it.each(paces)('answers every prefix at %s, with or without a break', pace => {
  let ticks = 0;
  tunes.forEach((tune, level) => {
    let s = start(tune, pace);
    for (let n = tune.first; n <= tune.beats.length; n++) {
      const heard = s;
      while (s.phase !== 'answer') {
        s = tick(s);
        if (++ticks > 180000) throw Error('time');
      }
      const calls = tune.beats.slice(0, n);
      if (tune.reverse) calls.reverse();
      if (tune.rotate) {
        const oldSeat = seat(heard, calls[0][0]);
        expect(play(s, (oldSeat - s.shift + tune.stones) % tune.stones).slower).toBe(true);
      }
      for (const [i, chord] of calls.entries()) {
        if (tune.rhythm && i) for (let j = 0; j < period(s); j++) { s = tick(s); ticks++; }
        expect(hint(s)).toEqual(chord);
        for (const id of chord) {
          expect(listen(resume(save(level, s))!.state)).toEqual({ ...s, time: 0 });
          s = play(s, id);
        }
      }
      expect(s.slower).toBe(false);
    }
    expect(s.phase).toBe('won');
  });
  expect(ticks / 60).toBeGreaterThan(900);
});
it('refuses broken saves', () => {
  for (const bad of ['', '1.60.0.2.0.0.0.9', '1.1.2.8.0.0.0.9', '1.0.0.2.0.1.2.9', '1.1.0.2.0.0.0.0']) expect(resume(bad)).toBeNull();
});
