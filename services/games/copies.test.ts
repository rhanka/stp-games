import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { createSimulator } from '../../src/core/net/simulator';
import { AGAIN, createCopies, openBase, PACE, QUIET, SILENT } from './copies';
import { createPeople, withdrawAll } from './trial/people';
import { memoryStore } from './trial/store';

const DAY = 86_400_000;
const folders: string[] = [];
afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true })));

async function begin(store = memoryStore()) {
  folders.push(mkdtempSync(join(tmpdir(), 'games-')));
  const file = join(folders.at(-1)!, 'games.sqlite');
  const { clock, run: turn } = createSimulator({ codes: {} });
  const failed = vi.fn();
  const { base, from } = await openBase(file, store, withdrawAll, clock);
  const copies = createCopies({ base, from, file, store, clock, failed });
  const people = createPeople(base, copies.changed);
  const run = async (ms: number) => {
    turn(ms);
    for (let i = 0; i < 50; i++) await Promise.resolve();
  };
  return { clock, file, folder: folders.at(-1)!, base, from, copies, people, store, failed, run };
}

const copiesIn = (store: ReturnType<typeof memoryStore>) => [...store.held.keys()].filter((name) => name.startsWith('copy-'));

/** Two adults who have an agreement, and a device each. */
function agree(people: Awaited<ReturnType<typeof begin>>['people']) {
  const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
  people.ask(ann, bob);
  people.say(bob, people.asked(bob)[0].request, bob, true);
  return { ann, bob, cookie: people.open(ann) };
}

it('copies too when somebody comes, or opens a device', async () => {
  const { people, store, run } = await begin();
  const ann = people.addPerson('adult', [10, 0]);
  await run(QUIET);
  people.open(ann);
  await run(PACE);
  expect(copiesIn(store).length).toBe(2);
});

it('makes one copy of several writes, and leaves nothing beside the base', async () => {
  const { people, store, run, folder } = await begin();
  agree(people);
  expect(copiesIn(store)).toEqual([]);
  await run(QUIET);
  expect(copiesIn(store)).toEqual([`copy-${String(QUIET).padStart(13, '0')}.sqlite`]);
  expect(readdirSync(folder)).toEqual(['games.sqlite']);
});

it('withdraws every yes and closes every device when a copy comes back, and keeps the people', async () => {
  const first = await begin();
  const { ann, bob, cookie } = agree(first.people);
  expect(first.people.agreement(ann, bob)).toBeDefined();
  await first.run(QUIET);
  const { from, people } = await begin(first.store); // on an empty volume
  expect(from).toBe('copy');
  expect([people.has(ann), people.has(bob)]).toEqual([true, true]);
  expect(people.agreement(ann, bob)).toBeUndefined();
  expect(people.who({ headers: { cookie } } as never)).toBeUndefined();
  people.ask(ann, bob);
  expect(people.agreement(ann, bob)).toBeUndefined(); // the yes of before does not count for the new request
  people.say(bob, people.asked(bob)[0].request, bob, true);
  expect(people.agreement(ann, bob)).not.toBe(first.people.agreement(ann, bob));
});

it('takes the copy before a damaged one, and a new base without any', async () => {
  const first = await begin();
  const { ann } = agree(first.people);
  await first.run(QUIET);
  first.store.held.set('copy-9999999999999.sqlite', new Uint8Array(5000).fill(7));
  first.store.held.set('something else', new Uint8Array(3));
  const second = await begin(first.store);
  expect([second.from, second.people.has(ann)]).toEqual(['copy', true]);
  expect(readdirSync(second.folder)).toEqual(['games.sqlite']);
  expect((await begin()).from).toBe('nothing');
});

it('goes on from its own file after an ordinary stop, and does not put a half-written copy in its place', async () => {
  const { file, people, store, copies } = await begin();
  const { ann, bob } = agree(people);
  const agreement = people.agreement(ann, bob);
  await copies.stop();
  writeFileSync(`${file}.part`, 'half');
  const again = await openBase(file, store, withdrawAll);
  expect([again.from, createPeople(again.base).agreement(ann, bob)]).toEqual(['file', agreement]);
  again.base.close();
});

/** The base of this file, as the next start finds it. */
async function next(first: Awaited<ReturnType<typeof begin>>, ids: { ann: string; bob: string; cookie: string }) {
  const { base, from } = await openBase(first.file, first.store, withdrawAll, first.clock);
  const people = createPeople(base);
  const found = { from, agreed: people.agreement(ids.ann, ids.bob) !== undefined, device: people.who({ headers: { cookie: ids.cookie } } as never) !== undefined, kept: people.has(ids.ann) };
  return { ...found, base };
}
const LIVING = { from: 'file', agreed: true, device: true, kept: true };
const WITHDRAWN = { from: 'old file', agreed: false, device: false, kept: true };

