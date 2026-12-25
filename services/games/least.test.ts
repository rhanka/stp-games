// The oldest archive that may run, as each of them reads and writes it.
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { STARTED } from './app';
import { AGAIN, STALE } from './copies';
import { ARCHIVE, OLD, WRONG } from './least';
import { BaseRefused } from './start';
import { ANN, begin, BOB, ends, kill, newVolume, type Volume } from './trial/program';

afterEach(async () => { for (const end of ends.splice(0).reverse()) await end(); });
const run = (volume: Volume, own: number, least: number, told: string[] = []) => begin(volume, '', 'before', told, undefined, { archive: { own, least } });
const least = ({ store }: Volume) => [...store.held.keys()].filter((name) => name.startsWith('marks/least/')).sort().map((name) => name.slice(12)).join();
const put = ({ store }: Volume, name: string) => void store.held.set(`marks/least/${name}`, new Uint8Array());

it('goes up with the archive that asks it, and never down', async () => {
  const volume = newVolume();
  expect(ARCHIVE.least).toBeLessThanOrEqual(ARCHIVE.own); // or it would shut itself out
  await (await run(volume, 1, 0)).stop();
  expect(least(volume)).toBe(''); // nothing before the opening
  const seen: string[] = [];
  for (const [own, asks] of [[2, 1], [5, 3], [5, 2], [4, 0], [12, 10], [10, 9]]) {
    const service = await run(volume, own, asks);
    await service.run(0);
    expect(service.told).toEqual([STARTED, 'play open']);
    await service.stop();
    seen.push(least(volume));
  }
  expect(seen).toEqual(['000001', '000001,000003', '000001,000003', '000001,000003', '000001,000003,000010', '000001,000003,000010']);
  put(volume, '000002'); // an old write that the bucket takes long after
  await expect(run(volume, 9, 0)).rejects.toThrow(BaseRefused);
  await (await run(volume, 10, 0)).stop();
});

it('refuses an archive that is too old in one line, before its base is touched', async () => {
  const volume = newVolume();
  await (await run(volume, 3, 3)).stop();
  const look = () => [readFileSync(volume.file, 'latin1'), readFileSync(`${volume.file}.sure`, 'latin1'), ...[...volume.store.held].map(([name, bytes]) => `${name} ${bytes.length}`)];
  const before = look();
  const told: string[] = [];
  await expect(run(volume, 2, 1, told)).rejects.toThrow(BaseRefused);
  expect([told, look()]).toEqual([['the oldest version allowed: marks/least/000003', OLD], before]);
  const other = { ...newVolume(), store: volume.store };
  await expect(run(other, 2, 1)).rejects.toThrow(BaseRefused);
  expect([other.file, `${other.file}.lock`].map((file) => existsSync(file))).toEqual([false, false]);
  const next = await run(volume, 3, 3); // the way back between two archives that both know it
  await next.run(0);
  expect(next.told).toEqual([STARTED, 'play open']);
  await next.stop();
  // A number that nobody here has written, however high: the journal names the file to take away.
  put(volume, '999999');
  told.length = 0;
  await expect(run(volume, 3, 3, told)).rejects.toThrow(BaseRefused);
  expect(told).toEqual(['the oldest version allowed: marks/least/999999', OLD]);
  volume.store.held.delete('marks/least/999999');
  await (await run(volume, 3, 3)).stop();
});

it('starts with no number that would shut it out, or that no file can have', async () => {
  for (const [own, asks] of [[1, 2], [1, -1], [1_000_000, 1_000_000], [2, 1.5], [NaN, 0]]) {
    const told: string[] = [];
    await expect(run(newVolume(), own, asks, told)).rejects.toThrow(BaseRefused);
    expect(told).toEqual([WRONG]); // one line for the operator, and the code 1
  }
});

it('believes no list that lacks what the bucket has just taken, and opens by itself once it has it', async () => {
  const volume = newVolume();
  const first = await run(volume, 3, 3);
  for (const [id, at] of [[ANN, 0], [BOB, 1]] as const) first.people.addPerson('adult', [at, 0], undefined, id);
  await first.stop();
  put(volume, '000004');
  volume.store.held.set(`marks/erased/${BOB}`, new Uint8Array());
  const { list } = volume.store;
  const known = new Set((await list()).filter((name) => !name.endsWith('/000004') && !name.endsWith(BOB)));
  volume.store.list = async () => (await list()).filter((name) => known.has(name)); // well formed, and late
  for (const own of [4, 3]) {
    const service = await run(volume, own, 3);
    for (let i = 0; i < 3; i++) await service.run(AGAIN);
    expect([service.told.filter((one) => one === STALE).length === 1, service.told.includes('play open'), service.people.has(BOB)]).toEqual([true, false, true]);
    if (own === 4) {
      await service.stop();
      continue;
    }
    volume.store.list = list;
    await service.run(AGAIN);
    expect([service.told.slice(-2), service.people.has(BOB)]).toEqual([['the oldest version allowed: marks/least/000004', `play closed: ${OLD}`], false]);
    await service.stop();
  }
  volume.store.list = async () => (await list()).filter((name) => known.has(name));
  const last = await run(volume, 4, 3);
  await last.run(AGAIN);
  expect(last.told).not.toContain('play open');
  volume.store.list = list;
  await last.run(AGAIN);
  const { length } = last.told;
  expect([last.told.at(-1), last.people.has(BOB)]).toEqual(['play open', false]);
  await last.run(AGAIN);
  expect(last.told.length).toBe(length);
  expect([...volume.store.held.keys()].filter((name) => name.startsWith('marks/listed/')).length).toBe(4); // one for each start, however often it is asked
});

