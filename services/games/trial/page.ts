// The page of the trial: opens a device as one of the made-up people, and lets the adult of this device answer. Nobody comes in without the secret of this trial.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { nicknameFrom, type Nickname } from '../../../src/duo/words';
import { told, TRACE } from '../stops';
import { type createList, SIGNERS } from './list';
import type { People } from './people';

export const PEOPLE: readonly [string, Nickname, string?][] = [['ann', [10, 0]], ['bob', [11, 1]], ['lea', [0, 0], 'ann'], ['noe', [1, 1], 'bob']];

export const addAll = (people: People): void => {
  for (const [id, nickname, guardian] of PEOPLE) if (!people.has(id)) people.addPerson(guardian ? 'child' : 'adult', nickname, guardian, id);
};

const NO = () => new Response(null, { status: 404 });
const digest = (text: string) => createHash('sha256').update(text).digest();
const COOKIE = 'games-trial';

/** The secret comes once, in the body of a form that a person fills in. It is in no address, no page and no journal: a cookie of this start takes its place. */
export function trialPage({ people, list, trace = TRACE, secret, origin }: { people: () => People; trace?: number; list?: Pick<ReturnType<typeof createList>, 'signIn'>; secret: string; origin: string }) {
  const door = randomBytes(24).toString('base64url');
  const ends = `; Path=/; HttpOnly; SameSite=Strict${origin.startsWith('https:') ? '; Secure' : ''}`;
  // `same-origin`: with `no-referrer`, a browser sends the form with `Origin: null`, and the service refuses it.
  const page = (body: string, status = 200) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>The families</title><body><h1>The families</h1>${body}`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'same-origin' } });
  const form = (inside: string, label: string, to = '/trial') => `<form method="post" action="${to}">${inside}<button>${label}</button></form>`;
  const button = (values: Record<string, string>, label: string) => form(Object.entries(values).map(([name, value]) => `<input type="hidden" name="${name}" value="${value}">`).join(''), label);
  const goTo = (location: string, cookie?: string) => new Response(null, { status: 303, headers: { location, ...(cookie !== undefined && { 'set-cookie': cookie + ends }) } });
  const ask = (status = 200) => page(`${status === 200 ? '' : '<p>This is not the secret of the trial.</p>'}${form('<label>The secret of the trial <input type="password" name="secret" autocomplete="off" required></label> ', 'Open')}`, status);
  return async (request: Request): Promise<Response> => {
    const cookie = request.headers.get('cookie') ?? '';
    const isIn = cookie.split(/;\s*/).includes(`${COOKIE}=${door}`);
    // Who acts is the person of this device, as everywhere else.
    const me = people().who({ headers: { cookie } } as IncomingMessage)?.person;
    if (request.method === 'POST') {
      if (request.headers.get('origin') !== origin) return NO();
      const said = new URLSearchParams(await request.text());
      if (!isIn) return timingSafeEqual(digest(said.get('secret') ?? ''), digest(secret)) ? goTo('/trial', `${COOKIE}=${door}`) : ask(403);
      const here = SIGNERS.find((name) => name === said.get('here'));
      if (here && list) return goTo('/trial', list.signIn(here));
      const as = PEOPLE.find(([id]) => id === said.get('as'));
      if (as) {
        const given = people().signIn(as[0]);
        return given ? goTo(as[2] ? '/#/jeu/aligne-4' : '/trial', given) : NO();
      }
      return me && people().say(me, said.get('request') ?? '', said.get('child') ?? '', said.get('yes') === 'yes') ? goTo('/trial') : NO();
    }
    if (!isIn) return ask();
    const asked = (me ? people().asked(me) : []).map((one) => `<p>${nicknameFrom(one.child.nickname)} with ${nicknameFrom(one.other.nickname)}${one.said ? ': yes' : ''}</p>${['yes', 'no'].map((yes) => button({ request: one.request, child: one.child.id, yes }, `Say ${yes}`)).join('')}`);
    return page(`<p>One browser profile for each person. This one is ${me ?? 'nobody'}.</p>${asked.join('')}${PEOPLE.map(([id, nickname]) => `<h2>${id}: ${nicknameFrom(nickname)}</h2>${button({ as: id }, `Open this device as ${id}`)}`).join('')}${list ? `<h2>To stop play at a distance</h2><p>Sign in, then act within a minute. One of kay and sam stops it, both open it again within ten minutes. ${told(trace).en}</p><p lang="fr">${told(trace).fr}</p>${SIGNERS.map((name) => button({ here: name }, `Sign in as ${name}`)).join('')}${form('', 'Stop play', '/api/games/stop')}${form('', 'Open play', '/api/games/open')}<p><a href="/api/games/stop">How it is now</a></p>` : ''}`);
  };
}
