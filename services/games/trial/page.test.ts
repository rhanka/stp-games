import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { addAll, trialPage } from './page';
import { createPeople } from './people';

const ORIGIN = 'http://127.0.0.1:4175';

it('opens a device, and takes the answer of the adult of this device, for whoever has the secret and comes from this page', async () => {
  const people = createPeople(new DatabaseSync(':memory:'));
  addAll(people);
  const page = trialPage({ people: () => people, secret: 'drawn', origin: ORIGIN });
  const get = (path: string, cookie = '') => page(new Request(`${ORIGIN}${path}`, { headers: { cookie } }));
  const post = (form: Record<string, string>, headers: Record<string, string> = {}) => page(new Request(`${ORIGIN}/trial`, { method: 'POST', body: new URLSearchParams(form), headers: { origin: ORIGIN, ...headers } }));
  for (const path of ['/trial', '/trial?secret=x', '/trial?as=lea', '/trial?as=lea&secret=x']) expect((await get(path)).status).toBe(404);
  const named = await get('/trial?as=lea&secret=drawn');
  expect([named.status, named.headers.getSetCookie()]).toEqual([200, []]); // an address opens nothing
  expect((await post({ as: 'lea' })).status).toBe(404);
  expect((await post({ as: 'lea', secret: 'drawn' }, { origin: 'http://other.test' })).status).toBe(404);
  const cookieOf = async (as: string) => (await post({ as, secret: 'drawn' })).headers.getSetCookie()[0].split(';')[0];
  const [lea, ann, bob] = [await cookieOf('lea'), await cookieOf('ann'), await cookieOf('bob')];
  people.ask('lea', 'noe');
  const [{ request }] = people.asked('ann');
  expect((await post({ secret: 'drawn', request, child: 'lea', yes: 'yes', adult: 'ann' }, { cookie: lea })).status).toBe(404);
  expect((await post({ secret: 'drawn', request, child: 'lea', yes: 'yes' }, { cookie: ann })).status).toBe(303);
  expect(people.agreement('lea', 'noe')).toBeUndefined();
  expect((await post({ secret: 'drawn', request, child: 'noe', yes: 'yes' }, { cookie: bob })).status).toBe(303);
  expect(people.agreement('lea', 'noe')).toBeDefined();
  expect(await (await get('/trial?secret=drawn', ann)).text()).toContain('Say no');
  expect(await (await get('/trial?secret=drawn', lea)).text()).not.toContain('Say no');
});
