import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { isKept } from '../app';
import { addAll, trialPage, FIRST_ADULT, FIRST_CHILD, SECOND_ADULT, SECOND_CHILD } from './page';
import { createPeople } from './people';

const ORIGIN = 'https://games.test';
const SECRET = 'a-secret-of-thirty-two-characters';

it('opens a device, and takes the answer of the adult of this device, for whoever has given the secret on this page', async () => {
  const base = new DatabaseSync(':memory:');
  const people = createPeople(base);
  addAll(people, base);
  const page = trialPage({ people: () => people, secret: SECRET, origin: ORIGIN });
  const seen: string[] = [];
  const look = async (response: Response) => {
    const { status, headers } = response;
    seen.push(await response.clone().text(), JSON.stringify([...headers]));
    return { status, cookies: headers.getSetCookie(), text: await response.text() };
  };
  const get = async (path: string, cookie = '') => look(await page(new Request(`${ORIGIN}${path}`, { headers: { cookie } })));
  const post = async (form: Record<string, string>, cookie = '', origin: string | null = ORIGIN) => look(await page(new Request(`${ORIGIN}/trial`, { method: 'POST', body: new URLSearchParams(form), headers: { cookie, ...(origin !== null && { origin }) } })));

  // The door: an address says nothing, a form of this page alone does.
  for (const path of ['/trial', `/trial?secret=${SECRET}`, `/trial?as=lea&secret=${SECRET}`]) expect(await get(path), path).toMatchObject({ status: 200, cookies: [], text: expect.not.stringContaining('Open this device') });
  for (const [form, cookie] of [[{}], [{ secret: 'x' }], [{ as: FIRST_CHILD }], [{ as: FIRST_CHILD }, 'games-trial=x']] as [Record<string, string>, string?][]) expect(await post(form, cookie)).toMatchObject({ status: 403, cookies: [], text: expect.not.stringContaining('Open this device') });
  // Our own page alone: not another site, not one that hides its name (`null`), not a request without any.
  const elsewhere = ['null', 'https://other.test', 'https://games.test.other.test', 'http://games.test', '', null];
  for (const origin of elsewhere) expect(await post({ secret: SECRET }, '', origin), `${origin}`).toMatchObject({ status: 404, cookies: [], text: '' });
  expect((await page(new Request(`${ORIGIN}/trial`))).headers.get('referrer-policy')).toBe('same-origin'); // a browser then gives the origin of its form
  const { cookies: [given] } = await post({ secret: SECRET, as: FIRST_CHILD });
  expect(given).toSatisfy(isKept);
  const door = given.split(';')[0];
  expect((await get('/trial', door)).text).toContain('Open adult');
  for (const origin of elsewhere) expect(await post({ as: FIRST_CHILD }, door, origin), `${origin}`).toMatchObject({ status: 404, cookies: [], text: '' }); // even with the cookie

  const cookieOf = async (as: string, parent = door) => {
    const { cookies } = await post({ as }, parent);
    expect(cookies[0]).toSatisfy(isKept);
    return `${door}; ${cookies[0].split(';')[0]}`;
  };
  const [ann, bob] = [await cookieOf(FIRST_ADULT), await cookieOf(SECOND_ADULT)];
  expect((await post({ as: FIRST_CHILD }, door)).status).toBe(404);
  expect((await post({ as: FIRST_CHILD }, bob)).status).toBe(404);
  const lea = await cookieOf(FIRST_CHILD, ann);
  people.ask(FIRST_CHILD, SECOND_CHILD);
  const [{ request }] = people.asked(FIRST_ADULT);
  expect((await post({ request, child: FIRST_CHILD, yes: 'yes', adult: FIRST_ADULT }, lea)).status).toBe(404);
  expect((await post({ request, child: FIRST_CHILD, yes: 'yes' }, ann)).status).toBe(303);
  expect(people.agreement(FIRST_CHILD, SECOND_CHILD)).toBeUndefined();
  expect((await post({ request, child: SECOND_CHILD, yes: 'yes' }, bob)).status).toBe(303);
  expect(people.agreement(FIRST_CHILD, SECOND_CHILD)).toBeDefined();
  expect((await get('/trial', ann)).text).toContain('Say no');
  expect((await get('/trial', lea)).text).not.toContain('Say no');
  expect((await post({ request, child: SECOND_CHILD, yes: 'no' }, bob)).status).toBe(303);
  const read = await post({ exchange: 'digits', for: FIRST_CHILD }, ann);
  expect(read.status).toBe(200);
  const digits = read.text.match(/<strong>([0-9]{6})<\/strong>/)?.[1];
  expect(digits).toBeDefined();
  const reply = await post({ exchange: 'accept', for: SECOND_CHILD, digits: digits! }, bob);
  expect(reply.status).toBe(200);
  const back = reply.text.match(/<strong>([0-9]{2})<\/strong>/)?.[1];
  expect(back).toBeDefined();
  expect((await get('/trial', ann)).text).toContain('Two digits from the other guardian');
  expect((await post({ exchange: 'confirm', for: FIRST_CHILD, id: SECOND_CHILD, back: back! }, ann)).status).toBe(303);
  expect(people.agreement(FIRST_CHILD, SECOND_CHILD)).toBeDefined();
  expect(people.agreement(FIRST_CHILD, SECOND_CHILD)).not.toBe(request);
  expect(seen.join('\n')).not.toContain(SECRET); // no page, no address to go to, no header
});
