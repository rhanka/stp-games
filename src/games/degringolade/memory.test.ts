import { beforeEach, expect, it, vi } from 'vitest';
import { bestOf, choiceOf, CHOICES, createTrace, keepChoices, KEY, saveBest } from './memory';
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
    store.set(KEY, `{"version":1,"best":{"paris/normal":${bad},"paris/nuit":null,"paris/fou":${JSON.stringify(good)}}}`);
    expect(bestOf('paris', 'normal'), wrong).toBeNull();
    expect(bestOf('paris', 'nuit')).toBeNull();
    expect(bestOf('paris', 'fou')).toEqual(good);
  }
});

it('forgets what it cannot read, and never stops a race', () => {
  store.set(KEY, '{"version":1,"best":{"paris/normal":{"time":"x"}}}');
  expect(bestOf('paris', 'normal')).toBeNull();
  store.set(KEY, '{');
  expect(bestOf('paris', 'normal')).toBeNull();
  vi.stubGlobal('localStorage', undefined);
  expect(bestOf('paris', 'normal')).toBeNull();
  expect(() => saveBest('paris', 'normal', { time: 1, kart: 'lame', pilot: 'nox', trace: '' })).not.toThrow();
});

it('keeps the form of 0.2.14: a version without the beach reads its Paris, and gives the beach back untouched', () => {
  const [paris, beach] = [{ time: 90, kart: 'lame', pilot: 'nox', trace: '000' }, { time: 88, kart: 'comete', pilot: 'remi', trace: '111' }] as const;
  // As 0.2.14 wrote it, to the letter.
  store.set(KEY, `{"version":1,"best":{"paris/normal":${JSON.stringify(paris)}}}`);
  saveBest('plage', 'normal', beach);
  expect(store.get(KEY)).toBe(`{"version":1,"best":{"paris/normal":${JSON.stringify(paris)},"plage/normal":${JSON.stringify(beach)}}}`);
  // Then a record in Paris, by the lines that have not changed since 0.2.14.
  saveBest('paris', 'normal', { ...paris, time: 80 });
  expect([bestOf('paris', 'normal')?.time, bestOf('plage', 'normal')]).toEqual([80, beach]);
});

it('keeps the times with the help apart from those without it', () => {
  store.clear();
  const [alone, helped] = [{ time: 80, kart: 'lame', pilot: 'nox', trace: '' }, { time: 70, kart: 'lame', pilot: 'nox', trace: '' }] as const;
  saveBest('paris', 'normal', alone);
  saveBest('paris', 'normal', helped, 3, 'helped');
  expect([bestOf('paris', 'normal'), bestOf('paris', 'normal', 3, 'helped')]).toEqual([alone, helped]);
  // The lists of before are those without help: their names have not changed.
  expect(Object.keys((JSON.parse(store.get(KEY)!) as { best: object }).best)).toEqual(['paris/normal', 'paris/normal+aide']);
  saveBest('paris', 'normal', { ...alone, time: 75 });
  expect(bestOf('paris', 'normal', 3, 'helped')).toEqual(helped);
});

it('keeps how the player drives beside the times, and takes the first way for one that is missing, unknown or damaged', () => {
  const [ways, helps] = [['pouce', 'boutons', 'expert'], ['oui', 'non']];
  const read = () => [choiceOf('conduite', ways), choiceOf('aide', helps)];
  store.clear();
  expect(read()).toEqual(['pouce', 'oui']);
  saveBest('paris', 'normal', { time: 80, kart: 'lame', pilot: 'nox', trace: '' });
  const times = store.get(KEY);
  keepChoices({ conduite: 'boutons', aide: 'non' });
  expect(read()).toEqual(['boutons', 'non']);
  for (const [text, both] of [
    ['{"version":1,"conduite":"expert"}', ['expert', 'oui']], ['{"version":1,"conduite":"volant","aide":"non"}', ['pouce', 'non']], ['{"version":1,"conduite":7,"aide":null}', ['pouce', 'oui']],
    ['{"version":2,"conduite":"expert","aide":"non"}', ['pouce', 'oui']], ['{', ['pouce', 'oui']], ['null', ['pouce', 'oui']], ['[]', ['pouce', 'oui']], ['7', ['pouce', 'oui']], ['', ['pouce', 'oui']],
  ] as const) {
    store.set(CHOICES, text);
    expect(read(), text).toEqual(both);
  }
  store.set(CHOICES, '{"version":1,"conduite":"pouce","aide":"oui","later":[1]}');
  keepChoices({ conduite: 'expert', aide: 'oui' });
  expect(JSON.parse(store.get(CHOICES)!)).toEqual({ version: 1, conduite: 'expert', aide: 'oui', later: [1] });
  expect(store.get(KEY)).toBe(times);
});

it('plays without a storage, or with one that is full or refused', () => {
  const refuse = () => { throw new Error('refused'); };
  for (const storage of [undefined, { getItem: refuse, setItem: refuse }, { getItem: () => null, setItem: refuse }]) {
    vi.stubGlobal('localStorage', storage);
    expect(() => keepChoices({ conduite: 'expert', aide: 'non' })).not.toThrow();
    expect(choiceOf('conduite', ['pouce', 'expert'])).toBe('pouce');
  }
});
