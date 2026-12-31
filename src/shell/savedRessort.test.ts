import { afterEach, expect, it, vi } from 'vitest';
import { speak } from '../core/i18n';
import { mergeRessortProgress, ressortR2 } from '../core/ressortProgress';
import { slotMarker, slotSelection } from '../core/storage';
import '../games/grand-ressort';
import { createStorage } from './learning/testStorage';
import { createSaved, LEVELS_KEY, STORAGE_KEY } from './saved';
import { createSaved as createOldSaved, readRessortBest as readOldBest } from './testing/v0.2.173Saved';
import { createSaved as createPublishedSaved } from './testing/v0.2.204Saved';

const id = 'grand-ressort';
const r2Id = id + '/r2';
const v1 = (best: Record<string, readonly [number, number]>) => JSON.stringify({ version: 1, best });
const classicBest = v1({ 'etabli/normal': [1500, 18] });
const beaten = v1({ 'etabli/normal': [1400, 18] });
const pilotBest = ressortR2(v1({ 'billet/normal': [500, 12] }))!;
// Give the last course slot a record and set a flag; neither fits the classic projection.
const laterBest = (() => {
  const bytes = Uint8Array.from(atob(pilotBest.slice(3)), char => char.charCodeAt(0));
  new DataView(bytes.buffer).setUint32(191 * 4, 3456 | (255 << 24), true);
  bytes[192 * 4] = 1;
  return 'R2.' + btoa(String.fromCharCode(...bytes));
})();
const plain = { position: '1 etabli normal -1 100 0 0 0 0', options: { niveau: 'etabli', allure: 'normal', vue: '2d' }, at: 1 };
const adventure = { position: '2 1 1 1 s 1 1 normal p 0 80 300 0 0 1000 0', options: { niveau: 'billet', monde: 'atelier', vue: '2d' }, at: 2 };
const savedText = (progress: string) => JSON.stringify({ version: 1, games: { [id]: { progress } } });
const levelText = (progress: string, key = r2Id) => JSON.stringify({ version: 1, profiles: { default: { games: { [key]: { progress } } } } });
const levelGame = (storage: Storage, key = LEVELS_KEY) => JSON.parse(storage.getItem(key)!).profiles.default.games[r2Id];
const rollbackReaders = [
  ['v0.2.173', createOldSaved],
  ['v0.2.204', createPublishedSaved],
] as const;

it.each(rollbackReaders)('preserves a separate levels entry when %s saves a position and record', (version, createRollback) => {
  const { storage } = createStorage();
  const rollback = createRollback(() => storage);
  const extra = { games: { [r2Id]: { progress: pilotBest } } };
  const r2 = { progress: laterBest, round: adventure };
  const profile = () => JSON.parse(storage.getItem(LEVELS_KEY)!).profiles;
  storage.setItem(LEVELS_KEY, JSON.stringify({
    version: 1,
    profiles: { default: { games: { [r2Id]: r2, [id]: r2 } }, extra },
  }));

  rollback.keepRound(id, plain);
  expect(profile().default.games[r2Id]).toEqual(r2);
  if (version === 'v0.2.204') expect(profile().default.games[id]).toBeUndefined();
  rollback.keepProgress(id, beaten);
  expect(profile().default.games[r2Id]).toEqual(r2);
  expect(profile().extra).toEqual(extra);
  expect(createRollback(() => storage).of(id)).toMatchObject({ round: plain, progress: beaten });
});

afterEach(() => {
  speak('fr');
  vi.unstubAllGlobals();
});

it.each([
  { condition: 'a', future: 'R3.opaque/é  + %' },
  { condition: 'b', future: '{ "version" : 2, "best" : { "etabli/normal" : [77, 13] } }' },
])('keeps opaque levels progress through classic round operations ($condition)', ({ future }) => {
  const { storage } = createStorage();
  storage.setItem(LEVELS_KEY, levelText(future));
  storage.setItem(STORAGE_KEY, savedText(classicBest));
  const store = createSaved(() => storage);
  const old = () => createOldSaved(() => storage).of(id);
  expect(store.of(id).progress).toBe(classicBest);
  store.keepRound(id, plain);
  expect(levelGame(storage).progress).toBe(future);
  store.keepProgress(id, v1({ 'etabli/normal': [1400, 8] }));
  expect(levelGame(storage).progress).toBe(future);
  store.keepView(id, '3d');
  expect(levelGame(storage).progress).toBe(future);
  expect(old()).toEqual({ round: { ...plain, options: { ...plain.options, vue: '3d' } }, progress: beaten });
  store.forgetRound(id);
  expect(levelGame(storage).progress).toBe(future);
  expect(old()).toEqual({ progress: beaten });
  expect(createSaved(() => storage).of(id)).toEqual({ progress: beaten });
});

