import { expect, it, vi } from 'vitest';
import { formatProgress, readEndless } from '../core/bridgeProgress';
import { createRandom, randomInt } from '../core/random';
import { fixed } from '../core/sandProgress';
import '../games/bocaux-de-sable';
import '../games/ponts-et-ilots';
import { lastMode, markWon, wonRungs } from '../games/bocaux-de-sable/progress';
import { createStorage } from './learning/testStorage';
import { createSaved, LEVELS_KEY, STORAGE_KEY, type SavedRound } from './saved';
import { createSaved as createOldSaved, flags, readProgress as oldBridgeBits, winBridge, winSand } from './testing/v0.2.173Saved';

const bits = (size: number, ...won: number[]) => Array.from({ length: size }, (_, i) => won.includes(i) ? '1' : '0').join('');
const bridges = 'ponts-et-ilots';
const sand = 'bocaux-de-sable';
const bridgeProgress = (n: number, ...won: number[]) => formatProgress(bits(60, ...won), n);
const savedText = (games: object) => JSON.stringify({ version: 1, games });
const levelText = (games: object | null) => JSON.stringify({ version: 1, profiles: { default: { games } } });

const games = [
  {
    id: bridges,
    fixed: bridgeProgress(0, 45),
    extended: bridgeProgress(2, 45),
    compatible: bridgeProgress(0, 45),
    newWin: (raw: string) => bridgeProgress(readEndless(raw) + 1, 45, 47),
    oldWin: (raw: string) => winBridge(raw, 'bay', 1),
    oldBits: oldBridgeBits,
    expected: bridgeProgress(2, 45, 46),
    interleaved: bridgeProgress(3, 45, 46, 47),
  },
  {
    id: sand,
    fixed: markWon('', 1, 2),
    extended: markWon(markWon(markWon('', 1, 2), 1, 1), 1, fixed[1] + 1),
    compatible: bits(75, 15),
    newWin: (raw: string) => markWon(markWon(raw, 1, fixed[1] + 2), 1, 3),
    oldWin: (raw: string) => winSand(raw, 'hauts', 1),
    oldBits: flags,
    expected: markWon(markWon(markWon(markWon('', 1, 2), 1, 1), 1, fixed[1] + 1), 1, 4),
    interleaved: markWon(markWon(markWon(markWon(markWon(markWon('', 1, 2), 1, 1), 1, fixed[1] + 1), 1, fixed[1] + 2), 1, 4), 1, 3),
  },
];

it.each(games)('survives rollback and reload after a v0.2.173 win in $id', game => {
  const { storage } = createStorage();
  const newTab = createSaved(() => storage);
  newTab.keepProgress(game.id, game.extended);
  newTab.keepRung(game.id, 'new-mode/99');
  const oldTab = createOldSaved(() => storage);
  expect(oldTab.of(game.id).progress).toBe(game.compatible);
  const before = game.oldBits(oldTab.of(game.id).progress!);
  oldTab.keepProgress(game.id, game.oldWin(oldTab.of(game.id).progress!));
  expect(game.oldBits(oldTab.of(game.id).progress!).replace(/0/g, '').length).toBe(before.replace(/0/g, '').length + 1);
  const reopened = createSaved(() => storage);
  expect(reopened.of(game.id)).toEqual({ progress: game.expected, rungs: ['new-mode/99'] });
});

it.each(games)('unions interleaved wins from a stale old round and a stale new round in $id', game => {
  const { storage } = createStorage();
  const newTab = createSaved(() => storage);
  const anotherNewTab = createSaved(() => storage);
  const oldTab = createOldSaved(() => storage);
  const oldRound = oldTab.of(game.id).progress ?? '';
  newTab.keepProgress(game.id, game.fixed);
  newTab.keepProgress(game.id, game.extended);
  const newRound = newTab.of(game.id).progress!;
  oldTab.keepProgress(game.id, game.oldWin(oldRound)); // its older round never saw the first new win
  newTab.refresh();
  expect(newTab.of(game.id).progress).toBe(game.expected);
  newTab.keepProgress(game.id, game.newWin(newRound)); // its round never saw the old win
  anotherNewTab.refresh();
  expect(anotherNewTab.of(game.id).progress).toBe(game.interleaved);
  expect(createSaved(() => storage).of(game.id).progress).toBe(game.interleaved);
});

