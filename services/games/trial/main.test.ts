// The program itself, as it is built: a no holds even when it is killed right after its answer.
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { expect, it } from 'vitest';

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
  const begin = async (env: Record<string, string> = {}) => {
    const child = spawn(process.execPath, [join(folder, 'service/main.js'), '--trial', folder, String(port)], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...env } });
    begun.push(child);
    let said = '';
    for await (const chunk of child.stdout!) {
      said += chunk;
      if (said.includes('secret=')) break;
    }
    return { child, said, secret: /secret=(\S+)/.exec(said)![1] };
  };
  const post = (path: string, body: BodyInit, cookie = '') => fetch(origin + path, { method: 'POST', body, redirect: 'manual', headers: { origin, cookie } });
  try {
    const first = await begin();
    const cookieOf = async (as: string) => (await post('/trial', new URLSearchParams({ as, secret: first.secret }))).headers.getSetCookie()[0].split(';')[0];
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
    const no = await answer(bob, false, 'lea');
    first.child.kill('SIGKILL');
    expect(no?.status).toBe(204);
    await once(first.child, 'exit');

    const second = await begin();
    expect(second.said).not.toContain('withdrawn');
    expect([await friends(lea), await friends(ann)]).toEqual([[], ['bob yes']]);
    // Another program does not start on the base that this one holds.
    const third = spawn(process.execPath, [join(folder, 'service/main.js'), '--trial', folder, '0'], { stdio: 'ignore' });
    begun.push(third);
    expect((await once(third, 'exit'))[0]).not.toBe(0);
    expect(await friends(ann)).toEqual(['bob yes']);

    // The way back of the operator, as docs/SERVICE_GAMES.md says it: an ordinary stop, a new word, a start.
    second.child.kill('SIGTERM');
    expect((await once(second.child, 'exit'))[0]).toBe(0);
    const back = await begin({ GAMES_WAY_BACK: 'monday' });
    expect(back.said).toContain('every yes withdrawn');
    expect((await fetch(`${origin}/api/games/v1/friends`, { headers: { cookie: ann } })).status).toBe(401);
    const again = (await post('/trial', new URLSearchParams({ as: 'ann', secret: back.secret }))).headers.getSetCookie()[0].split(';')[0];
    expect(await friends(again)).toEqual([]);
  } finally {
    for (const child of begun) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    rmSync(folder, { recursive: true });
  }
}, 30_000);
