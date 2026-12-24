import { describe, expect, it } from 'vitest';
import { room } from '../games/aligne-4/online/room';
import { createSeat } from '../games/aligne-4/online/seat';
import { keepRight, LONGEST, mayPlay, nicknameOf, PATIENCE, type Players, readFriends, takePlace } from './players';
import { createDuo, type Heard } from './trial/testDuo';
import type { Mood } from './trial/world';

const MINUTE = 60_000;

describe('may I play with this friend?', () => {
  it.each<[Mood, boolean]>([['yes', true], ['no', false], ['nothing', false], ['late', false]])('%s', async (mood, expected) => {
    const { world, playersOf, simulator, run } = createDuo(room);
    world.mood = mood;
    let answer: boolean | undefined;
    void mayPlay(playersOf('p1'), 'p2', simulator.clock).then((value) => { answer = value; });
    await run(PATIENCE + 100);
    expect(answer).toBe(expected);
    await run(MINUTE); // the late one arrives, and changes nothing
    expect(answer).toBe(expected);
  });

  it.each([true, 1, 'YES', 'yes ', '', null, undefined, {}, ['yes']])('takes %j for a no', async (value) => {
    const { simulator } = createDuo(room);
    expect(await mayPlay({ mayPlay: async () => value } as unknown as Players, 'p2', simulator.clock)).toBe(false);
  });

  it('takes a failure for a no, at once or later', async () => {
    const { clock } = createDuo(room).simulator;
    expect(await mayPlay({ mayPlay() { throw new Error('at once'); } } as unknown as Players, 'p2', clock)).toBe(false);
    expect(await mayPlay({ mayPlay: () => Promise.reject(new Error('later')) } as unknown as Players, 'p2', clock)).toBe(false);
  });
});

describe('a place', () => {
  it('is asked for only after a yes', async () => {
    const { world, playersOf, simulator } = createDuo(room);
    world.mood = 'no';
    const players = playersOf('p1');
    let opened = 0;
    const place = await takePlace({ ...players, open: (...of) => { opened++; return players.open(...of); } }, 'aligne-4', 'p2', simulator.clock);
    expect([place, opened]).toEqual([null, 0]);
  });

  it.each([null, {}, { lasts: 0 }, { connect() {}, renew() {}, leave() {}, lasts: Infinity }, 'place'])('is none when it is damaged: %j', async (place) => {
    const { simulator } = createDuo(room);
    expect(await takePlace({ mayPlay: async () => 'yes', open: async () => place } as unknown as Players, 'aligne-4', 'p2', simulator.clock)).toBeNull();
  });

  it('is given back when it comes too late', async () => {
    const { simulator, run } = createDuo(room);
    let left = 0;
    let given: unknown = 'nothing yet';
    const open = () => new Promise((done) => simulator.clock.after(PATIENCE + 500, () => done({ lasts: MINUTE, leave() { left++; } })));
    void takePlace({ mayPlay: async () => 'yes', open } as unknown as Players, 'aligne-4', 'p2', simulator.clock).then((place) => { given = place; });
    await run(PATIENCE + 1000);
    expect([given, left]).toEqual([null, 1]);
  });

  it('shows who calls, until they leave', async () => {
    const { playersOf, simulator } = createDuo(room);
    let seen: unknown;
    playersOf('p2').follow((friends) => { seen = readFriends(friends); });
    const place = await takePlace(playersOf('p1'), 'aligne-4', 'p2', simulator.clock);
    expect(seen).toEqual([{ id: 'p1', nickname: 'Léa', link: 'friend', calls: 'aligne-4' }]);
    place!.leave();
    expect(seen).toEqual([{ id: 'p1', nickname: 'Léa', link: 'friend' }]);
  });
});

