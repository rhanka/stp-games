import { describe, expect, it } from 'vitest';
import type { Simulator } from '../../../core/net/simulator';
import { createPlayer, openPage, savedRound, simulate, type Player } from './testPlayers';

const HOUR = 3_600_000;

/** Both screens show the end of the round that the room holds, and both have said so. */
const bothSee = (simulator: Simulator, players: readonly Player[]) => () => {
  const saved = savedRound(simulator);
  return saved !== undefined && saved.round.end !== null && saved.known === 3
    && players.every(({ seat, onScreen }) => seat.state.value === 'open' && seat.table.value?.number === saved.number && onScreen === saved.round.moves.length
      && seat.round.value!.board.join() === saved.round.board.join());
};

function start(seed: number, network = {}) {
  const simulator = simulate({ seed, ...network });
  const tickets = simulator.draw('aligne-4', 2);
  const players = tickets.map((ticket, i) => createPlayer(simulator, `phone ${i + 1}`, ticket));
  return { simulator, tickets, players, end: bothSee(simulator, players) };
}

it('ends 200 rounds and their second ones with the same board everywhere, on bad networks', () => {
  const count = { silences: 0, cuts: 0, reloads: 0, restarts: 0, takenBack: 0 };
  for (let seed = 1; seed <= 200; seed++) {
    const simulator = simulate({ seed, delay: 10 + (seed * 37) % 190, variation: (seed * 13) % 60, loss: [0, 0.01, 0.03, 0.05][seed % 4] });
    const { random, clock } = simulator;
    const tickets = simulator.draw('aligne-4', 2);
    const first = createPlayer(simulator, 'phone 1', tickets[0]);
    simulator.run((seed % 3) * 900);
    const players = [first, createPlayer(simulator, 'phone 2', tickets[1])];
    for (const player of players) {
      clock.after(3000 + random() * 9000, () => { count.silences++; simulator.silence(player.device, 1000 + random() * 11_000); });
      clock.after(9000 + random() * 12_000, () => { count.cuts++; simulator.cut(player.device); });
      if (seed % 5 === 0) clock.after(5000 + random() * 15_000, () => { count.reloads++; player.reload(); });
    }
    if (seed % 4 === 0) clock.after(7000, () => { count.restarts++; simulator.restart(); });
    const name = `seed ${seed}`;
    const end = bothSee(simulator, players);
    expect(simulator.run(HOUR / 4, end), `${name}: first round`).toBe(true);
    const { life } = simulator.service.rooms()[0];
    const before = savedRound(simulator)!;
    const results = players.map(({ seat }) => seat.table.value!.round.end);
    expect(results[0]).toEqual(results[1]);

    players[0].seat.again();
    simulator.run(700);
    players[1].seat.again();
    expect(simulator.run(HOUR / 4, () => savedRound(simulator)?.number === before.number + 1 && end()), `${name}: second round`).toBe(true);
    expect(savedRound(simulator)!.first).toBe(3 - before.first);

    players[0].seat.leave();
    simulator.run(8000);
    expect(simulator.service.rooms().map((room) => room.life), `${name}: the same room, until both have left`).toEqual([life]);
    players[1].seat.leave();
    simulator.run(8000);
    expect(simulator.service.rooms(), name).toEqual([]);
    expect(players.map(({ record }) => record.ticket)).toEqual([null, null]);
    for (const player of players) {
      count.takenBack += player.takenBack;
      player.unload();
    }
  }
  expect(count).toMatchObject({ silences: 400, cuts: 400, reloads: 80, restarts: 50, takenBack: 0 });
}, 120_000);

