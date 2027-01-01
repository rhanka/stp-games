// The loopback trial for two invented families.
import { randomBytes } from 'node:crypto';
import { readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { securityHeaders } from '../../../src/pwa/headers';
import { BaseHeld } from '../copies';
import { BaseRefused, start } from '../start';
import { createPeople, type People } from './people';
import { erasing } from './erasing';
import { addAll, trialPage } from './page';
import { folderStore } from './store';
import { roomsOn } from './rooms';


process.umask(0o077); // the base holds people and sessions: its files are for this program alone
const [flag, folder = '', mode, portText = '4175'] = process.argv.slice(2);
const port = Number(portText);
if (flag !== '--trial' || !folder || mode !== '--here' || !Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('Use --trial <folder> --here [port]');
}
const host = '127.0.0.1';
const origin = `http://${host}:${port}`;
const site = resolve(folder, 'site');
const headers = {
  ...securityHeaders,
  'Content-Security-Policy': securityHeaders['Content-Security-Policy'].replace("connect-src 'self'", `connect-src 'self' ws://${host}:${port}`),
};
const TYPES: Readonly<Record<string, string>> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let people: People;

// An ephemeral local access code. Its file and the trial database are private.
const secret = randomBytes(24).toString('base64url');
const secretFile = join(folder, 'secret.txt');
const trial = trialPage({ people: () => people, secret, origin });

function rest(request: Request): Response | Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/trial') return trial(request);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 404 });
  const path = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const found = resolve(site, `.${path}`);
  if (!found.startsWith(site + sep) || !statSync(found, { throwIfNoEntry: false })?.isFile()) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(readFileSync(found)), { headers: { ...headers, 'content-type': TYPES[extname(found)] ?? 'application/octet-stream' } });
}

const service = await Promise.resolve().then(() => start({
  host, port, origin, file: join(folder, 'families.sqlite'), store: folderStore(join(folder, 'copies')),
  reviewedCopy: process.env.GAMES_REVIEWED_COPY, trial: true, rest,
  script: readFileSync(join(folder, 'rooms.js'), 'utf8'),
  accountsOn: (base, changed) => {
    people = createPeople(base, changed);
    addAll(people, base);
    return people;
  },
  ...erasing, roomsOn,
  tell: (event) => console.log(event),
})).catch((error: unknown) => {
  if (!(error instanceof BaseHeld)) rmSync(secretFile, { force: true });
  if (error instanceof BaseRefused) process.exit(1); // the journal has said it: docs/SERVICE_GAMES.md
  throw error;
});
const secretPart = join(folder, `secret-${randomBytes(8).toString('hex')}.part`);
writeFileSync(secretPart, `${secret}\n`, { mode: 0o600, flag: 'wx' });
renameSync(secretPart, secretFile);
console.log(`${origin}/trial (access code in secret.txt)`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => {
  rmSync(secretFile, { force: true });
  void service.stop().then(() => process.exit(0));
});
