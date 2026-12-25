import type { IncomingMessage } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { ends } from '../../src/core/net/contract';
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
      rounds.end(requestOf(cookie), room);
    }
    rounds.end(requestOf(cookies[0]), 'another room');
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
    const { start, run, answer, agree, ask, page, rounds, bob, noe } = createFamilies({ told });
    const { pages, cookies, room } = await start();
    answer(bob, false);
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
      const { start, run, answer, agree, ask, bob, noe } = createFamilies();
      const { pages, cookies, room } = await start();
      const { length } = pages[0].heard;
      if (how === 'return') pages[0].cut();
      answer(bob, false);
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
  it('are asked again until they answer: a round outlives their errors for a minute', async () => {
    const { start, run, errors, rounds } = createFamilies();
    const { pages } = await start();
    for (const left of [1, 2, 9]) {
      errors.left = left;
      await run(50_000);
      expect([states(pages), errors.left <= 0]).toEqual([['open', 'open'], true]);
    }
    errors.left = Infinity;
    await run(TIMES.silent + 2 * TIMES.check);
    expect([lasts(pages), rounds.count().rounds]).toEqual([[REFUSED, REFUSED], 0]); // cut meanwhile, they learn at their return that it is over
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
  const accounts = { who: () => ({ person: 'lea', session: 's' }), isLive: () => true, agreement: () => { if (fails) throw new Error('No answer'); return 'one'; } } as unknown as Accounts;
  const rounds = createRounds({
    accounts, games: [GAME], sign: () => 'ticket', bytes: (length) => new Uint8Array(length), clock: { now: () => time, after: () => () => {} },
    rooms: { attach: (link) => { given = link; return { message() {}, ended() {} }; }, endRoom() {}, endSeat() {} },
  });
  const { room } = rounds.open(requestOf(''), GAME, 'noe')!;
  const heard: unknown[] = [];
  rounds.attach(requestOf(''), { send: (data) => heard.push(data), close: (code) => heard.push(code) }).message(JSON.stringify({ ticket: room, rules: 'r', device: 'd' }));
  time += TIMES.fresh + 1;
  fails = true;
  given!.send('{"seat":1,"connection":1}');
  expect([heard, rounds.calls('noe')]).toEqual([[4012], {}]); // the last good answer is too old: this device is cut, and asks again by itself
  rounds.attach(requestOf(''), { send: (data) => heard.push(data), close: (code, reason) => heard.push(code, reason) }).message(JSON.stringify({ ticket: room, rules: 'r', device: 'd' }));
  expect(heard).toEqual([4012, 4012, 'held']); // at its return too, while they fail
});

it('cuts a device whose rooms begin with something else than its place, and the program goes on', () => {
  let given: Link | null = null;
  const accounts = { who: () => ({ person: 'lea', session: 's' }), isLive: () => true, agreement: () => 'one' } as unknown as Accounts;
  const rounds = createRounds({
    accounts, games: [GAME], sign: () => 'ticket', bytes: (length) => new Uint8Array(length), clock: { now: () => 0, after: () => () => {} }, mono: () => 0,
    rooms: { attach: (link) => { given = link; return { message() {}, ended() {} }; }, endRoom() {}, endSeat() {} },
  });
  const { room } = rounds.open(requestOf(''), GAME, 'noe')!;
  for (const text of ['', '{', 'null', '"here"', '{"seat":1}', '{"seat":1,"connection":"1"}']) {
    const heard: unknown[] = [];
    rounds.attach(requestOf(''), { send: (data) => heard.push(data), close: (code) => heard.push(code) }).message(JSON.stringify({ ticket: room, rules: 'r', device: 'd' }));
    given!.send(text);
    expect([text, heard, rounds.calls('noe'), rounds.count().rounds]).toEqual([text, [4012], {}, 1]);
  }
});

