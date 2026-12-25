/** Two children who are friends, and an adult, on the simulated network, for the unit tests. */
import type { RoomCode } from '../../core/net/contract';
import { createSimulator, RULES } from '../../core/net/simulator';
import { createWorld, PEOPLE, playersOver, type World } from './world';

/** What a device receives, byte by byte, and how its connection ends. */
export type Heard = (string | readonly number[])[];

export function createDuo(room: RoomCode, times: { lasts?: number; late?: number } = {}) {
  let world: World | null = null;
  const simulator = createSimulator({ codes: { 'aligne-4': room }, read: (name) => world!.read(name), right: (name) => world!.right(name) });
  world = createWorld({ people: PEOPLE, tickets: simulator, service: () => simulator.service, clock: simulator.clock, ...times });
  world.decide('p1', 'p2', 'yes');
  const own = world;
  const playersOf = (me: string, heard: Heard = []) => {
    const page = simulator.page(me);
    return playersOver({
      call: (method, ...rest) => own.call(method, me, ...rest),
      follow: (tell) => own.follow(me, tell),
      connect(room, life) {
        const connection = page.connect(`${me}@${room}`, { rules: RULES, take: true, ...(life !== undefined && { life }) });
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