it.each(['R3.more', '{ "version": 3, "best": {} }'])('protects future progress found in saved (%s)', future => {
  const { storage } = createStorage();
  storage.setItem(STORAGE_KEY, savedText(future));
  const store = createSaved(() => storage);
  store.keepProgress(id, classicBest);
  expect(JSON.parse(storage.getItem(STORAGE_KEY)!).games[id].progress).toBe(future);
  expect(levelGame(storage).progress).toBe(ressortR2(classicBest));
  expect(createSaved(() => storage).of(id).progress).toBe(ressortR2(classicBest));
  store.erase(id);
  expect(levelGame(storage)).toBeUndefined();
  expect(createOldSaved(() => storage).of(id)).toEqual({});
});

it.each([STORAGE_KEY, LEVELS_KEY])('leaves a future storage envelope byte for byte in %s (b)', key => {
  const { storage } = createStorage();
  const future = '{ "version" : 2, "data" : "unknown" }';
  storage.setItem(key, future);
  const store = createSaved(() => storage);
  store.keepProgress(id, classicBest);
  expect(storage.getItem(key)).toBe(future);
  const other = key === LEVELS_KEY ? createOldSaved(() => storage).of(id) : levelGame(storage);
  expect(other.progress).toBe(key === LEVELS_KEY ? classicBest : ressortR2(classicBest));
});

it('does not let the progress write guard discard a longer text already stored (c)', () => {
  const { storage, entries } = createStorage();
  const long = ' '.repeat(2000) + classicBest;
  storage.setItem(STORAGE_KEY, savedText(long));
  const store = createSaved(() => storage);
  expect(store.of(id).progress).toBe(long);
  const snapshot = [...entries];
  store.keepProgress(id, ' '.repeat(2000) + beaten);
  expect([...entries]).toEqual(snapshot);
  expect(store.of(id).progress).toBe(long);
  store.keepRound(id, plain);
  expect(JSON.parse(storage.getItem(STORAGE_KEY)!).games[id].progress).toBe(long);
  store.keepProgress(id, beaten);
  expect(JSON.parse(storage.getItem(STORAGE_KEY)!).games[id].progress).toBe(long);
  expect(levelGame(storage).progress).toBe(ressortR2(beaten));
});

it('accepts incoming progress at 2,000 characters and refuses it at 2,001 (c)', () => {
  const { storage, entries } = createStorage();
  const store = createSaved(() => storage);
  store.keepProgress(id, classicBest.padStart(2000));
  expect(createOldSaved(() => storage).of(id).progress).toBe(classicBest);
  const snapshot = [...entries];
  store.keepProgress(id, beaten.padStart(2001));
  expect([...entries]).toEqual(snapshot);
});

it('keeps the time and the full gear byte through a classic rollback write (d)', () => {
  const { storage } = createStorage();
  const current = createSaved(() => storage);
  current.keepProgress(id, ressortR2(v1({ 'etabli/normal': [1500, 255] }))!);
  const old = createOldSaved(() => storage);
  old.keepProgress(id, v1({ 'etabli/normal': [1400, 18] }));
  const expected = ressortR2(v1({ 'etabli/normal': [1400, 255] }));
  expect(createSaved(() => storage).of(id).progress).toBe(expected);
  current.keepRound(id, plain);
  expect(levelGame(storage).progress).toBe(expected);
});

