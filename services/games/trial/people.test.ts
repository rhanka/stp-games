import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { createPeople, TRIAL_SESSION_MS } from './people';

function families(now?: () => number) {
  const changed = vi.fn();
  const all = createPeople(new DatabaseSync(':memory:'), changed, now);
  const [ann, bob] = [all.addPerson('adult', [10, 0]), all.addPerson('adult', [11, 1])];
  const [lea, noe] = [all.addPerson('child', [0, 0], ann), all.addPerson('child', [1, 1], bob)];
  const requestFor = (adult: string) => all.asked(adult)[0]?.request;
  return { ...all, changed, ann, bob, lea, noe, requestFor };
}

describe('the two yes', () => {
  it('bear on the same request: the yes that is left from the first one does not count for the second', () => {
    const { ask, say, reopen, agreement, requestFor, ann, bob, lea, noe } = families();
    ask(lea, noe);
    const first = requestFor(ann);
    say(ann, first, lea, true);
    say(bob, first, noe, true);
    const before = agreement(lea, noe);
    expect(before).toBeDefined();
    say(ann, first, lea, false); // withdrawn: the yes of the other adult goes with it
    expect(agreement(lea, noe)).toBeUndefined();
    for (let attempt = 0; attempt < 5; attempt++) {
      ask(noe, lea);
      ask(lea, noe);
    }
    expect(requestFor(ann)).toBeUndefined();
    expect(reopen(noe, noe, lea)).toBe(false);
    expect(reopen(bob, noe, lea)).toBe(true);
    const second = requestFor(ann);
    expect(second).not.toBe(first);
    say(ann, second, lea, true);
    expect(agreement(lea, noe)).toBeUndefined();
    expect(say(bob, first, noe, true)).toBe(false); // an answer to the request of before
    expect(agreement(lea, noe)).toBeUndefined();
    say(bob, second, noe, true);
    expect(agreement(noe, lea)).toBe(agreement(lea, noe));
    expect(agreement(noe, lea)).toBeDefined();
    expect(agreement(noe, lea)).not.toBe(before);
  });

  it('come each from the adult who answers for this child, and from nobody else', () => {
    const { ask, say, agreement, requestFor, ann, bob, lea, noe } = families();
    ask(lea, noe);
    const request = requestFor(ann);
    for (const [adult, child] of [[ann, noe], [bob, lea], [lea, lea], [noe, noe], [ann, ann], ['', lea]]) expect(say(adult, request, child, true)).toBe(false);
    expect(say(ann, request, lea, true) && say(ann, request, lea, true)).toBe(true); // twice the same is one
    expect(agreement(lea, noe)).toBeUndefined();
  });

  it('leave one open request for two friends, whoever asks and however often', () => {
    const { ask, asked, ann, bob, lea, noe } = families();
    for (const [one, two] of [[lea, noe], [noe, lea], [lea, noe]]) ask(one, two);
    expect([asked(ann).length, asked(bob).length]).toEqual([1, 1]);
  });

  it('are asked too for two children of the same adult, and a parent may play with their own child', () => {
    const { ask, say, agreement, asked, addPerson, ann, bob, lea } = families();
    const tom = addPerson('child', [3, 3], ann);
    ask(lea, tom);
    expect(agreement(lea, tom)).toBeUndefined();
    const [one, two] = asked(ann);
    say(ann, one.request, one.child.id, true);
    expect(agreement(lea, tom)).toBeUndefined();
    say(ann, two.request, two.child.id, true);
    expect(agreement(lea, tom)).toBeDefined();
    ask(bob, lea);
    ask(bob, ann);
    expect(asked(bob)).toEqual([]);
    expect(agreement(bob, lea)).toBeUndefined();
    ask(ann, lea);
    const parentChild = asked(ann).find(({ child, other }) => child.id === lea && other.id === ann)!;
    say(ann, parentChild.request, lea, true);
    expect(agreement(ann, lea)).toBeDefined();
  });
});

const assertStatus = (response: Response, status: number) => expect(response.status).toBe(status);