describe('a cut', () => {
  it('counts once the move made meanwhile', () => {
    const { simulator, players, end } = start(3);
    simulator.run(HOUR, () => players.some(({ seat }) => (seat.round.value?.moves.length ?? 0) >= 4 && seat.round.value!.turn === seat.table.value!.seat));
    const player = players.find(({ seat }) => seat.round.value!.turn === seat.table.value!.seat)!;
    simulator.cut(player.device);
    simulator.silence(player.device, 4000);
    simulator.run(1); // the page knows
    expect(player.seat.state.value).toBe('lost');
    const { length } = player.seat.round.value!.moves;
    expect(player.seat.play(3)).toBeNull();
    expect(player.seat.play(3), 'only one can wait').toBe('turn');
    expect(player.seat.round.value!.moves).toHaveLength(length + 1);
    expect(player.seat.table.value!.round.moves).toHaveLength(length);
    simulator.run(8000, () => player.seat.table.value!.round.moves.length > length);
    expect(savedRound(simulator)!.round.moves[length]).toBe(3);
    expect(player.takenBack).toBe(0);
    expect(simulator.run(HOUR, end)).toBe(true);
  });

  it('says nothing before the state', () => {
    const simulator = simulate();
    const [ticket] = simulator.draw('aligne-4', 2);
    const { seat } = openPage(simulator, 'phone', { ticket }, true);
    expect(seat.play(0)).toBe('turn');
    seat.shown(0);
    seat.again();
    simulator.run(2000);
    expect(seat.table.value).toMatchObject({ seat: 1, here: 1, round: { moves: [] } });
  });

  it('asks again for another round, and says again that it has seen the end, when that was lost', () => {
    const { simulator, players: [one, two] } = start(5);
    simulator.run(HOUR, () => savedRound(simulator)?.round.end != null);
    // What the first phone says of the end is on its way when its connection breaks.
    expect(simulator.run(5000, () => one.onScreen === savedRound(simulator)!.round.moves.length)).toBe(true);
    simulator.cut(one.device);
    expect(savedRound(simulator)!.known & 1).toBe(0);
    one.seat.again();
    expect(simulator.run(5000, () => savedRound(simulator)!.known === 3)).toBe(true);
    expect(simulator.run(1000, () => two.seat.table.value!.again === 1)).toBe(true);
    two.seat.again();
    expect(simulator.run(1000, () => savedRound(simulator)!.number === 1)).toBe(true);
  });

  it('takes back a move that did not count, because the seat has played elsewhere', () => {
    const simulator = simulate({ seed: 2 });
    const tickets = simulator.draw('aligne-4', 2);
    const phones = tickets.map((ticket, i) => openPage(simulator, `phone ${i}`, { ticket }, true));
    simulator.run(2000);
    const mine = phones.findIndex(({ seat }) => seat.table.value!.round.turn === seat.table.value!.seat);
    const { seat } = phones[mine];
    simulator.silence(`phone ${mine}`, 6000);
    expect(seat.play(2)).toBeNull();
    const tablet = openPage(simulator, 'tablet', { ticket: tickets[mine] }, true);
    simulator.run(1000);
    expect(tablet.seat.play(5)).toBeNull();
    simulator.run(15_000);
    expect(seat.closing.value).toBe('replaced');
    seat.here();
    simulator.run(1000);
    expect(seat.round.value!.moves).toEqual([5]);
    expect(seat.takenBack.value).toBe(1);
  });
});

describe('the end of a room', () => {
  it('closes when both phones sleep on the result; no other opens by itself, and both can play again', () => {
    const { simulator, players, end } = start(11);
    simulator.run(HOUR, end);
    const results = players.map(({ seat }) => seat.table.value!.round);
    for (const { device } of players) simulator.cut(device);
    expect(simulator.service.rooms()).toEqual([]);
    simulator.run(60_000);
    for (const [i, { seat, record }] of players.entries()) {
      expect(seat.closing.value).toBe('over');
      expect(seat.table.value!.round).toEqual(results[i]);
      expect(record).toMatchObject({ life: undefined, ticket: expect.any(String) });
    }
    expect(simulator.service.rooms()).toEqual([]);
    for (const { seat } of players) seat.again();
    expect(simulator.run(HOUR, end)).toBe(true);
    expect(players.map(({ seat }) => seat.rounds.value)).toEqual([2, 2]);
  });

  it('tells both players when the room is lost in the middle of a round, and lets them start another one', () => {
    const { simulator, players, end } = start(9);
    simulator.run(8000);
    expect(players[0].seat.table.value!.round.moves.length).toBeGreaterThan(1);
    simulator.service.forget();
    simulator.run(60_000);
    for (const { seat } of players) {
      expect(seat.closing.value).toBe('over');
      expect(seat.table.value!.round.end).toBeNull();
    }
    expect(simulator.service.rooms()).toEqual([]);
    for (const { seat } of players) seat.fresh();
    expect(simulator.run(HOUR, end)).toBe(true);
  });
});

