import type { Ticket } from './contract';
import { base64url } from './wire';

export interface Tickets {
  /** A new room of this game: one ticket for each seat, in order. */
  draw(game: string, seats: number): string[];
  /** Null for a ticket that is not one of these. */
  read(text: string): Ticket | null;
}

const HOURS = 24;

/** Tickets of the same form as the real ones. Nothing is signed: the simulator knows those that it has drawn. */
export function createTickets(app: string, now: () => number, bytes: (length: number) => Uint8Array): Tickets {
  const known = new Map<string, Ticket>();
  return {
    draw(game, seats) {
      const room = base64url(bytes(16));
      const from = now();
      return Array.from({ length: seats }, (_, i) => {
        const ticket: Ticket = { v: 1, app, game, room, seats, seat: i + 1, serial: 1, from, until: from + HOURS * 3_600_000 };
        const text = `${base64url(new TextEncoder().encode(JSON.stringify(ticket)))}.${base64url(bytes(64))}`;
        known.set(text, ticket);
        return text;
      });
    },
    read: (text) => known.get(text) ?? null,
  };
}
