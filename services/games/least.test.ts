// The oldest archive that may run, as each of them reads and writes it.
import { readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { STARTED } from './app';
import { AGAIN } from './copies';
import { ARCHIVE, OLD } from './least';
import { BaseRefused } from './start';
import { ANN, begin, BOB, ends, newVolume, type Volume } from './trial/program';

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
  expect([told, look()]).toEqual([[OLD], before]);
  const next = await run(volume, 3, 3); // the way back between two archives that both know it
  await next.run(0);
  expect(next.told).toEqual([STARTED, 'play open']);
});

it('opens play to nobody when the bucket was silent at the start and says it later', async () => {
  const volume = newVolume();
  await (await run(volume, 3, 3)).stop();
  volume.store.state.silent = true;
  const service = await run(volume, 2, 0);
  for (const [id, at] of [[ANN, 0], [BOB, 1]] as const) service.people.addPerson('adult', [at, 0], undefined, id);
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