it('moves unreleased forms once and keeps the legacy bit order, mode, rungs and rounds', () => {
  const { storage, entries } = createStorage();
  const sandProgress = markWon(markWon(markWon('', 2, 2), 2, 1), 2, 35);
  const keptRound = { position: 'v1/2/35/03', options: { chapitre: 'secrets', niveau: '35' }, at: 1 };
  const original = {
    [bridges]: { progress: bridgeProgress(2, 59), rungs: ['bay/22'] },
    [sand]: { progress: sandProgress, round: keptRound },
    echo: { progress: 'done', rungs: ['1'] },
  };
  storage.setItem(STORAGE_KEY, savedText(original));
  const next = createSaved(() => storage);
  expect(next.of(bridges)).toEqual({ progress: bridgeProgress(2, 59), rungs: ['bay/22'] });
  expect(lastMode(next.of(sand).progress!)).toBe('secrets');
  expect(wonRungs(next.of(sand).progress!)).toEqual(['secrets/1', 'secrets/2', 'secrets/35']);
  expect(next.of(sand).round).toEqual(keptRound);
  expect([...entries]).toEqual([[STORAGE_KEY, savedText(original)]]);
  next.keepRung(bridges, 'bay/22');
  expect(JSON.parse(storage.getItem(STORAGE_KEY)!).games).toEqual({
    ...original, [bridges]: { progress: bridgeProgress(0, 59) },
  });
  next.keepRound(sand, keptRound);
  next.keepProgress('echo', 'done');
  expect(JSON.parse(storage.getItem(STORAGE_KEY)!).games).toEqual({
    [bridges]: { progress: bridgeProgress(0, 59) },
    [sand]: { progress: bits(75, 45) },
    echo: { progress: 'done' },
  });
  const snapshot = [...entries];
  expect(createSaved(() => storage).of('echo')).toEqual({ progress: 'done', rungs: ['1'] });
  expect([...entries]).toEqual(snapshot);
});

it.each(games.flatMap(game => ['open tab', 'fresh rollback page'].map(phase => ({ game, phase }))))(
  'keeps real v0.2.173 wins and a round played after an erase ($game.id, $phase)', ({ game, phase }) => {
  const { storage } = createStorage();
  const first = createSaved(() => storage);
  const { id } = game;
  const round: SavedRound = id === bridges
    ? { position: 'left after the erase', options: { region: 'bay', niveau: '5' }, at: 20 }
    : { position: '1/2/0/03', options: { chapitre: 'hauts', niveau: '2' }, at: 20 };
  first.keepProgress(id, game.extended);
  first.keepRung(id, 'new-mode/99');
  first.keepRound(id, { position: 'v1/1/40/03', options: { niveau: '40' }, at: 10 });
  first.keepProgress('echo', 'done');
  const open = createOldSaved(() => storage);
  first.erase(id);
  expect(createSaved(() => storage).of(id)).toEqual({});
  expect(JSON.parse(storage.getItem(STORAGE_KEY)!).games[id]).toBeUndefined();
  expect(JSON.parse(storage.getItem(LEVELS_KEY)!).profiles.default.games[id]).toBeUndefined();
  const old = phase === 'open tab' ? open : createOldSaved(() => storage);
  const firstWin = game.oldWin(old.of(id).progress ?? '');
  const progress = id === bridges ? winBridge(firstWin, 'bay', 4) : winSand(firstWin, 'hauts', 3);
  old.keepProgress(id, firstWin);
  old.keepProgress(id, progress);
  old.keepRound(id, round);
  expect(createSaved(() => storage).of(id)).toEqual({ progress, round });
  expect(createOldSaved(() => storage).of(id)).toEqual({ progress, round });
  expect(createSaved(() => storage).of('echo')).toEqual({ progress: 'done' });
});

it.each(['{', 'null', '{"version":"bad"}', levelText(null)])('repairs the levels entry on a win (%s)', damaged => {
  const { storage } = createStorage();
  storage.setItem(STORAGE_KEY, savedText({ [bridges]: { progress: bridgeProgress(0, 45) } }));
  storage.setItem(LEVELS_KEY, damaged);
  const store = createSaved(() => storage);
  store.keepProgress(bridges, bridgeProgress(1, 46));
  expect(JSON.parse(storage.getItem(LEVELS_KEY)!).profiles.default.games[bridges].progress).toBe(bridgeProgress(1, 45, 46));
  expect(createOldSaved(() => storage).of(bridges).progress).toBe(bridgeProgress(0, 45, 46));
});

