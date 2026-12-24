// The service as it starts on a machine: the script of the rules as it is built, a base in a file, and two devices on real sockets.
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { pageClock } from '../../src/core/net/wire';
import { takePlace } from '../../src/duo/players';
import { playersOn } from '../../src/duo/service';
import { createSeat } from '../../src/games/aligne-4/online/seat';
import { buildRules } from '../../src/shell/build/rules';
import { start } from './start';
import { createPeople, type People, withdrawAll } from './trial/people';
import { memoryStore } from './trial/store';

it('holds a round with the rules as they are built', async () => {
  const { source: script, sha256: rules } = await buildRules(join(import.meta.dirname, '../..'));
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  const origin = 'http://games.test';
  let people!: People;
  const store = memoryStore();
  const service = await start({
    trial: true, origin, port: 0, host: '127.0.0.1', script, store, withdrawAll, tell() {},
    file: join(folder, 'games.sqlite'),
    accountsOn: (base, changed) => (people = createPeople(base, changed)),
  });
  try {
    const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
    people.ask(ann, bob);
    people.say(bob, people.asked(bob)[0].request, bob, true);
    const base = `127.0.0.1:${(service.server.address() as AddressInfo).port}`;
    const seats = await Promise.all([[ann, bob], [bob, ann]].map(async ([me, friend]) => {
      const headers = { cookie: people.open(me), origin };
      const players = playersOn({
        rules,
        fetch: (path, init) => fetch(`http://${base}${path as string}`, { ...init, headers: { ...init?.headers, ...headers } }),
        open: () => new WebSocket(`ws://${base}/rooms/ws`, { headers } as unknown as string[]),
      });
      return createSeat({ connect: (await takePlace(players, 'aligne-4', friend, pageClock))!.connect });
    }));
    await vi.waitFor(() => expect(seats.map((seat) => seat.table.value?.here)).toEqual([3, 3]), 5000);
    seats.find((seat) => seat.table.value!.round.turn === seat.table.value!.seat)!.play(3);
    await vi.waitFor(() => expect(seats.map((seat) => seat.table.value!.round.moves)).toEqual([[3], [3]]), 5000);
  } finally {
    await service.stop();
    rmSync(folder, { recursive: true });
  }
  expect([...store.held.keys()].map((name) => name.replace(/\d+/, 'time')).sort()).toEqual(['copies/time.sqlite', 'marks/last-copy', 'marks/living']);
});

it('says that it has stopped only once the last copy and its token are in the store: another program may then start', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  const store = memoryStore();
  const seen: string[][] = [];
  const service = await start({
    trial: true, origin: 'http://games.test', port: 0, host: '127.0.0.1', script: 'var rooms = { game: {} }', store, withdrawAll,
    file: join(folder, 'games.sqlite'), accountsOn: createPeople,
    tell: (event) => seen.push([event, ...store.held.keys()].map((name) => name.replace(/\d+/, 'time'))),
  });
  await service.stop();
  rmSync(folder, { recursive: true });
  expect(seen.map(([event]) => event)).toEqual(['started', 'stopped']);
  expect(seen[1].slice(1).sort()).toEqual(['copies/time.sqlite', 'marks/last-copy', 'marks/living']);
});
