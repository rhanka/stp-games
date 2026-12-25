// How the sign-in of `site-login` serves here: once to come in, and for a minute to stop or to open play. The central server says when it took place, and it is this time that counts, not
// that of the way back from it: a session that has just begun here can come from a sign-in of five minutes ago, which is enough to come in and not to stop play.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Accounts } from './accounts';

/** Seconds. */
export const FRESH = 60;
/** By how much the clock of the central server can be ahead of ours, as in `site-login`. */
const AHEAD = 5;

/** The only call that ends a sign-in. */
const ENTRY = 'POST /api/games/v1/session';

/** What is used of `createSiteLogin`. `authTime` is in seconds. */
export interface Login {
  readonly router: { fetch(request: Request): Response | Promise<Response> };
  readSession(request: Request): Promise<{ readonly siteSessionId: string; readonly userId: string; readonly authTime: number } | null>;
}

/**
 * `site-login` forgets at each start which sessions have ended, and their cookies are still good. So a sign-in from before the start of the program counts for nothing, nor one of its first
 * five seconds, since the two clocks are not one: the person signs in again.
 */
export function createSignIn({ login, origin, now = Date.now }: { login: Login; origin: string; now?: () => number }) {
  const since = now() / 1000 + AHEAD;
  const read = async (request: Request) => {
    const session = await login.readSession(request);
    return session && session.authTime > since ? session : null; // no time at all is no yes
  };
  const ending = new Set<string>();
  /** Of one request, whatever else runs at once: the accounts can hand on another object than the one they were given. */
  const cookies = new AsyncLocalStorage<string[]>();
  return {
    /** For `createStopList`: who has just signed in. It ends nothing, since one act asks it several times. */
    async signedInNow(request: Request): Promise<string | undefined> {
      const session = await read(request);
      const age = session ? now() / 1000 - session.authTime : NaN;
      return age >= -AHEAD && age <= FRESH ? session!.userId : undefined;
    },
    /**
     * For `createAccounts`, which calls it before it touches anything. The sign-in ends here, so it serves once: after a sign-out or an erasure, and also when the answer is lost, it opens
     * nothing again. When it cannot be ended, nobody has come in and nobody was made.
     */
    async signedIn(request: Request): Promise<string | undefined> {
      if (`${request.method} ${new URL(request.url).pathname}` !== ENTRY) throw new Error('Nothing else ends a sign-in');
      const session = await read(request);
      if (!session || ending.has(session.siteSessionId)) return undefined; // two taps at once: the first one counts
      ending.add(session.siteSessionId);
      const { status, headers } = await Promise.resolve(login.router.fetch(new Request(`${origin}/auth/logout`, { method: 'POST', headers: { origin, cookie: request.headers.get('cookie') ?? '' } }))).finally(() => ending.delete(session.siteSessionId));
      if (status === 401) return undefined; // it has ended since it was read
      if (status >= 400) throw new Error('The sign-in does not end');
      cookies.getStore()?.push(...headers.getSetCookie());
      return session.userId;
    },
    /** Around the router of the accounts: the page loses the cookie of a sign-in that has ended, whatever the answer: also a refusal, and a failure of the base. */
    over: (router: Accounts['router']): Accounts['router'] => ({ async fetch(request) {
      const all: string[] = [];
      const answer = await cookies.run(all, async () => router.fetch(request));
      if (!all.length) return answer;
      const response = new Response(answer.body, answer);
      for (const one of all) response.headers.append('set-cookie', one);
      return response;
    } }),
  };
}