describe('one link on two devices', () => {
  it('stops the first one, which takes the seat back when its player asks', () => {
    const { simulator, tickets, players: [phone, other] } = start(13);
    simulator.run(5000);
    const tablet = createPlayer(simulator, 'tablet', tickets[0], { plays: false });
    simulator.run(20_000);
    expect(phone.seat.closing.value).toBe('replaced');
    expect(phone.record.ticket).toBe(tickets[0]);
    expect(tablet.seat.state.value).toBe('open');
    expect(tablet.seat.table.value!.round.end).toBeNull();
    phone.seat.here();
    simulator.run(2000);
    expect(tablet.seat.closing.value).toBe('replaced');
    expect(phone.asked).toEqual([true, true]);
    expect(simulator.run(HOUR, bothSee(simulator, [phone, other]))).toBe(true);
  });

  it('never gives the seat back to a page that comes back by itself: only a new link or its player asks for it', () => {
    const { simulator, tickets, players: [phone] } = start(17);
    simulator.run(4000);
    simulator.silence('phone 1', 10_000); // told nothing
    const tablet = createPlayer(simulator, 'tablet', tickets[0], { plays: false });
    simulator.run(3000);
    phone.reload();
    simulator.run(30_000);
    expect(phone.asked).toEqual([false]);
    expect(phone.seat.closing.value).toBe('replaced');
    expect(tablet.seat.state.value).toBe('open');
  });

  it('gives the seat again to the page loaded again of the device that has it, without asking', () => {
    const { simulator, players: [phone] } = start(19);
    simulator.run(4000);
    const { life } = phone.record;
    phone.reload();
    simulator.run(2000);
    expect(phone.asked).toEqual([false]);
    expect(phone.seat.state.value).toBe('open');
    expect(phone.record.life).toBe(life);
  });
});

it('keeps the ticket and the round when an update is needed, and comes back after it', () => {
  const simulator = simulate();
  const [ticket] = simulator.draw('aligne-4', 2);
  const record = { ticket };
  const old = openPage(simulator, 'phone', record, true, '0'.repeat(64));
  simulator.run(2000);
  expect(old.seat.closing.value).toBe('version');
  expect(record.ticket).toBe(ticket);
  old.seat.update();
  expect(old.asked).toEqual([true, false]);
});

describe('a player who leaves', () => {
  function pair() {
    const simulator = simulate({ seed: 8 });
    const records = simulator.draw('aligne-4', 2).map((ticket): { ticket: string | null } => ({ ticket }));
    const phones = records.map((record, i) => openPage(simulator, `phone ${i + 1}`, record, true));
    simulator.run(1000);
    const left = () => savedRound(simulator)?.left;
    return { simulator, records, phones, left, here: () => simulator.service.rooms()[0]?.here };
  }

  it('has left at once on the screen, and the connection ends once the room knows', () => {
    const { simulator, phones: [one, two], here } = pair();
    one.seat.leave();
    expect(one.seat.state.value).toBe('closed');
    expect(here()).toEqual([1, 2]);
    simulator.run(1000);
    expect(here()).toEqual([2]);
    expect(two.seat.table.value).toMatchObject({ left: 1, here: 2 });
  });

  it('is known to have left although the rules were starting again', () => {
    const { simulator, records, phones: [one, two], left, here } = pair();
    simulator.restart(3000);
    one.seat.leave(); // arrives while the rules are stopped: lost
    simulator.run(2000);
    expect(left()).toBe(0);
    simulator.run(3000);
    expect(two.seat.table.value).toMatchObject({ left: 1, here: 2 });
    expect(here()).toEqual([2]);
    expect(records[0].ticket).toBeNull();
  });

  it('is known to have left once the network is back, and keeps nothing', () => {
    const { simulator, records, phones: [one, two] } = pair();
    simulator.cut('phone 1');
    one.seat.leave();
    expect(one.seat.state.value).toBe('closed');
    simulator.run(5000);
    expect(two.seat.table.value).toMatchObject({ left: 1, here: 2 });
    expect(one.seat.state.value).toBe('closed');
    expect(records[0]).toMatchObject({ ticket: null, life: undefined });
  });

  it('closes the room with the other one, also when the rules were starting again', () => {
    const { simulator, phones } = pair();
    simulator.restart(1000);
    for (const { seat } of phones) seat.leave();
    simulator.run(5000);
    expect(simulator.service.rooms()).toEqual([]);
  });

  it('says nothing more once the page has gone', () => {
    const { simulator, phones: [one, two], left } = pair();
    simulator.cut('phone 1');
    one.seat.leave();
    one.seat.close();
    one.seat.retry();
    simulator.run(60_000);
    expect(left()).toBe(0);
    expect(two.seat.table.value).toMatchObject({ here: 2 });
  });
});

it('erases a ticket that is refused, and one whose player leaves', () => {
  const simulator = simulate();
  const [ticket] = simulator.draw('aligne-4', 2);
  const records = [{ ticket: `${ticket}A` }, { ticket }];
  const [wrong, right] = records.map((record, i) => openPage(simulator, `phone ${i}`, record, true));
  simulator.run(2000);
  expect(wrong.seat.closing.value).toBe('refused');
  right.seat.leave();
  expect(right.seat.state.value).toBe('closed');
  expect(right.seat.closing.value).toBeNull();
  expect(records.map((record) => record.ticket)).toEqual([null, null]);
});