it.each(['{', 'null', '{"version":{} }'])('repairs the compatible entry on a win (%s)', damaged => {
  const { storage } = createStorage();
  storage.setItem(STORAGE_KEY, damaged);
  storage.setItem(LEVELS_KEY, levelText({ [bridges]: { progress: bridgeProgress(2, 45), rungs: ['bay/22', 2] }, broken: null }));
  const store = createSaved(() => storage);
  store.keepProgress(bridges, bridgeProgress(3, 46));
  expect(createSaved(() => storage).of(bridges)).toEqual({ progress: bridgeProgress(3, 45, 46), rungs: ['bay/22'] });
  expect(createOldSaved(() => storage).of(bridges).progress).toBe(bridgeProgress(0, 45, 46));
});

it('repairs damaged fields and keeps readable rounds, levels and other profiles', () => {
  const { storage } = createStorage();
  const round = { position: 'kept', options: { niveau: '5' }, at: 10 };
  storage.setItem(STORAGE_KEY, savedText({ [bridges]: { round, progress: null }, echo: { progress: 'done' } }));
  storage.setItem(LEVELS_KEY, '{"version":1,"profiles":{"guest":{"games":{"echo":{"rungs":["other"]}}},"default":{"games":{"echo":{"rungs":[0,"1"]}}}}}');
  createSaved(() => storage).keepProgress(bridges, bridgeProgress(2, 45));
  expect(createOldSaved(() => storage).of(bridges)).toEqual({ round, progress: bridgeProgress(0, 45) });
  expect(createSaved(() => storage).of('echo')).toEqual({ progress: 'done', rungs: ['1'] });
  expect(JSON.parse(storage.getItem(LEVELS_KEY)!).profiles.guest.games.echo.rungs).toEqual(['other']);
});

it.each([STORAGE_KEY, LEVELS_KEY])('preserves a higher version of %s byte for byte', key => {
  const { storage } = createStorage();
  const future = '{"version":27,"other":"future data"}';
  storage.setItem(key, future);
  const store = createSaved(() => storage);
  store.keepProgress(bridges, bridgeProgress(3, 46));
  expect(createSaved(() => storage).of(bridges).progress).toBe(bridgeProgress(key === STORAGE_KEY ? 3 : 0, 46));
  store.erase(bridges);
  expect(storage.getItem(key)).toBe(future);
  expect(createSaved(() => storage).of(bridges)).toEqual({});
});

function refusing(storage: Storage, refuse: (key: string) => boolean): Storage {
  return { ...storage, setItem(key, value) {
    if (refuse(key)) throw Error('full');
    storage.setItem(key, value);
  } };
}

it('leaves unreleased fields in saved if levels refuses the migration', () => {
  const { storage } = createStorage();
  const round = { position: 'v1/0/17/03', options: { niveau: '17' }, at: 1 };
  const game = { progress: markWon('', 0, 17), round, rungs: ['plage/17'] };
  storage.setItem(STORAGE_KEY, savedText({ [sand]: game }));
  const store = createSaved(() => refusing(storage, key => key === LEVELS_KEY));
  store.keepRung(sand, 'plage/18');
  expect(JSON.parse(storage.getItem(STORAGE_KEY)!).games[sand]).toEqual(game);
  expect(store.of(sand)).toEqual({ ...game, rungs: ['plage/17', 'plage/18'] });
});

it('keeps a plain round for the visit when saved refuses it, like v0.2.173', () => {
  const { storage } = createStorage();
  const oldRound = { position: '1/-/e2e4', options: { mode: 'duo' }, at: 2 };
  const newRound = { ...oldRound, position: '1/-/e2e4 e7e5', at: 3 };
  createOldSaved(() => storage).keepRound('echecs', oldRound);
  const blocked = refusing(storage, key => key === STORAGE_KEY);
  const old = createOldSaved(() => blocked);
  const current = createSaved(() => blocked);
  old.keepRound('echecs', newRound);
  current.keepRound('echecs', newRound);
  expect(current.of('echecs')).toEqual(old.of('echecs'));
  expect(createSaved(() => storage).of('echecs').round).toEqual(oldRound);
});

