import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { expect, it } from 'vitest';
import { FIRST_ADULT, FIRST_CHILD } from './page';

it('starts the built trial on loopback and a parent prepares an invented player’s device', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'games-trial-'));
  try {
    const outDir = join(folder, 'service');
    await build({ configFile: false, envDir: false, publicDir: false, logLevel: 'silent', build: { ssr: join(import.meta.dirname, 'main.ts'), target: 'node24', outDir } });
    writeFileSync(join(folder, 'rooms.js'), 'var rooms = {}');
    writeFileSync(join(outDir, 'package.json'), '{"type":"module"}');
    const free = createServer().listen(0, '127.0.0.1');
    await once(free, 'listening');
    const { port } = free.address() as AddressInfo;
    await new Promise<void>((done) => free.close(() => done()));
    const origin = `http://127.0.0.1:${port}`;
    const args = [join(outDir, 'main.js'), '--trial', folder];
    const refused = spawn(process.execPath, args, { stdio: 'ignore' });
    expect((await once(refused, 'exit'))[0]).toBe(1);
    const child = spawn(process.execPath, [...args, '--here', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
    const ended = once(child, 'exit');
    try {
      let said = '';
      for await (const chunk of child.stdout!) {
        said += chunk;
        if (said.includes('access code in secret.txt')) break;
      }
      expect(said).toContain('play open');
      const secretFile = join(folder, 'secret.txt');
      const secret = readFileSync(secretFile, 'utf8').trim();
      expect(statSync(secretFile).mode & 0o077).toBe(0);
      expect(said).not.toContain(secret);
      const duplicate = spawn(process.execPath, [...args, '--here', String(port)], { stdio: 'ignore' });
      expect((await once(duplicate, 'exit'))[0]).toBe(1);
      expect(readFileSync(secretFile, 'utf8').trim()).toBe(secret);
      const post = (body: Record<string, string>, cookie = '') => fetch(`${origin}/trial`, { method: 'POST', body: new URLSearchParams(body), headers: { origin, cookie }, redirect: 'manual' });
      const cookieFrom = (response: Response) => response.headers.getSetCookie()[0].split(';')[0];
      const door = cookieFrom(await post({ secret }));
      expect((await post({ as: FIRST_CHILD }, door)).status).toBe(404);
      const adult = cookieFrom(await post({ as: FIRST_ADULT }, door));
      const childDevice = await post({ as: FIRST_CHILD }, `${door}; ${adult}`);
      expect([childDevice.status, childDevice.headers.get('location')]).toEqual([303, '/']);
      const me = await fetch(`${origin}/api/games/v1/me`, { headers: { cookie: cookieFrom(childDevice) } });
      expect(await me.json()).toMatchObject({ id: FIRST_CHILD, kind: 'child' });
      child.kill('SIGTERM');
      expect((await ended)[0]).toBe(0);
      writeFileSync(secretFile, 'old trial code', { mode: 0o600 });
      rmSync(join(folder, 'rooms.js'));
      const broken = spawn(process.execPath, [...args, '--here', String(port)], { stdio: 'ignore' });
      expect((await once(broken, 'exit'))[0]).toBe(1);
      expect(existsSync(secretFile)).toBe(false);
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      await ended;
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
