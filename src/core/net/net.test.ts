import { describe, expect, it } from 'vitest';
import { closingOf } from './closing';
import { ends, type Connection, type RoomCode, type RoomPort } from './contract';
import { createSimulator, RULES, type SimulatorInit } from './simulator';

/** Counts what it receives, and sends the count and the message back to everyone. */
const echo: RoomCode = {
  open(port, _start, saved) {
    let count = saved?.[0] ?? 0;
    return {
      present: (seat, here) => { if (here) port.send(seat, Uint8Array.of(0, count)); },
      receive(_seat, message) {
        count++;
        port.send('all', Uint8Array.of(count, ...message.slice(0, 4)));
      },
      save: () => Uint8Array.of(count),
    };
  },
};
const misbehaving = (receive: (port: RoomPort) => unknown, save = () => new Uint8Array(1)): RoomCode =>
  ({ open: (port) => ({ present: () => {}, receive: () => receive(port) as void, save }) });

const codes: Record<string, RoomCode> = {
  echo,
  throws: misbehaving(() => { throw new Error('rules'); }),
  promise: misbehaving(async () => {}),
  loud: misbehaving((port) => port.send(1, new Uint8Array(8193))),
  silent: misbehaving((port) => port.send(1, new Uint8Array(0))),
  fat: (() => {
    let size = 1;
    return misbehaving(() => { size = 8193; }, () => new Uint8Array(size));
  })(),
  steps: { open: () => ({ present: () => {}, receive: () => {}, save: () => new Uint8Array(1), step: () => {} }) },
  closes: misbehaving((port) => port.close()),
  dismisses: misbehaving((port) => port.close(1)),
};

function world(init: Omit<SimulatorInit, 'codes'> = {}, game = 'echo') {
  const simulator = createSimulator({ codes, ...init });
  const [ticket, other] = simulator.draw(game, 2);
  const follow = (connection: Connection) => {
    const said: string[] = [];
    const got: number[][] = [];
    connection.onState((state, end) => said.push(end ? `${state} ${end.code}` : state));
    connection.receive((message) => got.push([...message]));
    return Object.assign(connection, { said, got });
  };
  return {
    simulator, ticket, other,
    open: (device: string, options: { life?: string; take?: boolean; ticket?: string; rules?: string } = {}) =>
      follow(simulator.page(device).connect(options.ticket ?? ticket, { rules: options.rules ?? RULES, life: options.life, take: options.take })),
    follow,
  };
}

describe('a connection', () => {
  it('gives its place, then carries bytes in order', () => {
    const { simulator, open } = world();
    const phone = open('phone', { take: true });
    expect(phone.state).toBe('opening');
    phone.send(Uint8Array.of(9)); // dropped: not open
    simulator.run(1000);
    expect(phone.place).toEqual({ seat: 1, connection: 1, life: expect.stringMatching(/^[\w-]{28}$/) });
    for (const byte of [5, 6, 7]) phone.send(Uint8Array.of(byte));
    simulator.run(1000);
    expect(phone.got).toEqual([[0, 0], [1, 5], [2, 6], [3, 7]]);
    expect(() => phone.send(new Uint8Array(8193))).toThrow('8192');
    phone.close();
    expect(phone.said).toEqual(['open', 'closed 1000']);
    simulator.run(1000);
    expect(simulator.service.rooms()[0].here).toEqual([]);
  });

  it('comes back by itself after a cut, with the same name', () => {
    const { simulator, open } = world();
    const phone = open('phone', { take: true });
    simulator.run(1000);
    const { life } = phone.place!;
    simulator.cut('phone');
    simulator.run(2000);
    expect(phone.said).toEqual(['open', 'lost 1006', 'open']);
    expect(phone.place).toEqual({ seat: 1, life, connection: 2 });
  });

  it('notices a silent network within 7.5 s, or 2.5 s when the page asks', () => {
    for (const [asks, limit] of [[false, 7500], [true, 2500]] as const) {
      const { simulator, open } = world();
      const phone = open('phone');
      simulator.run(1000);
      simulator.silence('phone', 60_000);
      if (asks) phone.retry();
      const began = simulator.clock.now();
      expect(simulator.run(limit, () => phone.state === 'lost')).toBe(true);
      expect(simulator.clock.now() - began).toBeGreaterThan(limit - 1100);
    }
  });

  it('tries at once when the page asks', () => {
    const { simulator, open } = world();
    const phone = open('phone');
    simulator.run(1000);
    simulator.cut('phone');
    phone.retry();
    simulator.run(300);
    expect(phone.state).toBe('open');
  });

  it('does not come back after `close`, even when the page asks', () => {
    const { simulator, open } = world();
    const phone = open('phone');
    simulator.run(1000);
    simulator.cut('phone');
    phone.close();
    phone.retry();
    simulator.run(5000);
    expect(phone.said).toEqual(['open', 'lost 1006', 'closed 1000']);
    expect(simulator.service.rooms()[0].here).toEqual([]);
  });

  it('stops with its page', () => {
    const { simulator, ticket, follow } = world();
    const page = simulator.page('phone');
    const phone = follow(page.connect(ticket, { rules: RULES }));
    simulator.run(1000);
    page.unload();
    simulator.run(60_000);
    expect(phone.got).toHaveLength(1);
    expect(simulator.service.rooms()[0].here).toEqual([]);
  });
});