it.each(games)('saves the same compatible win as v0.2.173 at the storage quota in $id', game => {
  const old = createStorage();
  const current = createStorage();
  const prior = savedText({ [game.id]: { progress: game.compatible }, other: { progress: 'p'.repeat(1_950) } });
  let quota = prior.length + STORAGE_KEY.length;
  const limited = ({ entries, storage }: ReturnType<typeof createStorage>) => ({
    ...storage,
    setItem(key: string, value: string) {
      const otherBytes = [...entries].reduce((size, [name, data]) => name === key ? size : size + name.length + data.length, 0);
      if (otherBytes + key.length + value.length > quota) throw new DOMException('full', 'QuotaExceededError');
      storage.setItem(key, value);
    },
  });
  old.storage.setItem(STORAGE_KEY, prior);
  current.storage.setItem(STORAGE_KEY, prior);
  createOldSaved(() => limited(old)).keepProgress(game.id, game.oldWin(game.compatible));
  const store = createSaved(() => limited(current));
  store.keepProgress(game.id, game.extended);
  store.keepProgress(game.id, game.oldWin(game.compatible));
  store.keepRung(game.id, 'new-mode/99');
  const round = { position: 'v1/0/17/03', options: { niveau: '17' }, at: 2 };
  store.keepRound(game.id, round);
  expect(current.storage.getItem(LEVELS_KEY)).toBeNull();
  expect(JSON.parse(current.storage.getItem(STORAGE_KEY)!)).toEqual(JSON.parse(old.storage.getItem(STORAGE_KEY)!));
  expect(store.of(game.id)).toEqual({ progress: game.expected, rungs: ['new-mode/99'], round });
  quota += 1_000;
  store.keepRound(game.id, undefined);
  expect(createSaved(() => current.storage).of(game.id)).toEqual({ progress: game.oldWin(game.compatible) });
});

it('erases a game in both entries while another new tab is open', () => {
  const { storage } = createStorage();
  const first = createSaved(() => storage);
  first.keepProgress(bridges, bridgeProgress(2, 45));
  first.keepRung(bridges, 'bay/17');
  const second = createSaved(() => storage);
  first.erase(bridges);
  second.keepProgress('echo', 'done');
  second.refresh();
  expect(second.of(bridges)).toEqual({});
  expect(createSaved(() => storage).of(bridges)).toEqual({});
});

it('prefers a plain rollback round while it exists and forgets both copies on a new tab', () => {
  const { storage } = createStorage();
  const current = createSaved(() => storage);
  const extended = { position: 'past the old limit', options: { niveau: '18' }, at: 20 };
  const plain = { position: 'old tab', options: { niveau: '5' }, at: 10 };
  current.keepRound(bridges, extended);
  const old = createOldSaved(() => storage);
  expect(old.of(bridges).round).toBeUndefined();
  old.keepRound(bridges, plain);
  expect(createSaved(() => storage).of(bridges).round).toEqual(plain);
  old.keepRound(bridges, undefined);
  expect(createSaved(() => storage).of(bridges).round).toEqual(extended);
  old.keepRound(bridges, plain);
  current.forgetRound(bridges);
  expect(createSaved(() => storage).of(bridges).round).toBeUndefined();
});

