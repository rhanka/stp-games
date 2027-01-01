import { createService, type Service } from '../../../src/core/net/service';
import type { Rooms, RoomsOn } from '../rooms';

export function simulatedRooms(service: Service): Rooms {
  return {
    attach: service.attach,
    endRoom: (_, room) => service.withdraw(room, 1),
    endSeat: (_, ...seat) => service.endTickets(...seat),
  };
}

export const roomsOn: RoomsOn = (setup) => simulatedRooms(createService(setup));
