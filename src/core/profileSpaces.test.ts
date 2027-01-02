import { readdirSync } from 'node:fs';
import { signal } from '@preact/signals';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { GameInstance } from './contract';
import release from './testing/profile-spaces-0.2.181.json';

const gridGames = ['le-code-des-coquillages', 'les-bassins', 'les-toits-en-vue', 'tableau-cache', 'un-chat-par-jardin', 'une-cabane-par-arbre'] as const;
const tileGames = ['bloc-qui-roule', 'bonne-nuit-la-maison', 'caisses-au-quai', 'dernier-pion', 'la-barque-coincee', 'sur-la-glace'] as const;

function tab(local: Record<string, string>, slot = '', debug = !!slot) {
  const storage = (entries: Record<string, string>) => Object.assign(entries, {
    getItem: (key: string) => Object.hasOwn(entries, key) ? entries[key] : null,
    setItem: (key: string, text: string) => { entries[key] = text; },
    removeItem: (key: string) => { delete entries[key]; },
  }) as unknown as Storage;
  const localStorage = storage(local);
  const sessionStorage = storage(slot ? { 'stp-games.active-slot': slot } : {});
  const window = Object.assign(new EventTarget(), { localStorage, sessionStorage, scrollY: 0 });
  vi.stubGlobal('window', window);
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('sessionStorage', sessionStorage);
  const reload = vi.fn();
  vi.stubGlobal('location', { search: debug ? '?debug=spaces' : '', reload });
  return { window, localStorage, sessionStorage, reload };
}

const bytes = (entries: Record<string, unknown> | Storage) =>
  Object.fromEntries(Object.entries(entries).filter(([, value]) => typeof value === 'string'));

function round() {
  const saves = signal('');
  const game: GameInstance = {
    saves, score: signal(null), status: signal(''), outcome: signal(null),
    input() {}, update() {}, render() {}, dispose() {},
  };
  return { saves, game, state: signal({ phase: 'playing' as const, game }), options: () => ({}) };
}

async function hearOpening() {
  const { language } = await import('./i18n');
  class Utterance { onstart?: () => void }
  Object.assign(window, { speechSynthesis: { getVoices: () => [{ lang: language, localService: true }], speak: (line: Utterance) => line.onstart?.(), cancel() {} } });
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  const { createVoice } = await import('../voice/voice');
  const { state, game } = round();
  const sessionState = signal<{ phase: 'idle' } | typeof state.value>({ phase: 'idle' });
  const voice = createVoice({
    id: 'ecris-et-hop', start: { fr: ['Lis.'], en: ['Read.'] }, allowed: signal(true), lower() {},
    session: { state: sessionState, round: () => 1 },
  });
  window.dispatchEvent(Object.assign(new Event('click'), { detail: 1 }));
  sessionState.value = { phase: 'playing', game };
  voice.dispose();
}

async function writers(amount: number) {
  const { saved } = await import('../shell/saved');
  const { results } = await import('../shell/results/store');
  const { learning } = await import('../shell/learning/store');
  const { opinionsDraft } = await import('../opinions/draft');
  const { ratings } = await import('../shell/ratings/store');
  const { preferences } = await import('../shell/catalogue/preferences');
  const { keepAge } = await import('../shell/keptAge');
  const { keepPlace } = await import('../shell/catalogue/place');
  const { store: cube } = await import('../games/cube/store');
  const { store: chess } = await import('../games/echecs/store');
  const { LESSON_IDS } = await import('../games/echecs/lessons');
  const { saveBest, keepChoices } = await import('../games/degringolade/memory');
  const { memory } = await import('../games/ecris-et-hop/memory');
  const { progress } = await import('../games/petit-saut/progress');
  const { nothing, save } = await import('../games/poudre-d-escampette/progress');
  const { createProgress } = await import('../grids/progress');
  const { createStore } = await import('../tiles/store');
  const { profileStore } = await import('./storage');
  saved.keepRound('bocaux-de-sable', { position: 'v1/left', options: { niveau: '1' }, at: amount });
  saved.keepRound('doublons', { position: 'left', options: {}, at: amount });
  saved.keepProgress('doublons', String(amount));
  saved.keepRung('bocaux-de-sable', String(amount));
  results.put('flipper', 'a', '', { best: amount, won: true, stars: 2 });
  learning.give(amount);
  opinionsDraft.setDraft('doublons', { stars: 3, text: String(amount) });
  ratings.put('doublons', { stars: 4, comment: String(amount) });
  preferences.markPlayed('doublons', amount);
  keepAge('11-14');
  keepPlace();
  await hearOpening();
  cube.beat('facile', { time: amount, turns: 10 });
  chess.keep(LESSON_IDS[0], amount);
  saveBest('piste', 'normal', { time: amount, kart: 'lame', pilot: 'nox', trace: '000' });
  keepChoices({ conduite: String(amount), aide: 'non' });
  memory.add(String(amount), ['1', '2', '3']);
  progress.add({ world: 'jardin', row: amount, lanterns: amount });
  progress.change(0);
  save({ ...nothing(), stars: { moufles: amount } });
  for (const id of gridGames) createProgress(id, profileStore, () => 0).leave({ grid: 'facile/0', values: [amount], without: [], helped: false, at: amount });
  for (const id of tileGames) createStore(id, profileStore).save({ level: 0, state: String(amount), history: [], count: amount, helped: false });
}

