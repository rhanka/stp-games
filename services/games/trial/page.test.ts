import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { isKept } from '../app';
import { addAll, trialPage } from './page';
import { createPeople } from './people';

const ORIGIN = 'https://games.test';
const SECRET = 'a-secret-of-thirty-two-characters';

it('opens a device, and takes the answer of the adult of this device, for whoever has given the secret on this page', async () => {
  const people = createPeople(new DatabaseSync(':memory:'));
  addAll(people);
  const page = trialPage({ people: () => people, secret: SECRET, origin: ORIGIN });
  const seen: string[] = [];
  const look = async (response: Response) => {
    const { status, headers } = response;
    seen.push(await response.clone().text(), JSON.stringify([...headers]));
    return { status, cookies: headers.getSetCookie(), text: await response.text() };
  };
  const get = async (path: string, cookie = '') => look(await page(new Request(`${ORIGIN}${path}`, { headers: { cookie } })));
  const post = async (form: Record<string, string>, cookie = '', origin = ORIGIN) => look(await page(new Request(`${ORIGIN}/trial`, { method: 'POST', body: new URLSearchParams(form), headers: { origin, cookie } })));

  // The door: an address says nothing, a form of this page alone does.
  for (const path of ['/trial', `/trial?secret=${SECRET}`, `/trial?as=lea&secret=${SECRET}`]) expect(await get(path), path).toMatchObject({ status: 200, cookies: [], text: expect.not.stringContaining('Open this device') });
  for (const [form, cookie, origin] of [[{}], [{ secret: 'x' }], [{ as: 'lea' }], [{ secret: SECRET }, '', 'https://other.test'], [{ as: 'lea' }, 'games-trial=x']] as [Record<string, string>, string?, string?][]) expect(await post(form, cookie, origin)).toMatchObject({ status: 404, cookies: [] });
  const { cookies: [given] } = await post({ secret: SECRET, as: 'lea' });
  expect(given).toSatisfy(isKept);
  const door = given.split(';')[0];
  expect((await get('/trial', door)).text).toContain('Open this device as lea');
  expect((await post({ as: 'lea' }, door, 'https://other.test')).status).toBe(404);

  const cookieOf = async (as: string) => {
    const { cookies } = await post({ as }, door);
    expect(cookies[0]).toSatisfy(isKept);
    return `${door}; ${cookies[0].split(';')[0]}`;
  };
  const [lea, ann, bob] = [await cookieOf('lea'), await cookieOf('ann'), await cookieOf('bob')];
  people.ask('lea', 'noe');
  const [{ request }] = people.asked('ann');
  expect((await post({ request, child: 'lea', yes: 'yes', adult: 'ann' }, lea)).status).toBe(404);
  expect((await post({ request, child: 'lea', yes: 'yes' }, ann)).status).toBe(303);
  expect(people.agreement('lea', 'noe')).toBeUndefined();
  expect((await post({ request, child: 'noe', yes: 'yes' }, bob)).status).toBe(303);
  expect(people.agreement('lea', 'noe')).toBeDefined();
  expect((await get('/trial', ann)).text).toContain('Say no');
  expect((await get('/trial', lea)).text).not.toContain('Say no');
  expect(seen.join('\n')).not.toContain(SECRET); // no page, no address to go to, no header
});
