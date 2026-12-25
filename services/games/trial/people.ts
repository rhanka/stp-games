// Made-up people in one SQLite file, for the tests and the trial, until the module of cluster-mesh is published: Sunday 27 December 2026. This folder goes away then.
// Nobody signs in here. It keeps what the module owes about the agreement of two adults, which the service rests on.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Contact, Person } from '../../../src/duo/accounts';
import { nicknameFrom, type Nickname } from '../../../src/duo/words';
import type { Accounts, SignIns } from '../accounts';

export const COOKIE = 'games';
const TABLES = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS person (id TEXT PRIMARY KEY, animal INTEGER NOT NULL, trait INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('adult', 'child')),
    guardian TEXT NOT NULL REFERENCES person (id), CHECK ((kind = 'adult') = (guardian = id))) STRICT;
  CREATE TABLE IF NOT EXISTS session (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES person (id)) STRICT;
  -- One open request for two people. Its name is drawn, never counted: a new base cannot give again the name of an agreement of before.
  CREATE TABLE IF NOT EXISTS request (id TEXT PRIMARY KEY, one TEXT NOT NULL REFERENCES person (id), two TEXT NOT NULL REFERENCES person (id),
    sender TEXT NOT NULL, open INTEGER NOT NULL DEFAULT 1, CHECK (one < two), CHECK (sender IN (one, two))) STRICT;
  CREATE UNIQUE INDEX IF NOT EXISTS one_open ON request (one, two) WHERE open = 1;
  CREATE TABLE IF NOT EXISTS approval (request TEXT NOT NULL REFERENCES request (id), person TEXT NOT NULL REFERENCES person (id), adult TEXT NOT NULL REFERENCES person (id),
    at INTEGER NOT NULL, PRIMARY KEY (request, person)) STRICT;
