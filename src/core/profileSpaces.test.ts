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
  const expected = Object.fromEntries(Object.entries(release.local)
    .filter(([key]) => !/^stp-games\.(language|account|view|image\.|sound|voice-playback|3d-quality)/.test(key))
    .map(([key, value]) => [entryOf(first, key), value]));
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