describe('what a player sees', () => {
  it('is their own request, then the friend; the other child sees nothing before', () => {
    const { ask, say, friends, cancel, requestFor, ann, bob, lea, noe } = families();
    ask(lea, noe);
    expect(friends(lea)).toEqual([{ id: noe, nickname: [1, 1], kind: 'child', state: 'waiting' }]);
    expect(friends(noe)).toEqual([]);
    cancel(noe, lea);
    expect(friends(lea).length).toBe(1);
    cancel(lea, noe);
    expect(friends(lea)).toEqual([]);
    ask(lea, noe);
    say(ann, requestFor(ann), lea, true);
    say(bob, requestFor(bob), noe, true);
    expect(friends(noe)).toEqual([{ id: lea, nickname: [0, 0], kind: 'child', state: 'yes' }]);
    cancel(lea, noe); // a child does not undo what two adults have said
    expect(friends(lea)[0].state).toBe('yes');
  });

  it('comes from the session alone: me, and the same answer whether a nickname exists or not', async () => {
    const { open, router, detach, lea, noe, ann, asked, changed } = families();
    const cookie = open(lea);
    const call = (path: string, body?: object, own = cookie) => router.fetch(new Request(`http://games.test/api/games/v1${path}`, { headers: { cookie: own }, ...(body && { method: 'POST', body: JSON.stringify(body) }) }));
    expect(await (await call('/me')).json()).toEqual({ id: lea, nickname: [0, 0], kind: 'child' });
    expect((await call('/connections', { nickname: [1, 1] })).status).toBe(204);
    expect((await call('/connections', { nickname: [9, 9] })).status).toBe(204);
    expect((await call('/connections', { nickname: 'Max' })).status).toBe(204);
    const [{ request }] = asked(ann);
    expect((await call('/connections/answer', { request, child: lea, yes: true })).status).toBe(404);
    expect((await call('/connections/answer', { request, child: lea, yes: true }, open(ann))).status).toBe(204);
    expect(await (await call('/friends')).json()).toEqual([{ id: noe, nickname: [1, 1], kind: 'child', state: 'waiting' }]);
    for (const own of ['', 'games=', 'games=x']) expect((await call('/me', undefined, own)).status).toBe(401);
    changed.mockClear();
    detach(cookie);
    expect(changed).toHaveBeenCalledOnce();
    expect((await call('/me')).status).toBe(401);
  });

  it('asks nobody when two people have the nickname, and binds the two who were meant when it is one of theirs', async () => {
    const { open, router, lea, noe, ann, bob, asked, addPerson, say, agreement } = families();
    const call = (nickname: unknown) => router.fetch(new Request('http://games.test/api/games/v1/connections', { method: 'POST', headers: { cookie: open(lea) }, body: JSON.stringify({ nickname }) }));
    const twin = addPerson('child', [1, 1], ann);
    expect((await call([1, 1])).status).toBe(204); // the same answer as ever
    expect([asked(ann), asked(bob)]).toEqual([[], []]);
    // A request that was made before is about one person, whoever comes after with the same nickname.
    const other = addPerson('child', [6, 6], bob);
    await call([6, 6]);
    addPerson('child', [6, 6], ann);
    const [{ request }] = asked(bob);
    say(ann, request, lea, true);
    say(bob, request, other, true);
    expect(agreement(lea, other)).toBeDefined();
    for (const id of [noe, twin]) expect(agreement(lea, id)).toBeUndefined();
  });

  it('uses the provider digits to bind namesakes and requires both guardians to reopen the refusal', async () => {
    const people = families();
    const { ann, bob, lea, noe } = people;
    const namesake = people.addPerson('child', [1, 1], ann);
    const call = (cookie: string, action: string, data: object) => people.router.fetch(new Request('http://games.test/api/games/v1/connections' + action, {
      method: 'POST', headers: { cookie }, body: JSON.stringify(data),
    }));
    const [first, second, child] = [ann, bob, lea].map(people.open);
    assertStatus(await call(child, '', { nickname: [1, 1] }), 204);
    expect(people.asked(ann)).toEqual([]);
    const exchange = async () => {
      assertStatus(await call(child, '/digits', { for: lea }), 404);
      const { digits } = await (await call(first, '/digits', { for: lea })).json();
      expect(String(digits)).toMatch(/^\d{6}$/);
      assertStatus(await call(second, '/accept', { for: namesake, digits }), 404);
      const { id, back } = await (await call(second, '/accept', { for: noe, digits })).json();
      expect(id).toBe(lea);
      expect(people.agreement(lea, noe)).toBeUndefined();
      assertStatus(await call(second, '/accept', { for: noe, digits }), 404);
      assertStatus(await call(first, '/confirm', { for: lea, id: noe, back }), 204);
      assertStatus(await call(first, '/confirm', { for: lea, id: noe, back }), 404);
      expect(people.agreement(lea, namesake)).toBeUndefined();
      return people.agreement(lea, noe);
    };
    const original = await exchange();
    expect(original).toBeDefined();
    people.say(bob, original!, noe, false);
    people.ask(lea, noe);
    expect(people.asked(bob)).toEqual([]);
    expect(await exchange()).not.toBe(original);
  });

  it('paces a pair across senders and devices', () => {
    let time = 0;
    const { ask, cancel, asked, lea, noe, ann } = families(() => time);
    ask(lea, noe);
    cancel(lea, noe);
    ask(noe, lea);
    cancel(noe, lea);
    ask(lea, noe);
    expect(asked(ann)).toEqual([]);
    time += 2000;
    ask(lea, noe);
    expect(asked(ann)).toHaveLength(1);
  });

  it('expires sessions and signs out just the current device', async () => {
    let time = 0;
    const { lea, open, router, who, isLive } = families(() => time);
    const [first, second] = [open(lea), open(lea)];
    const get = (cookie: string) => router.fetch(new Request('http://games.test/api/games/v1/me', { headers: { cookie } }));
    const session = who({ headers: { cookie: second } } as never)!.session;
    expect((await router.fetch(new Request('http://games.test/api/games/v1/session/end', { method: 'POST', headers: { cookie: first } }))).status).toBe(204);
    expect((await get(first)).status).toBe(401);
    expect((await get(second)).status).toBe(200);
    time += TRIAL_SESSION_MS;
    expect(isLive(session)).toBe(false);
    expect((await get(second)).status).toBe(401);
  });

  it('refuses a person without a nickname of the list, and a child without an adult', () => {
    const { addPerson, lea } = families();
    expect(() => addPerson('adult', [99, 0])).toThrow();
    expect(() => addPerson('child', [0, 0])).toThrow();
    expect(() => addPerson('child', [0, 0], lea)).toThrow();
  });
});
