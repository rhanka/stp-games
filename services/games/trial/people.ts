// Invented accounts in one SQLite file for the loopback trial and tests.
// Nobody signs in here. It keeps what the module owes about the agreement of two adults, which the service rests on.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Contact, Person } from '../../../src/duo/accounts';
import { nicknameFrom, type Nickname } from '../../../src/duo/words';
import type { Accounts, PairDecision } from '../accounts';
import { createPace } from '../limits';
import { erase } from './erasing';

const COOKIE = 'games';
export const TRIAL_SESSION_MS = 2 * 60 * 60_000;
const TABLES = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS person (id TEXT PRIMARY KEY, animal INTEGER NOT NULL, trait INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('adult', 'child')),
    guardian TEXT NOT NULL REFERENCES person (id), CHECK ((kind = 'adult') = (guardian = id))) STRICT;
  CREATE TABLE IF NOT EXISTS session (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES person (id), expires INTEGER NOT NULL) STRICT;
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

const inOneGo = (base: DatabaseSync, act: () => void) => {
  base.exec('BEGIN');
  try {
    act();
    base.exec('COMMIT');
  } catch (error) {
    if (base.isTransaction) base.exec('ROLLBACK');
    throw error;
  }
};

export type People = ReturnType<typeof createPeople>;

/** After a copy was put back: it can be older than a no. Every yes is withdrawn, and every device closed. */
export function withdrawAll(base: DatabaseSync): void {
  base.exec(TABLES);
  inOneGo(base, () => base.exec('UPDATE request SET open = -1 WHERE open = 1; DELETE FROM session;'));
}

/** Nobody is erased here: the made-up people stay. */
export const erasedIn = (): string[] => [];
export const eraseAgain = (): void => {};

