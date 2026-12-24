import { describe, expect, it } from 'vitest';
import type { Room } from '../../../core/net/contract';
import { createRandom } from '../../../core/random';
import { readTable, writeCommand, type Command } from './messages';
import { room as code } from './room';

const WON = [0, 1, 0, 1, 0, 1, 0];
/** Fills the grid without any line of four. */
const DRAWN = [2, 3].flatMap((c) => Array<number>(6).fill(c)).concat(6, [0, 1, 4, 5].flatMap((c) => Array<number>(6).fill(c)), Array<number>(5).fill(6));

function open({ seed = 0, saved }: { seed?: number; saved?: Uint8Array } = {}) {
  let sent: { seat: number | 'all'; message: Uint8Array }[] = [];
  let closed = 0;
  const room: Room = code.open(
    { send: (seat, message) => sent.push({ seat, message }), close: (seat) => { if (seat === undefined) closed++; } },
    { seats: 2, seed: Uint8Array.from({ length: 16 }, () => seed), options: new Uint8Array() },
    saved,
  );
  const take = () => {
    const result = sent.map(({ seat, message }) => ({ to: seat, ...readTable(message)! }));
    sent = [];
    return result;
  };
  return {
    room, take,
    closed: () => closed > 0,
    say(seat: number, command: Command) {
      room.receive(seat, writeCommand(command));
      return take();
    },
    /** Plays these columns, each by the seat whose turn it is. */
    play(columns: readonly number[], round = 0, first = 1 + seed) {
      columns.forEach((column, count) => room.receive(count % 2 ? 3 - first : first, writeCommand({ type: 'play', round, count, column })));
      return take();
    },
    /** What the seat would see: the whole state, at a new connection. */
    look(seat: number) {
      take();
      room.present(seat, true);
      return take().find(({ to }) => to === seat)!;
    },
  };
}

function start(columns: readonly number[] = [], seed = 0) {
  const table = open({ seed });
  table.room.present(1, true);
  table.room.present(2, true);
  table.play(columns);
  table.take();
  return table;
}

describe('presence', () => {
  it('gives the whole state at each connection of a seat, and tells the other one only what is new', () => {
    const { room, take } = open();
    room.present(1, true);
    expect(take()).toMatchObject([{ to: 1, seat: 1, here: 1, round: { moves: [] } }]);
    room.present(2, true);
    expect(take()).toMatchObject([{ to: 1, seat: 1, here: 3 }, { to: 2, seat: 2, here: 3 }]);
    room.present(2, true); // nobody had seen that the last connection was dead
    expect(take()).toMatchObject([{ to: 2, here: 3 }]);
    room.present(1, false);
    expect(take()).toMatchObject([{ to: 2, here: 2 }]);
  });

  it('lets one bit of the seed choose who begins, and sends no byte of it', () => {
    expect(start([], 0).look(1).first).toBe(1);
    expect(start([], 1).look(1).first).toBe(2);
    const seeds = [2, 254].map((seed) => {
      const { room } = open({ seed });
      return [...room.save()];
    });
    expect(seeds[0]).toEqual(seeds[1]);
  });

  it('wants two seats', () => {
    expect(() => code.open({ send: () => {}, close: () => {} }, { seats: 3, seed: new Uint8Array(16), options: new Uint8Array() })).toThrow('Two seats');
  });
});

describe('moves', () => {
  it('counts a move and shows it to both', () => {
    expect(start().say(1, { type: 'play', round: 0, count: 0, column: 3 })).toMatchObject([
      { to: 1, refusal: null, round: { moves: [3], turn: 2 } },
      { to: 2, refusal: null, round: { moves: [3], turn: 2 } },
    ]);
  });

  it('counts a repeated move once, without an answer', () => {
    const table = start([3]);
    expect(table.say(1, { type: 'play', round: 0, count: 0, column: 3 })).toEqual([]);
    expect(table.look(1).round.moves).toEqual([3]);
  });

  it.each<[string, readonly number[], number, Command, string | null]>([
    ['the turn of the other', [], 2, { type: 'play', round: 0, count: 0, column: 3 }, 'turn'],
    ['a column that does not exist', [], 1, { type: 'play', round: 0, count: 0, column: 7 }, 'column'],
    ['a full column', [0, 0, 0, 0, 0, 0], 1, { type: 'play', round: 0, count: 6, column: 0 }, 'full'],
    ['a round that is over', WON, 2, { type: 'play', round: 0, count: 7, column: 3 }, 'over'],
    ['a late move', [3, 3], 1, { type: 'play', round: 0, count: 0, column: 3 }, null],
    ['the last move, by the other seat', [3], 2, { type: 'play', round: 0, count: 0, column: 3 }, null],
    ['the last move, in another column', [3], 1, { type: 'play', round: 0, count: 0, column: 4 }, null],
    ['a move ahead of the round', [], 1, { type: 'play', round: 0, count: 1, column: 3 }, null],
    ['a move of another round', [], 1, { type: 'play', round: 1, count: 0, column: 3 }, null],
  ])('answers %s with the state alone', (_, columns, seat, command, refusal) => {
    const table = start(columns);
    const before = table.room.save();
    expect(table.say(seat, command)).toMatchObject([{ to: seat, refusal, round: { moves: columns } }]);
    expect(table.room.save()).toEqual(before);
  });
});

