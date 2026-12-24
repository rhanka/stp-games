import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { createSimulator } from '../../src/core/net/simulator';
import { AGAIN, createCopies, openBase, QUIET } from './copies';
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
  const { base, from } = await openBase(file, store, withdrawAll);
  const copies = createCopies({ base, file, store, clock, failed });
  const people = createPeople(base, copies.changed);
  const run = async (ms: number) => {
    turn(ms);
    for (let i = 0; i < 50; i++) await Promise.resolve();
  };
  return { file, folder: folders.at(-1)!, base, from, copies, people, store, failed, run };
}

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
  await run(QUIET);
  expect(store.held.size).toBe(2);
});

it('copies a little after the last of several writes, and leaves nothing beside the base', async () => {
  const { people, store, run, folder } = await begin();
  agree(people);
  expect(store.held.size).toBe(0);
  await run(QUIET);
  expect([...store.held.keys()]).toEqual([`copy-${String(QUIET).padStart(13, '0')}.sqlite`]);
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

it('withdraws every yes of a file that is not proved to be the living one', async () => {
  const { file, people, store, copies } = await begin();
  const { ann, bob, cookie } = agree(people);
  await copies.stop();
  const old = readFileSync(file); // whoever keeps the volume has this
  const next = await openBase(file, store, withdrawAll);
  expect(next.from).toBe('file');
  next.base.exec('UPDATE request SET open = 0'); // the no
  const later = createCopies({ base: next.base, file, store, clock: createSimulator({ codes: {} }).clock, failed() {} });
  await later.stop();
  writeFileSync(file, old);
  const { base, from } = await openBase(file, store, withdrawAll);
  const back = createPeople(base);
  expect([from, back.has(ann), back.agreement(ann, bob), back.who({ headers: { cookie } } as never)]).toEqual(['old file', true, undefined, undefined]);
  base.close();
});

it('withdraws every yes after a stop that was not an ordinary one, and when the mark did not reach the store', async () => {
  for (const how of ['cut', 'cut after a good start', 'the store fails at the end']) {
    const first = await begin();
    const { ann, bob } = agree(first.people);
    let { base } = first;
    if (how === 'cut after a good start') {
      await first.copies.stop();
      ({ base } = await openBase(first.file, first.store, withdrawAll));
      expect(createPeople(base).agreement(ann, bob), how).toBeDefined();
    }
    if (how === 'the store fails at the end') {
      first.store.state.fails = true;
      await first.copies.stop();
      expect(first.failed).toHaveBeenCalled();
      first.store.state.fails = false;
    } else base.close();
    const again = await openBase(first.file, first.store, withdrawAll);
    expect([again.from, createPeople(again.base).agreement(ann, bob)], how).toEqual(['old file', undefined]);
    again.base.close();
  }
});

it('does not open its file while the store does not answer: an old mark could serve again', async () => {
  const { file, store, copies } = await begin();
  await copies.stop();
  store.state.fails = true;
  await expect(openBase(file, store, withdrawAll)).rejects.toThrow();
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
  expect(failed).toHaveBeenCalledOnce();
  expect(people.agreement(ann, bob)).toBeDefined();
  store.state.fails = false;
  await run(AGAIN);
  expect(store.held.size).toBe(1);
});

it('keeps the copies seven days: whoever was erased is gone after that', async () => {
  const { people, store, run, copies } = await begin();
  agree(people);
  await run(QUIET);
  const [old] = store.held.keys();
  await run(6 * DAY);
  copies.changed();
  await run(QUIET);
  expect(store.held.has(old)).toBe(true);
  await run(DAY);
  copies.changed();
  await run(QUIET);
  expect(store.held.has(old)).toBe(false);
  expect(store.held.size).toBe(2);
});

it('copies what is not copied yet before the service stops', async () => {
  const { people, store, copies } = await begin();
  agree(people);
  await copies.stop();
  expect(store.held.size).toBe(2);
});
