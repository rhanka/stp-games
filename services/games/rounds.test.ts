import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { Link } from '../../src/core/net/wire';
import type { Accounts } from './accounts';
import { createRounds, TIMES } from './rounds';
import { createFamilies, GAME, requestOf } from './trial/families';
import { createPeople } from './trial/people';

type Pages = readonly { heard: unknown[]; seat: { state: { value: string } } }[];
const states = (pages: Pages) => pages.map(({ seat }) => seat.state.value);
const lasts = (pages: Pages) => pages.map(({ heard }) => heard.at(-1));
const OVER = 'closed 4000 done';
const REFUSED = 'closed 4003 ';
const REPLACED = 'closed 4002 replaced';

describe('a round', () => {
  it('begins with an agreement, goes on in silence, and a cut brings the same seat back', async () => {
    const { start, run, rounds } = createFamilies();
    const { pages, names } = await start();
    expect(names[0]).toBe(names[1]);
    expect(pages.map(({ seat }) => seat.table.value?.here)).toEqual([3, 3]);
    pages.find(({ seat }) => seat.table.value!.round.turn === seat.table.value!.seat)!.seat.play(3);
    await run(300_000);
    pages[0].cut();
    await run(3000);
    expect(states(pages)).toEqual(['open', 'open']);
    expect(pages.map(({ seat }) => seat.table.value!.round.moves)).toEqual([[3], [3]]);
    expect(rounds.count()).toEqual({ rounds: 1, seats: 2 });
  });

  it('tells who waits to their friend alone', async () => {
    const { agree, people, ask, page, run, rounds, lea, noe, ann } = createFamilies();
    agree();
    const cookie = people.open(lea);
    page(cookie, ask(cookie, noe)!);
    expect(rounds.calls(noe)).toEqual({});
    await run(200);
    expect([noe, lea, ann].map(rounds.calls)).toEqual([{ [lea]: GAME }, {}, {}]);
  });

  it('is refused without two yes, without a session, for another game, and with oneself', () => {
    const { people, ask, rounds, answer, lea, noe, ann, bob } = createFamilies();
    const cookie = people.open(lea);
    expect(ask(cookie, noe)).toBeNull();
    people.ask(lea, noe);
    expect(ask(cookie, noe)).toBeNull();
    answer(ann, true);
    expect(ask(cookie, noe)).toBeNull();
    answer(bob, true);
    expect(ask(cookie, noe)).not.toBeNull();
    for (const other of ['', 'games=wrong', 'other=1']) expect(ask(other, noe)).toBeNull();
    for (const friend of [lea, 'nobody', ann]) expect(ask(cookie, friend)).toBeNull();
    expect(rounds.open(requestOf(cookie), 'morpion', noe)).toBeNull();
  });

  it('is forgotten after ten minutes without anyone', async () => {
    const { start, run, rounds } = createFamilies();
    const { pages } = await start();
    for (const { seat } of pages) seat.close();
    await run(TIMES.empty + TIMES.check);
    expect(rounds.count()).toEqual({ rounds: 0, seats: 0 });
  });
});

