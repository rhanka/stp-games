// The sign-in that stops or opens play is a new one. The central server says when it took place, and it is this time that counts, not that of the way back from it: a session that has just
// begun here can come from a sign-in of five minutes ago, which is enough to come in and not to stop play.

/** Seconds. */
export const FRESH = 60;
/** By how much the clock of the central server can be ahead of ours, as in `site-login`. */
const AHEAD = 5;

/** The `signedIn` that `createStopList` of cluster-mesh takes: who has just signed in. `read` is `readSession` of `site-login`, whose `authTime` is in seconds. */
export const signedInNow = (read: (request: Request) => Promise<{ readonly userId: string; readonly authTime: number } | null>, now: () => number = Date.now) => async (request: Request): Promise<string | undefined> => {
  const session = await read(request);
  if (!session) return undefined;
  const age = now() / 1000 - session.authTime;
  return age >= -AHEAD && age <= FRESH ? session.userId : undefined; // no time at all is no yes
};