`;

interface PersonRow { id: string; animal: number; trait: number; kind: 'adult' | 'child'; guardian: string }
interface RequestRow { id: string; one: string; two: string; sender: string }

/** What an adult reads before a yes. */
export interface Asked { readonly request: string; readonly child: Person; readonly other: Person; readonly said: boolean }

export type People = ReturnType<typeof createPeople>;

/** After a copy was put back: it can be older than a no. Every yes is withdrawn, and every device closed. */
export function withdrawAll(base: DatabaseSync): void {
  base.exec(TABLES);
  base.exec('UPDATE request SET open = 0; DELETE FROM session;');
}

/** Nobody is erased here: the made-up people stay. */
export const erasedIn = (): string[] => [];
export const eraseAgain = (): void => {};

/** `changed` is called after each write. */
export function createPeople(base: DatabaseSync, changed: () => void = () => {}, now: () => number = Date.now, { onlyKnown, letIn }: SignIns = { onlyKnown: () => false, letIn() {} }) {
  base.exec(TABLES);
  const personOf = (id: string) => base.prepare('SELECT * FROM person WHERE id = ?').get(id) as unknown as PersonRow | undefined;
  const pairOf = (a: string, b: string) => (a < b ? [a, b] : [b, a]) as [string, string];
  const openRequest = (a: string, b: string) => base.prepare('SELECT * FROM request WHERE one = ? AND two = ? AND open = 1').get(...pairOf(a, b)) as unknown as RequestRow | undefined;
  const approvals = (request: string) => (base.prepare('SELECT person FROM approval WHERE request = ?').all(request) as unknown as { person: string }[]).map(({ person }) => person);
  const shown = ({ id, animal, trait, kind }: PersonRow): Person => ({ id, nickname: [animal, trait], kind });
  /** Both approvals go with it. */
  const close = (request: string) => void base.prepare('UPDATE request SET open = 0 WHERE id = ?').run(request);
  const hash = (secret: string) => createHash('sha256').update(secret).digest('base64url');

  const sessionOf = (cookies: string | null | undefined): { person: string; session: string } | undefined => {
    const secret = (cookies ?? '').split(/;\s*/).find((one) => one.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const row = secret ? base.prepare('SELECT id, account FROM session WHERE id = ?').get(hash(secret)) as unknown as { id: string; account: string } | undefined : undefined;
    return row && { person: row.account, session: row.id };
  };

  const agreement = (a: string, b: string): string | undefined => {
    const request = openRequest(a, b);
    return request && approvals(request.id).length === 2 ? request.id : undefined;
  };

  const own = {
    addPerson(kind: 'adult' | 'child', [animal, trait]: Nickname, guardian?: string, id: string = randomUUID()): string {
      if (nicknameFrom([animal, trait]) === null || (kind === 'child' && personOf(guardian ?? '')?.kind !== 'adult')) throw new RangeError('Nobody');
      base.prepare('INSERT INTO person VALUES (?, ?, ?, ?, ?)').run(id, animal, trait, kind, guardian ?? id);
      changed();
      return id;
    },
    /** Opens a device as this person. Gives the value of its cookie, which is stored nowhere. */
    open(account: string): string {
      const secret = randomBytes(32).toString('base64url');
      base.prepare('INSERT INTO session VALUES (?, ?)').run(hash(secret), account);
      changed();
      return `${COOKIE}=${secret}`;
    },
    /** The same, as the accounts do it: in one go with what the service writes, and nobody new while `onlyKnown`. */
    signIn(account: string): string | undefined {
      base.exec('BEGIN IMMEDIATE');
      try {
        const isClosed = onlyKnown();
        const isIn = isClosed ? personOf(account)?.kind === 'adult' : personOf(account) !== undefined;
        const cookie = isIn ? own.open(account) : undefined;
        if (cookie && isClosed) letIn(account);
        base.exec('COMMIT');
        return cookie;
      } catch (error) {
        if (base.isTransaction) base.exec('ROLLBACK');
        throw error;
      }
    },
    detach(cookie: string): void {
      base.prepare('DELETE FROM session WHERE id = ?').run(hash(cookie.slice(COOKIE.length + 1)));
      changed();
    },

    /** While a request is open, another one changes nothing. An adult who asks has said yes for themselves. */
    ask(sender: string, other: string): void {
      const from = personOf(sender);
      if (!from || !personOf(other) || sender === other || openRequest(sender, other)) return;
      const id = randomUUID();
      base.prepare('INSERT INTO request (id, one, two, sender) VALUES (?, ?, ?, ?)').run(id, ...pairOf(sender, other), sender);
      if (from.kind === 'adult') own.say(sender, id, sender, true);
      changed();
    },
    /**
     * The adult says yes or no for one person of this request. Refused, and nothing changes, unless the request is open and is about somebody they answer for.
     * One no is enough: the request is closed, with the yes that the other adult has given.
     */
    say(adult: string, request: string, person: string, yes: boolean): boolean {
      const row = base.prepare('SELECT * FROM request WHERE id = ? AND open = 1').get(request) as unknown as RequestRow | undefined;
      if (!row || (person !== row.one && person !== row.two) || personOf(person)?.guardian !== adult) return false;
      if (yes) base.prepare('INSERT OR IGNORE INTO approval VALUES (?, ?, ?, ?)').run(request, person, adult, now());
      else close(request);
      changed();
      return true;
    },
    /** What this adult has to answer, and what they have answered. */
    has: (id: string) => personOf(id) !== undefined,
    asked: (adult: string): Asked[] => (base.prepare(`SELECT request.*, person.id AS mine FROM request JOIN person ON person.id IN (one, two) WHERE open = 1 AND guardian = ?`).all(adult) as unknown as (RequestRow & { mine: string })[])
      .map(({ id, one, two, mine }) => ({ request: id, child: shown(personOf(mine)!), other: shown(personOf(mine === one ? two : one)!), said: approvals(id).includes(mine) })),
    /** The player takes back their own request, as long as it has not had its two yes. */
    cancel(sender: string, other: string): void {
      const request = openRequest(sender, other);
      if (request?.sender === sender && !agreement(sender, other)) {
        close(request.id);
        changed();
      }
    },
    /** Those with whom this person may play, and those that they have asked for. A request of somebody else is told to the adult alone. */
    friends: (id: string): Contact[] => (base.prepare('SELECT * FROM request WHERE open = 1 AND ? IN (one, two)').all(id) as unknown as RequestRow[]).flatMap(({ one, two, sender }) => {
      const other = one === id ? two : one;
      const yes = agreement(one, two) !== undefined;
      return yes || sender === id ? [{ ...shown(personOf(other)!), state: yes ? 'yes' as const : 'waiting' as const }] : [];
    }),
  };

  const NOTHING = new Response(null, { status: 204 });
  const NO = { status: 404 }; // the same for everything that is not possible
  const route = async (request: Request): Promise<Response> => {
    const session = sessionOf(request.headers.get('cookie'));
    if (!session) return new Response(null, { status: 401 });
    const me = session.person;
    const path = `${request.method} ${new URL(request.url).pathname.replace('/api/games/v1', '')}`;
    if (path === 'GET /me') return Response.json(shown(personOf(me)!));
    if (path === 'GET /friends') return Response.json(own.friends(me));
    if (path === 'GET /connections') return Response.json(own.asked(me));
    const body = request.method === 'POST' ? await request.json().catch(() => null) as Record<string, unknown> | null : null;
    if (path === 'POST /connections') {
      const rows = nicknameFrom(body?.nickname) === null ? [] : base.prepare('SELECT id FROM person WHERE animal = ? AND trait = ?').all(...body!.nickname as Nickname as [number, number]) as unknown as { id: string }[];
      if (rows.length === 1) own.ask(me, rows[0].id); // two people with one nickname: nobody knows which one is meant
      return NOTHING.clone(); // it does not say whether somebody has this nickname
    }
    if (path === 'POST /connections/cancel' && typeof body?.id === 'string') {
      own.cancel(me, body.id);
      return NOTHING.clone();
    }
    if (path === 'POST /connections/answer' && typeof body?.request === 'string' && typeof body.child === 'string' && typeof body.yes === 'boolean') {
      return own.say(me, body.request, body.child, body.yes) ? NOTHING.clone() : new Response(null, NO);
    }
    return new Response(null, NO);
  };

  return {
    ...own,
    router: { fetch: route },
    who: (request) => sessionOf(request.headers.cookie),
    agreement,
    isLive: (session: string) => base.prepare('SELECT 1 FROM session WHERE id = ?').get(session) !== undefined,
    madeUp: true,
  } satisfies Accounts & Record<string, unknown>;
}