describe('the seat', () => {
  it('belongs to the device on which its player asked for it last', () => {
    const { simulator, open } = world();
    const phone = open('phone', { take: true });
    simulator.run(1000);
    const tablet = open('tablet');
    simulator.run(1000);
    expect(tablet.said).toEqual(['closed 4002']);
    expect(phone.said).toEqual(['open']);
    const asked = open('tablet', { take: true });
    simulator.run(1000);
    expect(asked.state).toBe('open');
    expect(phone.said).toEqual(['open', 'closed 4002']);
    expect(asked.place!.life.slice(0, 12)).toBe(phone.place!.life.slice(0, 12));
    expect(asked.place!.life).not.toBe(phone.place!.life);
  });

  it('comes back with its `life`, without asking', () => {
    const { simulator, open } = world();
    const first = open('phone', { take: true });
    simulator.run(1000);
    const again = open('phone', { life: first.place!.life });
    simulator.run(1000);
    expect(again.state).toBe('open');
    expect(first.said).toEqual(['open', 'closed 4002']); // two pages of one device: the newest connection has the seat
  });

  it('is not asked for any more after 30 s without an answer', () => {
    const { simulator, open } = world();
    simulator.silence('phone', 40_000);
    const phone = open('phone', { take: true });
    const tablet = open('tablet', { take: true });
    simulator.run(60_000);
    expect(phone.state).toBe('closed');
    expect(tablet.said).toEqual(['open']);
  });

  it('is never taken back by an attempt that its device gave up', () => {
    const { simulator: { service, clock }, ticket } = world();
    const attach = () => {
      const closed: number[] = [];
      return { closed, guest: service.attach({ send: () => {}, close: (code) => closed.push(code) }) };
    };
    const hello = JSON.stringify({ ticket, rules: RULES, device: 'a'.repeat(16), take: true });
    const [late, next] = [attach(), attach()];
    next.guest.message(hello);
    late.guest.message(hello);
    expect(clock.now()).toBe(0);
    expect(late.closed).toEqual([4002]);
    expect(next.closed).toEqual([]);
  });
});

describe('the end of a connection', () => {
  it.each([
    ['the room of `life` has gone', { life: 'A'.repeat(28) }, ends.over],
    ['a ticket that nobody drew', { ticket: 'abc.def' }, ends.refused],
    ['other rules', { rules: '0'.repeat(64) }, ends.version],
  ])('%s', (_, options, code) => {
    const { simulator, open } = world();
    const phone = open('phone', options);
    simulator.run(60_000);
    expect(phone.said).toEqual([`closed ${code}`]);
    expect(simulator.service.rooms()).toEqual([]);
  });

  it.each([
    ['throws', ends.failed], ['promise', ends.failed], ['loud', ends.failed], ['silent', ends.failed], ['fat', ends.failed],
    ['closes', ends.done], ['dismisses', ends.dismissed],
  ])('rules that do this: %s', (game, code) => {
    const { simulator, open } = world({}, game);
    const phone = open('phone');
    simulator.run(1000);
    phone.send(Uint8Array.of(1));
    simulator.run(1000);
    expect(phone.said).toEqual(['open', `closed ${code}`]);
    expect(simulator.service.rooms()).toHaveLength(game === 'dismisses' ? 1 : 0);
  });

  it('refuses rules with steps, until delivery 4', () => {
    const { simulator, open } = world({}, 'steps');
    const phone = open('phone');
    simulator.run(1000);
    expect(phone.said).toEqual([`closed ${ends.failed}`]);
  });

  it('comes at more than 60 messages or 16,384 bytes in a second', () => {
    for (const [messages, size, code] of [[55, 1, null], [70, 1, ends.limit], [3, 8000, ends.limit]] as const) {
      const { simulator, open } = world({ variation: 0 });
      const phone = open('phone');
      simulator.run(1100);
      for (let i = 0; i < messages; i++) phone.send(new Uint8Array(size));
      simulator.run(500);
      expect(phone.said).toEqual(code ? ['open', `closed ${code}`] : ['open']);
    }
  });

  it('comes after 10 minutes without anyone, or an hour without a message', () => {
    const { simulator, open } = world();
    const phone = open('phone');
    simulator.run(1000);
    phone.close();
    simulator.run(599_000);
    expect(simulator.service.rooms()).toHaveLength(1);
    simulator.run(2000);
    expect(simulator.service.rooms()).toEqual([]);
    const still = open('phone');
    expect(simulator.run(3_601_000, () => still.state === 'closed')).toBe(true);
    expect(still.said).toEqual(['open', `closed ${ends.over}`]);
  });

  it.each([
    [4000, 'over'], [4006, 'over'], [4002, 'replaced'], [4003, 'refused'], [4005, 'version'], [4001, 'failed'], [4004, 'failed'], [4007, 'failed'], [4009, 'failed'],
    [1000, null], [1001, null], [1006, null], [4010, null],
  ])('code %i means %s', (code, closing) => {
    expect(closingOf(code)).toBe(closing);
  });
});