async function deviceWriters() {
  const { chooseLanguage } = await import('../shell/language');
  const { accountStore } = await import('../shell/account/storage');
  const { views } = await import('../shell/viewStore');
  const { imageOf } = await import('../shell/image');
  const { settings } = await import('../shell/sound/settings');
  const { voicePreferences } = await import('../voice/preferences');
  const { QualityMeter } = await import('../gl3d/quality');
  chooseLanguage('en');
  accountStore.setAdult(true);
  views.choose('flipper', '2d');
  imageOf('flipper').choose('fluide');
  settings.toggle('music');
  voicePreferences.set('speed', 1.25);
  const quality = new QualityMeter(undefined, () => 123);
  for (let i = 0; i < 40; i++) quality.add(30);
}

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

test('the default writes the same entry names and exact bytes as release 0.2.181', async () => {
  const { localStorage, sessionStorage } = tab({});
  await writers(1);
  await deviceWriters();
  expect({ local: bytes(localStorage), session: bytes(sessionStorage) }).toEqual(release);
});

test('rounds written in the default space open using the 0.2.181 layout', async () => {
  const { localStorage } = tab({ ...release.local });
  const { saved } = await import('../shell/saved');
  const { default: doubles } = await import('../games/doublons');
  const { createTestContext } = await import('./testing');
  const options = { vue: '2d', niveau: 'moyen' };
  const openRound = (prepared: string) => doubles.create(createTestContext({ meta: doubles.meta, options, prepared }));
  const start = 'v1/moyen/4/0/3/0/9/0000022000000000|';
  const active = openRound(start);
  active.input({ type: 'action', action: 'left', phase: 'down' });
  const next = { position: active.saves!.value, options, at: 2 };
  expect(next.position).toBeTruthy();
  expect(next.position).not.toBe(start);
  saved.keepRound('doublons', next);
  const sand = { position: 'v1/right', options: { niveau: '1' }, at: 2 };
  saved.keepRound('bocaux-de-sable', sand);
  const original = JSON.parse(release.local['stp-games.saved']);
  const levels = JSON.parse(release.local['stp-games.levels']);
  original.games.doublons.round = next;
  levels.profiles.default.games['bocaux-de-sable'].round = sand;
  expect(bytes(localStorage)).toEqual({
    ...release.local,
    'stp-games.saved': JSON.stringify(original),
    'stp-games.levels': JSON.stringify(levels),
  });
  const kept = JSON.parse(localStorage.getItem('stp-games.saved')!).games.doublons.round;
  const resumed = openRound(kept.position);
  expect(resumed.saves?.value).toBe(next.position);
  expect(resumed.score.value).toBe(active.score.value);
  resumed.dispose();
  active.dispose();
});

test('all game-specific writers use the slot, with the same formats as the release', async () => {
  const local = { ...release.local };
  tab(local, '', true);
  const { profileSpaces } = await import('./profileSpaces');
  const api = profileSpaces(() => {}, () => {});
  const first = api.create(), second = api.create();
  const marker = (id: string) => `stp-games.slot.${id}`;
  expect(api.list()).toEqual(['', first, second]);

  vi.resetModules();
  const firstTab = tab(local, first);
  const { saved } = await import('../shell/saved');
  expect(saved.of('doublons')).toEqual({});
  await writers(1);
  const entryOf = (id: string, key: string) => `${marker(id)}.${key}`;
  const scoped = (id: string) => Object.fromEntries(Object.entries(bytes(local)).filter(([key]) => key.startsWith(marker(id) + '.')));
  const learning = JSON.parse(release.local['stp-games.learning']);
  delete learning.settings;
  delete learning.limits.settings;
  const expected = Object.fromEntries(Object.entries(release.local)
    .filter(([key]) => !/^stp-games\.(language|account|view|image\.|sound|voice-playback|3d-quality)/.test(key))
    .map(([key, value]) => [entryOf(first, key), key === 'stp-games.learning' ? JSON.stringify(learning) : value]));
  expect(scoped(first)).toEqual(expected);
  expect(bytes(firstTab.sessionStorage)).toEqual({
    'stp-games.active-slot': first,
    [entryOf(first, 'stp-games.place')]: release.session['stp-games.place'],
  });

  vi.resetModules();
  tab(local, second);
  const { saved: other } = await import('../shell/saved');
  expect(other.of('doublons')).toEqual({});
  await writers(2);
  expect(Object.keys(scoped(second)).sort()).toEqual(Object.keys(expected).map(key => key.replace(first, second)).sort());
  expect(other.of('doublons').round?.at).toBe(2);
  expect(scoped(first)).toEqual(expected);
  for (const [key, value] of Object.entries(release.local)) expect(bytes(local)[key]).toBe(value);

  const remaining = scoped(second);
  expect(() => api.remove('')).toThrow();
  api.remove(first);
  saved.keepProgress('doublons', 'a late write in the removed slot');
  expect(scoped(first)).toEqual({});
  expect(api.list()).toEqual(['', second]);
  expect(scoped(second)).toEqual(remaining);
  for (const [key, value] of Object.entries(release.local)) expect(bytes(local)[key]).toBe(value);
});

