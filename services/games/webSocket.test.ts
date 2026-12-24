import type { IncomingMessage } from 'node:http';
import { Duplex } from 'node:stream';
import { afterEach, expect, it, vi } from 'vitest';
import { accept } from './webSocket';

afterEach(() => { vi.useRealTimers(); });

/** A connection of which we hold the other end. `isThere`: the page answers each question, as every browser does by itself. */
function open(isThere: () => boolean) {
  const kinds: number[] = [];
  const socket = new Duplex({
    read() {},
    write(chunk: Buffer, _, done) {
      if (chunk[0] !== 0x48) kinds.push(chunk[0] & 15); // not the answer in HTTP
      if (chunk[0] === 0x89 && isThere()) socket.push(Buffer.from([0x8a, 0x80, 0, 0, 0, 0]));
      done();
    },
  });
  const guest = { message: vi.fn(), ended: vi.fn() };
  accept({ headers: { upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'x' } } as unknown as IncomingMessage, socket, Buffer.alloc(0), () => guest);
  return { kinds, guest };
}

it('gives a sign of life every twenty seconds for two hours without a move, and ends once nobody answers', async () => {
  vi.useFakeTimers();
  let isThere = true;
  const { kinds, guest } = open(() => isThere);
  await vi.advanceTimersByTimeAsync(2 * 3_600_000);
  expect(kinds).toEqual(Array.from({ length: 360 }, () => 9));
  expect(guest.ended).not.toHaveBeenCalled();
  isThere = false;
  await vi.advanceTimersByTimeAsync(41_000);
  expect(guest.ended).toHaveBeenCalledOnce();
});