describe('the right to play, during a round', () => {
  /** Both play, each with the guard of their page. `one` is Léa. */
  async function start(times: { lasts?: number; late?: number } = {}) {
    const duo = createDuo(room, times);
    const heard: [Heard, Heard] = [[], []];
    const seats = await Promise.all((['p1', 'p2'] as const).map(async (me, i) => {
      const place = (await takePlace(duo.playersOf(me, heard[i]), 'aligne-4', me === 'p1' ? 'p2' : 'p1', duo.simulator.clock))!;
      const seat = createSeat({ connect: place.connect });
      keepRight(place, duo.simulator.clock, seat.close);
      return seat;
    }));
    await duo.run(1000);
    expect(seats.map((seat) => seat.table.value?.here)).toEqual([3, 3]);
    return { ...duo, seats, heard, rooms: () => duo.simulator.service.rooms().length };
  }

  it('goes on as long as each question has its yes', async () => {
    const { run, seats } = await start();
    await run(10 * MINUTE);
    expect(seats.map((seat) => seat.state.value)).toEqual(['open', 'open']);
  });

  it('is not cut by an answer that is slow, but comes before the end', async () => {
    const { run, seats, world } = await start({ late: 20_000 });
    world.mood = 'late';
    await run(10 * MINUTE);
    expect(seats.map((seat) => seat.state.value)).toEqual(['open', 'open']);
  });

  it.each<[string, Mood, number]>([['nothing comes', 'nothing', 0], ['the answers come after it', 'late', 70_000]])('ends with the ticket when %s', async (_, mood, late) => {
    const { run, seats, world, rooms, heard } = await start({ late });
    world.mood = mood;
    await run(MINUTE - 2000);
    expect(seats.map((seat) => seat.state.value)).toEqual(['open', 'open']);
    await run(3000);
    expect(seats.map((seat) => seat.state.value)).toEqual(['closed', 'closed']);
    expect(rooms()).toBe(0);
    const before = heard.map((all) => all.length);
    await run(3 * MINUTE);
    expect(heard.map((all) => all.length)).toEqual(before);
    expect(rooms()).toBe(0);
  });

  it('is ended by the service too, with 4003, for a page that does not ask', async () => {
    const { simulator, run, playersOf } = createDuo(room);
    const heard: Heard = [];
    const place = (await takePlace(playersOf('p1', heard), 'aligne-4', 'p2', simulator.clock))!;
    const seat = createSeat({ connect: place.connect });
    await run(MINUTE + 1000);
    expect(heard.at(-1)).toBe('closed 4003 ');
    expect(seat.closing.value).toBe('refused');
    // The same ticket opens nothing any more.
    createSeat({ connect: place.connect });
    await run(1000);
    expect(heard.at(-1)).toBe('closed 4003 ');
    expect(simulator.service.rooms()).toEqual([]);
  });

  it('ends at once when it is withdrawn, and the next question has a no', async () => {
    const { run, seats, world, playersOf, simulator } = await start();
    seats.find((seat) => seat.table.value!.round.turn === seat.table.value!.seat)!.play(3);
    await run(500);
    world.withdraw('p1', 'p2');
    await run(200);
    expect(seats.map((seat) => seat.closing.value)).toEqual(['refused', 'over']);
    expect(await takePlace(playersOf('p1'), 'aligne-4', 'p2', simulator.clock)).toBeNull();
    expect(await takePlace(playersOf('p2'), 'aligne-4', 'p1', simulator.clock)).toBeNull();
  });

  it('is withdrawn without a word to the other player: their device hears the same as when a player leaves, and their list stays', async () => {
    const endings = [];
    for (const how of ['leaves', 'withdrawn', 'withdrawn while away'] as const) {
      const { run, seats, world, playersOf, heard } = await start();
      const lists: unknown[] = [];
      playersOf('p2').follow((friends) => lists.push(friends.map(({ calls: _, ...friend }) => friend)));
      if (how === 'withdrawn while away') {
        seats[0].close();
        await run(1000);
      }
      const { length } = heard[1];
      if (how === 'leaves') seats[0].leave();
      else world.withdraw('p1', 'p2');
      await run(1000);
      endings.push({ heard: heard[1].slice(length), closing: seats[1].closing.value, list: lists.at(-1) });
    }
    expect(endings[0]).toEqual({ heard: ['closed 4000 done'], closing: 'over', list: [{ id: 'p1', nickname: 'Léa', link: 'friend' }] });
    expect(endings[1]).toEqual(endings[0]);
    expect(endings[2]).toEqual(endings[0]);
  });
});

describe('what is shown of a person', () => {
  it.each(['lea@example.org', '@lea', 'Léa 2017', 'https://x.y', 'x'.repeat(LONGEST + 1), '', '  ', 7, null])('is not %j', (value) => {
    expect(nicknameOf(value)).toBeNull();
    expect(readFriends([{ id: 'a', nickname: value, link: 'friend' }])).toEqual([]);
  });

  it('is a nickname, and a friend that can be read', () => {
    expect(nicknameOf('  Léa 7 ')).toBe('Léa 7');
    expect(readFriends(null)).toEqual([]);
    expect(readFriends([null, { nickname: 'Léa' }, { id: 'a', nickname: 'Léa', link: 'perhaps' }, { id: 'a', nickname: 'Léa', link: 'waiting', age: 7, calls: 3 }])).toEqual([{ id: 'a', nickname: 'Léa', link: 'waiting' }]);
  });
});
