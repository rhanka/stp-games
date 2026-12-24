// The trial of the service on this workstation: the site, two families of made-up people, and a page to open a device as one of them.
// `npm run families`, then http://127.0.0.1:4175/trial. It listens to this machine alone.
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { nicknameFrom, type Nickname } from '../../../src/duo/words';
import { securityHeaders } from '../../../src/pwa/headers';
import { start } from '../start';
import { createPeople, type People, withdrawAll } from './people';
import { folderStore } from './store';

const [flag, folder = 'e2e-output/families', port = '4175'] = process.argv.slice(2);
const origin = `http://127.0.0.1:${port}`;
const TYPES: Readonly<Record<string, string>> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const PEOPLE: readonly [string, Nickname, string?][] = [['ann', [10, 0]], ['bob', [11, 1]], ['lea', [0, 0], 'ann'], ['noe', [1, 1], 'bob']];
let people: People;

const html = (body: string) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>The families</title><body>${body}`, { headers: { 'content-type': TYPES['.html'] } });
const button = (values: Record<string, string>, label: string) => `<form method="get" action="/trial">${Object.entries(values).map(([name, value]) => `<input type="hidden" name="${name}" value="${value}">`).join('')}<button>${label}</button></form>`;

/** The people, and what each adult is asked. A real approval never goes through an address: these people do not exist. */
function trial(url: URL): Response {
  const { as, adult, request, child, yes } = Object.fromEntries(url.searchParams) as Record<string, string | undefined>;
  if (PEOPLE.some(([id]) => id === as)) return new Response(null, { status: 302, headers: { location: '/#/jeu/aligne-4', 'set-cookie': `${people.open(as!)}; Path=/; HttpOnly; SameSite=Strict` } });
  if (adult && request && child) people.say(adult, request, child, yes === 'yes');
  return html(`<h1>The families</h1><p>One browser profile for each person.</p>${PEOPLE.map(([id, nickname]) => `<h2>${id}: ${nicknameFrom(nickname)}</h2>${button({ as: id }, `Open this device as ${id}`)}${people.asked(id)
    .map((one) => `<p>${nicknameFrom(one.child.nickname)} with ${nicknameFrom(one.other.nickname)}${one.said ? ': yes' : ''}</p>${['yes', 'no'].map((answer) => button({ adult: id, request: one.request, child: one.child.id, yes: answer }, `${id} says ${answer}`)).join('')}`).join('')}`).join('')}`);
}

function rest(request: Request): Response {
  const url = new URL(request.url);
  if (url.pathname === '/trial') return trial(url);
  const path = normalize(decodeURIComponent(url.pathname)).replace(/\/$/, '/index.html');
  const found = join(folder, 'site', path);
  if (path.includes('..') || !existsSync(found)) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(readFileSync(found)), { headers: { 'content-type': TYPES[extname(found)] ?? 'application/octet-stream', ...securityHeaders } });
}

const service = await start({
  trial: flag === '--trial', origin, port: Number(port), host: '127.0.0.1', rest,
  file: join(folder, 'families.sqlite'),
  store: folderStore(join(folder, 'copies')),
  script: readFileSync(join(folder, 'rooms.js'), 'utf8'),
  accountsOn: (base, changed) => {
    people = createPeople(base, changed);
    for (const [id, nickname, guardian] of PEOPLE) if (!people.has(id)) people.addPerson(guardian ? 'child' : 'adult', nickname, guardian, id);
    return people;
  },
  withdrawAll,
  tell: (event) => console.log(event),
});
console.log(`${origin}/trial`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void service.stop().then(() => process.exit(0)));