describe('the seat of another player', () => {
  it('is not for another family that knows the room, nor for the adults, nor for nobody', async () => {
    const { start, page, run, people, ann } = createFamilies();
    const { room, pages } = await start();
    const eve = people.addPerson('adult', [20, 2]);
    const max = people.addPerson('child', [5, 5], eve);
    for (const cookie of [people.open(max), people.open(eve), people.open(ann), '', 'games=x']) {
      const thief = page(cookie, room);
      await run(500);
      expect(thief.heard).toEqual([REFUSED]);
    }
    expect(states(pages)).toEqual(['open', 'open']);
  });

  it('is not for a signed ticket, even a true one: the door signs its own and reads none', async () => {
    const { start, page, run, tickets, people, ann } = createFamilies();
    const { cookies, pages } = await start();
    expect(tickets.length).toBe(2);
    const max = people.addPerson('child', [5, 5], ann);
    for (const ticket of [...tickets]) {
      for (const cookie of [...cookies, people.open(max)]) {
        const thief = page(cookie, ticket);
        await run(500);
        expect(thief.heard).toEqual([REFUSED]);
      }
    }
    expect(states(pages)).toEqual(['open', 'open']);
    const heard = JSON.stringify(pages.map((one) => one.heard));
    for (const ticket of tickets) expect(heard).not.toContain(ticket.slice(0, 20));
  });

  it('is not for the player of the first one: a second window has their own seat, and takes it from the first window', async () => {
    const { start, page, run, rounds } = createFamilies();
    const { cookies, room, pages } = await start();
    const own = pages[0].seat.table.value!.seat;
    const second = page(cookies[0], room);
    await run(500);
    expect(second.seat.table.value!.seat).toBe(own);
    expect(lasts(pages)[0]).toBe(REPLACED);
    expect(pages[1].seat.state.value).toBe('open');
    expect(rounds.count()).toEqual({ rounds: 1, seats: 2 });
    // One that comes back by itself moves nobody.
    const third = page(cookies[0], room, { take: false });
    await run(500);
    expect(third.heard).toEqual([REPLACED]);
    expect(second.seat.state.value).toBe('open');
  });

  it('comes back to its player after a reload', async () => {
    const { start, page, run, ask, noe } = createFamilies();
    const { cookies, room, pages } = await start();
    const own = pages[0].seat.table.value!.seat;
    pages[0].seat.close();
    await run(1000);
    expect(ask(cookies[0], noe)).toBe(room);
    const reloaded = page(cookies[0], room);
    await run(500);
    expect([reloaded.seat.table.value!.seat, ...states([reloaded, pages[1]])]).toEqual([own, 'open', 'open']);
  });

  it('is on one device of a person: the last one where they asked to play', async () => {
    const { start, page, run, ask, people, lea, noe } = createFamilies();
    const { pages, cookies, room } = await start();
    const tablet = people.open(lea);
    const before = page(tablet, room); // the same person, who has not asked there
    await run(500);
    expect(before.heard).toEqual([REFUSED]);
    expect(states(pages)).toEqual(['open', 'open']);
    const there = page(tablet, ask(tablet, noe)!);
    await run(500);
    expect(there.seat.table.value!.seat).toBe(pages[0].seat.table.value!.seat);
    expect(lasts(pages)[0]).toBe(REPLACED);
    const back = page(cookies[0], room);
    await run(500);
    expect([back.heard, there.seat.state.value]).toEqual([[REFUSED], 'open']);
  });

  it('closes each device in its turn when an adult detaches them, and neither comes back', async () => {
    const { start, page, run, ask, people, rounds, lea, noe } = createFamilies({ told: true });
    const { pages, cookies, room } = await start();
    const tablet = people.open(lea);
    const second = page(tablet, ask(tablet, noe)!);
    await run(500);
    expect([lasts(pages)[0], second.seat.state.value]).toEqual([REPLACED, 'open']);
    const comesBack = async (cookie: string) => {
      const back = page(cookie, room);
      await run(500);
      expect([back.heard, ask(cookie, noe), rounds.renew(requestOf(cookie), room)]).toEqual([[REFUSED], null, null]);
    };
    people.detach(cookies[0]);
    await run(100);
    await comesBack(cookies[0]);
    expect(states([second, pages[1]])).toEqual(['open', 'open']); // the round is on the other device
    people.detach(tablet);
    await run(100);
    expect(lasts([second, pages[1]])).toEqual([OVER, OVER]);
    await comesBack(cookies[0]);
    await comesBack(tablet);
  });

  it.each([0, 100])('stays with a device until the next one has come in, and is lost at once when an adult detaches it before (rooms that answer after %s ms)', async (late) => {
    for (let ms = 0; ms <= 200; ms += 10) {
      const { start, page, run, ask, people, lea, noe } = createFamilies({ told: true, late });
      const { pages, cookies, room } = await start();
      pages[0].seat.close();
      await run(1000);
      const coming = page(cookies[0], room);
      await run(ms);
      const tablet = people.open(lea);
      ask(tablet, noe); // and it does not connect yet
      await run(500);
      expect(coming.seat.state.value, `${ms} ms`).toBe('open'); // also when its first word comes after the tablet has asked
      people.detach(cookies[0]);
      const { length } = coming.heard;
      await run(3000);
      expect(coming.heard.slice(length), `${ms} ms`).toEqual(['lost 4012 serial', REFUSED]);
      expect(pages[1].seat.state.value).toBe('open');
      const there = page(tablet, room);
      await run(500);
      expect(states([there, pages[1]])).toEqual(['open', 'open']);
    }
  });

  it('stays with the phone through a cut of its network, until the tablet that has asked is there', async () => {
    const { start, page, run, ask, people, rounds, lea, noe } = createFamilies();
    const { pages, cookies, room } = await start();
    const tablet = people.open(lea);
    ask(tablet, noe);
    for (let times = 0; times < 2; times++) {
      pages[0].cut();
      await run(3000);
      expect([...states(pages), rounds.renew(requestOf(cookies[0]), room)]).toEqual(['open', 'open', TIMES.lasts]);
    }
    const there = page(tablet, room);
    await run(500);
    expect([lasts(pages)[0], ...states([there, pages[1]])]).toEqual([REPLACED, 'open', 'open']);
    // From now on the phone has no right, not even while the tablet is cut.
    there.cut();
    const back = page(cookies[0], room);
    await run(3000);
    expect([back.heard, rounds.renew(requestOf(cookies[0]), room), there.seat.state.value]).toEqual([[REFUSED], null, 'open']);
  });

  it('comes back at once to the phone that asks again, when the tablet that had asked in between is detached', async () => {
    const { start, page, run, ask, people, lea, noe } = createFamilies({ told: true });
    const { pages, cookies } = await start();
    const tablet = people.open(lea);
    const cut = page(tablet, ask(tablet, noe)!);
    await run(500);
    const phone = page(cookies[0], ask(cookies[0], noe)!); // asked, and not there yet
    people.detach(tablet);
    await run(3000);
    expect(lasts([cut])).toEqual([REFUSED]);
    expect(states([phone, pages[1]])).toEqual(['open', 'open']);
  });

  it('stays with the next device once it is there, for a phone that was cut by mistake as well', async () => {
    const { start, page, run, ask, now, people, rounds, lea, noe } = createFamilies();
    const { pages, cookies } = await start();
    const tablet = people.open(lea);
    const name = ask(tablet, noe)!;
    const { session } = people.who(requestOf(cookies[0]))!;
    now.people = { ...people, isLive: (one) => one !== session && people.isLive(one) };
    rounds.changed();
    now.people = people;
    const there = page(tablet, name);
    await run(5000);
    expect(lasts(pages)[0]).toBe(REFUSED);
    expect(states([there, pages[1]])).toEqual(['open', 'open']);
  });

  it('does not go with a device that an adult has given to another child', async () => {
    const { start, page, run, now, people, rounds, ann } = createFamilies();
    const { cookies, room } = await start();
    const max = people.addPerson('child', [5, 5], ann);
    now.people = { ...people, who: (request) => ({ person: max, session: people.who(request)!.session }) };
    const there = page(cookies[0], room);
    await run(500);
    expect([there.heard, rounds.renew(requestOf(cookies[0]), room)]).toEqual([[REFUSED], null]);
  });

  it('ends the first round of a session that begins another one', async () => {
    const { start, run, ask, people, rounds, agree, bob, lea } = createFamilies();
    const { cookies, pages } = await start();
    const third = people.addPerson('child', [7, 7], bob);
    agree(lea, third);
    expect(ask(cookies[0], third)).not.toBeNull();
    await run(100);
    expect(lasts(pages)).toEqual([OVER, OVER]);
    expect(rounds.count()).toEqual({ rounds: 1, seats: 1 });
  });

  it('is left and renewed by its player alone', async () => {
    const { start, rounds, people, lea } = createFamilies();
    const { cookies, room } = await start();
    const other = people.open(lea);
    expect(cookies.map((cookie) => rounds.renew(requestOf(cookie), room))).toEqual([TIMES.lasts, TIMES.lasts]);
    for (const cookie of ['', other]) {
      expect(rounds.renew(requestOf(cookie), room)).toBeNull();
      rounds.leave(requestOf(cookie), room);
    }
    rounds.leave(requestOf(cookies[0]), 'another room');
    expect(rounds.count().rounds).toBe(1);
  });
});

