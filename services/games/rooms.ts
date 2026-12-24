// All that the service asks of the rooms. The module of cluster-mesh takes this place when it has a seat bound to a session and an end from outside.
import type { Service } from '../../src/core/net/service';
import type { Guest, Link } from '../../src/core/net/wire';

export interface Rooms {
  /** One connection, whose first text is a `Hello` with the ticket that the service has just signed. */
  attach(link: Link): Guest;
  /** Closes this room now, for everyone. */
  end(room: string): void;
}

/** The simulated ones, which keep the same contract. */
export const simulatedRooms = (service: Service): Rooms => ({ attach: service.attach, end: (room) => service.withdraw(room, 1) });
