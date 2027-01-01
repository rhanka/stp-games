import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSimulator } from '../../../src/core/net/simulator';
import type { Data } from '../../../src/core/net/wire';
import { readTable, writeCommand } from '../../../src/games/aligne-4/online/messages';
import { AGAIN } from '../copies';
import { start } from '../start';
import { erasing } from './erasing';
import { FIRST_ADULT, FIRST_CHILD, SECOND_ADULT, SECOND_CHILD, addAll } from './page';
import { createPeople, type People } from './people';
import { roomsOn } from './rooms';
import { folderStore } from './store';

const ORIGIN = 'http://127.0.0.1';
const incoming = (cookie = '', url = '/', method = 'GET') => ({ url, method, headers: { cookie, origin: ORIGIN } }) as IncomingMessage;

/** Exercise the same routes and referee without opening a socket. All paths belong to this drill. */
export async function drill(script: string, report: (line: string) => void) {
  const folder = mkdtempSync(join(tmpdir(), 'games-restore-'));
  const volume = join(folder, 'volume');
  const bucket = join(folder, 'bucket');
  const unavailable = join(folder, 'unavailable');
  const file = join(volume, 'families.sqlite');
  const { clock, run } = createSimulator({ codes: {} });
  run(Date.now());
  mkdirSync(volume);
  const store = folderStore(bucket);
  let people!: People;
  let service: Awaited<ReturnType<typeof start>> | undefined;
  const begin = async () => {
    service = await start({
      host: '127.0.0.1', origin: ORIGIN, file, store, script, clock, roomsOn,
      strictRecovery: true, trial: true, ...erasing, tell() {},
      accountsOn(base, changed) {
        people = createPeople(base, changed);
        addAll(people, base);
        return people;
      },
    });
    return service;
  };
  const stop = async () => {
    await service?.stop();
    service = undefined;
    run(1000);
  };
  const settle = async () => {
    for (let turn = 0; turn < 30; turn++) await Promise.resolve();
  };
  const call = (cookie: string, route: string, body?: object) => service!.answer(incoming(cookie, '/api/games/' + route, body ? 'POST' : 'GET'), Buffer.from(body ? JSON.stringify(body) : ''));
  const answerPair = async (yes: boolean, adult: string, cookie: string) => {
    const [{ request, child }] = people.asked(adult);
    return call(cookie, 'v1/connections/answer', { request, child: child.id, yes });
  };
  const refuseWithBucketDown = async (post: Promise<Response>) => {
    await settle();
    run(AGAIN);
    return post;
  };
  try {
    await begin();
    const [adult1, adult2, child1, child2] = [FIRST_ADULT, SECOND_ADULT, FIRST_CHILD, SECOND_CHILD].map(people.open);
    assert.equal((await call(child1, 'v1/connections', { nickname: [1, 1] })).status, 204);
    assert.equal((await answerPair(true, FIRST_ADULT, adult1)).status, 204);
    assert.equal((await answerPair(true, SECOND_ADULT, adult2)).status, 204);
    const place1 = service!.rounds.open(incoming(child1), 'aligne-4', SECOND_CHILD)!;
    const place2 = service!.rounds.open(incoming(child2), 'aligne-4', FIRST_CHILD)!;
    const heard: Data[][] = [[], []];
    const closed: number[] = [];
    const rules = createHash('sha256').update(script).digest('hex');
    const guests = [place1, place2].map((place, index) => {
      const guest = service!.rounds.attach(incoming(index === 0 ? child1 : child2), { send: (data) => heard[index].push(data), close: (code) => closed.push(code) });
      guest.message(JSON.stringify({ ticket: place.room, rules, device: `trial-device-00${index}`, take: true }));
      return guest;
    });
    assert.deepEqual(heard.map((one) => typeof one[0]), ['string', 'string']);
    const table = readTable(heard[0].find((data): data is Uint8Array => data instanceof Uint8Array)!);
    assert.ok(table);
    guests[table.round.turn === table.seat ? 0 : 1].message(writeCommand({ type: "play", round: table.number, count: 0, column: 0 }));
    assert.ok(heard.every((one) => one.some((data) => data instanceof Uint8Array && readTable(data)?.round.moves.length === 1)));
    copyFileSync(file, join(folder, 'old-volume'));
    report('Played Aligne 4 and checked a referee move on both seats.');

    renameSync(bucket, unavailable);
    const refused = await refuseWithBucketDown(answerPair(false, SECOND_ADULT, adult2));
    assert.equal(refused.status, 202);
    assert.match(await refused.text(), /Pending/);
    assert.equal(closed.length, 2);
    const erased = await refuseWithBucketDown(call(adult2, 'v1/people/erase', { id: SECOND_CHILD }));
    assert.equal(erased.status, 202);
    assert.match(await erased.text(), /Pending/);
    assert.equal(people.has(SECOND_CHILD), false);
    assert.equal((await call(child2, 'v1/me')).status, 401);
    report('A dead bucket left withdrawal and erasure pending. Both seats closed and the erased player’s session failed.');

    renameSync(unavailable, bucket);
    run(AGAIN);
    await settle();
    assert.ok((await store.list()).includes(`marks/erased/${SECOND_CHILD}`));
    await stop();
    rmSync(volume, { recursive: true });
    mkdirSync(volume);
    const restored = await begin();
    assert.equal(restored.from, 'last copy');
    assert.equal(people.has(SECOND_CHILD), false);
    assert.equal(people.agreement(FIRST_CHILD, SECOND_CHILD), undefined);
    assert.equal((await call(child1, 'v1/me')).status, 401);
    assert.equal((await call(people.open(FIRST_ADULT), 'v1/me')).status, 200);
    report('Lost the entire volume. The proved copy restored without the erased player, the withdrawn right or old sessions.');
    await stop();

    // Keep the clean-stop proof and copied database while withholding one tombstone.
    const mark = join(bucket, 'marks/erased', SECOND_CHILD);
    const missing = join(folder, 'missing-mark');
    renameSync(mark, missing);
    await begin();
    assert.equal((await call('', 'v1/me')).status, 503);
    assert.equal(service!.rounds.open(incoming(child1), 'aligne-4', SECOND_CHILD), null);
    await stop();
    renameSync(missing, mark);
    report('Removed an erasure mark from a proved bucket. The incomplete inventory kept ingress closed.');

    // Start from the earlier volume image while the newer far proof still exists.
    copyFileSync(join(folder, 'old-volume'), file);
    await begin();
    assert.equal((await call(child1, 'v1/me')).status, 503);
    assert.equal(service!.rounds.open(incoming(child1), 'aligne-4', SECOND_CHILD), null);
    await stop();
    report('A rolled-back volume stayed closed.');

    // A crash during a SQLite update rolls the transaction back. The unusable
    // previous proof still leaves the service closed after the crash.
    const crashed = spawnSync(process.execPath, ['--input-type=module', '-e',
      "import { DatabaseSync } from 'node:sqlite'; const db = new DatabaseSync(process.argv[1]); db.exec('BEGIN; CREATE TABLE interrupted (one INTEGER); INSERT INTO interrupted VALUES (1)'); process.kill(process.pid, 'SIGKILL');", file]);
    assert.equal(crashed.signal, 'SIGKILL');
    await begin();
    assert.equal((await call(child1, 'v1/me')).status, 503);
    assert.equal(service!.base.prepare("SELECT 1 FROM sqlite_master WHERE name = 'interrupted'").get(), undefined);
    await stop();
    report('Killed a writer midway through a transaction. Restart stayed closed.');

    // Exercise a genuine SQLite FULL result without filling the workstation.
    const full = join(folder, 'full');
    mkdirSync(full);
    service = await start({
      host: '127.0.0.1', origin: ORIGIN, file: join(full, 'db'), store: folderStore(join(full, 'bucket')), script, clock, roomsOn,
      strictRecovery: true, trial: true, ...erasing, tell() {},
      accountsOn(base, changed) {
        people = createPeople(base, changed);
        addAll(people, base);
        return people;
      },
    });
    const guardian = people.open(SECOND_ADULT);
    const base = service.base;
    base.exec('CREATE TABLE overflow (bytes BLOB); CREATE TRIGGER disk_full BEFORE DELETE ON person BEGIN INSERT INTO overflow VALUES (zeroblob(8000000)); END');
    base.exec(`PRAGMA max_page_count = ${base.prepare('PRAGMA page_count').get()!.page_count}`);
    const result = await call(guardian, 'v1/people/erase', { id: SECOND_CHILD });
    assert.equal(result.status, 503);
    assert.ok(people.has(SECOND_CHILD));
    assert.equal((await call(guardian, 'v1/connections', { nickname: [0, 0] })).status, 503);
    await stop();
    report('SQLite hit its page limit. Erasure failed atomically and new writes stayed closed.');

  } finally {
    await stop();
    rmSync(folder, { recursive: true, force: true });
  }
}