it.each(['throws', 'ignores'])('keeps the old saved bytes while levels %s, then catches up (e)', mode => {
  const { storage, entries } = createStorage();
  createOldSaved(() => storage).keepRound(id, plain);
  createOldSaved(() => storage).keepProgress(id, classicBest);
  let refused = true;
  const writes: string[] = [];
  const target = { ...storage, setItem(key: string, value: string) {
    writes.push(key);
    if (key === LEVELS_KEY && refused) {
      if (mode === 'throws') throw new DOMException('Full', 'QuotaExceededError');
      return;
    }
    storage.setItem(key, value);
  } };
  const alert = vi.fn();
  vi.stubGlobal('window', { alert });
  speak(mode === 'throws' ? 'fr' : 'en');
  const store = createSaved(() => target);
  const before = [...entries];
  store.keepRound(id, adventure);
  store.keepProgress(id, pilotBest);
  store.keepView(id, '3d');
  store.refresh();
  const latest = { ...adventure, options: { ...adventure.options, vue: '3d' } };
  expect([...entries]).toEqual(before);
  expect(writes).toEqual([LEVELS_KEY, LEVELS_KEY, LEVELS_KEY]);
  expect(alert).not.toHaveBeenCalled();
  expect(store.takeNotice(id)).toContain(mode === 'throws' ? 'page est ouverte' : 'page stays open');
  expect(store.takeNotice(id)).toBeUndefined();
  expect(store.of(id)).toEqual({ round: latest, progress: mergeRessortProgress(ressortR2(classicBest)!, pilotBest) });
  expect(createOldSaved(() => storage).of(id)).toEqual({ round: plain, progress: classicBest });
  createOldSaved(() => storage).keepProgress(id, beaten);

  refused = false;
  store.keepView(id, '3d');
  const full = mergeRessortProgress(pilotBest, beaten)!;
  expect(writes.slice(3)).toEqual([LEVELS_KEY, STORAGE_KEY]);
  expect(levelGame(storage)).toEqual({ round: latest, progress: full });
  expect(createOldSaved(() => storage).of(id)).toEqual({ progress: beaten });
  expect(createSaved(() => storage).of(id)).toEqual({ round: latest, progress: full });
});

it.each(rollbackReaders)('round-trips records and checkpoints through %s, two tabs, and an erase (f)', (_version, createRollback) => {
  const { storage, entries } = createStorage();
  const guest = { games: { [r2Id]: { progress: pilotBest, round: adventure } } };
  storage.setItem(LEVELS_KEY, JSON.stringify({ version: 1, profiles: { guest } }));
  const a = createSaved(() => storage);
  a.keepProgress(id, mergeRessortProgress(laterBest, classicBest)!);
  a.keepRound(id, { ...plain, options: { ...plain.options, monde: 'atelier' } });
  expect(createRollback(() => storage).of(id).round).toEqual(plain);
  a.keepRound(id, adventure);

  const beforeLaunch = [...entries];
  const b = createSaved(() => storage);
  const old = createRollback(() => storage);
  b.refresh();
  expect([...entries]).toEqual(beforeLaunch);
  expect(old.of(id).round).toBeUndefined();
  expect(b.of(id).round).toEqual(adventure);

  // The classic win updates time and gears independently.
  const best = readOldBest(old.of(id).progress);
  expect(best).toEqual({ 'etabli/normal': [1500, 18] });
  const [time, gears] = best['etabli/normal'];
  best['etabli/normal'] = [Math.min(time, 1400), Math.max(gears, 8)];
  old.keepProgress(id, v1(best));
  old.keepRound(id, plain);
  expect(levelGame(storage)).toEqual({ round: adventure, progress: mergeRessortProgress(laterBest, classicBest) });
  expect(createSaved(() => storage).of(id)).toMatchObject({ round: plain, progress: mergeRessortProgress(laterBest, beaten) });
  b.keepProgress(id, ressortR2(v1({ 'boite/vif': [4321, 90] }))!);
  a.refresh();
  const expected = { 'etabli/normal': [1400, 18], 'boite/vif': [4321, 90] } as const;
  expect(readOldBest(createRollback(() => storage).of(id).progress)).toEqual(expected);
  expect(a.of(id).progress).toBe(mergeRessortProgress(laterBest, v1(expected)));
  expect(levelGame(storage).round).toBeUndefined();
  a.erase(id);
  b.refresh();
  expect(b.of(id)).toEqual({});
  expect(createRollback(() => storage).of(id)).toEqual({});
  expect(levelGame(storage)).toBeUndefined();
  expect(JSON.parse(storage.getItem(LEVELS_KEY)!).profiles.guest).toEqual(guest);

  const freshWin = { 'train/calme': [1100, 20] } satisfies Record<string, [number, number]>;
  old.keepProgress(id, v1(freshWin));
  const afterErase = [...entries];
  expect(createSaved(() => storage).of(id).progress).toBe(v1(freshWin));
  expect([...entries]).toEqual(afterErase);
  b.keepProgress(id, pilotBest);
  expect(b.of(id).progress).toBe(mergeRessortProgress(pilotBest, v1(freshWin)));
  expect(readOldBest(createRollback(() => storage).of(id).progress)).toEqual(freshWin);
});

