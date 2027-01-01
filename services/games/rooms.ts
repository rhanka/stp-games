import type { IncomingMessage } from 'node:http';
import type { RoomCode, Ticket } from '../../src/core/net/contract';
import type { Clock } from '../../src/core/net/wire';
import type { Guest, Link } from '../../src/core/net/wire';

export interface Rooms {
  /** One internal connection. The signed admission ticket stays inside the host. */
  attach(link: Link): Guest;
  /** Ends this room at once, as when its players leave it. */
  endRoom(app: string, room: string): void;
  /** Ends the tickets of this seat up to this serial. The device that has the seat by one of them comes back, and `ticketOf` is asked again. The round goes on. */
  endSeat(app: string, room: string, seat: number, serial: number): void;
}

export interface RoomAccess {
  ticketOf(request: IncomingMessage, room: string): string | undefined;
  mayPass(request: IncomingMessage, room: string): boolean;
}

export interface RoomSetup {
  readonly codes: Readonly<Record<string, RoomCode>>;
  readonly rules: string;
  readonly read: (ticket: string) => Ticket | null;
  readonly clock: Clock;
  readonly access: RoomAccess;
  bytes(length: number): Uint8Array;
}

export type RoomsOn = (setup: RoomSetup) => Rooms;