test('the shell keeps round and result data apart for every game ID', async () => {
  const games = readdirSync(new URL('../games/', import.meta.url), { withFileTypes: true })
    .filter(item => item.isDirectory()).map(item => item.name);
  expect(games.length).toBeGreaterThan(0);
  const local = {};
  const defaultTab = tab(local, '', true);
  const close = vi.fn();
  const go = vi.fn();
  const { profileSpaces } = await import('./profileSpaces');
  const api = profileSpaces(close, go);
  const second = api.create();
  const { followSaved, saved } = await import('../shell/saved');
  const { results } = await import('../shell/results/store');
  const firstRound = round();
  const follow = games.map(id => followSaved(firstRound, id, saved, () => 1));
  firstRound.saves.value = 'first';
  close.mockImplementationOnce(() => { firstRound.saves.value = 'leaving'; });
  api.switch(second);
  expect(close).toHaveBeenCalledBefore(go);
  expect(go).toHaveBeenCalledOnce();
  expect(defaultTab.sessionStorage.getItem('stp-games.active-slot')).toBe(second);
  expect(saved.of('doublons').round?.position).toBe('leaving');

  vi.resetModules();
  const secondTab = tab(local, second);
  const { STORAGE_KEY, followSaved: followOther, saved: other } = await import('../shell/saved');
  const { results: otherResults } = await import('../shell/results/store');
  const otherRound = round();
  const following = games.map(id => followOther(otherRound, id, other, () => 2));
  try {
    for (const id of games) expect(other.of(id).round, id).toBeUndefined();
    otherRound.saves.value = 'second';
    firstRound.saves.value = 'late';
    for (const id of games) {
      results.put(id, 'part', 'level', { best: 1, won: true });
      otherResults.put(id, 'part', 'level', { best: 2, won: false });
      expect(saved.of(id).round?.position, id).toBe('late');
      expect(other.of(id).round?.position, id).toBe('second');
      expect(results.of(id, 'part', 'level'), id).toEqual({ best: 1, won: true });
      expect(otherResults.of(id, 'part', 'level'), id).toEqual({ best: 2, won: false });
    }

    const key = 'stp-games.saved';
    const raw = secondTab.localStorage.getItem(key);
    const notify = (to: EventTarget, key: string) => to.dispatchEvent(Object.assign(new Event('storage'), { key, newValue: raw }));
    notify(secondTab.window, key);
    expect(other.of('doublons').round?.position).toBe('second');

    vi.resetModules();
    const sameSlot = tab(local, second);
    const { saved: sibling } = await import('../shell/saved');
    expect(sibling.of('doublons').round?.position).toBe('second');
    otherRound.saves.value = 'new from the other tab';
    const before = bytes(local);
    notify(sameSlot.window, STORAGE_KEY);
    expect(sibling.of('doublons').round?.position).toBe('new from the other tab');
    expect(bytes(local)).toEqual(before);
  } finally {
    for (const stop of [...follow, ...following]) stop();
  }
});

test('a regular address ignores a debug tab selection', async () => {
  tab({}, '12'.repeat(16), false);
  const { profileKey, slot } = await import('./storage');
  expect(slot).toBe('');
  expect(profileKey('saved')).toBe('stp-games.saved');
});

