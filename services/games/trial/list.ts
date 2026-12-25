// The sign-in and the list of the made-up people who can stop play, until cluster-mesh has `createStopList`. Nobody signs in here: the page of the trial says who it is.
import { createHash, randomBytes } from 'node:crypto';
import { type Clock, pageClock } from '../../../src/core/net/wire';
import type { StopList } from '../stops';

const COOKIE = 'games-just-here';
const FRESH = 60_000;
/** 43 signs, as the real ones. It says nothing of a person of the games: `ann` here is not `ann` there. */
export const idOf = (name: string): string => createHash('sha256').update(`trial ${name}`).digest('base64url');
/** The first two are on the list of a workstation, `max` never. */
export const SIGNERS = ['kay', 'sam', 'max'];

export function createList(listed: () => readonly string[], clock: Clock = pageClock) {
  const here = new Map<string, { id: string; at: number }>();
  return {
    /** Gives the value of a cookie that is good for a minute. */
    signIn(name: string): string {
      const secret = randomBytes(32).toString('base64url');
      for (const [one, { at }] of here) if (clock.now() - at > FRESH) here.delete(one);
      here.set(secret, { id: idOf(name), at: clock.now() });
      return `${COOKIE}=${secret}`;
    },
    async here(request: Request) {
      const secret = (request.headers.get('cookie') ?? '').split(/;\s*/).find((one) => one.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
      const one = here.get(secret ?? '');
      const age = one ? clock.now() - one.at : -1; // a clock that has gone back proves nothing
      return one && age >= 0 && age <= FRESH ? { id: one.id, listed: listed().includes(one.id) } : undefined;
    },
    areTwo: (first: string, second: string) => first !== second && [first, second].every((id) => listed().includes(id)),
  } satisfies StopList & Record<string, unknown>;
}
/** For the tests that are not about it. */
export const LIST = { list: createList(() => ['kay', 'sam'].map(idOf)), listed: () => ['kay', 'sam'].map(idOf) };