describe('the simulator', () => {
  const run = (seed: number) => {
    const { simulator, ticket, other, open } = world({ seed, delay: 60, variation: 50, loss: 0.1 });
    const phones = [ticket, other].map((own, i) => open(`phone ${i}`, { ticket: own, take: true }));
    const times: number[] = [];
    phones[0].receive(() => times.push(simulator.clock.now()));
    simulator.run(3000);
    for (let i = 0; i < 40; i++) {
      phones[i % 2].send(Uint8Array.of(i));
      simulator.run(50);
    }
    simulator.run(1000); // a long silence breaks the connection, and what is on its way is lost with it
    simulator.silence('phone 1', 8000);
    simulator.run(30_000);
    return { got: phones.map(({ got }) => got), said: phones.map(({ said }) => said), times };
  };

  it('gives the same run with the same seed, and another one with another seed', () => {
    expect(run(4)).toEqual(run(4));
    expect(run(4).times).not.toEqual(run(5).times);
  });

  it('loses nothing on a bad network: a lost message holds back the next ones', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const counts = run(seed).got[0].filter(([count]) => count > 0).map(([count]) => count);
      expect(counts).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    }
  });

  it.each([0, 40])('holds during a silence what is on its way too, and keeps the order (delay: %i ms)', (delay) => {
    const { simulator, ticket, other, open } = world({ delay, variation: 0 });
    const [phone, tablet] = [open('phone', { ticket }), open('tablet', { ticket: other })];
    simulator.run(1000);
    const before = [phone, tablet].map(({ got }) => got.length);
    const news = () => [phone, tablet].map(({ got }, i) => got.slice(before[i]).map(([, byte]) => byte));
    phone.send(Uint8Array.of(1));
    tablet.send(Uint8Array.of(2));
    simulator.silence('phone', 4000);
    phone.send(Uint8Array.of(3));
    simulator.run(3900);
    expect(news()).toEqual([[], [2]]);
    simulator.run(300);
    expect(news()).toEqual([[2, 1, 3], [2, 1, 3]]);
  });

  it('starts the rules again from their last save, without a cut', () => {
    const { simulator, open } = world();
    const phone = open('phone');
    simulator.run(1000);
    phone.send(Uint8Array.of(1));
    simulator.run(1000);
    simulator.restart(300);
    phone.send(Uint8Array.of(2)); // arrives while the rules are stopped: lost
    simulator.run(1000);
    phone.send(Uint8Array.of(3));
    simulator.run(1000);
    expect(phone.got).toEqual([[0, 0], [1, 1], [0, 1], [2, 3]]);
    expect(phone.said).toEqual(['open']);
  });

  it('draws tickets that can stand in a link', () => {
    const { simulator } = world();
    const tickets = simulator.draw('echo', 8);
    expect(new Set(tickets).size).toBe(8);
    for (const ticket of tickets) {
      expect(ticket).toMatch(/^[\w-]+\.[\w-]+[A-Za-z]$/);
      expect(ticket.length).toBeLessThanOrEqual(2048);
    }
  });
});