it('withdraws nothing after a hard stop, once the change has reached the store', async () => {
  const first = await begin();
  const ids = agree(first.people);
  await first.run(0);
  first.base.close(); // no ordinary stop, and no copy yet
  const again = await next(first, ids);
  expect(again).toMatchObject(LIVING);
  again.base.close();
  const twice = await next(first, ids); // it serves as long as nothing changes
  expect(twice).toMatchObject(LIVING);
  twice.base.close();
});

it('withdraws every yes after a stop between the two writings', async () => {
  const first = await begin();
  const ids = agree(first.people);
  await first.run(0);
  first.store.state.fails = true;
  first.copies.changed();
  await first.run(0);
  first.base.close();
  first.store.state.fails = false;
  const again = await next(first, ids);
  expect(again).toMatchObject(WITHDRAWN);
  again.base.close();
});

it.each(['a hard stop', 'an ordinary stop'])('withdraws every yes of an older file that is put back after %s', async (how) => {
  const first = await begin();
  const ids = agree(first.people);
  await first.run(0);
  const old = readFileSync(first.file);
  first.people.say(ids.bob, first.people.agreement(ids.ann, ids.bob)!, ids.bob, false);
  await first.run(0);
  if (how === 'a hard stop') first.base.close();
  else await first.copies.stop();
  writeFileSync(first.file, old);
  const again = await next(first, ids);
  expect(again).toMatchObject(WITHDRAWN);
  // The base that starts so has a mark of its own at once: the same old file proves nothing the next time either.
  await createCopies({ ...first, ...again, from: 'old file' }).stop();
  writeFileSync(first.file, old);
  const twice = await next(first, ids);
  expect(twice).toMatchObject(WITHDRAWN);
  twice.base.close();
});

it.each(['fails', 'silent'] as const)('withdraws every yes when the store is away at the start (%s)', async (how) => {
  const first = await begin();
  const ids = agree(first.people);
  await first.copies.stop();
  first.store.state[how] = true;
  const starts = next(first, ids);
  await first.run(SILENT);
  const again = await starts;
  expect(again).toMatchObject(WITHDRAWN);
  again.base.close();
});

it('writes the last mark alone when many changes come at once, one after the other', async () => {
  const first = await begin();
  await first.run(0);
  const order: string[] = [];
  let answer = () => {};
  const put = vi.spyOn(first.store, 'put').mockImplementation((_, bytes) => new Promise<undefined>((done) => {
    order.push(Buffer.from(bytes).toString());
    answer = () => {
      first.store.held.set('living', bytes);
      done(undefined);
    };
  }));
  const ids = agree(first.people);
  first.copies.changed();
  expect(put).toHaveBeenCalledOnce();
  answer();
  await first.run(0);
  expect(put).toHaveBeenCalledTimes(2);
  answer();
  await first.run(0);
  expect([put.mock.calls.length, first.base.prepare('SELECT mark FROM living').all()]).toEqual([2, [{ mark: order[1] }]]);
  first.base.close();
  const again = await next(first, ids);
  expect(again).toMatchObject(LIVING);
  again.base.close();
});

it('sends a mark again when the store has failed or said nothing', async () => {
  for (const how of ['fails', 'silent'] as const) {
    const first = await begin();
    await first.run(0);
    first.store.state[how] = true;
    const ids = agree(first.people);
    await first.run(0);
    await first.run(SILENT);
    expect(first.failed, how).toHaveBeenCalled();
    first.store.state[how] = false;
    await first.run(AGAIN);
    first.base.close();
    const again = await next(first, ids);
    expect(again, how).toMatchObject(LIVING);
    again.base.close();
  }
});

it('copies at a fixed pace, however much is written', async () => {
  const { store, run, copies } = await begin();
  for (let ms = 0; ms < 10 * PACE; ms += 500) {
    copies.changed();
    await run(500);
  }
  expect(copiesIn(store).length).toBe(10);
});

it('does not start from an empty base when the store does not answer', async () => {
  const store = memoryStore();
  store.state.fails = true;
  await expect(begin(store)).rejects.toThrow();
});

it('stops nobody when a copy fails, and tries again', async () => {
  const { people, store, run, failed } = await begin();
  store.state.fails = true;
  const { ann, bob } = agree(people);
  await run(QUIET);
  expect(failed).toHaveBeenCalled();
  expect(people.agreement(ann, bob)).toBeDefined();
  store.state.fails = false;
  await run(PACE);
  expect(copiesIn(store).length).toBe(1);
});

it('keeps the copies seven days: whoever was erased is gone after that', async () => {
  const { people, store, run, copies } = await begin();
  agree(people);
  await run(QUIET);
  const [old] = copiesIn(store);
  await run(6 * DAY);
  copies.changed();
  await run(QUIET);
  expect(store.held.has(old)).toBe(true);
  await run(DAY);
  copies.changed();
  await run(QUIET);
  expect(store.held.has(old)).toBe(false);
  expect(copiesIn(store).length).toBe(2);
});

it('copies what is not copied yet before the service stops', async () => {
  const { people, store, copies } = await begin();
  agree(people);
  await copies.stop();
  expect(copiesIn(store).length).toBe(1);
});
