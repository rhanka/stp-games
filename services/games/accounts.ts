// The account checks and routes the Games host uses.
import type { IncomingMessage } from 'node:http';

export type PersonKind = 'adult' | 'child';
export interface PairDecision {
  readonly allowed: boolean;
  readonly kinds: readonly [PersonKind, PersonKind];
  readonly sameFamily: boolean;
  /** Changes when fresh approval replaces a refusal. */
  readonly agreement?: string;
}

export interface Accounts {
  /**
   * Under /api/games/v1/: me, friends, people, devices. It has the `fetch` of Hono, and nothing else of it is used. It calls `changed` after each write, before it answers. An erasure
   * does not count on that: `arrived` of copies.ts asks the base.
   */
  readonly router: { fetch(request: Request): Response | Promise<Response> };
  /** From the cookie alone, adult or child. `session` is one device that somebody has opened. */
  who(request: IncomingMessage): { readonly person: string; readonly session: string } | undefined;
  /** Read committed permissions, including the provider’s withdrawn links. Missing evidence refuses play. */
  pair(one: string, two: string): PairDecision | undefined;
  /** False once detached or signed out. */
  isLive(session: string): boolean;
  /** Made-up people: the service starts with them only when it is told that this is a trial. */
  readonly madeUp?: true;
}
