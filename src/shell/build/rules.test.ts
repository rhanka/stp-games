import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { runInContext, createContext } from 'node:vm';
import { gzipSync } from 'node:zlib';
import { beforeAll, expect, it } from 'vitest';
import { ends, type RoomCode } from '../../core/net/contract';
import { createSimulator, RULES } from '../../core/net/simulator';
import { buildRules, type RulesScript } from './rules';

const root = join(import.meta.dirname, '../../..');
/** The names that the process of the service keeps. No clock, no timer, no network, no console, no `Intl`. */
const KEPT = `Object Function Array Number parseFloat parseInt Infinity NaN undefined Boolean String Symbol RegExp globalThis JSON Math BigInt Error AggregateError
  EvalError RangeError ReferenceError SyntaxError TypeError URIError isFinite isNaN Map Set WeakMap WeakSet Iterator Proxy Reflect ArrayBuffer DataView Uint8Array
  Int8Array Uint16Array Int16Array Uint32Array Int32Array BigUint64Array BigInt64Array Uint8ClampedArray Float32Array Float64Array`.split(/\s+/);

let script: RulesScript;
beforeAll(async () => { script = await buildRules(root); });

/** Runs the script as the service does, and copies the bytes from one realm to the other. */
function load(): Record<string, RoomCode> {
  const realm = createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
  runInContext(`for (const name of Object.getOwnPropertyNames(globalThis)) if (!${JSON.stringify(KEPT)}.includes(name)) delete globalThis[name];
    Math.random = () => { throw new Error('no chance of its own'); };`, realm);
  expect(runInContext('typeof Date + typeof Intl + typeof setTimeout + typeof console + typeof crypto + typeof TextEncoder', realm)).toBe('undefined'.repeat(6));
  const rooms = runInContext(`${script.source}\n;rooms`, realm) as Record<string, RoomCode>;
  const into = runInContext('(bytes) => Uint8Array.from(bytes)', realm) as (bytes: Uint8Array) => Uint8Array;
  return Object.fromEntries(Object.entries(rooms).map(([game, code]): [string, RoomCode] => [game, {
    open(port, start, saved) {
      const room = code.open({ send: (seat, message) => port.send(seat, Uint8Array.from(message)), close: port.close }, { ...start, seed: into(start.seed) }, saved && into(saved));
      return {
        present: (seat, here) => room.present(seat, here),
        receive: (seat, message) => room.receive(seat, into(message)),
        save: () => Uint8Array.from(room.save()),
      };
    },
  }]));
}

it('holds the games that have a room', () => {
  expect(script.games).toEqual(['aligne-4']);
  expect(Object.keys(load())).toEqual(script.games);
});

it('plays two rounds to their end with the only names that the service keeps', () => {
  const simulator = createSimulator({ codes: load() });
  const seats = simulator.draw('aligne-4', 2).map((ticket, i) => {
    const connection = simulator.page(`phone ${i}`).connect(ticket, { rules: RULES, take: true });
    let table: number[] = [];
    connection.receive((message) => { table = [...message]; });
    const said: unknown[] = [];
    connection.onState((_, end) => { if (end) said.push(end.code); });
    return { connection, said, table: () => table };
  });
  simulator.run(1000);
  const send = (seat: number, ...bytes: number[]) => {
    seats[seat].connection.send(Uint8Array.from(bytes));
    simulator.run(200);
  };
  for (const round of [0, 1]) {
    const first = seats[0].table()[3] - 1;
    [0, 1, 0, 1, 0, 1, 0].forEach((column, count) => send((first + count) % 2, 2, round, count, column));
    simulator.restart();
    simulator.run(1000);
    for (const seat of [0, 1]) {
      expect(seats[seat].table().slice(8)).toEqual([0, 1, 0, 1, 0, 1, 0]);
      send(seat, 1, round, 7);
    }
    if (round === 0) for (const seat of [0, 1]) send(seat, 3, round);
  }
  for (const seat of [0, 1]) send(seat, 4, 1);
  expect(seats.map(({ said }) => said)).toEqual([[ends.done], [ends.done]]);
});

it('is the same bytes each time, small, and says nothing of the computer that built it', async () => {
  const again = await buildRules(root);
  expect(again.source).toBe(script.source);
  expect(script.sha256).toBe(createHash('sha256').update(script.source).digest('hex'));
  expect(gzipSync(script.source).length).toBeLessThan(1500);
  expect(script.source).toMatch(/^var rooms\s*=/);
  expect(script.source).not.toContain(root);
  expect(script.source).not.toMatch(/\b(Date|Intl|setTimeout|setInterval|console|crypto|fetch|import|require|async|Promise|random)\b/);
});
