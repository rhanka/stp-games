// The page of the trial: opens a device as one of the made-up people, and lets the adult of this device answer. Nobody comes in without the secret of this trial.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { nicknameFrom, type Nickname } from '../../../src/duo/words';
import type { People } from './people';

export const FIRST_ADULT = 'trial-adult-0001';
export const SECOND_ADULT = 'trial-adult-0002';
export const FIRST_CHILD = 'trial-child-0001';
export const SECOND_CHILD = 'trial-child-0002';
const PEOPLE: readonly [string, Nickname, string?][] = [[FIRST_ADULT, [10, 0]], [SECOND_ADULT, [11, 1]], [FIRST_CHILD, [0, 0], FIRST_ADULT], [SECOND_CHILD, [1, 1], SECOND_ADULT]];

export const addAll = (people: People, base: DatabaseSync): void => {
  if (base.prepare("SELECT 1 FROM sqlite_master WHERE name = 'trial_seeded'").get()) return;
  base.exec('BEGIN');
  try {
    for (const [id, nickname, guardian] of PEOPLE) people.addPerson(guardian ? 'child' : 'adult', nickname, guardian, id);
    base.exec('CREATE TABLE trial_seeded (one INTEGER); COMMIT');
  } catch (error) {
    if (base.isTransaction) base.exec('ROLLBACK');
    throw error;
  }
};

const NO = () => new Response(null, { status: 404 });
const digest = (text: string) => createHash('sha256').update(text).digest();
const COOKIE = 'games-trial';

/** The secret comes once, in the body of a form that a person fills in. It is in no address, no page and no journal: a cookie of this start takes its place. */
export function trialPage({ people, secret, origin }: { people: () => People; secret: string; origin: string }) {
  const door = randomBytes(24).toString('base64url');
  const ends = `; Path=/; HttpOnly; SameSite=Strict${origin.startsWith('https:') ? '; Secure' : ''}`;
  // `same-origin`: with `no-referrer`, a browser sends the form with `Origin: null`, and the service refuses it.
  const page = (body: string, status = 200) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>The families</title><body><h1>The families</h1>${body}`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'same-origin' } });
  const form = (inside: string, label: string) => `<form method="post" action="/trial">${inside}<button>${label}</button></form>`;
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
      const as = PEOPLE.find(([id]) => id === said.get('as'));
      if (as) {
        if (!people().has(as[0]) || (as[2] && as[2] !== me)) return NO();
        return goTo(as[2] ? '/' : '/trial', people().open(as[0]));
      }
      return me && people().say(me, said.get('request') ?? '', said.get('child') ?? '', said.get('yes') === 'yes') ? goTo('/trial') : NO();
    }
    if (!isIn) return ask();
    const asked = (me ? people().asked(me) : []).map((one) => `<p>${nicknameFrom(one.child.nickname)} with ${nicknameFrom(one.other.nickname)}${one.said ? ': yes' : ''}</p>${['yes', 'no'].map((yes) => button({ request: one.request, child: one.child.id, yes }, `Say ${yes}`)).join('')}`);
    const devices = PEOPLE.filter(([id, , guardian]) => people().has(id) && (!guardian || guardian === me));
    return page(`<p>Open an invented adult, then prepare a play device for that adult’s player.</p>${asked.join('')}${devices.map(([id, nickname, guardian]) => button({ as: id }, `${guardian ? 'Prepare play device for' : 'Open adult'} ${nicknameFrom(nickname)}`)).join('')}`);
  };
}
