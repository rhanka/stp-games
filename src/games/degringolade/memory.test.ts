import { beforeEach, expect, it, vi } from 'vitest';
import { ASIDE, bestOf, createTrace, KEY, saveBest } from './memory';
import { readTrace } from './ghost';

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

it('leaves what it does not understand where it is, and writes its own key alone', () => {
  const good = { time: 90, kart: 'lame', pilot: 'nox', trace: '000' } as const;
  // Damaged in part, unknown, and empty: as they are in the entry, to the letter.
  const kept = '"paris/normal":{"time":90,"kart":"avion","pilot":"nox","trace":"000"},"lune/fou":{"time":12,"more":[1,2]},"paris/nuit":null';
  store.set(KEY, `{"version":1,"best":{${kept}},"later":7}`);
  saveBest('plage', 'fou', good);
  expect(store.get(KEY)).toBe(`{"version":1,"best":{${kept},"plage/fou+":${JSON.stringify(good)}},"later":7}`);
  expect([bestOf('plage', 'fou'), bestOf('paris', 'normal', 3, 'before')]).toEqual([good, null]);
  // What a later version wrote is not ours to replace.
  const later = '{"version":2,"best":{}}';
  store.set(KEY, later);
  expect(saveBest('plage', 'fou', good)).toBeNull();
  expect([...store]).toEqual([[KEY, later]]);
});

it('never replaces a better time that another tab has written since', () => {
  const time = (seconds: number) => ({ time: seconds, kart: 'lame', pilot: 'nox', trace: '000' }) as const;
  // Both races began with no time at all: the quick one ends first.
  expect(saveBest('paris', 'fou', time(60))).toEqual(time(60));
  const written = store.get(KEY);
  expect(saveBest('paris', 'fou', time(75))).toEqual(time(60));
  expect(store.get(KEY)).toBe(written);
  expect(saveBest('paris', 'fou', time(59))).toEqual(time(59));
  expect(bestOf('paris', 'fou')?.time).toBe(59);
});

it('puts aside a text that nobody can read, once, and begins a new list', () => {
  const good = { time: 90, kart: 'lame', pilot: 'nox', trace: '000' } as const;
  for (const text of ['{', '', ' ', '7', 'null', '{"version":1,"best":[]}', '{"version":1}']) {
    store.clear();
    store.set(KEY, text);
    expect(bestOf('plage', 'fou')).toBeNull();
    expect([...store], 'reading writes nothing').toEqual([[KEY, text]]);
    expect(saveBest('plage', 'fou', good)).toBe(good);
    expect([bestOf('plage', 'fou'), store.get(ASIDE)]).toEqual([good, text]);
    // Broken again: the first one stays aside, and the records work.
    store.set(KEY, '{{');
    expect(saveBest('plage', 'fou', good)).toBe(good);
    expect([bestOf('plage', 'fou'), store.get(ASIDE)]).toEqual([good, text]);
  }
  // No room to put it aside: it is not replaced.
  store.clear();
  store.set(KEY, '{');
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: () => { throw new Error('full'); } });
  expect(saveBest('plage', 'fou', good)).toBeNull();
  expect([...store]).toEqual([[KEY, '{']]);
});

it('goes to the page of 0.2.65 and back: the old times and the new ones are there, beside a damaged one', () => {
  /** As 0.2.65 wrote a record, with all that it understood. */
  const former = (key: string, best: object) => {
    const all = Object.entries((JSON.parse(store.get(KEY)!) as { best: Record<string, { kart: string } | null> }).best).filter(([, one]) => one && ['lame', 'comete'].includes(one.kart));
    store.set(KEY, JSON.stringify({ version: 1, best: { ...Object.fromEntries(all), [key]: best } }));
  };
  const time = (seconds: number) => ({ time: seconds, kart: 'lame', pilot: 'nox', trace: '000' }) as const;
  store.set(KEY, `{"version":1,"best":{"paris/normal":${JSON.stringify(time(90))},"plage/normal":{"time":88,"kart":"avion"}}}`);
  saveBest('paris', 'normal', time(95));
  // The new page keeps the damaged one. The old page drops it with its first record, as it always did, and drops nothing else.
  expect(store.get(KEY)).toContain('"plage/normal":{"time":88,"kart":"avion"}');
  former('jungle/normal', time(70));
  saveBest('paris', 'fou', time(60));
  expect([bestOf('paris', 'normal', 3, 'before'), bestOf('paris', 'normal'), bestOf('jungle', 'normal', 3, 'before'), bestOf('paris', 'fou')]).toEqual([time(90), time(95), time(70), time(60)]);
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
  expect([bestOf('paris', 'normal')?.time, bestOf('paris', 'normal', 3, 'before'), bestOf('paris', 'normal', 1, 'before')]).toEqual([95, paris, short]);
  expect(bestOf('plage', 'normal', 3, 'before')).toBeNull();
});

it('keeps the times with the help apart from those without it', () => {
  store.clear();
  const [alone, helped] = [{ time: 80, kart: 'lame', pilot: 'nox', trace: '' }, { time: 70, kart: 'lame', pilot: 'nox', trace: '' }] as const;
  saveBest('paris', 'normal', alone);
  saveBest('paris', 'normal', helped, 3, 'helped');
  expect([bestOf('paris', 'normal'), bestOf('paris', 'normal', 3, 'helped'), bestOf('paris', 'normal', 3, 'before')]).toEqual([alone, helped, null]);
  expect(saveBest('paris', 'normal', { ...alone, time: 75 })?.time).toBe(75);
  expect(bestOf('paris', 'normal', 3, 'helped')).toEqual(helped);
});
