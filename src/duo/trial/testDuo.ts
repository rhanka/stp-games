/** Léa, a child, and Noé, her friend, on the simulated network, for the unit tests. */
import type { RoomCode } from '../../core/net/contract';
import { createSimulator, RULES } from '../../core/net/simulator';
import type { Me } from '../players';
import { createWorld, playersOver, type World } from './world';

export const PEOPLE: readonly Me[] = [
  { id: 'p1', nickname: 'Léa', kind: 'child' },
  { id: 'p2', nickname: 'Noé', kind: 'child' },
  { id: 'p3', nickname: 'Zoé', kind: 'adult' },
];

/** What a device receives, byte by byte, and how its connection ends. */
export type Heard = (string | readonly number[])[];

export function createDuo(room: RoomCode, times: { lasts?: number; late?: number } = {}) {
  let world: World | null = null;
  const simulator = createSimulator({ codes: { 'aligne-4': room }, right: (ticket) => world!.right(ticket) });
  world = createWorld({ people: PEOPLE, tickets: simulator, service: () => simulator.service, clock: simulator.clock, ...times });
  world.decide('p1', 'p2', 'friend');
  const own = world;
  const playersOf = (me: string, heard: Heard = []) => {
    const page = simulator.page(me);
    return playersOver({
      call: (method, ...rest) => own.call(method, me, ...rest),
      follow: (tell) => own.follow(me, tell),
      connect(ticket, life) {
        const connection = page.connect(ticket, { rules: RULES, take: true, ...(life !== undefined && { life }) });
        connection.receive((message) => heard.push([...message]));
        connection.onState((state, end) => heard.push(end ? `${state} ${end.code} ${end.reason}` : state));
        return connection;
      },
    });
  };
  /** Runs the network, and lets the answers arrive between two steps. */
  const run = async (ms: number) => {
    for (let left = ms; left > 0; left -= 100) {
      simulator.run(Math.min(left, 100));
      for (let i = 0; i < 12; i++) await Promise.resolve();
    }
  };
  return { simulator, world: own, playersOf, run };
}