test('every added space enforces and follows the original space’s parent settings', async () => {
  const local = {};
  const original = tab(local, '', true);
  const { learning: parent, STORAGE_KEY } = await import('../shell/learning/store');
  const { profileSpaces } = await import('./profileSpaces');
  const api = profileSpaces(() => {}, () => {});
  const slots = [api.create(), api.create()];
  parent.set({ code: '2468', perDay: 15 });
  parent.limit(limits => ({ ...limits, settings: { ...limits.settings, on: true, games: { doublons: { perDay: 10 } } } }));
  const initial = original.localStorage.getItem(STORAGE_KEY);
  const now = new Date(2026, 11, 22, 12).getTime();
  const card = { id: 'doublons', energy: 'calm', title: 'Doublons', summary: '', learning: '', players: 1 } as const;
  const { closureOf } = await import('../shell/limits/closure');
  const { play } = await import('../shell/limits/limits');
  const children = [];
  for (const id of slots) {
    vi.resetModules();
    const { window } = tab(local, id);
    const { learning, STORAGE_KEY: childKey } = await import('../shell/learning/store');
    children.push({ learning, window });
    expect(learning.state.value.settings).toMatchObject({ code: '2468', perDay: 15 });
    expect(closureOf(learning.state.value, card, now)?.reason ?? null).toBe(children.length === 1 ? null : 'game');
    learning.set({ code: null });
    learning.limit(limits => ({ ...limits, settings: { ...limits.settings, on: false } }));
    learning.limit(limits => play(limits, card, 600, 0, now));
    expect(learning.state.value.settings.code).toBe('2468');
    expect(closureOf(learning.state.value, card, now)?.reason).toBe('game');
    expect(original.localStorage.getItem(childKey)).not.toContain('2468');
    learning.erase();
    expect(learning.state.value.limits.settings.on).toBe(true);
    expect(original.localStorage.getItem(STORAGE_KEY)).toBe(initial);
  }

  parent.set({ code: '8642', on: true, perDay: 30 });
  parent.limit(limits => ({ ...limits, settings: { ...limits.settings, games: { doublons: { perDay: 30 } } } }));
  for (const { learning, window } of children) {
    window.dispatchEvent(Object.assign(new Event('storage'), { key: STORAGE_KEY, newValue: original.localStorage.getItem(STORAGE_KEY) }));
    expect(learning.state.value.settings).toMatchObject({ code: '8642', on: true, perDay: 30 });
    expect(learning.state.value.limits.settings.games.doublons.perDay).toBe(30);
    expect(closureOf(learning.state.value, card, now)?.reason).toBe('stock');
  }
});

test('switching, erasing and playing in a second tab preserve the device counts until midnight', async () => {
  const local: Record<string, string> = {};
  const original = tab(local, '', true);
  const { learning: parent, STORAGE_KEY } = await import('../shell/learning/store');
  const { play, roomsOf, quietNow } = await import('../shell/limits/limits');
  const { parseState, shortage } = await import('../shell/learning/minutes');
  const now = new Date(2026, 11, 22, 23, 59, 55).getTime();
  const card = { id: 'kart', energy: 'very-lively', title: 'Kart', summary: '', learning: '', players: 1 } as const;
  const reward = { type: 'round-end', gameId: 'a', startedAt: 0, endedAt: 1, activeSeconds: 60, actedSeconds: 10,
    outcome: { result: 'won', message: '' } } as const;
  parent.set({ on: true, perRound: 20, perDay: 15 });
  parent.limit(limits => ({ ...limits, settings: { ...limits.settings, on: true, bed: null, goVery: 10, very: 10 } }));
  parent.earn(reward);
  expect(parent.use(300, now)).toBe(0);
  parent.limit(limits => play(limits, card, 300, 0, now));

  const { profileSpaces } = await import('./profileSpaces');
  const api = profileSpaces(() => {}, () => {});
  const first = api.create(), second = api.create();
  expect(local).not.toHaveProperty('stp-games.play-count');
  api.switch(first);
  expect(original.sessionStorage.getItem('stp-games.active-slot')).toBe(first);
  const open = async (id: string) => {
    vi.resetModules();
    const { window } = tab(local, id);
    const { learning, STORAGE_KEY } = await import('../shell/learning/store');
    return { learning, window, detail: () => parseState(local[STORAGE_KEY] ?? null) };
  };
  const a = await open(first), b = await open(second);
  for (const { learning, detail } of [a, b]) {
    expect(learning.state.value.used).toBe(300);
    expect(learning.state.value.limits.today.used.kart).toBe(300);
    expect(detail().used).toBe(0);
    learning.earn(reward);
  }
  for (const { learning, detail } of [a, b]) {
    expect(learning.use(300, now)).toBe(0);
    learning.limit(limits => play(limits, card, 150, 0, now));
    expect(detail().used).toBe(300);
    expect(detail().limits.today.used.kart).toBe(150);
  }
  expect(a.learning.answer(false, now)).toBe('wrong');
  const key = 'stp-games.play-count';
  const notify = (to: EventTarget) => to.dispatchEvent(Object.assign(new Event('storage'), { key, newValue: local[key] }));
  notify(b.window);
  expect(b.learning.state.value.errors).toBe(1);
  b.learning.erase();
  expect(b.detail().limits.today.used).toEqual({});
  expect(b.learning.answer(true, now + 4999)).toBe('wait');
  expect(shortage(b.learning.state.value, now)).toBe('day');
  expect(quietNow(b.learning.state.value.limits, 0, now)?.reason).toBe('break');
  api.remove(first);
  notify(original.window);
  expect(parent.state.value.used).toBe(900);
  expect(parseState(local[STORAGE_KEY]).used).toBe(300);
  expect(parent.state.value.limits.today.used.kart).toBe(600);

  const regular = await open('');
  expect(shortage(regular.learning.state.value, now)).toBe('day');
  const midnight = now + 5000;
  expect(b.learning.answer(true, midnight)).toBe('open');
  expect(roomsOf(b.learning.state.value.limits, card, 0, midnight).find(room => room.reason === 'game')?.left).toBe(600);
  expect(quietNow(b.learning.state.value.limits, 0, midnight)?.reason).toBe('break');
  b.learning.earn(reward);
  expect(b.learning.use(60, midnight)).toBe(0);
  expect(b.learning.state.value.used).toBe(60);
});