describe('the agreement', () => {
  it('closes both screens at once after a no, and refuses the return', async () => {
    const { start, run, answer, rounds, service, ask, page, bob, lea, noe } = createFamilies({ told: true });
    const { pages, cookies, room } = await start();
    const from = pages.map(({ heard }) => heard.length);
    answer(bob, false);
    await run(100);
    expect(pages.map(({ heard }, i) => heard.slice(from[i]))).toEqual([[OVER], [OVER]]);
    expect([rounds.count(), service.rooms()]).toEqual([{ rounds: 0, seats: 0 }, []]);
    expect([ask(cookies[0], noe), ask(cookies[1], lea)]).toEqual([null, null]);
    const back = cookies.map((cookie) => page(cookie, room));
    await run(500);
    expect(lasts(back)).toEqual([REFUSED, REFUSED]);
  });

  it('closes them within four seconds when nobody has told the service', async () => {
    const { start, run, answer, bob } = createFamilies();
    const { pages } = await start();
    answer(bob, false);
    await run(TIMES.check + 100);
    expect(lasts(pages)).toEqual([OVER, OVER]);
  });

  it.each([[true, 'told'], [false, 'found by the check']])('has a name: a no and two new yes end the round under way, and open another room (%s: %s)', async (told) => {
    const { start, run, answer, agree, ask, page, rounds, bob, lea, noe, people } = createFamilies({ told });
    const { pages, cookies, room } = await start();
    answer(bob, false);
    people.reopen(bob, noe, lea);
    agree();
    if (!told) await run(TIMES.check);
    await run(100);
    expect(lasts(pages)).toEqual([OVER, OVER]);
    expect(rounds.count().rounds).toBe(0);
    const next = ask(cookies[0], noe)!;
    expect(next).not.toBe(room);
    const alone = page(cookies[0], next);
    await run(500);
    expect(alone.seat.table.value!.here).toBe(alone.seat.table.value!.seat);
  });

  it('is asked at a return and at a new request, before anything is seen of the round', async () => {
    for (const how of ['return', 'request']) {
      const { start, run, answer, agree, ask, bob, lea, noe, people } = createFamilies();
      const { pages, cookies, room } = await start();
      const { length } = pages[0].heard;
      if (how === 'return') pages[0].cut();
      answer(bob, false);
      people.reopen(bob, noe, lea);
      agree();
      if (how === 'request') expect(ask(cookies[0], noe)).not.toBe(room);
      await run(2100);
      expect(pages[0].heard.slice(length).filter((one) => one !== 'lost 1006 ')).toEqual([how === 'return' ? REFUSED : OVER]);
      expect(lasts(pages)[1]).toBe(OVER);
    }
  });

  it('ends with the device that an adult has closed: it gets nothing more', async () => {
    const { start, run, people, page, ask, lea } = createFamilies();
    const { pages, cookies, room } = await start();
    people.detach(cookies[1]);
    const { length } = pages[1].heard;
    pages[1].cut();
    await run(3000);
    expect(pages[1].heard.slice(length).filter((one) => one !== 'lost 1006 ')).toEqual([REFUSED]);
    await run(TIMES.check);
    expect(lasts(pages)[0]).toBe(OVER);
    const back = page(cookies[1], room);
    await run(500);
    expect([back.heard, ask(cookies[1], lea)]).toEqual([[REFUSED], null]);
  });

  it('is gone with a base that is lost, whatever the new one says', async () => {
    const { start, run, now, ask, noe } = createFamilies();
    const { pages, cookies } = await start();
    now.people = createPeople(new DatabaseSync(':memory:'));
    await run(TIMES.check + 100);
    expect(lasts(pages)).toEqual([OVER, OVER]);
    expect(ask(cookies[0], noe)).toBeNull();
  });
});

