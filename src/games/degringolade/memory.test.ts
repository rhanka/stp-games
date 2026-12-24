import { beforeEach, expect, it, vi } from 'vitest';
import { bestOf, createTrace, KEY, readTrace, saveBest } from './memory';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
});

it('reads a race back where it was, within a hand', () => {
  const trace = createTrace();
  const at = (time: number) => ({ s: -40 + 41 * time, d: 5 * Math.sin(time), y: Math.max(0, 3 * Math.sin(time * 2)) });
  for (let i = 0; i < 60 * 100; i++) trace.step(i / 60, at(i / 60));
  const read = readTrace(trace.text);
  const mark = { s: 0, d: 0, y: 0 };
  for (let time = 3; time < 99; time += 1.7) {
    expect(read(mark, time)).toBe(true);
    expect(Math.abs(mark.s - at(time).s)).toBeLessThan(1);
    expect(Math.abs(mark.d - at(time).d)).toBeLessThan(0.3);
  }
  expect(read(mark, 101)).toBe(false);
  expect(JSON.stringify(trace.text).length).toBeLessThan(6000);
});

it('keeps one best race for each circuit and speed', () => {
  const best = { time: 90, kart: 'lame', pilot: 'nox', trace: 'abc' } as const;
  expect(bestOf('paris', 'normal')).toBeNull();
  saveBest('paris', 'normal', best);
  saveBest('paris', 'fou', { ...best, time: 80 });
  expect(bestOf('paris', 'normal')).toEqual(best);
  expect(bestOf('paris', 'fou')?.time).toBe(80);
  saveBest('paris', 'fou', { ...best, time: 30 }, 1);
  expect(bestOf('paris', 'fou')?.time).toBe(80);
  expect(bestOf('paris', 'fou', 1)?.time).toBe(30);
});

it('drops an entry with one wrong field, and keeps the others', () => {
  const good = { time: 90, kart: 'lame', pilot: 'nox', trace: '000' };
  for (const wrong of ['{"kart":"avion"}', '{"pilot":"personne"}', '{"kart":"toString"}', '{"time":1e999}', '{"time":-1}', '{"time":"9"}', '{"trace":"00"}', '{"trace":"0 0"}', '{"trace":7}']) {
    const bad = JSON.stringify(good).slice(0, -1) + ',' + wrong.slice(1);
    store.set(KEY, `{"version":1,"best":{"paris/normal+":${bad},"paris/nuit+":null,"paris/fou+":${JSON.stringify(good)}}}`);
    expect(bestOf('paris', 'normal'), wrong).toBeNull();
    expect(bestOf('paris', 'nuit')).toBeNull();
    expect(bestOf('paris', 'fou')).toEqual(good);
  }
});

it('forgets what it cannot read, and never stops a race', () => {
  store.set(KEY, '{"version":1,"best":{"paris/normal+":{"time":"x"}}}');
  expect(bestOf('paris', 'normal')).toBeNull();
  store.set(KEY, '{');
  expect(bestOf('paris', 'normal')).toBeNull();
  vi.stubGlobal('localStorage', undefined);
  expect(bestOf('paris', 'normal')).toBeNull();
  expect(() => saveBest('paris', 'normal', { time: 1, kart: 'lame', pilot: 'nox', trace: '' })).not.toThrow();
});

it('starts a new list for the race with a rival, and never touches a time of the race before', () => {
  const [paris, short, beach] = [{ time: 90, kart: 'lame', pilot: 'nox', trace: '000' }, { time: 31, kart: 'lame', pilot: 'nox', trace: '222' }, { time: 88, kart: 'comete', pilot: 'remi', trace: '111' }] as const;
  // As every version until 0.2.65 wrote it, to the letter.
  const old = `{"version":1,"best":{"paris/normal":${JSON.stringify(paris)},"paris/normal/1":${JSON.stringify(short)}`;
  store.set(KEY, `${old}}}`);
  expect(bestOf('paris', 'normal')).toBeNull();
  // Worse than the old one, and first of its list all the same.
  saveBest('paris', 'normal', { ...paris, time: 95 });
  saveBest('plage', 'normal', beach);
  expect(store.get(KEY)).toBe(`${old},"paris/normal+":${JSON.stringify({ ...paris, time: 95 })},"plage/normal+":${JSON.stringify(beach)}}}`);
  expect([bestOf('paris', 'normal')?.time, bestOf('paris', 'normal', 3, true), bestOf('paris', 'normal', 1, true)]).toEqual([95, paris, short]);
  expect(bestOf('plage', 'normal', 3, true)).toBeNull();
});
