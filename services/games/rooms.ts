// All that the service asks of the rooms, with the names of cluster-mesh, whose module takes this place once it is published. It then holds the connections too, and asks
// `ticketOf` of ./rounds.ts by itself.
import type { Service } from '../../src/core/net/service';
import type { Guest, Link } from '../../src/core/net/wire';

export interface Rooms {
  /** One connection, whose first text is a `Hello` with the ticket that the service has just signed. */
  attach(link: Link): Guest;
  /** Ends this room at once, as when its players leave it. */
  endRoom(app: string, room: string): void;
  /** Ends the tickets of this seat up to this serial. The device that has the seat by one of them comes back, and `ticketOf` is asked again. The round goes on. */
  endSeat(app: string, room: string, seat: number, serial: number): void;
}

/** The simulated ones, which keep the same contract. */
export const simulatedRooms = (service: Service): Rooms => ({ attach: service.attach, endRoom: (_, room) => service.withdraw(room, 1), endSeat: (_, ...of) => service.endTickets(...of) });