describe('accounts that fail', () => {
  it('are asked again a second later: one error cuts nothing, two end the round', async () => {
    const { start, run, errors } = createFamilies();
    const { pages } = await start();
    errors.left = 1;
    await run(30_000);
    expect(states(pages)).toEqual(['open', 'open']);
    errors.left = 2;
    await run(TIMES.check + TIMES.retry + 100);
    expect(lasts(pages)).toEqual([OVER, OVER]);
  });

  it('give no seat, and the page comes back by itself once they answer', async () => {
    const { agree, people, ask, page, run, errors, tickets, lea, noe } = createFamilies();
    agree();
    const cookie = people.open(lea);
    const name = ask(cookie, noe)!;
    errors.left = 1;
    const own = page(cookie, name);
    await run(50);
    expect([own.seat.table.value, tickets]).toEqual([null, []]);
    await run(3000);
    expect(own.seat.table.value?.seat).toBeDefined();
  });
});

it('says that nobody waits while the first word of the rooms has not passed: a process that was held, then accounts that fail', () => {
  let time = 0;
  let fails = false;
  let given: Link | null = null;
  const accounts = { who: () => ({ person: 'lea', session: 's' }), isLive: () => true, pair: () => { if (fails) throw new Error('No answer'); return { allowed: true, kinds: ['child', 'child'], sameFamily: false, agreement: 'one' }; } } as unknown as Accounts;
  const rounds = createRounds({
    accounts, games: [GAME], sign: () => 'ticket', bytes: (length) => new Uint8Array(length), clock: { now: () => time, after: () => () => {} },
    rooms: { attach: (link) => { given = link; return { message() {}, ended() {} }; }, endRoom() {}, endSeat() {} },
  });
  const { room } = rounds.open(requestOf(''), GAME, 'noe')!;
  const heard: unknown[] = [];
  rounds.attach(requestOf(''), { send: (data) => heard.push(data), close: (code) => heard.push(code) }).message(JSON.stringify({ ticket: room, rules: 'r', device: 'd' }));
  time += TIMES.fresh + 1;
  fails = true;
  given!.send('{"seat":1}');
  expect([heard, rounds.calls('noe')]).toEqual([[1011], {}]);
});

it('gives the other player the same end, whatever the reason', async () => {
  const ends = [];
  for (const [how, i] of ['leaves', 'leaves by the service', 'no', 'no, once told', 'detached', 'the service stops'].flatMap((one) => [[one, 0], [one, 1]] as const)) {
    const { start, run, people, rounds, answer, ann, bob } = createFamilies({ told: how === 'no, once told' });
    const { pages, cookies, room } = await start();
    const { length } = pages[i].heard;
    if (how === 'leaves') pages[1 - i].seat.leave();
    if (how === 'leaves by the service') rounds.leave(requestOf(cookies[1 - i]), room);
    if (how.startsWith('no')) answer(i === 0 ? bob : ann, false);
    if (how === 'detached') people.detach(cookies[1 - i]);
    if (how === 'the service stops') rounds.stop();
    await run(TIMES.check + 100);
    ends.push(pages[i].heard.slice(length));
  }
  expect(ends).toEqual(ends.map(() => [OVER]));
});