it('handles storage events between the writes and delivered late without a reply', async () => {
  const { storage } = createStorage();
  const window = Object.assign(new EventTarget(), { localStorage: storage });
  vi.stubGlobal('window', window);
  vi.resetModules();
  try {
    const { saved: listener } = await import('./saved');
    await Promise.all([import('../games/ponts-et-ilots'), import('../games/bocaux-de-sable')]);
    const events: Event[] = [];
    const writes: string[] = [];
    const setItem = storage.setItem;
    storage.setItem = (key, value) => {
      writes.push(key);
      const event = Object.assign(new Event('storage'), { key, oldValue: storage.getItem(key), newValue: value });
      setItem(key, value);
      events.push(event);
      window.dispatchEvent(event);
    };
    const a = createSaved(() => storage);
    const b = createSaved(() => storage);
    const plain = { position: 'plain', options: { niveau: '1' }, at: 100 };
    const extended = { position: 'extended', options: { niveau: '17' }, at: 40 };
    a.keepRound(bridges, plain);
    b.keepProgress(bridges, bridgeProgress(2, 45));
    a.keepRound(bridges, extended);
    expect(listener.of(bridges)).toEqual({ round: extended, progress: bridgeProgress(2, 45) });
    b.keepRound(bridges, plain);
    b.erase(bridges);
    a.keepProgress(sand, games[1].extended);
    const expectedWrites = [
      STORAGE_KEY,
      LEVELS_KEY, STORAGE_KEY,
      LEVELS_KEY, STORAGE_KEY,
      LEVELS_KEY, STORAGE_KEY,
      LEVELS_KEY, STORAGE_KEY,
      LEVELS_KEY, STORAGE_KEY,
    ];
    expect(writes).toEqual(expectedWrites);
    for (const event of events.reverse()) window.dispatchEvent(event);
    expect(writes).toEqual(expectedWrites);
    expect(listener.of(bridges)).toEqual({});
    expect(listener.of(sand).progress).toBe(games[1].extended);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('keeps wins and the last applicable round in a seeded interleaving of three tabs', { timeout: 2_000 }, () => {
  const { storage } = createStorage();
  const random = createRandom(114683);
  const pick = (max: number) => randomInt(random, max);
  const old = createOldSaved(() => storage);
  const a = createSaved(() => storage);
  const b = createSaved(() => storage);
  const tabs = [old, a, b];
  const won = new Set<number>();
  let oldWins = '';
  let endless = 0;
  let plain: SavedRound | undefined;
  let extended: SavedRound | undefined;
  for (let step = 0; step < 240; step++) {
    const tab = tabs[pick(tabs.length)];
    switch (pick(4)) {
      case 0:
      case 1: {
        const level = pick(60);
        if (tab === old) {
          oldWins = winBridge(oldWins, ['start', 'doubles', 'straits', 'bay'][Math.floor(level / 15)], level % 15);
          old.keepProgress(bridges, oldWins);
        } else {
          const extra = pick(20);
          tab.keepProgress(bridges, bridgeProgress(extra, level));
          endless = Math.max(endless, extra);
        }
        won.add(level);
        break;
      }
      case 2: {
        const beyond = tab !== old && pick(2) === 1;
        const round = { position: String(step), options: { niveau: beyond ? '17' : '3' }, at: pick(120_000) };
        tab.keepRound(bridges, round);
        plain = beyond ? undefined : round;
        if (tab !== old) extended = beyond ? round : undefined;
        break;
      }
      case 3:
        tab.keepRound(bridges, undefined);
        plain = undefined;
        if (tab !== old) extended = undefined;
        break;
    }
    if (pick(4) === 0) a.refresh();
    if (pick(4) === 0) b.refresh();
    const found = createSaved(() => storage).of(bridges);
    expect(found.round).toEqual(plain ?? extended);
    expect(createOldSaved(() => storage).of(bridges).round).toEqual(plain);
    if (won.size) expect(found.progress).toBe(bridgeProgress(endless, ...won));
  }
});

it('keeps a round that v0.2.173 cannot resume in saved while levels refuses it', () => {
  const { storage } = createStorage();
  createOldSaved(() => storage).keepRound(sand, { position: '0/3/1/01', options: {}, at: 1 });
  const round = { position: 'v1/0/3/1/01', options: {}, at: 2 };
  createSaved(() => refusing(storage, key => key === LEVELS_KEY)).keepRound(sand, round);
  expect(createSaved(() => storage).of(sand).round).toEqual(round);
});

it.each(games.flatMap(game => ['v2:opaque/é +  %', '{ "version" : 2, "progress": "é +" }']
  .map(future => ({ game, future }))))('preserves newer levels progress alongside classic saves in $game.id ($future)', ({ game, future }) => {
  const { storage } = createStorage();
  storage.setItem(LEVELS_KEY, levelText({ [game.id]: { progress: future } }));
  storage.setItem(STORAGE_KEY, savedText({ [game.id]: { progress: game.compatible } }));
  const store = createSaved(() => storage);
  const round = { position: 'classic', options: { vue: '2d' }, at: 1 };
  const won = game.oldWin(game.compatible);
  const stillFuture = () =>
    expect(JSON.parse(storage.getItem(LEVELS_KEY)!).profiles.default.games[game.id].progress).toBe(future);
  expect(store.of(game.id).progress).toBe(game.compatible);
  store.keepRound(game.id, round);
  stillFuture();
  store.keepProgress(game.id, won);
  stillFuture();
  store.keepView(game.id, '3d');
  stillFuture();
  expect(createOldSaved(() => storage).of(game.id)).toEqual({ progress: won, round: { ...round, options: { vue: '3d' } } });
  store.forgetRound(game.id);
  stillFuture();
  expect(createOldSaved(() => storage).of(game.id)).toEqual({ progress: won });
});