describe('a program that was held for thirty seconds', () => {
  /** One player in a round, with rooms that note what reaches them. `which`: the one of the two clocks that has gone on. */
  function held(which: 'day' | 'mono' = 'mono') {
    const time = { day: 0, mono: 0 };
    const said: { agreement: string | undefined; fails: boolean; takes: number } = { agreement: 'one', fails: false, takes: 0 };
    const done: string[] = [];
    let given: Link | null = null;
    const next: { ms: number; run(): void }[] = [];
    const accounts = { who: () => ({ person: 'lea', session: 's' }), isLive: () => true, agreement() {
      done.push('asked');
      time.mono += said.takes;
      if (said.fails) throw new Error('No answer');
      return said.agreement;
    } } as unknown as Accounts;
    const rounds = createRounds({
      accounts, games: [GAME], sign: () => 'ticket', bytes: (length) => new Uint8Array(length), clock: { now: () => time.day, after: (ms, run) => { next.push({ ms, run }); return () => {}; } }, mono: () => time.mono,
      rooms: { attach: (link) => { given = link; return { message: (data) => void (typeof data !== 'string' && done.push('played')), ended() {} }; }, endRoom: () => void done.push('ended'), endSeat() {} },
    });
    const { room } = rounds.open(requestOf(''), GAME, 'noe')!;
    const guest = rounds.attach(requestOf(''), { send: (data) => void (typeof data !== 'string' && done.push('sent')), close: (code) => void done.push(`closed ${code}`) });
    guest.message(JSON.stringify({ ticket: room, rules: 'r', device: 'd' }));
    given!.send('{"seat":1,"connection":1}');
    expect([rounds.calls('noe'), rounds.mayPass('games', room), rounds.mayPass('other', room), rounds.mayPass('games', 'other')]).toEqual([{ lea: GAME }, true, false, false]);
    done.length = 0;
    time[which] += 30_000;
    /** What waited comes before the check of every four seconds. */
    const wake = () => {
      for (let i = 0; i < 10; i++) {
        guest.message(new Uint8Array(1));
        given!.send(new Uint8Array(1));
      }
    };
    return { rounds, room, said, done, time, wake, next, end: (code: number) => given!.close(code, '') };
  }

  it.each(['day', 'mono'] as const)('plays and sends nothing of what waited when the agreement has ended meanwhile (%s)', (which) => {
    const { rounds, room, said, done, wake } = held(which);
    said.agreement = undefined;
    wake();
    expect([done, rounds.count().rounds, rounds.mayPass('games', room)]).toEqual([['asked', 'ended', 'closed 4000'], 0, false]);
  });

  it.each(['day', 'mono'] as const)('asks first, then goes on when the agreement is whole (%s)', (which) => {
    const { rounds, room, done, wake } = held(which);
    wake();
    expect([done, rounds.count().rounds, rounds.mayPass('games', room)]).toEqual([['asked', ...Array(10).fill(['played', 'sent']).flat()], 1, true]);
  });

  it.each([true, false])('asks accounts that fail once, whatever comes at that moment, then again a second later (they answer then: %s)', (answers) => {
    const { rounds, room, said, done, wake, next, time } = held();
    said.fails = true;
    wake();
    // The device is cut, and comes back: its ticket, its right and another message ask nothing more.
    for (const ask of [() => rounds.ticketOf(requestOf(''), room), () => rounds.renew(requestOf(''), room), () => rounds.ticketOf(requestOf(''), room)]) expect(ask).toThrow('do not answer');
    expect([rounds.mayPass('games', room), rounds.mayPass('games', room)]).toEqual([false, false]);
    expect([done, rounds.count().rounds]).toEqual([['asked', 'closed 4012'], 1]);
    rounds.changed(); // asks, since a no may be there; its error counts for none
    rounds.changed();
    expect([done.slice(2), rounds.count().rounds]).toEqual([['asked', 'asked'], 1]);
    said.fails = !answers;
    const { ms, run } = next.at(-1)!;
    expect(ms).toBe(TIMES.retry);
    run();
    expect([done.slice(4), rounds.count().rounds, rounds.mayPass('games', room)]).toEqual([['asked'], 1, answers]);
    if (answers) return expect(rounds.ticketOf(requestOf(''), room)).toBe('ticket');
    // Then every four seconds, for a minute since the first error.
    expect(next.at(-1)!.ms).toBe(TIMES.check);
    time.mono += TIMES.silent - 1;
    next.at(-1)!.run();
    expect(rounds.count().rounds).toBe(1);
    time.mono += 1;
    next.at(-1)!.run();
    expect([done.slice(5), rounds.count().rounds]).toEqual([['asked', 'asked', 'ended'], 0]);
  });

  it.each([true, false])('goes on at the first good answer after fifty seconds of errors, and ends at once at a no (a yes: %s)', (isYes) => {
    const { rounds, room, said, wake, next, time } = held();
    said.fails = true;
    wake();
    for (let i = 0; i < 12; i++) {
      next.at(-1)!.run();
      time.mono += TIMES.check;
    }
    expect(() => rounds.renew(requestOf(''), room)).toThrow('do not answer');
    [said.fails, said.agreement] = [false, isYes ? 'one' : undefined];
    next.at(-1)!.run();
    expect([rounds.count().rounds, rounds.mayPass('games', room), rounds.renew(requestOf(''), room)]).toEqual(isYes ? [1, true, TIMES.lasts] : [0, false, null]);
    // The next errors have a minute of their own.
    if (!isYes) return;
    said.fails = true;
    time.mono += TIMES.silent;
    next.at(-1)!.run();
    expect(rounds.count().rounds).toBe(1);
  });

  it('lets nothing pass from the first question without an answer, even when the last yes is fresh', () => {
    const { rounds, room, said, done, wake, next, time } = held();
    wake();
    time.mono += 1000;
    expect([rounds.mayPass('games', room), rounds.calls('noe')]).toEqual([true, { lea: GAME }]);
    said.fails = true;
    expect(() => rounds.renew(requestOf(''), room)).toThrow('do not answer');
    done.length = 0;
    expect([rounds.mayPass('games', room), rounds.calls('noe')]).toEqual([false, {}]); // nor does anybody read that lea waits
    wake();
    expect([done, rounds.count().rounds]).toEqual([['closed 4012'], 1]); // and nothing is asked again before its time
    said.fails = false;
    next.at(-1)!.run();
    expect(rounds.mayPass('games', room)).toBe(true);
  });

  it('ends at the sixtieth second without an answer, and at the end of the tenth minute without anyone', () => {
    for (const isSilent of [true, false]) {
      const { rounds, room, said, wake, next, time } = held();
      said.fails = isSilent;
      if (!isSilent) rounds.presence.leave(room, 1, 1, 1);
      wake();
      let passed = 0;
      while (rounds.count().rounds && passed < 2 * TIMES.empty) {
        const { ms, run } = next.at(-1)!;
        time.mono += ms;
        time.day += ms;
        passed += ms;
        run();
      }
      expect(passed).toBe(isSilent ? 60_000 : TIMES.empty + 1);
    }
  });

  it('tells the rooms of an end only after they have had their answer', () => {
    const { rounds, room, said, done, next, wake } = held();
    said.agreement = undefined;
    expect([rounds.ticketOf(requestOf(''), room), rounds.mayPass('games', room), rounds.count()]).toEqual([undefined, false, { rounds: 0, seats: 0 }]);
    expect(done).toEqual(['asked']);
    wake(); // what comes in between reads the ordinary end, and is not played
    const { ms, run } = next.at(-1)!;
    run();
    expect([ms, done]).toEqual([0, ['asked', 'closed 4000', 'ended']]);
  });

  it('tells them in the same way that a device has lost its right, with the ticket that it had', () => {
    const [dead, ended, turns] = [new Set<string>(), [] as unknown[], [] as (() => void)[]];
    const accounts = { who: ({ headers }: IncomingMessage) => ({ person: 'lea', session: headers.cookie }), isLive: (session: string) => !dead.has(session), agreement: () => 'one' } as unknown as Accounts;
    const rounds = createRounds({
      accounts, games: [GAME], sign: () => 'ticket', bytes: (length) => new Uint8Array(length), clock: { now: () => 0, after: (ms, run) => { if (ms === 0) turns.push(run); return () => {}; } }, mono: () => 0,
      rooms: { attach: () => ({ message() {}, ended() {} }), endRoom() {}, endSeat: (...seat) => void ended.push(seat) },
    });
    const { room } = rounds.open(requestOf('phone'), GAME, 'noe')!;
    rounds.presence.take(room, 1, 1, 1);
    rounds.open(requestOf('tablet'), GAME, 'noe');
    dead.add('phone');
    expect([rounds.ticketOf(requestOf('tablet'), room), ended, turns.length]).toEqual(['ticket', [], 1]);
    turns[0]();
    expect(ended).toEqual([['games', room, 1, 1]]);
  });

  it.each(['day', 'mono'] as const)('ends ten minutes after the last device has left, also while the accounts fail (%s)', (which) => {
    const { rounds, room, said, time } = held(which);
    rounds.presence.leave(room, 1, 1, 1);
    said.fails = true;
    time[which] += TIMES.empty + 1;
    expect([rounds.renew(requestOf(''), room), rounds.count().rounds]).toEqual([null, 0]);
  });

  it('is told of the end of the room by a connection that has lost its seat, when nobody has it, and by no other', () => {
    for (const [code, isTaken, left] of [[ends.over, false, 0], [ends.refused, false, 1], [ends.over, true, 1]] as const) {
      const { rounds, room, end } = held();
      if (isTaken) rounds.presence.take(room, 1, 1, 2);
      else rounds.presence.leave(room, 1, 1, 1);
      end(code);
      expect([code, isTaken, rounds.count().rounds]).toEqual([code, isTaken, left]);
    }
  });

  it('hears a no that is written while the accounts are asked again', () => {
    const { rounds, said, done, wake } = held();
    said.fails = true;
    wake();
    [said.fails, said.agreement] = [false, undefined];
    rounds.changed();
    expect([done, rounds.count().rounds]).toEqual([['asked', 'closed 4012', 'asked', 'ended'], 0]);
  });

  it('counts from the start of a check: an answer that took seven seconds lets nothing pass', () => {
    const { rounds, room, said, done, time } = held();
    said.takes = 7000;
    expect([rounds.mayPass('games', room), done]).toEqual([false, ['asked']]);
    for (const ask of [() => rounds.ticketOf(requestOf(''), room), () => rounds.renew(requestOf(''), room)]) expect(ask).toThrow('do not answer'); // nor a ticket, nor a right
    said.takes = 0;
    expect(rounds.mayPass('games', room)).toBe(true);
    done.length = 0;
    time.day -= 3_600_000; // the clock of the day goes back
    time.mono += TIMES.fresh + 1;
    rounds.mayPass('games', room);
    expect(done).toEqual(['asked']);
  });
});

