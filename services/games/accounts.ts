// What the service asks of the accounts, and nothing more. The module of cluster-mesh gives it from Sunday 27 December 2026; trial/people.ts holds its place until then.
import type { IncomingMessage } from 'node:http';

export interface Accounts {
  /**
   * Under /api/games/v1/: me, friends, people, devices. It has the `fetch` of Hono, and nothing else of it is used. It calls `changed` after each write, before it answers. An erasure
   * does not count on that: `arrived` of copies.ts asks the base.
   */
  readonly router: { fetch(request: Request): Response | Promise<Response> };
  /** From the cookie alone, adult or child. `session` is one device that somebody has opened. */
  who(request: IncomingMessage): { readonly person: string; readonly session: string } | undefined;
  /** The name of the agreement in force: a yes on each side of one request. After a no and two new yes, it is another name. */
  agreement(one: string, two: string): string | undefined;
  /** False once detached or signed out. */
  isLive(session: string): boolean;
  /** Made-up people: the service starts with them only when it is told that this is a trial. */
  readonly madeUp?: true;
}