test.each(['an old tab beside the new one', 'a rollback followed by update'])('adds distinct play with %s', async (scenario) => {
  const now = new Date(2026, 11, 22, 12).getTime();
  const card = { id: 'kart', title: 'Kart', energy: 'very-lively', summary: '', learning: '', players: 1 } as const;
  const { DEFAULTS, dayOf, serialize } = await import('../shell/learning/minutes');
  const { play } = await import('../shell/limits/limits');
  const day = dayOf(now);
  const initial = { ...DEFAULTS, day, used: 180, balance: 600, limits: play(DEFAULTS.limits, card, 180, 0, now) };
  const key = 'stp-games.play-count';
  const id = '12'.repeat(16);
  const local = {
    'stp-games.learning': serialize(initial),
    [key]: serialize(initial, false),
    [`stp-games.slot.${id}`]: '1',
  };
  tab(local);
  const { createLearningStore, learning: alreadyOpen } = await import('../shell/learning/store');
  const legacy = createLearningStore(() => localStorage);
  expect(alreadyOpen.state.value.used).toBe(180);
  vi.resetModules();
  tab(local, id);
  const { learning: child } = await import('../shell/learning/store');
  child.earn({ type: 'round-end', gameId: 'a', startedAt: 0, endedAt: 1, activeSeconds: 60, actedSeconds: 10,
    outcome: { result: 'won', message: '' } });
  child.use(300, now);
  child.limit(limits => play(limits, card, 300, 90, now));
  expect(child.state.value.used).toBe(480);
  expect(child.state.value.limits.today.used.kart).toBe(480);

  legacy.use(240, now);
  legacy.limit(limits => play(limits, card, 240, 60, now));

  let updated = alreadyOpen;
  if (scenario === 'an old tab beside the new one') updated.refresh();
  else {
    vi.resetModules();
    tab(local);
    updated = (await import('../shell/learning/store')).learning;
  }
  const expectTime = (total: number) => {
    expect(updated.state.value.used).toBe(total);
    expect(updated.state.value.limits.today).toEqual({ day, used: { kart: total }, given: { kart: 150 }, very: total });
  };
  expectTime(720);
  updated.refresh();
  expectTime(720);
  const legacyAfterPlay = local['stp-games.learning'];
  // An older tab can rewrite a lower value, for instance after its clock has moved back.
  local['stp-games.learning'] = serialize(initial);
  updated.refresh();
  expectTime(720);
  local['stp-games.learning'] = legacyAfterPlay;
  updated.refresh();
  expectTime(720);
  updated.use(60, now);
  updated.limit(limits => play(limits, card, 60, 0, now));
  updated.refresh();
  expectTime(780);
});

test('a checkpoint retry does not overwrite a different write from another tab', async () => {
  const { window, localStorage, reload } = tab({}, '', true);
  const alert = vi.fn();
  Object.assign(window, { alert });
  const { openProfileDebug } = await import('./profileSpaces');
  const { profileKey, profileStore } = await import('./storage');
  const key = profileKey('saved');
  const write = localStorage.setItem;
  localStorage.setItem = () => { throw new Error('full'); };
  expect(() => profileStore().setItem(key, 'checkpoint')).toThrow('full');
  write(key, 'other tab');
  localStorage.setItem = write;
  openProfileDebug(() => {});
  const { profileSpaces } = window as typeof window & { profileSpaces: ReturnType<typeof import('./profileSpaces').profileSpaces> };
  const next = profileSpaces.create();
  expect(() => profileSpaces.switch(next)).toThrow('Profile data could not be kept');
  expect(alert).toHaveBeenCalledOnce();
  expect(reload).not.toHaveBeenCalled();
  expect(localStorage.getItem(key)).toBe('other tab');
});

test('the stricter breaks and code wait survive mixing an old tab with slots', async () => {
  const now = new Date(2026, 11, 22, 12).getTime();
  const card = { id: 'kart', energy: 'very-lively', title: 'Kart', summary: '', learning: '', players: 1 } as const;
  const { DEFAULTS, serialize } = await import('../shell/learning/minutes');
  const { isLong, play, quietNow } = await import('../shell/limits/limits');
  const id = '12'.repeat(16);
  const settings = { ...DEFAULTS.limits.settings, on: true, bed: null, goVery: 10, rest: 5 };
  const local = { [`stp-games.slot.${id}`]: '1', 'stp-games.learning': serialize({ ...DEFAULTS, limits: { ...DEFAULTS.limits, settings } }) };
  tab(local, '', true);
  const { createLearningStore } = await import('../shell/learning/store');
  const legacy = createLearningStore(() => localStorage);
  vi.resetModules();
  tab(local, id);
  const { learning } = await import('../shell/learning/store');
  learning.limit(limits => play(limits, card, 60, 0, now));
  legacy.limit(limits => play(limits, card, 1800, 0, now + 1000));
  expect(legacy.answer(false, now + 1000)).toBe('wrong');
  learning.refresh();
  expect(quietNow(learning.state.value.limits, 0, now + 1000)).toEqual({ reason: 'break', at: now + 301_000 });
  expect(isLong(learning.state.value.limits, now + 1000)).toBe(true);
  expect(learning.answer(true, now + 5999)).toBe('wait');
  expect(learning.answer(true, now + 6000)).toBe('open');
  learning.refresh();
  expect(learning.state.value.errors).toBe(0);
});

