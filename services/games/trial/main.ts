// The trial of the service on this workstation: the site, two families of made-up people, and a page to open a device as one of them.
// `npm run families`, then the address that it prints: `--here`, it listens to this machine alone. Without `--here`, it is on line, and needs every variable of
// docs/SERVICE_GAMES.md.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { headersWithRooms } from '../../../src/pwa/headers';
import { settingsFrom } from '../settings';
import { BaseRefused, start } from '../start';
import { createList, idOf } from './list';
import { createPeople, eraseAgain, erasedIn, type People, withdrawAll } from './people';
import { addAll, trialPage } from './page';
import { folderStore } from './store';

process.umask(0o077); // the base holds people and sessions: its files are for this program alone
const [flag, folder = '', mode, port = '4175'] = process.argv.slice(2);
if (flag !== '--trial' || !folder || (mode !== undefined && mode !== '--here')) throw new Error('main.js --trial <folder> [--here [port]]');
const isHere = mode === '--here';
const settings = settingsFrom(process.env, isHere ? { folder, port: Number(port), listed: () => ['kay', 'sam'].map(idOf), store: () => folderStore(join(folder, 'copies')) } : undefined);
const { origin } = settings;
const TYPES: Readonly<Record<string, string>> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let people: People;

/** On line the operator chooses it. Here it is drawn at each start, in a file that no other person of this machine can read. The journal never has it. */
const secret = isHere ? randomBytes(24).toString('base64url') : process.env.GAMES_TRIAL_SECRET ?? '';
if (secret.length < 32) throw new Error('Missing: GAMES_TRIAL_SECRET, 32 characters at least');
const secretFile = join(folder, 'secret.txt');
if (isHere) {
  rmSync(secretFile, { force: true });
  writeFileSync(secretFile, `${secret}\n`, { mode: 0o600 });
}
const list = createList(settings.listed);
const trial = trialPage({ people: () => people, list, trace: settings.trace, secret, origin });

function rest(request: Request): Response | Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/trial') return trial(request);
  const path = normalize(decodeURIComponent(url.pathname)).replace(/\/$/, '/index.html');
  const found = join(folder, 'site', path);
  if (path.includes('..') || !existsSync(found)) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(readFileSync(found)), { headers: { 'content-type': TYPES[extname(found)] ?? 'application/octet-stream', ...headersWithRooms(origin) } });
}

const service = await start({
  ...settings, trial: true, rest, list,
  script: readFileSync(join(folder, 'rooms.js'), 'utf8'),
  accountsOn: (base, changed, signIns) => {
    people = createPeople(base, changed, Date.now, signIns);
    addAll(people);
    return people;
  },
  withdrawAll, erasedIn, eraseAgain,
  tell: (event) => console.log(event),
}).catch((error: unknown) => {
  if (error instanceof BaseRefused) process.exit(1); // the journal has said it: docs/SERVICE_GAMES.md
  throw error;
});
if (isHere) console.log(`${origin}/trial, with the secret of ${secretFile}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void service.stop().then(() => process.exit(0)));