it.each(rollbackReaders)('rechecks saved if a %s tab wins between the two writes', (_version, createRollback) => {
  const { storage } = createStorage();
  const old = createRollback(() => storage);
  old.keepProgress(id, classicBest);
  let interleave = true;
  const store = createSaved(() => ({ ...storage, setItem(key, value) {
    storage.setItem(key, value);
    if (key === LEVELS_KEY && interleave) {
      interleave = false;
      old.keepProgress(id, beaten);
    }
  } }));
  store.keepProgress(id, pilotBest);
  expect(levelGame(storage).progress).toBe(mergeRessortProgress(pilotBest, beaten));
  expect(createRollback(() => storage).of(id).progress).toBe(beaten);
});

it('can retry a refused erase without reviving either copy', () => {
  const { storage } = createStorage();
  let refuse = false;
  const store = createSaved(() => ({ ...storage, setItem(key, value) {
    if (!refuse || key !== LEVELS_KEY) storage.setItem(key, value);
  } }));
  store.keepProgress(id, mergeRessortProgress(pilotBest, classicBest)!);
  store.keepRound(id, plain);
  refuse = true;
  store.erase(id);
  store.refresh();
  expect(store.of(id)).toEqual({});
  expect(createOldSaved(() => storage).of(id)).toEqual({ progress: classicBest, round: plain });
  refuse = false;
  store.forgetRound(id);
  expect(createSaved(() => storage).of(id)).toEqual({});
  expect(createOldSaved(() => storage).of(id)).toEqual({});
});

it('keeps an additional profile space isolated through launch, write, and erase', async () => {
  const { storage, entries } = createStorage();
  const tab = createStorage().storage;
  const slot = '0123456789abcdef0123456789abcdef';
  storage.setItem(slotMarker(slot), '1');
  tab.setItem(slotSelection, slot);
  const original = savedText(classicBest);
  storage.setItem(STORAGE_KEY, original);
  const beforeLaunch = [...entries];
  vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: storage }));
  vi.stubGlobal('sessionStorage', tab);
  vi.stubGlobal('location', { search: '?debug=spaces' });
  vi.resetModules();
  try {
    const { saved, LEVELS_KEY: slotLevels, STORAGE_KEY: slotSaved } = await import('./saved');
    await import('../games/grand-ressort');
    expect(saved.of(id)).toEqual({});
    expect([...entries]).toEqual(beforeLaunch);
    saved.keepProgress(id, pilotBest);
    saved.keepRound(id, adventure);
    expect(levelGame(storage, slotLevels)).toEqual({ progress: pilotBest, round: adventure });
    expect(storage.getItem(LEVELS_KEY)).toBeNull();
    expect(storage.getItem(STORAGE_KEY)).toBe(original);
    saved.erase(id);
    expect(levelGame(storage, slotLevels)).toBeUndefined();
    expect(JSON.parse(storage.getItem(slotSaved)!).games[id]).toBeUndefined();
    expect(storage.getItem(STORAGE_KEY)).toBe(original);
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});

it.each([r2Id, id])('leaves both copies untouched until the game registers its codec (%s)', async key => {
  const { storage, entries } = createStorage();
  storage.setItem(STORAGE_KEY, savedText(beaten));
  storage.setItem(LEVELS_KEY, levelText(mergeRessortProgress(pilotBest, classicBest)!, key));
  const before = [...entries];

  vi.resetModules();
  try {
    const { createSaved } = await import('./saved');
    const store = createSaved(() => storage);
    expect(store.of(id).progress).toBe(beaten);
    store.keepRound(id, plain);
    store.refresh();
    expect([...entries]).toEqual(before);

    await import('../games/grand-ressort');
    expect(store.of(id).progress).toBe(mergeRessortProgress(pilotBest, beaten));
    expect([...entries]).toEqual(before);

    store.keepRound(id, plain);
    expect(levelGame(storage).progress).toBe(mergeRessortProgress(pilotBest, beaten));
    expect(JSON.parse(storage.getItem(LEVELS_KEY)!).profiles.default.games[id]).toBeUndefined();
    expect(createOldSaved(() => storage).of(id)).toEqual({ round: plain, progress: beaten });
  } finally {
    vi.resetModules();
  }
});
