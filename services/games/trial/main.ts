// The trial of the service on this workstation: the site, two families of made-up people, and a page to open a device as one of them.
// `npm run families`, then the address that it prints: it listens to this machine alone. Elsewhere, the variables of docs/SERVICE_GAMES.md say the rest.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { securityHeaders } from '../../../src/pwa/headers';
import { settingsFrom } from '../settings';
import { start } from '../start';
import { createPeople, type People, withdrawAll } from './people';
import { addAll, trialPage } from './page';
import { folderStore } from './store';

const [flag, folder = 'e2e-output/families', port = '4175'] = process.argv.slice(2);
const settings = settingsFrom(process.env, { folder, origin: `http://127.0.0.1:${port}`, port: Number(port), store: () => folderStore(join(folder, 'copies')) });
const { origin } = settings;
const TYPES: Readonly<Record<string, string>> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let people: People;

/** Drawn at each start, or chosen by the operator, who then finds it nowhere in the journal: another program, or a page of another site, does not know it. */
const chosen = process.env.GAMES_TRIAL_SECRET;
if (chosen ? chosen.length < 32 : settings.host !== '127.0.0.1') throw new Error('GAMES_TRIAL_SECRET: 32 characters at least, whenever others can come');
const secret = chosen || randomBytes(24).toString('base64url');
const trial = trialPage({ people: () => people, secret, origin });

function rest(request: Request): Response | Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/trial') return trial(request);
  const path = normalize(decodeURIComponent(url.pathname)).replace(/\/$/, '/index.html');
  const found = join(folder, 'site', path);
  if (path.includes('..') || !existsSync(found)) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(readFileSync(found)), { headers: { 'content-type': TYPES[extname(found)] ?? 'application/octet-stream', ...securityHeaders } });
}

const service = await start({
  ...settings, trial: flag === '--trial', rest,
  script: readFileSync(join(folder, 'rooms.js'), 'utf8'),
  accountsOn: (base, changed) => {
    people = createPeople(base, changed);
    addAll(people);
    return people;
  },
  withdrawAll,
  tell: (event) => console.log(event),
});
if (!chosen) console.log(`${origin}/trial?secret=${secret}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void service.stop().then(() => process.exit(0)));