test('takes the largest counters separately on today and on retained days', async () => {
  const now = new Date(2026, 11, 22, 12).getTime();
  const { DEFAULTS, dayOf, onDay, serialize } = await import('../shell/learning/minutes');
  const day = dayOf(now), tomorrow = dayOf(now + 86_400_000);
  const playDay = (day: string, used: number, given: number) => ({ day, used: { kart: used }, given: { kart: given }, very: used });
  const shared = { ...DEFAULTS, day, used: 180, later: [{ day: tomorrow, used: 420 }], limits: {
    ...DEFAULTS.limits, today: playDay(day, 180, 100), later: [playDay(tomorrow, 420, 0)],
  } };
  const legacy = { ...DEFAULTS, day, used: 420, later: [{ day: tomorrow, used: 180 }], limits: {
    ...DEFAULTS.limits, today: playDay(day, 420, 50), later: [playDay(tomorrow, 180, 30)],
  } };
  tab({ 'stp-games.learning': serialize(legacy), 'stp-games.play-count': serialize(shared, false) });
  const { learning } = await import('../shell/learning/store');
  const state = learning.state.value;
  expect(state.used).toBe(420);
  expect(onDay(state, now + 86_400_000).used).toBe(420);
  expect(state.limits.today).toEqual(playDay(day, 420, 100));
  expect(state.limits.later).toEqual([playDay(tomorrow, 420, 30)]);
});

test('rereads another tab’s higher count after a refused device counter write', async () => {
  const now = new Date(2026, 11, 22, 12).getTime();
  const card = { id: 'kart', title: 'Kart', energy: 'very-lively', summary: '', learning: '', players: 1 } as const;
  const { DEFAULTS, dayOf, parseState, serialize } = await import('../shell/learning/minutes');
  const { play } = await import('../shell/limits/limits');
  const id = '12'.repeat(16), key = 'stp-games.play-count';
  const local = { [`stp-games.slot.${id}`]: '1', [key]: serialize(DEFAULTS, false) };
  const { localStorage } = tab(local, id);
  const { learning } = await import('../shell/learning/store');
  const write = localStorage.setItem;
  localStorage.setItem = (entry, text) => {
    if (entry === key) throw new Error('full');
    write(entry, text);
  };
  learning.limit(limits => play(limits, card, 180, 0, now));
  expect(learning.kept.value).toBe(false);
  expect(learning.state.value.limits.today.used.kart).toBe(180);

  write(key, serialize({ ...DEFAULTS, day: dayOf(now), used: 420, limits: play(DEFAULTS.limits, card, 420, 0, now) }, false));
  localStorage.setItem = write;
  learning.limit(limits => play(limits, card, 1, 0, now));
  const saved = parseState(local[key]);
  expect(saved.used).toBe(420);
  expect(saved.limits.today.used.kart).toBe(421);
  expect(learning.kept.value).toBe(true);
});

test('the device’s draft and adult state stay in the original space', async () => {
  const key = 'stp-games.account';
  const original = JSON.stringify({ version: 1, adult: true, drafts: { doublons: { stars: 5, text: 'private' } }, pendingGameId: 'doublons', session: 3 });
  const id = '12'.repeat(16);
  const local = { [key]: original, [`stp-games.slot.${id}`]: '1' };
  tab(local);
  const { accountStore: parent } = await import('../shell/account/storage');
  expect(parent.isAdult()).toBe(true);
  expect(parent.getDraft('doublons')?.text).toBe('private');

  vi.resetModules();
  tab(local, id);
  const { accountStore } = await import('../shell/account/storage');
  expect(accountStore.syncSession(original)).toBe(0);
  accountStore.setAdult(true);
  accountStore.setDraft('doublons', { stars: 3, text: 'another draft' });
  expect(accountStore.isAdult()).toBe(false);
  expect(accountStore.getDraft('doublons')).toBeNull();
  expect(accountStore.getPendingGame()).toBeNull();
  expect(local[key]).toBe(original);
});

