// The program itself, as it is built: a no holds even when it is killed right after its answer.
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { expect, it, vi } from 'vitest';
import { STARTED } from '../app';
import { EXAMPLE, startBucket } from './bucket';
import { idOf } from './list';

it('keeps a no whose answer has just left, and the other yes too, when it is killed', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  await build({ root: import.meta.dirname, configFile: false, publicDir: false, logLevel: 'silent', build: { ssr: join(import.meta.dirname, 'main.ts'), target: 'node24', outDir: join(folder, 'service'), emptyOutDir: true } });
  writeFileSync(join(folder, 'rooms.js'), 'var rooms = {}');
  writeFileSync(join(folder, 'service/package.json'), '{"type":"module"}');
  const free = createServer().listen(0, '127.0.0.1');
  await once(free, 'listening');
  const { port } = free.address() as AddressInfo;
  free.close();
  const origin = `http://127.0.0.1:${port}`;
  const begun: ChildProcess[] = [];
  const begin = async (env: Record<string, string> = {}, ...before: string[]) => {
    const child = spawn(process.execPath, [...before, join(folder, 'service/main.js'), '--trial', folder, '--here', String(port)], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...env } });
    begun.push(child);
    let said = '';
    for await (const chunk of child.stdout!) {
      said += chunk;
      if (said.includes('secret.txt')) break;
    }
    const secret = readFileSync(join(folder, 'secret.txt'), 'utf8').trim();
    expect(said).not.toContain(secret);
    if (before.length > 0) return { child, said, door: '' };
    const door = (await fetch(`${origin}/trial`, { method: 'POST', body: new URLSearchParams({ secret }), redirect: 'manual', headers: { origin } })).headers.getSetCookie()[0].split(';')[0];
    return { child, said, door };
  };
  const post = (path: string, body: BodyInit, cookie = '') => fetch(origin + path, { method: 'POST', body, redirect: 'manual', headers: { origin, cookie } });
  try {
    const first = await begin();
    const cookieOf = async (as: string, { door } = first) => (await post('/trial', new URLSearchParams({ as }), door)).headers.getSetCookie()[0].split(';')[0];
    const [ann, bob, lea] = [await cookieOf('ann'), await cookieOf('bob'), await cookieOf('lea')];
    const call = (cookie: string, path: string, body: object) => post(`/api/games/v1/${path}`, JSON.stringify(body), cookie);
    const friends = async (cookie: string) => (await (await fetch(`${origin}/api/games/v1/friends`, { headers: { cookie } })).json() as { id: string; state: string }[]).map(({ id, state }) => `${id} ${state}`).sort();
    const answer = async (cookie: string, yes: boolean, who?: string) => {
      const asked = await (await fetch(`${origin}/api/games/v1/connections`, { headers: { cookie } })).json() as { request: string; child: { id: string }; other: { id: string } }[];
      let last: Response | undefined;
      for (const { request, child, other } of asked) if (who === undefined || other.id === who) last = await call(cookie, 'connections/answer', { request, child: child.id, yes });
      return last;
    };
    await call(lea, 'connections', { nickname: [1, 1] }); // noe, a child of bob
    await call(ann, 'connections', { nickname: [11, 1] }); // bob himself
    for (const adult of [ann, bob]) await answer(adult, true);
    expect([await friends(lea), await friends(ann)]).toEqual([['noe yes'], ['bob yes']]);
    for (const name of ['families.sqlite', 'families.sqlite.lock', 'secret.txt', 'copies/marks/living']) expect(statSync(join(folder, name)).mode & 0o077, name).toBe(0);
    const no = await answer(bob, false, 'lea');
    first.child.kill('SIGKILL');
    expect(no?.status).toBe(204);
    await once(first.child, 'exit');

    const second = await begin();
    expect(second.said).not.toContain('withdrawn');
    expect([await friends(lea), await friends(ann)]).toEqual([[], ['bob yes']]);
    // Another program does not start on the base that this one holds.
    const other = spawn(process.execPath, [join(folder, 'service/main.js'), '--trial', folder, '--here', '0'], { stdio: 'ignore' });
    begun.push(other);
    expect((await once(other, 'exit'))[0]).not.toBe(0);
    expect(await friends(ann)).toEqual(['bob yes']);

    // The disk is lost, and the program is killed at the very moment when the copy has taken the place of the base.
    const stop = async ({ child }: { child: ChildProcess }) => {
      child.kill('SIGTERM');
      expect((await once(child, 'exit'))[0]).toBe(0);
    };
    await stop(second);
    const file = join(folder, 'families.sqlite');
    rmSync(file);
    rmSync(join(folder, 'copies/marks/last-copy')); // as after a hard stop
    const killer = join(folder, 'killer.mjs');
    writeFileSync(killer, `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
      const { renameSync } = fs; fs.renameSync = (...of) => { renameSync(...of); process.kill(process.pid, 'SIGKILL'); }; syncBuiltinESMExports();`);
    const cut = await begin({}, '--import', pathToFileURL(killer).href);
    if (cut.child.signalCode === null) await once(cut.child, 'exit');
    expect([cut.child.signalCode, cut.said, existsSync(file)]).toEqual(['SIGKILL', '', true]);
    const third = await begin();
    expect(third.said).not.toContain('withdrawn'); // it is done, and it was not on the disk by half
    expect((await fetch(`${origin}/api/games/v1/friends`, { headers: { cookie: ann } })).status).toBe(401);
    // A stop can have been on the lost disk alone: two people open play.
    for (const [name, status] of [['kay', 202], ['sam', 200]] as const) {
      const here = (await post('/trial', new URLSearchParams({ here: name }), third.door)).headers.getSetCookie()[0].split(';')[0];
      expect((await post('/api/games/open', '{}', here)).status).toBe(status);
    }
    const [ann2, bob2] = [await cookieOf('ann', third), await cookieOf('bob', third)];
    expect(await friends(ann2)).toEqual([]);
    await call(ann2, 'connections', { nickname: [11, 1] });
    await answer(bob2, true);
    expect(await friends(ann2)).toEqual(['bob yes']);
    await stop(third);
    const fourth = await begin();
    expect(fourth.said).not.toContain('withdrawn');
    expect(await friends(ann2)).toEqual(['bob yes']); // a new yes is not taken for one of before

    // The way back of the operator, as docs/SERVICE_GAMES.md says it: an ordinary stop, a new word, a start.
    await stop(fourth);
    const back = await begin({ GAMES_WAY_BACK: 'monday' });
    expect(back.said).toContain('every yes withdrawn');
    expect((await fetch(`${origin}/api/games/v1/friends`, { headers: { cookie: ann2 } })).status).toBe(401);
    expect(await friends(await cookieOf('ann', back))).toEqual([]);
    await stop(back);

    // A no that the base cannot take, since another program writes in it, then a kill right after the answer.
    const held = await begin({ GAMES_WAY_BACK: 'monday' });
    const [ann3, bob3] = [await cookieOf('ann', held), await cookieOf('bob', held)];
    await call(ann3, 'connections', { nickname: [11, 1] });
    await answer(bob3, true);
    expect(await friends(ann3)).toEqual(['bob yes']);
    const writing = new DatabaseSync(file);
    for (const busy of ['BEGIN; SELECT * FROM person', 'BEGIN IMMEDIATE', 'BEGIN EXCLUSIVE']) { // somebody who reads or writes for a second: a no waits, and nobody loses anything
      writing.exec(busy);
      setTimeout(() => writing.exec('ROLLBACK'), 1000);
      expect((await answer(bob3, false, 'ann'))?.status, busy).toBe(204);
      expect(await friends(ann3)).toEqual([]);
      await call(ann3, 'connections', { nickname: [11, 1] });
      expect((await answer(bob3, true))?.status, busy).toBe(204);
      expect(await friends(ann3)).toEqual(['bob yes']);
    }
    writing.exec('BEGIN IMMEDIATE'); // and longer than `BUSY`
    const lost = await answer(bob3, false, 'ann');
    held.child.kill('SIGKILL');
    expect([lost?.status, await lost?.text()]).toEqual([503, expect.stringContaining('This counts')]);
    await once(held.child, 'exit');
    writing.exec('ROLLBACK');
    writing.close();
    const after = await begin({ GAMES_WAY_BACK: 'monday' });
    expect(after.said).toContain('every yes withdrawn');
    expect(await friends(await cookieOf('ann', after))).toEqual([]);
    await stop(after);

    // On line, as on Saturday: every setting from a variable, the copies in a bucket, and a journal without the secret.
    const bucket = await startBucket();
    try {
      const volume = mkdtempSync(join(folder, 'volume-'));
      const beside = () => readdirSync(folder, { recursive: true, withFileTypes: true }).filter(({ parentPath }) => parentPath !== volume).map(({ parentPath, name }) => join(parentPath, name)).sort();
      const list = join(folder, 'list'); // beside the program, as a file that is mounted
      writeFileSync(list, ['kay', 'sam'].map(idOf).join('\n'));
      const before = beside();
      const secret = 'the-secret-of-the-operator-is-long';
      const all = { GAMES_ORIGIN: 'https://games.test', GAMES_HOST: '127.0.0.1', GAMES_PORT: String(port), GAMES_FOLDER: volume, GAMES_S3_ENDPOINT: bucket.endpoint, GAMES_S3_REGION: EXAMPLE.region, GAMES_S3_BUCKET: 'games', GAMES_S3_KEY_ID: EXAMPLE.keyId, GAMES_S3_KEY: EXAMPLE.key, GAMES_TRIAL_SECRET: secret, GAMES_STOP_LIST: list };
      const program = (env: Record<string, string>) => {
        const child = spawn(process.execPath, [join(folder, 'service/main.js'), '--trial', folder], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
        begun.push(child);
        const heard = { out: '', error: '' }; // apart: Node 22 says there that its SQLite is new
        child.stdout.on('data', (chunk) => { heard.out += chunk; });
        child.stderr.on('data', (chunk) => { heard.error += chunk; });
        return { child, heard };
      };
      for (const name of ['GAMES_S3_BUCKET', 'GAMES_TRIAL_SECRET', 'GAMES_STOP_LIST']) {
        const refused = program({ ...all, [name]: '' });
        expect((await once(refused.child, 'close'))[0], name).not.toBe(0);
        expect(refused.heard.error).toContain(`Missing: ${name}`);
        expect(refused.heard.out + refused.heard.error).not.toContain(name === 'GAMES_TRIAL_SECRET' ? EXAMPLE.key : secret);
      }
      // A list with something that is no id: the setting is named, and never what is in it.
      writeFileSync(list, `${idOf('kay')}\nsomebody@mail.test\n${idOf('sam')}`);
      const wrong = program(all);
      expect((await once(wrong.child, 'close'))[0]).not.toBe(0);
      expect(wrong.heard.error).toContain('GAMES_STOP_LIST is not a file with two different ids or more');
      for (const line of ['somebody', idOf('kay')]) expect(wrong.heard.out + wrong.heard.error).not.toContain(line);
      writeFileSync(list, ['kay', 'sam'].map(idOf).join('\n'));
      // A base with other tables under the same names: one line, and no stack of errors.
      const older = mkdtempSync(join(folder, 'older-'));
      const base = new DatabaseSync(join(older, 'families.sqlite'));
      base.exec('CREATE TABLE person (name TEXT)');
      base.close();
      const refused = program({ ...all, GAMES_FOLDER: older });
      expect((await once(refused.child, 'close'))[0]).toBe(1);
      expect([refused.heard.out, /Error:|\n\s+at /.test(refused.heard.error)]).toEqual(['base refused\n', false]);
      rmSync(older, { recursive: true });
      const onLine = program(all);
      await vi.waitFor(async () => expect((await fetch(`${origin}/healthz`)).status).toBe(200), 10_000);
      const opened = await fetch(`${origin}/trial`, { method: 'POST', body: new URLSearchParams({ secret }), redirect: 'manual', headers: { origin: 'https://games.test' } });
      expect([opened.status, opened.headers.get('location')]).toEqual([303, '/trial']);
      onLine.child.kill('SIGTERM');
      expect((await once(onLine.child, 'close'))[0]).toBe(0);
      expect(onLine.heard.out).toBe(`${STARTED}\nplay open\nstopped\n`);
      for (const hidden of [secret, EXAMPLE.key]) expect(onLine.heard.error).not.toContain(hidden);
      expect(readdirSync(volume).sort()).toEqual(['families.sqlite', 'families.sqlite.lock', 'families.sqlite.sure']);
      expect(beside()).toEqual(before); // the folder of the program can be read only
      expect([...bucket.held.keys()].map((name) => name.replace(/^marks\/listed\/.+/, 'marks/listed/one').replace(/\d+/, 'time')).sort()).toEqual(['copies/time.sqlite', 'copies/time.sqlite', 'marks/last-copy', 'marks/listed/one', 'marks/living', 'marks/start']);
      expect(bucket.asked.has('DELETE')).toBe(false);
    } finally {
      bucket.stop();
    }
  } finally {
    for (const child of begun) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    rmSync(folder, { recursive: true });
  }
}, 60_000);