/** `changed` is called after each write. */
export function createPeople(base: DatabaseSync, changed: () => void = () => {}, now: () => number = Date.now) {
  base.exec(TABLES);
  if (!base.prepare('PRAGMA table_info(session)').all().some(({ name }) => name === 'expires')) {
    inOneGo(base, () => {
      base.exec('ALTER TABLE session ADD COLUMN expires INTEGER NOT NULL DEFAULT 0');
      // Older closed requests did not distinguish refusals from cancellations.
      base.exec('UPDATE request SET open = -1 WHERE open = 0');
    });
  }
  const mayAsk = createPace({ now }, 2, 2000);
  const personOf = (id: string) => base.prepare('SELECT * FROM person WHERE id = ?').get(id) as unknown as PersonRow | undefined;
  const pairOf = (a: string, b: string) => (Buffer.compare(Buffer.from(a), Buffer.from(b)) < 0 ? [a, b] : [b, a]) as [string, string];
  const openRequest = (a: string, b: string) => base.prepare('SELECT * FROM request WHERE one = ? AND two = ? AND open = 1').get(...pairOf(a, b)) as unknown as RequestRow | undefined;
  const approvals = (request: string) => (base.prepare('SELECT person FROM approval WHERE request = ?').all(request) as unknown as { person: string }[]).map(({ person }) => person);
  const shown = ({ id, animal, trait, kind }: PersonRow): Person => ({ id, nickname: [animal, trait], kind });
  /** Both approvals go with it. */
  const close = (request: string) => void base.prepare('UPDATE request SET open = 0 WHERE id = ?').run(request);
  const hash = (secret: string) => createHash('sha256').update(secret).digest('base64url');

  const sessionOf = (cookies: string | null | undefined): { person: string; session: string } | undefined => {
    const secret = (cookies ?? '').split(/;\s*/).find((one) => one.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const row = secret ? base.prepare('SELECT id, account FROM session WHERE id = ? AND expires > ?').get(hash(secret), now()) as unknown as { id: string; account: string } | undefined : undefined;
    return row && { person: row.account, session: row.id };
  };

  const pairFacts = (a: string, b: string) => {
    const one = personOf(a);
    const two = personOf(b);
    if (!one || !two || a === b) return;
    const kinds = [one.kind, two.kind] as const;
    const sameFamily = one.guardian === two.guardian;
    const eligible = kinds.every((kind) => kind === 'child') || (sameFamily && one.kind !== two.kind);
    return { kinds, sameFamily, eligible };
  };
  const withdrawn = (a: string, b: string) => base.prepare('SELECT 1 FROM request WHERE one = ? AND two = ? AND open = -1').get(...pairOf(a, b)) !== undefined;
  const agreement = (a: string, b: string): string | undefined => {
    if (!pairFacts(a, b)?.eligible || withdrawn(a, b)) return;
    const request = openRequest(a, b);
    return request && approvals(request.id).length === 2 ? request.id : undefined;
  };

  const addRequest = (sender: string, other: string) => {
    const id = randomUUID();
    base.prepare('INSERT INTO request (id, one, two, sender) VALUES (?, ?, ?, ?)').run(id, ...pairOf(sender, other), sender);
    if (personOf(sender)?.kind === 'adult') base.prepare('INSERT INTO approval VALUES (?, ?, ?, ?)').run(id, sender, sender, now());
    return id;
  };
  const unblock = (one: string, other: string) => base.prepare('UPDATE request SET open = 0 WHERE one = ? AND two = ? AND open = -1').run(...pairOf(one, other));

  // The invented provider owns codes. The Games page only relays these values.
  const digits = new Map<number, { who: string; until: number }>();
  const accepted = new Map<string, { other: string; back: number; until: number }>();
  const codeLifetime = 5 * 60_000;
  const owns = (adult: string, who: unknown): who is string => typeof who === 'string' && personOf(who)?.guardian === adult;

  const own = {
    giveDigits(adult: string, who: unknown) {
      if (!owns(adult, who)) return;
      for (const [code, given] of digits) if (given.who === who || given.until <= now()) digits.delete(code);
      let code = randomInt(100_000, 1_000_000);
      while (digits.has(code)) code = randomInt(100_000, 1_000_000);
      const until = now() + codeLifetime;
      digits.set(code, { who, until });
      return { digits: code, until };
    },
    acceptDigits(adult: string, who: unknown, code: number) {
      const given = digits.get(code);
      if (!owns(adult, who) || !given || given.until <= now() || !pairFacts(who, given.who)?.eligible) return;
      digits.delete(code);
      const back = randomInt(10, 100);
      accepted.set(given.who, { other: who, back, until: given.until });
      return { id: given.who, back };
    },
    confirmsFor(adult: string) {
      return [...accepted].flatMap(([who, exchange]) => owns(adult, who) && exchange.until > now() ? [{ who, id: exchange.other }] : []);
    },
    confirmDigits(adult: string, who: unknown, id: unknown, back: number) {
      if (!owns(adult, who)) return false;
      const held = accepted.get(who);
      if (!held || held.other !== id || held.until <= now()) return false;
      accepted.delete(who);
      if (held.back !== back || !pairFacts(who, held.other)?.eligible) return false;
      inOneGo(base, () => {
        unblock(who, held.other);
        const request = openRequest(who, held.other)?.id ?? addRequest(who, held.other);
        const approve = base.prepare('INSERT OR IGNORE INTO approval VALUES (?, ?, ?, ?)');
        approve.run(request, who, adult, now());
        approve.run(request, held.other, personOf(held.other)!.guardian, now());
      });
      changed();
      return true;
    },
    addPerson(kind: 'adult' | 'child', [animal, trait]: Nickname, guardian?: string, id: string = randomUUID()): string {
      if (nicknameFrom([animal, trait]) === null || (kind === 'child' && personOf(guardian ?? '')?.kind !== 'adult')) throw new RangeError('Nobody');
      base.prepare('INSERT INTO person VALUES (?, ?, ?, ?, ?)').run(id, animal, trait, kind, guardian ?? id);
      changed();
      return id;
    },
    /** Opens a device as this person. Gives the value of its cookie, which is stored nowhere. */
    open(account: string): string {
      const secret = randomBytes(32).toString('base64url');
      base.prepare('INSERT INTO session (id, account, expires) VALUES (?, ?, ?)').run(hash(secret), account, now() + TRIAL_SESSION_MS);
      changed();
      return `${COOKIE}=${secret}`;
    },
    detach(cookie: string): void {
      base.prepare('DELETE FROM session WHERE id = ?').run(hash(cookie.slice(COOKIE.length + 1)));
      changed();
    },

    /** While a request is open, another one changes nothing. An adult who asks has said yes for themselves. */
    ask(sender: string, other: string): void {
      const from = personOf(sender);
      if (!from || !pairFacts(sender, other)?.eligible || withdrawn(sender, other) || openRequest(sender, other)) return;
      if (!mayAsk(JSON.stringify(pairOf(sender, other)))) return;
      inOneGo(base, () => { addRequest(sender, other); });
      changed();
    },
    /**
     * The adult says yes or no for one person of this request. Refused, and nothing changes, unless the request is open and is about somebody they answer for.
     * One no is enough: the request is closed, with the yes that the other adult has given.
     */
    say(adult: string, request: string, person: string, yes: boolean): boolean {
      const row = base.prepare('SELECT * FROM request WHERE id = ? AND open = 1').get(request) as unknown as RequestRow | undefined;
      if (!row || (person !== row.one && person !== row.two) || personOf(person)?.guardian !== adult) return false;
      if (!pairFacts(row.one, row.two)?.eligible) return false;
      if (yes) base.prepare('INSERT OR IGNORE INTO approval VALUES (?, ?, ?, ?)').run(request, person, adult, now());
      else {
        base.prepare('UPDATE request SET open = -1 WHERE id = ?').run(request);
        if (accepted.get(row.one)?.other === row.two) accepted.delete(row.one);
        if (accepted.get(row.two)?.other === row.one) accepted.delete(row.two);
      }
      changed();
      return true;
    },
    reopen(adult: string, one: string, other: string): boolean {
      if (personOf(one)?.guardian !== adult || !pairFacts(one, other)?.eligible || !withdrawn(one, other)) return false;
      inOneGo(base, () => {
        unblock(one, other);
        addRequest(one, other);
      });
      changed();
      return true;
    },
    /** What this adult has to answer, and what they have answered. */
    has: (id: string) => personOf(id) !== undefined,
    guards: (adult: string, child: string) => {
      const person = personOf(child);
      return person?.kind === 'child' && person.guardian === adult;
    },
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
    if (!sessionOf(request.headers.get('cookie'))) return new Response(null, { status: 401 });
    if (path === 'POST /session/end') {
      base.prepare('DELETE FROM session WHERE id = ?').run(session.session);
      changed();
      return NOTHING.clone();
    }
    if (path === 'POST /people/erase' && typeof body?.id === 'string' && own.guards(me, body.id)) {
      erase(base, body.id);
      changed();
      return NOTHING.clone();
    }
    if (path === 'POST /connections') {
      const rows = nicknameFrom(body?.nickname) === null ? [] : base.prepare('SELECT id FROM person WHERE animal = ? AND trait = ?').all(...body!.nickname as Nickname as [number, number]) as unknown as { id: string }[];
      if (rows.length === 1) own.ask(me, rows[0].id); // two people with one nickname: nobody knows which one is meant
      return NOTHING.clone(); // it does not say whether somebody has this nickname
    }
    if (path === 'POST /connections/digits') {
      const result = own.giveDigits(me, body?.for);
      return result ? Response.json(result) : new Response(null, NO);
    }
    if (path === 'POST /connections/accept' && typeof body?.digits === 'number') {
      const result = own.acceptDigits(me, body.for, body.digits);
      return result ? Response.json(result) : new Response(null, NO);
    }
    if (path === 'POST /connections/confirm' && typeof body?.back === 'number') {
      return own.confirmDigits(me, body.for, body.id, body.back) ? NOTHING.clone() : new Response(null, NO);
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
    pair(a: string, b: string): PairDecision | undefined {
      const facts = pairFacts(a, b);
      if (!facts) return;
      const id = agreement(a, b);
      return { allowed: id !== undefined, kinds: facts.kinds, sameFamily: facts.sameFamily, agreement: id };
    },
    isLive: (session: string) => base.prepare('SELECT 1 FROM session WHERE id = ? AND expires > ?').get(session, now()) !== undefined,
    madeUp: true,
  } satisfies Accounts & Record<string, unknown>;
}