test('the debug switch lets the mounted game save before unmount and reload', async () => {
  const { window, reload } = tab({}, '', true);
  const { openProfileDebug } = await import('./profileSpaces');
  const { followSaved, saved } = await import('../shell/saved');
  const active = round();
  const stop = followSaved(active, 'le-creneau', saved, () => 1);
  active.saves.value = 'last checkpoint';
  window.addEventListener('pagehide', () => { active.saves.value = 'last move'; });
  const close = vi.fn(stop);
  openProfileDebug(close);
  const { profileSpaces } = window as typeof window & { profileSpaces: ReturnType<typeof import('./profileSpaces').profileSpaces> };
  profileSpaces.switch(profileSpaces.create());
  expect(saved.of('le-creneau').round?.position).toBe('last move');
  expect(close).toHaveBeenCalledBefore(reload);
});

test.each(['refuses', 'forgets'])('a failed round save stays in the current space and reports that storage %s it', async (failure) => {
  const { window, localStorage, sessionStorage, reload } = tab({}, '', true);
  const alert = vi.fn();
  Object.assign(window, { alert });
  const { openProfileDebug } = await import('./profileSpaces');
  const { followSaved, saved, STORAGE_KEY } = await import('../shell/saved');
  const set = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    if (key !== STORAGE_KEY) return set(key, value);
    if (failure === 'refuses') throw new Error('full');
  };
  const active = round();
  const stop = followSaved(active, 'le-creneau', saved, () => 1);
  window.addEventListener('pagehide', () => { active.saves.value = 'unsaved move'; });
  const close = vi.fn();
  openProfileDebug(close);
  const { profileSpaces } = window as typeof window & { profileSpaces: ReturnType<typeof import('./profileSpaces').profileSpaces> };
  const next = profileSpaces.create();
  try {
    expect(() => profileSpaces.switch(next)).toThrow();
    expect(alert).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('stp-games.active-slot')).toBeNull();
    expect(saved.of('le-creneau').round?.position).toBe('unsaved move');
  } finally {
    stop();
  }
});

test.each(['refuses', 'forgets', 'recovers before switching'])(
  'switching retries the latest checkpoint even without a new write when storage %s', async (failure) => {
    const { window, localStorage, sessionStorage, reload } = tab({}, '', true);
    const alert = vi.fn();
    Object.assign(window, { alert });
    const { openProfileDebug } = await import('./profileSpaces');
    const { profileKey, profileStore } = await import('./storage');
    const { createStore } = await import('../tiles/store');
    const key = profileKey('sur-la-glace');
    const write = localStorage.setItem;
    localStorage.setItem = (entry, text) => {
      if (entry !== key) write(entry, text);
      else if (failure !== 'forgets') throw new Error('full');
    };
    const store = createStore('sur-la-glace', profileStore);
    const checkpoint = { level: 0, state: 'last move', history: [], count: 1, helped: false };
    store.save({ ...checkpoint, state: 'earlier move' });
    store.save(checkpoint);
    const close = vi.fn();
    openProfileDebug(close);
    const { profileSpaces } = window as typeof window & { profileSpaces: ReturnType<typeof import('./profileSpaces').profileSpaces> };
    const next = profileSpaces.create();
    if (failure === 'recovers before switching') {
      localStorage.setItem = write;
      store.save(checkpoint);
      localStorage.setItem = (entry, text) => {
        if (entry === key) throw new Error('full again');
        write(entry, text);
      };
    } else {
      expect(() => profileSpaces.switch(next)).toThrow('Profile data could not be kept');
      expect(alert).toHaveBeenCalledOnce();
      expect(close).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
      expect(sessionStorage.getItem('stp-games.active-slot')).toBeNull();
      localStorage.setItem = write;
    }
    profileSpaces.switch(next);
    expect(JSON.parse(localStorage.getItem(key)!).saved).toEqual(checkpoint);
    expect(reload).toHaveBeenCalledOnce();
  },
);