describe('another round', () => {
  it('starts when both have asked, after the end only; the other seat then begins', () => {
    const table = start(WON);
    expect(table.say(1, { type: 'again', round: 0 })).toMatchObject([{ again: 1, number: 0 }, { again: 1, number: 0 }]);
    expect(table.say(1, { type: 'again', round: 0 })).toMatchObject([{ again: 1, number: 0 }, { again: 1, number: 0 }]);
    expect(table.say(2, { type: 'again', round: 0 })).toMatchObject([{ again: 0, number: 1, first: 2, round: { moves: [], turn: 2 } }, { number: 1 }]);
    expect(table.say(2, { type: 'again', round: 1 })).toMatchObject([{ to: 2, again: 0, number: 1 }]);
  });

  it('counts the rounds from 255 back to 0', () => {
    const table = start();
    let first = 1;
    for (let round = 0; round < 257; round++) {
      table.play(WON, round & 255, first);
      for (const seat of [1, 2]) table.say(seat, { type: 'again', round: round & 255 });
      first = 3 - first;
    }
    expect(table.look(1)).toMatchObject({ number: 1, first: 2, round: { moves: [] } });
  });
});

describe('closing', () => {
  const states = ['here', 'left', 'knows the end and is cut', 'cut before the end'] as const;
  type State = (typeof states)[number];
  const pairs = states.flatMap((one) => states.map((two): [State, State] => [one, two]));
  const gone: readonly State[] = ['left', 'knows the end and is cut'];

  it.each(pairs)('seat 1: %s; seat 2: %s', (one, two) => {
    const table = start(WON);
    [one, two].forEach((state, i) => {
      const seat = i + 1;
      if (state === 'left') table.say(seat, { type: 'leave', round: 0 });
      if (state === 'knows the end and is cut') table.say(seat, { type: 'here', round: 0, count: WON.length });
      if (state !== 'here') table.room.present(seat, false);
    });
    expect(table.closed()).toBe(gone.includes(one) && gone.includes(two));
  });

  it('waits for a player who was cut at the last move, and stays while they look', () => {
    const table = start(WON.slice(0, -1));
    table.room.present(2, false);
    table.say(1, { type: 'play', round: 0, count: 6, column: 0 });
    table.say(1, { type: 'here', round: 0, count: 7 });
    table.room.present(1, false);
    expect(table.closed()).toBe(false);
    expect(table.look(2).round.end).toMatchObject({ winner: 1 });
    table.say(2, { type: 'here', round: 0, count: 7 });
    expect(table.closed()).toBe(false);
    table.room.present(2, false);
    expect(table.closed()).toBe(true);
  });

  it('does not believe a screen that does not show the end', () => {
    const table = start(WON);
    for (const seat of [1, 2]) {
      table.say(seat, { type: 'here', round: 0, count: 6 });
      table.room.present(seat, false);
    }
    expect(table.closed()).toBe(false);
  });

  it('lets a player who has left come back', () => {
    const table = start([3]);
    expect(table.say(1, { type: 'leave', round: 0 })).toMatchObject([{ to: 1, left: 1 }, { to: 2, left: 1 }]);
    table.room.present(1, false);
    expect(table.look(1)).toMatchObject({ left: 0, here: 3 });
  });
});

describe('save', () => {
  it.each([['a line', WON, 13], ['a full grid', DRAWN, 48]] as const)('goes on from each move to %s', (_, columns, size) => {
    const whole = start(columns).look(2);
    for (let count = 0; count <= columns.length; count++) {
      const saved = start(columns.slice(0, count)).room.save();
      expect(saved.length).toBeLessThanOrEqual(size);
      const table = open({ seed: 9, saved });
      expect(table.room.save()).toEqual(saved);
      for (const seat of [1, 2]) table.room.present(seat, true);
      for (let next = count; next < columns.length; next++) table.say(1 + next % 2, { type: 'play', round: 0, count: next, column: columns[next] });
      expect(table.look(2)).toEqual(whole);
    }
  });

  it('keeps who has left, asked again and knows the end', () => {
    const table = start(WON);
    table.say(1, { type: 'again', round: 0 });
    table.say(2, { type: 'here', round: 0, count: 7 });
    table.say(1, { type: 'leave', round: 0 });
    const next = open({ saved: table.room.save() });
    next.room.present(2, true);
    expect(next.take()).toMatchObject([{ again: 1, left: 1 }]);
    next.room.present(2, false);
    expect(next.closed()).toBe(true);
  });

  it.each([[[]], [[2, 0, 1, 0, 0, 0]], [[1, 0, 3, 0, 0, 0]], [[1, 0, 1, 0, 0, 0, 9]]])('refuses the bytes %j', (bytes) => {
    expect(() => open({ saved: Uint8Array.from(bytes) })).toThrow('Unknown save');
  });
});

it('survives 100,000 messages at random: a move or another round is the only thing that changes the board', () => {
  const random = createRandom(5);
  const table = start();
  const { room } = table;
  for (let i = 0; i < 100_000; i++) {
    const seat = Math.floor(random() * 4);
    const before = room.save();
    const bytes = Uint8Array.from({ length: Math.floor(random() * 7) }, () => Math.floor(random() * (random() < 0.7 ? 8 : 256)));
    if (bytes.length > 2 && random() < 0.3) bytes.set([before[1], before.length - 6], 1); // often in time
    room.receive(seat, bytes);
    const after = room.save();
    expect(after.length).toBeLessThanOrEqual(48);
    if (after.length !== before.length) {
      const played = after.length === before.length + 1 && bytes[0] === 2 && before.every((value, at) => value === after[at]);
      expect(played || (bytes[0] === 3 && after.length === 6)).toBe(true);
    }
    if (seat === 0 || seat === 3) expect(after).toEqual(before);
    if (i % 1000 === 0) table.take();
  }
  expect(room.save()[1]).toBeGreaterThan(0); // some rounds went to their end
});
