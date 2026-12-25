// How the sign-in of `site-login` serves here: once to come in, and for a minute to stop or to open play. The central server says when it took place, and it is this time that counts, not
// that of the way back from it: a session that has just begun here can come from a sign-in of five minutes ago, which is enough to come in and not to stop play.
import { AsyncLocalStorage } from 'node:async_hooks';
import { type Clock, pageClock } from '../../src/core/net/wire';
import type { Accounts } from './accounts';

/** Seconds, from the central sign-in: to stop or to open, and to come in. `site-login` has limits of its own, and eight hours unless it is told another one. */
export const [FRESH, ENTERS] = [60, 300];
/** By how much the clock of the central server can be ahead of ours. */
const AHEAD = 5;
/** Milliseconds, for the end of a sign-in, and for how long an erasure keeps everybody out. */
export const SLOW = 5000;

/** The version of `@sentropic/auth-hono` that `policyFor` is written for. The only place that names it: fresh.test.ts compares both, and the installed one as soon as there is one. */
export const SITE_LOGIN = '0.19.3';

/** The part of the policy of `site-login` that is no secret and no name: docs/SERVICE_GAMES.md has the reasons. Both addresses come from that of the site. */
export const policyFor = (origin: string) => ({
  publicOrigin: origin, redirectUri: `${origin}/auth/callback`, requireAllowlist: false,
  sessionTtlSeconds: 60, maxAuthAgeSeconds: ENTERS, clockSkewSeconds: AHEAD,
  // What the central server says of whoever comes from Google. Up to 0.19.3 both are needed: without them `site-login` wants a passkey, and refuses them all. From 0.19.4 on, the first one
  // means « at least », and the second one has to GO, never before: a written list stays strict, and would refuse whoever signs in with a passkey alone.
  requiredAcr: 'urn:sentropic:loa:bearer', requiredAmr: ['pwd'],
}) as const;

/** The only call that ends a sign-in to use it. */
const ENTRY = 'POST /api/games/v1/session';
const [LEAVE, ERASE] = ['POST /api/games/v1/session/end', 'POST /api/games/v1/people/erase'];
const nameOf = (request: Request) => `${request.method} ${new URL(request.url).pathname}`;

/** What is used of `createSiteLogin`. `authTime` is in seconds. */
export interface Login {
  readonly policy: { readonly publicOrigin: string };
  readonly router: { fetch(request: Request): Response | Promise<Response> };
  readSession(request: Request): Promise<{ readonly siteSessionId: string; readonly userId: string; readonly authTime: number } | null>;
}

/**
 * `site-login` forgets at each start which sessions have ended, and their cookies are still good. So a sign-in from before the start of the program counts for nothing, nor one of its first
 * five seconds, since the two clocks are not one: the person signs in again.
 */
export function createSignIn({ login, clock = pageClock }: { login: Login; clock?: Clock }) {
  const seconds = () => clock.now() / 1000;
  const start = seconds() + AHEAD;
  /**
   * An erasure too, of anybody: which sign-in was that of the person is not kept, so whoever signed in before it signs in again. The pace of the erasures of one person (`limits.ts`) keeps
   * that rare.
   */
  let entersFrom = start;
  /** The erasures that are running: nobody knows yet whether they move it. */
  let erasures = 0;
  /** One erasure begins. Gives what to call at its answer: whether somebody can be gone. Without an answer it is so after `SLOW`, and nobody waits for it any more. */
  const erasing = () => {
    let isRunning = true;
    const settle = (canBeGone: boolean) => {
      cancel();
      if (canBeGone) entersFrom = Math.max(entersFrom, seconds() + AHEAD); // first: nobody comes in between the two
      if (isRunning) erasures--;
      isRunning = false;
    };
    erasures++;
    const cancel = clock.after(SLOW, () => settle(true));
    return settle;
  };
  const read = async (request: Request, from: number, limit: number) => {
    const session = await login.readSession(request);
    const age = session ? seconds() - session.authTime : NaN;
    return session && session.authTime > from && age >= -AHEAD && age <= limit ? session : null; // no time at all is no yes
  };
  /** By their names, since when: the sign-ins that are ending. */
  const ending = new Map<string, number>();
  /** Of one request, whatever else runs at once: the accounts can hand on another object than the one they were given. */
  const cookies = new AsyncLocalStorage<string[]>();

  /** False: it had ended before. An error: nobody knows, and it does not serve again until `site-login` has said so. */
  const end = async (request: Request, id: string): Promise<boolean> => {
    const taken = cookies.getStore();
    if (!taken) throw new Error('Nothing would take its cookie away');
    for (const [one, since] of ending) if (seconds() - since > ENTERS) ending.delete(one); // too old by now to serve in any case
    if (ending.has(id)) return false; // two taps at once: the first one counts
    ending.set(id, seconds());
    const { publicOrigin: origin } = login.policy;
    const work = Promise.resolve().then(() => login.router.fetch(new Request(`${origin}/auth/logout`, { method: 'POST', headers: { origin, cookie: request.headers.get('cookie') ?? '' } }))).finally(() => ending.delete(id));
    const { status, headers } = await new Promise<Response>((done, failed) => {
      const cancel = clock.after(SLOW, () => failed(new Error('The sign-in is slow to end')));
      void work.then(done, failed).finally(cancel);
    });
    taken.push(...headers.getSetCookie()); // also when a hook of `site-login` fails: the sign-in has ended before it
    if (status >= 400 && status !== 401) throw new Error('The sign-in does not end');
    return status !== 401;
  };

  return {
    /** For `createStopList`: who has just signed in. It ends nothing, since one act asks it several times. */
    signedInNow: async (request: Request): Promise<string | undefined> => (await read(request, start, FRESH))?.userId,
    /**
     * For `createAccounts`, which calls it before it touches anything. The sign-in ends here, so it serves once: after a sign-out or an erasure, and also when the answer is lost, it opens
     * nothing again. When it cannot be ended, nobody has come in and nobody was made.
     */
    async signedIn(request: Request): Promise<string | undefined> {
      if (nameOf(request) !== ENTRY) throw new Error('Nothing else ends a sign-in');
      const session = await read(request, entersFrom, ENTERS);
      if (!session || !await end(request, session.siteSessionId)) return undefined;
      return erasures === 0 && session.authTime > entersFrom ? session.userId : undefined; // somebody can have been erased while it ended: a new, empty account would take their place
    },
    /**
     * Around the router of the accounts, always. The page loses the cookie of a sign-in that has ended, whatever the answer: also a refusal, and a failure of the base. And a sign-in that
     * has not served yet does not outlive a sign-out on its device, nor an erasure anywhere.
     */
    over: (router: Accounts['router']): Accounts['router'] => ({ async fetch(request) {
      const all: string[] = [];
      const name = nameOf(request);
      const settle = name === ERASE ? erasing() : null;
      let answer: Response | undefined;
      try {
        answer = await cookies.run(all, async () => {
          const response = await router.fetch(request);
          const unused = name === LEAVE ? await login.readSession(request).catch(() => null) : null;
          if (unused) await end(request, unused.siteSessionId).catch(() => {}); // the sign-out is made and does not depend on it: at worst this one serves until its own end
          return response;
        });
      } finally {
        settle?.(!(answer && answer.status >= 400 && answer.status < 500)); // only a refusal says that nothing is written
      }
      if (!all.length) return answer;
      const response = new Response(answer.body, answer);
      for (const one of all) response.headers.append('set-cookie', one);
      return response;
    } }),
  };
}
