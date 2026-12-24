// A tool to try a round on two devices in two windows of one browser. This page is the accounts, the adult and the service of the rooms; the windows
// that it opens are the real site. Served by `npm run rooms` alone.
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { RoomCode } from '../../core/net/contract';
import { createService, type Service } from '../../core/net/service';
import { createTickets } from '../../core/net/tickets';
import { randomBytes, serveWindows } from '../../core/net/windows';
import { pageClock } from '../../core/net/wire';
import { createRandom } from '../../core/random';
import type { Me } from '../players';
import { serveWorld } from './windows';
import { createWorld, type Mood } from './world';

const query = new URLSearchParams(location.search);
const rules = document.querySelector<HTMLMetaElement>('meta[name="rules"]')!.content;
const PEOPLE: readonly Me[] = [{ id: 'p1', nickname: 'Léa', kind: 'child' }, { id: 'p2', nickname: 'Noé', kind: 'child' }, { id: 'p3', nickname: 'Zoé', kind: 'adult' }];
const MOODS: readonly Mood[] = ['yes', 'no', 'nothing', 'late'];

/** The script of the rules defines `rooms`, as it does for the service. */
const loadRules = () => new Promise<Record<string, RoomCode>>((done, failed) => {
  const script = document.createElement('script');
  script.src = `/rules/${rules}.js`;
  script.onload = () => done((globalThis as unknown as { rooms: Record<string, RoomCode> }).rooms);
  script.onerror = () => failed(new Error('The script of the rules is missing: open this page with `npm run rooms`'));
  document.head.append(script);
});

function start(codes: Record<string, RoomCode>) {
  // The same seed gives the same first player.
  const seed = query.get('seed');
  const random = createRandom(Number(seed));
  const bytes = seed === null ? randomBytes : (length: number) => Uint8Array.from({ length }, () => Math.floor(random() * 256));
  const channel = crypto.randomUUID();
  const tickets = createTickets('trial', Date.now, bytes);
  let service: Service | null = null;
  const world = createWorld({ people: PEOPLE, tickets, service: () => service!, clock: pageClock, lasts: Number(query.get('lasts') ?? 60) * 1000, late: Number(query.get('late') ?? 20) * 1000 });
  world.decide('p1', 'p2', 'friend');
  service = createService({ codes, rules, read: tickets.read, right: world.right, clock: pageClock, bytes });
  serveWorld(channel, world);
  return { world, service, referee: serveWindows(new BroadcastChannel(channel), service), addressOf: ({ id }: Me) => `/?${new URLSearchParams({ channel, me: id })}#/jeu/aligne-4` };
}

function Referee({ world, service, referee, addressOf }: ReturnType<typeof start>) {
  const [, look] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => look((count) => count + 1), 500);
    return () => clearInterval(timer);
  }, []);
  const rooms = service.rooms();
  return (
    <main>
      <h1>The referee</h1>
      <p>Keep this window open. Each link opens the site as one person: put the windows side by side.</p>
      <p>{PEOPLE.map((one) => <a key={one.id} href={addressOf(one)} target="_blank" rel="noopener">{one.nickname} </a>)}</p>
      <p data-testid="room">{rooms.length === 0 ? 'No room.' : rooms.map(({ here }) => `A room: ${here.length} here.`).join(' ')}</p>
      <p>
        The adult answers <output data-testid="mood">{world.mood}</output>.
        {MOODS.map((mood) => <button key={mood} type="button" onClick={() => { world.mood = mood; }}>{`Answer ${mood}`}</button>)}
      </p>
      <p>
        {[1, 2].map((seat) => <button key={seat} type="button" onClick={() => referee.cut(seat)}>{`Cut ${PEOPLE[seat - 1].nickname}`}</button>)}
        <button type="button" onClick={() => referee.silence(12_000)}>Silence of 12 s</button>
        <button type="button" onClick={() => { service.stopRules(); setTimeout(service.startRules, 1000); }}>Restart the rules</button>
        <button type="button" onClick={service.forget}>Lose the rooms</button>
      </p>
      <ul>
        {world.links().map(({ from, to, state, allowed }) => (
          <li key={`${from}-${to}`}>
            {`${from} - ${to}: ${state}${allowed ? '' : ', withdrawn'} `}
            <button type="button" onClick={() => world.decide(from, to, 'friend')}>Say yes</button>
            <button type="button" onClick={() => world.decide(from, to, 'no')}>Say no</button>
            <button type="button" onClick={() => world.withdraw(from, to)}>Withdraw</button>
          </li>
        ))}
      </ul>
    </main>
  );
}

render(<Referee {...start(await loadRules())} />, document.getElementById('app')!);
