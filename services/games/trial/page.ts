// The page of the trial: opens a device as one of the made-up people, and lets the adult of this device answer. Whoever asks shows the secret that the start has drawn.
import type { IncomingMessage } from 'node:http';
import { nicknameFrom, type Nickname } from '../../../src/duo/words';
import type { People } from './people';

export const PEOPLE: readonly [string, Nickname, string?][] = [['ann', [10, 0]], ['bob', [11, 1]], ['lea', [0, 0], 'ann'], ['noe', [1, 1], 'bob']];

export const addAll = (people: People): void => {
  for (const [id, nickname, guardian] of PEOPLE) if (!people.has(id)) people.addPerson(guardian ? 'child' : 'adult', nickname, guardian, id);
};

const NO = () => new Response(null, { status: 404 });

export function trialPage({ people, secret, origin }: { people: () => People; secret: string; origin: string }) {
  const address = `/trial?secret=${secret}`;
  const button = (values: Record<string, string>, label: string) => `<form method="post" action="/trial">${Object.entries({ ...values, secret }).map(([name, value]) => `<input type="hidden" name="${name}" value="${value}">`).join('')}<button>${label}</button></form>`;
  return async (request: Request): Promise<Response> => {
    const { searchParams } = new URL(request.url);
    // Who acts is the person of this device, as everywhere else.
    const me = people().who({ headers: { cookie: request.headers.get('cookie') ?? '' } } as IncomingMessage)?.person;
    if (request.method === 'POST') {
      const form = new URLSearchParams(await request.text());
      if (request.headers.get('origin') !== origin || form.get('secret') !== secret) return NO();
      const as = PEOPLE.find(([id]) => id === form.get('as'));
      if (as) return new Response(null, { status: 303, headers: { location: as[2] ? '/#/jeu/aligne-4' : address, 'set-cookie': `${people().open(as[0])}; Path=/; HttpOnly; SameSite=Strict${origin.startsWith('https:') ? '; Secure' : ''}` } });
      return me && people().say(me, form.get('request') ?? '', form.get('child') ?? '', form.get('yes') === 'yes') ? new Response(null, { status: 303, headers: { location: address } }) : NO();
    }
    if (searchParams.get('secret') !== secret) return NO();
    const asked = (me ? people().asked(me) : []).map((one) => `<p>${nicknameFrom(one.child.nickname)} with ${nicknameFrom(one.other.nickname)}${one.said ? ': yes' : ''}</p>${['yes', 'no'].map((yes) => button({ request: one.request, child: one.child.id, yes }, `Say ${yes}`)).join('')}`);
    return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>The families</title><body><h1>The families</h1><p>One browser profile for each person. This one is ${me ?? 'nobody'}.</p>${asked.join('')}${PEOPLE.map(([id, nickname]) => `<h2>${id}: ${nicknameFrom(nickname)}</h2>${button({ as: id }, `Open this device as ${id}`)}`).join('')}`, { headers: { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'no-referrer' } });
  };
}