test.each([
  ['sur-la-glace', 'prepare'], ['les-bassins', 'close'], ['caisses-au-quai', 'prepare'],
  ['cube', 'close'], ['petit-saut', 'close'], ['learning', 'prepare'], ['play-count', 'close'],
] as const)('stays in the current slot when %s fails during %s', async (entry, when) => {
  const id = '12'.repeat(16);
  const { window, localStorage, sessionStorage, reload } = tab({ [`stp-games.slot.${id}`]: '1' }, id);
  const { openProfileDebug } = await import('./profileSpaces');
  const { deviceKey, profileKey, profileStore } = await import('./storage');
  const key = entry === 'play-count' ? deviceKey(entry) : profileKey(entry);
  const target = profileStore();
  const set = localStorage.setItem;
  localStorage.setItem = (keyToWrite, text) => {
    if (keyToWrite !== key) set(keyToWrite, text);
  };
  const save = () => target.setItem(key, 'last move');
  const close = vi.fn(when === 'close' ? save : () => {});
  const reopen = vi.fn();
  const alert = vi.fn();
  Object.assign(window, { alert });
  if (when === 'prepare') window.addEventListener('pagehide', save);
  openProfileDebug(close, reopen);
  const { profileSpaces } = window as typeof window & { profileSpaces: ReturnType<typeof import('./profileSpaces').profileSpaces> };
  expect(() => profileSpaces.switch('')).toThrow('Profile data could not be kept');
  expect(alert).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledTimes(when === 'close' ? 1 : 0);
  expect(reopen).toHaveBeenCalledTimes(when === 'close' ? 1 : 0);
  expect(reload).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('stp-games.active-slot')).toBe(id);

  localStorage.setItem = set;
  profileSpaces.switch('');
  expect(localStorage.getItem(key)).toBe('last move');
  expect(reload).toHaveBeenCalledOnce();
});
test('a tab receiving removal clears its session entries and leaves the removed slot', async () => {
  const id = '12'.repeat(16);
  const marker = `stp-games.slot.${id}`;
  const storage = tab({ [marker]: '1' }, id);
  const { openProfileDebug } = await import('./profileSpaces');
  const { keepPlace } = await import('../shell/catalogue/place');
  const close = vi.fn();
  openProfileDebug(close);
  keepPlace();
  const place = `${marker}.stp-games.place`;
  expect(storage.sessionStorage.getItem(place)).not.toBeNull();
  storage.localStorage.removeItem(marker);
  storage.window.dispatchEvent(Object.assign(new Event('storage'), { key: marker, newValue: null }));
  expect(close).toHaveBeenCalledBefore(storage.reload);
  expect(storage.sessionStorage.getItem(place)).toBeNull();
  expect(storage.sessionStorage.getItem('stp-games.active-slot')).toBeNull();
});

test('a storage handle cannot leave a late write behind in a removed slot', async () => {
  const id = '12'.repeat(16);
  const marker = `stp-games.slot.${id}`;
  const { localStorage } = tab({ [marker]: '1' }, id);
  const { profileKey, profileStore } = await import('./storage');
  const key = profileKey('saved');
  const set = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    set(key, value);
    localStorage.removeItem(marker);
  };
  const store = profileStore();
  store.setItem(key, 'write during removal');
  expect(localStorage.getItem(key)).toBeNull();
  expect(() => store.setItem(key, 'write after removal')).toThrow();
});

test('a device counter survives a slot removal during its write', async () => {
  const id = '12'.repeat(16);
  const marker = `stp-games.slot.${id}`;
  const { localStorage } = tab({ [marker]: '1' }, id);
  const { deviceKey, profileStore } = await import('./storage');
  const set = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    set(key, value);
    localStorage.removeItem(marker);
  };
  const key = deviceKey('play-count');
  profileStore().setItem(key, 'device time');
  expect(localStorage.getItem(key)).toBe('device time');
});

test('R2 save synchronisation and child-space erasure leave the Flipper purchase alone', async () => {
  const child = '12'.repeat(16);
  const marker = `stp-games.slot.${child}`;
  const { localStorage, window } = tab({ [marker]: '1', 'stp-games.flipper.play-entitlement.v1': 'true' }, child);
  const { ENTITLEMENT_KEY } = await import('../shell/flipperPurchase');
  const { LEVELS_KEY, saved } = await import('../shell/saved');
  const { learning, STORAGE_KEY } = await import('../shell/learning/store');
  const { profileSpaces } = await import('./profileSpaces');
  const set = vi.spyOn(localStorage, 'setItem');
  const remove = vi.spyOn(localStorage, 'removeItem');

  // Feed the current save synchroniser a levels entry as written by the R2 codec.
  const records = new Uint8Array(192 * 4 + 3);
  new DataView(records.buffer).setUint32(4, 500 | (12 << 24), true);
  const progress = 'R2.' + btoa(String.fromCharCode(...records));
  const r2 = 'grand-ressort/r2';
  const bridges = 'ponts-et-ilots';
  const games = { [r2]: { progress }, [bridges]: { rungs: ['bay/16'] } };
  const levels = JSON.stringify({ version: 1, profiles: { default: { games } } });
  localStorage.setItem(LEVELS_KEY, levels);
  window.dispatchEvent(Object.assign(new Event('storage'), { key: LEVELS_KEY, newValue: levels }));
  expect(saved.of(bridges).rungs).toEqual(['bay/16']);
  saved.keepRung(bridges, 'bay/17');
  expect(JSON.parse(localStorage.getItem(LEVELS_KEY)!).profiles.default.games[r2].progress).toBe(progress);
  expect(localStorage.getItem(ENTITLEMENT_KEY)).toBe('true');

  learning.give(5);
  expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
  learning.erase();
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  profileSpaces(() => {}, () => {}).remove(child);
  expect(localStorage.getItem(marker)).toBeNull();
  expect(localStorage.getItem(LEVELS_KEY)).toBeNull();
  expect(localStorage.getItem(ENTITLEMENT_KEY)).toBe('true');
  expect(set.mock.calls.map(([key]) => key)).not.toContain(ENTITLEMENT_KEY);
  expect(remove.mock.calls.map(([key]) => key)).not.toContain(ENTITLEMENT_KEY);
});
