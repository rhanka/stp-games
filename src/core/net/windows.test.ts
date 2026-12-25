import { expect, it } from 'vitest';
import type { Connection, RoomCode } from './contract';
import { createSimulator, RULES } from './simulator';
import { connectWindows, serveWindows, type Channel } from './windows';

const echo: RoomCode = {
  open: (port) => ({ present: () => {}, receive: (seat, message) => port.send('all', Uint8Array.of(seat, ...message)), save: () => new Uint8Array(1) }),
};

/** Windows that share a channel, on the clock of the simulator. Its network is not used. */
function windows() {
  const { clock, service, draw, run } = createSimulator({ codes: { echo } });
  const listeners = new Map<symbol, (event: MessageEvent) => void>();
  const open = (): Channel & { shut(): void } => {
    const own = Symbol();
    let there = true;
    return {
      postMessage(data) {
        if (there) clock.after(1, () => { for (const [name, tell] of [...listeners]) if (name !== own) tell({ data: structuredClone(data) } as MessageEvent); });
      },
      addEventListener: (_: string, tell: unknown) => void listeners.set(own, tell as (event: MessageEvent) => void),
      removeEventListener: () => void listeners.delete(own),
      shut() {
        there = false;
        listeners.delete(own);
      },
    };
  };
  let drawn = 0;
  const bytes = (length: number) => Uint8Array.from({ length }, () => drawn++ & 255);
  const referee = serveWindows(open(), service, clock);
  const device = (ticket: string, take = true) => {
    const channel = open();
    const connection: Connection = connectWindows(channel, clock, bytes)(ticket, { rules: RULES, take });
    const said: string[] = [];
    const got: string[] = [];
    connection.onState((state, end) => said.push(end ? `${state} ${end.code}` : state));
    connection.receive((message) => got.push([...message].join()));
    return { channel, connection, said, got };
  };
  return { service, referee, run, device, tickets: draw('echo', 2) };
}

it('carries a room between windows', () => {
  const { device, tickets, run } = windows();
  const [one, two] = tickets.map((ticket) => device(ticket));
  run(100);
  one.connection.send(Uint8Array.of(7));
  two.connection.send(Uint8Array.of(8));
  run(100);
  for (const { said, got } of [one, two]) {
    expect(said).toEqual(['open']);
    expect(got).toEqual(['1,7', '2,8']);
  }
  run(60_000);
  expect(one.said).toEqual(['open']); // a calm window is not a dead one
});

it('notices a window that has gone within 5 s', () => {
  const { device, tickets, run, service } = windows();
  const [one] = tickets.map((ticket) => device(ticket));
  run(100);
  expect(service.rooms()[0].here).toEqual([1, 2]);
  one.channel.shut();
  run(5100);
  expect(service.rooms()[0].here).toEqual([2]);
});

it('gives the seat to the window that asks last', () => {
  const { device, tickets: [ticket], run } = windows();
  const first = device(ticket);
  run(100);
  const other = device(ticket, false);
  const last = device(ticket);
  run(100);
  expect([first.said, other.said, last.said]).toEqual([['open', 'closed 4002'], ['closed 4002'], ['open']]);
});

it('can cut a seat, and silence everyone', () => {
  const { device, tickets, run, referee } = windows();
  const [one, two] = tickets.map((ticket) => device(ticket));
  run(100);
  referee.cut(1);
  run(1000);
  expect([one.said, two.said]).toEqual([['open', 'lost 1006', 'open'], ['open']]);
  referee.silence(3000);
  one.connection.send(Uint8Array.of(5));
  run(2900);
  expect(two.got).toEqual([]);
  run(200);
  expect(two.got).toEqual(['1,5']);
  referee.silence(12_000);
  run(11_000);
  expect(two.connection.state).toBe('lost');
  run(10_000);
  expect([one.connection.state, two.connection.state]).toEqual(['open', 'open']);
});