it('puts its file again when somebody has taken it away while the list was late, and opens by itself', async () => {
  const volume = newVolume();
  const { list } = volume.store;
  volume.store.list = async () => (await list()).filter((name) => !name.startsWith('marks/listed/'));
  const service = await run(volume, 1, 0);
  await service.run(AGAIN);
  const ours = () => [...volume.store.held.keys()].filter((name) => name.startsWith('marks/listed/'));
  const [name] = ours();
  volume.store.held.delete(name); // by hand, or by a rule of the bucket
  volume.store.list = list;
  await service.run(AGAIN);
  await service.run(AGAIN);
  expect([ours(), service.told.at(-1)]).toEqual([[name], 'play open']);
});

it('is killed around the writing of the mark: play was not open yet, and the mark holds from the moment the bucket has it', async () => {
  for (const isTaken of [false, true]) {
    const volume = newVolume();
    const { put: take } = volume.store;
    const [first, told]: string[][] = [[], []];
    const lefts: Volume[] = [];
    volume.store.put = async (name, bytes) => {
      if (isTaken) await take(name, bytes);
      if (name.startsWith('marks/least/')) lefts.push(kill(volume), kill(volume)); // before the program has its answer
      if (!isTaken) await take(name, bytes);
      if (name.startsWith('marks/least/')) expect(first).not.toContain('play open');
    };
    await run(volume, 3, 3, first);
    expect(lefts.length, String(isTaken)).toBe(2);
    const [left, again] = lefts;
    const older = run(left, 2, 0, told);
    if (isTaken) {
      await expect(older).rejects.toThrow(BaseRefused);
      expect(told).toEqual(['the oldest version allowed: marks/least/000003', OLD]);
    } else {
      await (await older).run(0); // nobody has played with the newer one: nothing to protect yet
      expect(told.at(-1)).toBe('play open');
    }
    const next = await run(again, 3, 3);
    await next.run(0);
    expect([least(again), next.told.at(-1)]).toEqual(['000003', 'play open']);
  }
});

it('says how many starts the bucket has, above a thousand', async () => {
  const volume = newVolume();
  for (let i = 0; i < 999; i++) volume.store.held.set(`marks/listed/${i}`, new Uint8Array());
  const first = await run(volume, 1, 0);
  await first.run(0);
  expect(first.told).toEqual([STARTED, 'play open']);
  await first.stop();
  const next = await run(volume, 1, 0);
  await next.run(0);
  expect(next.told).toEqual(['files in marks/listed/: 1001', STARTED, 'play open']);
});

it('opens play to nobody when the bucket was silent at the start and says it later', async () => {
  const volume = newVolume();
  const first = await run(volume, 3, 3);
  for (const [id, at] of [[ANN, 0], [BOB, 1]] as const) first.people.addPerson('adult', [at, 0], undefined, id);
  first.people.ask(ANN, BOB);
  first.people.say(BOB, first.people.asked(BOB)[0].request, BOB, true);
  await first.run(0);
  expect(first.mayPlay()).toBe(true);
  await first.stop();
  volume.store.state.silent = true;
  const service = await run(volume, 2, 0);
  // It cannot know yet that it is too old. All that it changes in the base is to take away: the people stay, every yes is gone.
  expect([service.people.has(ANN), service.people.has(BOB), service.people.agreement(ANN, BOB), service.told.includes('every yes withdrawn')]).toEqual([true, true, undefined, true]);
  volume.store.state.silent = false;
  for (let i = 0; i < 5; i++) await service.run(AGAIN);
  expect([service.mayPlay(), service.told.at(-1), service.told.includes('play open'), least(volume)]).toEqual([false, `play closed: ${OLD}`, false, '000003']);
});

it('keeps play closed on a name that is no number, asks nothing more, and still takes a no', async () => {
  for (const name of ['two', '-1', '1', '0000003', '000003.old']) {
    const volume = newVolume();
    put(volume, ''); // the folder alone, as some consoles write it, is nothing
    put(volume, name);
    const service = await run(volume, 3, 3);
    await service.run(0);
    expect(service.told, name).toEqual([`strange name in the bucket: marks/least/${name}`, STARTED, 'play closed: the oldest version allowed cannot be read']);
    for (const [id, at] of [[ANN, 0], [BOB, 1]] as const) service.people.addPerson('adult', [at, 0], undefined, id);
    service.people.ask(ANN, BOB);
    const [{ request }] = service.people.asked(BOB);
    expect([service.mayPlay(), volume.store.held.has('marks/least/000003')], name).toEqual([false, false]);
    expect((await service.post('connections/answer', { request, child: BOB, yes: false })).status, name).toBe(204);
  }
  // The bucket does not take the number: play waits, and it is asked again.
  const volume = newVolume();
  const { put: take } = volume.store;
  volume.store.put = async (name, bytes) => (name.startsWith('marks/least/') ? Promise.reject(new Error('Not now')) : take(name, bytes));
  const service = await run(volume, 3, 3);
  await service.run(AGAIN);
  expect([service.told.includes('play open'), least(volume)]).toEqual([false, '']);
  volume.store.put = take;
  await service.run(AGAIN);
  expect([service.told.at(-1), least(volume)]).toEqual(['play open', '000003']);
});
