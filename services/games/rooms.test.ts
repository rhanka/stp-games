import { expect, it } from 'vitest';
import type { Hello } from '../../src/core/net/contract';
import { createService } from '../../src/core/net/service';
import { createSimulator, RULES } from '../../src/core/net/simulator';
import { room } from '../../src/games/aligne-4/online/room';
import { simulatedRooms } from './trial/rooms';
import { createSigner } from './tickets';

// What the rooms of cluster-mesh do with the same calls.
it('ends the tickets of one seat up to a serial: the device that came with one is cut, and only a later one enters', () => {
  const { clock } = createSimulator({ codes: {} });
  const signer = createSigner();
  const rooms = simulatedRooms(createService({ codes: { 'aligne-4': room }, rules: RULES, read: signer.read, clock, bytes: (length) => new Uint8Array(length) }));
  const enter = (seat: number, serial: number, device: string) => {
    const heard: string[] = [];
    const guest = rooms.attach({ send: (data) => { if (typeof data === 'string') heard.push('open'); }, close: (code, reason) => heard.push(`${code} ${reason}`) });
    const ticket = signer.sign({ v: 1, app: 'games', game: 'aligne-4', room: 'r', seats: 2, seat, serial, from: clock.now(), until: clock.now() + 1000 });
    guest.message(JSON.stringify({ ticket, rules: RULES, device: device.padEnd(16, '-'), take: true } satisfies Hello));
    return heard;
  };
  const [phone, other] = [enter(1, 1, 'phone'), enter(2, 2, 'other')];
  for (const [name, seat, serial] of [['another', 1, 1], ['r', 3, 1], ['r', 1, 0]] as const) rooms.endSeat('games', name, seat, serial);
  expect([phone, other]).toEqual([['open'], ['open']]);
  rooms.endSeat('games', 'r', 1, 3);
  expect([phone, other]).toEqual([['open', '4012 serial'], ['open']]);
  expect([enter(1, 1, 'phone'), enter(1, 3, 'phone')]).toEqual([['4003 serial'], ['4003 serial']]);
  const tablet = enter(1, 4, 'tablet');
  rooms.endSeat('games', 'r', 1, 3); // too late: a later ticket has the seat
  expect([tablet, other]).toEqual([['open'], ['open']]);
});