describe('one failure of the accounts, whatever its form and whatever asks', () => {
  const failures = {
    'an exception': () => { throw new Error('No answer'); },
    'a promise that is refused': () => Promise.reject(new Error('No answer')),
    'a promise that never ends': () => new Promise(() => {}),
    'nothing that is an answer': () => null,
  };
  const cases = Object.entries(failures).flatMap(([name, fail]) => (['who', 'agreement', 'isLive'] as const).map((call) => [name, call, fail] as const));
  it.each(cases)('%s, of %s', (_, call, fail) => {
    let time = 0;
    let given: Link | null = null;
    const timers: (() => void)[] = [];
    const good = { who: () => ({ person: 'lea', session: 's' }), agreement: () => 'one', isLive: () => true };
    const now: Record<string, () => unknown> = { ...good };
    const accounts = { who: () => now.who(), agreement: () => now.agreement(), isLive: () => now.isLive() } as unknown as Accounts;
    const played: unknown[] = [];
    const rounds = createRounds({
      accounts, games: [GAME], sign: () => 'ticket', bytes: (length) => new Uint8Array(length), clock: { now: () => time, after: (_ms, run) => { timers.push(run); return () => {}; } }, mono: () => time,
      rooms: { attach: (link) => { given = link; return { message: (data) => void (typeof data !== 'string' && played.push(data)), ended() {} }; }, endRoom() {}, endSeat() {} },
    });
    const { room } = rounds.open(requestOf(''), GAME, 'noe')!;
    const closed: number[] = [];
    const guest = rounds.attach(requestOf(''), { send() {}, close: (code) => void closed.push(code) });
    guest.message(JSON.stringify({ ticket: room, rules: 'r', device: 'd' }));
    given!.send('{"seat":1,"connection":1}');
    now[call] = fail;
    time += TIMES.fresh + 1;
    if (call !== 'who') { // a message asks for no person
      guest.message(new Uint8Array(1));
      expect([closed, played]).toEqual([[4012], []]);
    }
    for (const ask of [() => rounds.open(requestOf(''), GAME, 'noe'), () => rounds.ticketOf(requestOf(''), room), () => rounds.renew(requestOf(''), room)]) expect(ask).toThrow(/No answer|do not answer/);
    expect(rounds.count().rounds).toBe(1); // nobody has said no
    now[call] = good[call];
    timers.at(-1)!();
    expect([rounds.open(requestOf(''), GAME, 'noe')?.room, rounds.ticketOf(requestOf(''), room), rounds.renew(requestOf(''), room)]).toEqual([room, 'ticket', TIMES.lasts]);
  });
});

