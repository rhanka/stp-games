// The world of the trial in one window of a browser, its people in others. No server at all.
import { connectWindows, type Channel, randomBytes } from '../../core/net/windows';
import { base64url } from '../../core/net/wire';
import type { Contact } from '../accounts';
import type { Players } from '../players';
import { type Line, playersOver, type World } from './world';

type Up = { readonly to: 'world'; readonly me: string; readonly page: string } & ({ readonly kind: 'follow' } | { readonly kind: 'call'; readonly call: number; readonly method: Parameters<Line['call']>[0]; readonly rest: readonly string[] });
type Down = { readonly to: string } & ({ readonly kind: 'friends'; readonly friends: readonly Contact[] } | { readonly kind: 'answer'; readonly call: number; readonly value: unknown });

const nameOf = (channel: string) => `${channel}-world`;

export function serveWorld(channel: string, world: World) {
  const line = new BroadcastChannel(nameOf(channel));
  const followed = new Set<string>();
  line.addEventListener('message', ({ data }: MessageEvent<Up>) => {
    if (data.to !== 'world') return;
    const { me, page } = data;
    if (data.kind === 'follow') {
      if (followed.has(page)) return;
      followed.add(page);
      world.follow(me, (friends) => line.postMessage({ to: page, kind: 'friends', friends } satisfies Down));
      return;
    }
    const { call } = data;
    void world.call(data.method, me, ...data.rest).then((value) => line.postMessage({ to: page, kind: 'answer', call, value } satisfies Down));
  });
}

export function playersIn(channel: string, me: string, rules: string): Players {
  const line: Channel = new BroadcastChannel(nameOf(channel));
  const connect = connectWindows(new BroadcastChannel(channel));
  const page = base64url(randomBytes(9));
  let calls = 0;
  const waiting = new Map<number, (value: unknown) => void>();
  const tells = new Set<(friends: readonly Contact[]) => void>();
  let friends: readonly Contact[] = [];
  line.addEventListener('message', ({ data }: MessageEvent<Down>) => {
    if (data.to !== page) return;
    if (data.kind === 'friends') {
      ({ friends } = data);
      for (const tell of tells) tell(friends);
    } else {
      waiting.get(data.call)?.(data.value);
      waiting.delete(data.call);
    }
  });
  return playersOver({
    call: (method, ...rest) => new Promise((done) => {
      const call = calls++;
      waiting.set(call, done);
      line.postMessage({ to: 'world', me, page, kind: 'call', call, method, rest } satisfies Up);
    }),
    follow(tell) {
      tells.add(tell);
      tell(friends);
      line.postMessage({ to: 'world', me, page, kind: 'follow' } satisfies Up);
      return () => void tells.delete(tell);
    },
    connect: (room, life) => connect(`${me}@${room}`, { rules, take: true, ...(life !== undefined && { life }) }),
  });
}