it('knows who is there from the words of the rooms alone, late or twice', () => {
  const people: Record<string, string> = { old: 'lea', new: 'lea' };
  const accounts = { who: ({ headers }: IncomingMessage) => ({ person: people[headers.cookie!], session: headers.cookie }), isLive: () => true, agreement: () => 'one' } as unknown as Accounts;
  const serials: number[] = [];
  let time = 0;
  const rounds = createRounds({
    accounts, games: [GAME], sign: ({ serial }) => { serials.push(serial); return 'ticket'; }, bytes: (length) => new Uint8Array(length), clock: { now: () => time, after: () => () => {} }, mono: () => time,
    rooms: { attach: () => ({ message() {}, ended() {} }), endRoom() {}, endSeat() {} },
  });
  const waits = () => rounds.calls('noe').lea === GAME;
  const { room } = rounds.open(requestOf('old'), GAME, 'noe')!;
  const enter = (cookie: string) => {
    expect(rounds.ticketOf(requestOf(cookie), room)).toBe('ticket');
    return serials.at(-1)!;
  };
  const first = enter('old');
  rounds.presence.take(room, 1, first + 5, 1); // the ticket of nobody
  expect(waits()).toBe(false);
  for (let twice = 0; twice < 2; twice++) rounds.presence.take(room, 1, first, 1);
  expect(waits()).toBe(true);
  // A short cut: the same tablet is back before its old connection is seen to be dead.
  rounds.presence.take(room, 1, enter('old'), 2);
  rounds.presence.leave(room, 1, first, 1);
  expect(waits()).toBe(true);
  // Another tablet takes the place, and the old one closes last. It does not get the place back.
  rounds.open(requestOf('new'), GAME, 'noe');
  rounds.presence.take(room, 1, enter('new'), 3);
  rounds.presence.leave(room, 1, first, 2);
  expect([waits(), rounds.ticketOf(requestOf('old'), room)]).toEqual([true, undefined]);
  for (let twice = 0; twice < 2; twice++) rounds.presence.leave(room, 1, first, 3);
  expect(waits()).toBe(false);
  // The ten minutes begin there. They do not begin while somebody is there.
  time += TIMES.empty;
  expect(rounds.renew(requestOf('new'), room)).toBe(TIMES.lasts);
  rounds.presence.take(room, 1, enter('new'), 4);
  time += 2 * TIMES.empty;
  expect(rounds.renew(requestOf('new'), room)).toBe(TIMES.lasts);
  rounds.presence.leave(room, 1, first, 4);
  time += TIMES.empty + 1;
  expect(rounds.renew(requestOf('new'), room)).toBeNull();
  // The phone plays on, and the tablet that has asked never comes: somebody is there.
  const phone = rounds.open(requestOf('old'), GAME, 'noe')!.room;
  const enters = () => { rounds.ticketOf(requestOf('old'), phone); return serials.at(-1)!; };
  rounds.presence.take(phone, 1, enters(), 1);
  rounds.open(requestOf('new'), GAME, 'noe');
  time += 2 * TIMES.empty;
  expect(rounds.renew(requestOf('old'), phone)).toBe(TIMES.lasts);
  rounds.presence.close(phone);
  // The end of a room, told twice.
  const next = rounds.open(requestOf('new'), GAME, 'noe')!.room;
  for (let twice = 0; twice < 2; twice++) rounds.presence.close(next);
  expect([rounds.count().rounds, rounds.renew(requestOf('new'), next)]).toEqual([0, null]);
});

it('gives the other player the same end, whatever the reason', async () => {
  const ends = [];
  for (const [how, i] of ['leaves', 'leaves by the service', 'no', 'no, once told', 'detached', 'the service stops'].flatMap((one) => [[one, 0], [one, 1]] as const)) {
    const { start, run, people, rounds, answer, ann, bob } = createFamilies({ told: how === 'no, once told' });
    const { pages, cookies, room } = await start();
    const { length } = pages[i].heard;
    if (how === 'leaves') pages[1 - i].seat.leave();
    if (how === 'leaves by the service') rounds.end(requestOf(cookies[1 - i]), room);
    if (how.startsWith('no')) answer(i === 0 ? bob : ann, false);
    if (how === 'detached') people.detach(cookies[1 - i]);
    if (how === 'the service stops') rounds.stop();
    await run(TIMES.check + 100);
    ends.push(pages[i].heard.slice(length));
  }
  expect(ends).toEqual(ends.map(() => [OVER]));
});
