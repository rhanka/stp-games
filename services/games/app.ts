// The service of the games: the accounts, the requests to play, and the door of the rooms. Who asks is read from the cookie alone, never from what the page says.
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { RoomCode } from '../../src/core/net/contract';
import { type Clock, pageClock } from '../../src/core/net/wire';
import type { Accounts } from './accounts';
import { OLD, UNREAD, WRONG } from './least';
import { STALE } from './copies';
import { createCount, createPace, LIMITS } from './limits';
import { createService } from '../../src/core/net/service';
import { createRefusals } from './refusals';
import { simulatedRooms } from './rooms';
import { createRounds, type Rounds } from './rounds';
import { type Stops, WHY } from './stops';
import { createSigner } from './tickets';
import { accept } from './webSocket';

const BODY = 4096;
const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

const accountsCall = (name: string) => `POST /api/games/v1/${name}`;
const LEAVE = 'POST /api/games/play/leave';
/** A no and what closes. They have a limit of their own. */
const NO = new Set([...['connections/refuse', 'connections/cancel', 'devices/detach', 'session/end'].map(accountsCall), LEAVE]);
const ERASE = accountsCall('people/erase');
/**
 * To come in, to end a first visit and to sign out: `who` cannot name a person who has just signed in, nor an adult whose first visit is not over. What strangers send must never stop them, so
 * these have no limit in common. The accounts answer 401 to whoever holds no session, before they write anything.
 */
const OF_FIRST_VISIT = [accountsCall('session'), accountsCall('people/me'), accountsCall('session/end')];
/** Of a few people alone: see stops.ts. */
/**
 * What the sign-in of cluster-mesh serves here: a new sign-in is the first two. None of them writes in the base of the games. Any other address under /auth is nobody's: `GET /auth/session`
 * would give an e-mail to the page.
 */
const [LOGOUT, ...LOGIN] = ['POST /auth/logout', 'GET /auth/login', 'GET /auth/callback'];
/** As the router of that sign-in would read this address. */
const isUnderAuth = (pathname: string): boolean => {
  try {
    return /^\/+auth(\/|$)/i.test(decodeURIComponent(pathname));
  } catch {
    return true; // nobody can read it
  }
};

const [STOP, OPEN, STATE] = ['POST /api/games/stop', 'POST /api/games/open', 'GET /api/games/stop'];
/**
 * All that is taken while the store is late, each by its method and its whole name. Every other write waits, a route that is added later too: it passes once somebody has read it and
 * named it here.
 */
const ALWAYS: ReadonlySet<string> = new Set([
  ...NO, ERASE, STOP, OPEN, LOGOUT,
  accountsCall('connections/digits'), // six digits to read aloud: no yes is written
  'POST /api/games/play', 'POST /api/games/play/renew', // they write nothing, and give nothing without an agreement in force
]);

/** What only an adult calls: the page says « vous » to them, and « tu » to whoever can be a child. */
const isAdults = (name: string): boolean => /^POST (\/trial|\/api\/games\/v1\/(people\/.+|devices\/.+|connections\/(answer|refuse|digits|accept|confirm)))$/.test(name);

async function isNo(request: Request, name: string): Promise<boolean> {
  if (name === 'POST /trial') {
    const said = new URLSearchParams(await request.clone().text());
    return said.get('yes') === 'no' && !said.has('as');
  }
  if (name !== accountsCall('connections/answer')) return NO.has(name);
  return await request.clone().json().then((said) => said?.yes === false, () => false); // of the trial alone
}

/** Whether this request has to wait while play is closed. */
async function hasToWait(request: Request, name: string): Promise<boolean> {
  if (request.method === 'GET' || request.method === 'HEAD' || ALWAYS.has(name)) return false;
  if (await isNo(request, name)) return false;
  if (name !== 'POST /trial') return true;
  const said = new URLSearchParams(await request.clone().text());
  return !(said.has('secret') || said.has('here')) || said.has('as') || said.has('yes'); // the secret and the sign-in of the stop list write nothing, to open a device does
}
const LATER = (name: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Not now</title><body><p>This was not taken: the service cannot keep it at the moment. ${isAdults(name) ? 'Please try again in a few minutes.' : 'Try again in a moment.'}</p><p lang="fr">Ce n’est pas enregistré. ${isAdults(name) ? 'Réessayez dans quelques minutes.' : 'Réessaie dans un moment.'}</p><p><a href="/trial">Back</a></p>`;
const CLOSED = (told?: { en: string; fr: string }) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>The game is closed</title><body><p>The game is closed for a check.</p><p lang="fr">Le jeu est fermé pour vérification.</p>${told ? `<p>${told.en}</p><p lang="fr">${told.fr}</p>` : ''}<p><a href="/trial">Back</a></p>`;
const KEPT = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>This counts</title><body><p>This counts: every round has ended, and nobody plays before each family has agreed again.</p><p lang="fr">C’est pris en compte : toutes les parties sont arrêtées, et personne ne joue avant que chaque famille ait redonné son accord.</p><p><a href="/trial">Back</a></p>';
/** The codes of `site-login` that the journal may repeat, and those of jose for a token. What the central server sends could be in another one. */
const REFUSED = [
  'acr_mismatch', 'amr_mismatch', 'auth_time_in_future', 'auth_time_missing', 'auth_time_too_old', 'code_missing', 'duplicate_cookie', 'invalid_return_to', 'issuer_mismatch', 'jti_missing', 'nonce_mismatch', 'state_mismatch',
  'subject_not_allowed', 'tenant_mismatch', 'discovery_endpoint_mismatch', 'discovery_failed', 'discovery_issuer_mismatch', 'insecure_transport', 'jwks_failed', 'oidc_timeout', 'token_exchange_failed',
  'ERR_JWKS_NO_MATCHING_KEY', 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED', 'ERR_JWT_CLAIM_VALIDATION_FAILED', 'ERR_JWT_EXPIRED',
] as const;
/** In the place of every refusal of the sign-in, whose own answer is a code: neither that code nor a cause. The first link signs in, the second one is the site. */
const NOT_SIGNED = '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Connexion</title><style>:root{color-scheme:light dark}body{max-width:32rem;margin:2rem auto;padding:0 1.25rem;font:1.125rem/1.6 sans-serif}a{display:inline-block;margin:.25rem .5rem .25rem 0;padding:.625rem 1.25rem;border:2px solid;border-radius:2rem;color:inherit}</style><body><h1>Connexion</h1><p>La connexion n’a pas abouti. Réessayez avec Google.</p><p lang="en">The sign-in did not work. Try again with Google.</p><p><a href="/auth/login">Recommencer · <span lang="en">Try again</span></a><a href="/">Retour aux jeux · <span lang="en">Back to the games</span></a></p>';
/** Never « try again »: the person is no longer there to be erased. */
const ERASED = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Erased from the game</title><body><p>It is erased from the game. The service finishes the rest as soon as it can.</p><p lang="fr">C’est effacé du jeu. Le service finit le reste dès qu’il peut.</p>';

/** The port is open. `play open` comes once an agreement can be in force, right after on an ordinary start; then `play closed`, with its cause, and `play open`: the last one is how it is now. */
export const STARTED = 'started, play closed until the list of the erased is read';

const LACKS = 'the bucket lacks the last changes';
type Cause = typeof LACKS | typeof OLD | typeof UNREAD | 'a no is not written' | 'stopped by a person' | 'the volume was lost, two people of GAMES_STOP_LIST have to open it' | 'nobody can stop it';

/** All that a journal can hold: these words, and nothing of a person, an address, a room or a ticket. */
export type Event = typeof STARTED | 'play open' | `play closed: ${Cause}` | 'stopped' | 'request failed' | 'copy failed' | 'every yes withdrawn' | 'a stop is not kept' | 'a stop is kept' | 'base refused' | typeof OLD | typeof WRONG | 'the list of GAMES_STOP_LIST has nobody' | 'a no is not kept' | typeof STALE | `files in marks/listed/: ${number}` | `the oldest version allowed: marks/least/${string}` | 'too many noes' | `sign-in refused: ${typeof REFUSED[number] | 'other'}` | 'strange name in the bucket' | `strange name in the bucket: marks/${string}`;

export interface AppInit {
  accounts: Accounts;
  /** Made-up people are refused without it. */
  trial?: boolean;
  codes: Readonly<Record<string, RoomCode>>;
  /** SHA-256 of their script. */
  rules: string;
  /** The only address whose pages may write or open a connection. */
  origin: string;
  tell(event: Event): void;
  clock?: Clock;
  limits?: Partial<typeof LIMITS>;
  /** The store of the copies has not had the last changes for a while: no agreement is in force and nothing is written but a no and what closes, until it has them. */
  isLate?(): boolean;
  /** Of the copies: see refusals.ts. */
  doubt?(): Promise<boolean>;
  stops?: Stops;
  /** Of least.ts: this archive may not open play. */
  barrier?(): typeof OLD | typeof UNREAD | null;
  withdraw?(): void;
  /** Whether the store has, within a few seconds, all that the base has now: an erasure is not over before. */
  arrived?(): Promise<boolean>;
  /** Asked by the health address: an exception says no. */
  isWell?(): unknown;
  /** In the trial: the files of the site, which another server gives on line. */
  rest?(request: Request): Response | Promise<Response>;
}

/** A cookie that no script reads, that leaves on a safe connection alone, and that a page of another site does not send. */
export const isKept = (cookie: string): boolean => [/;\s*secure\s*(;|$)/i, /;\s*httponly\s*(;|$)/i, /;\s*samesite=(lax|strict)\s*(;|$)/i].every((one) => one.test(cookie));

/** Whom an erasure is about, or nothing that can be read: the accounts answer that. */
function idIn(sent: Buffer): unknown {
  try {
    return (JSON.parse(sent.toString()) as { id?: unknown } | null)?.id;
  } catch {
    return undefined;
  }
}

export function createApp({ accounts, trial = false, codes, rules, origin, tell, clock = pageClock, limits: own, isLate = () => false, stops, barrier = () => null, doubt = async () => true, withdraw = () => {}, arrived = async () => true, isWell, rest }: AppInit): { server: Server; rounds: Rounds; sayPlay(): void; stop(): Promise<void> } {
  if (accounts.madeUp && !trial) throw new Error('These people are made up: only a trial starts with them');
  const isOnLine = !trial || origin.startsWith('https:');
  const limits = { ...LIMITS, ...own };
  const mayWrite = createPace(clock, limits.writes, limits.writeMs);
  const mayRefuse = createPace(clock, limits.refusals, limits.refusalMs);
  const mayStop = createPace(clock, limits.refusals, limits.refusalMs); // by person: whoever is not signed in uses up nothing of it
  const mayErase = createPace(clock, limits.erasures, limits.erasureMs);
  const mayNobody = createPace(clock, limits.ofNobodies, limits.ofNobodiesMs);
  const mayTell = createPace(clock, 1, 60_000); // one line a minute for each kind of line, whatever somebody sends
  const count = createCount((session) => (session === '' ? limits.ofNobody : limits.ofSession));
  const signer = createSigner();
  const bytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));
  const rooms = simulatedRooms(createService({ codes, rules, read: signer.read, clock, bytes }));
  const refusals = createRefusals({ clock, doubt, withdraw, tell, changed() {
    rounds.changed();
    sayPlay();
  } });
  /** Null: people can play. */
  const cause = (): Cause | null => stops?.cause() ?? barrier() ?? (refusals.isShut() ? 'a no is not written' : isLate() ? LACKS : null);
  const mayPlay = () => cause() === null;
  let isUp = false;
  let said: Event = `play closed: ${LACKS}`; // by `STARTED`
  const sayPlay = () => {
    const why = cause();
    const now: Event = why === null ? 'play open' : `play closed: ${why}`;
    if (!isUp || now === said) return;
    said = now;
    tell(now);
  };
  const rounds: Rounds = createRounds({ accounts: { ...accounts, isLive: (session) => accounts.isLive(session), agreement(one, two) {
    sayPlay(); // the list of those who can stop it is a file, and nothing says that it has changed
    return mayPlay() ? accounts.agreement(one, two) : undefined;
  } }, rooms, games: Object.keys(codes), sign: signer.sign, clock, bytes });

  /** The only write that passes while a person has stopped play, and only once all is written and read: a sign-in, where the accounts take an adult who is known and nobody else (`SignIns`). */
  const isSignIn = (name: string, said: string) => (name === accountsCall('session') || (name === 'POST /trial' && new URLSearchParams(said).has('as')))
    && !!stops?.cause() && stops.isWritten() && !barrier() && !isLate() && !refusals.isShut();

  const answer = async (incoming: IncomingMessage, sent: Buffer): Promise<Response> => {
    const request = requestOf(incoming, origin, sent);
    const { pathname } = new URL(request.url);
    if (pathname === '/healthz') {
      isWell?.();
      return new Response('ok');
    }
    // Hono reads `eras%65` as `erase`. Every rule here goes by the name, so an address of the accounts has one spelling. The dots and the slashes are already put in order in `request`, for all.
    if (!incoming.url?.startsWith('/') || (pathname.startsWith('/api/games/') && pathname.includes('%'))) return new Response(null, { status: 404 });
    const isOurs = incoming.headers.origin === origin;
    const name = `${request.method} ${pathname}`;
    if (isUnderAuth(pathname) && name !== LOGOUT && !LOGIN.includes(name)) return new Response(null, { status: 404 });
    const no = await isNo(request, name);
    const say = (status: number, words: string) => new Response(words, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
    const may = name === ERASE ? mayErase : no ? mayRefuse : mayWrite;
    /** Everything ends, and nobody is told that a no counts before that is written where it outlives the program. An erasure has to be asked again in any case. */
    const notWritten = async (): Promise<Response> => {
      tell('request failed');
      return say(503, await refusals.failed() && name !== ERASE ? KEPT : LATER(name));
    };
    const isHeld = name === ERASE || (no && name !== LEAVE); // to leave a round asks nothing of the base
    /** Only an answer of the accounts says that it is written, or that there is nothing to write. */
    const handTo = async (to: (request: Request) => Response | Promise<Response>): Promise<Response> => {
      if (!isHeld) return to(request);
      let response: Response | undefined;
      try {
        response = await to(request);
      } catch { /* the same */ }
      if (!response || response.status >= 500) return notWritten();
      return name === ERASE && response.ok && !await arrived() ? say(202, ERASED) : response;
    };
    // The store is asked last, right before the request goes on. A yes that is written while it becomes late is in force for nobody: there is no agreement until the store has it.
    const isKnownIn = isOurs && isSignIn(name, sent.toString());
    if (isOurs && !isKnownIn && await hasToWait(request, name) && !mayPlay()) return say(503, stops?.cause() ? CLOSED() : LATER(name));
    const welcome = (response: Response): Response => {
      if (!isKnownIn || response.status >= 400) return response;
      const told = isApi ? new Response(response.body, response) : say(200, CLOSED(stops!.told));
      for (const cookie of isApi ? [] : response.headers.getSetCookie()) told.headers.append('set-cookie', cookie);
      return told;
    };
    const isApi = pathname.startsWith('/api/games/');
    if (isApi && request.method !== 'GET' && !isOurs) return new Response(null, { status: 403 });
    if (rest && LOGIN.includes(name)) { // somebody looks at the answer, and no page of ours is there to read it
      const answered = await Promise.resolve().then(() => rest(request)).catch(() => null);
      if (answered && answered.status < 400) return answered;
      if (answered) { // of `site-login`, in this program: a few fixed words, so they can be read whole
        const said = (await answered.json().catch(() => null) as { code?: unknown } | null)?.code;
        const code = REFUSED.find((one) => one === said) ?? 'other';
        if (mayTell(code)) tell(`sign-in refused: ${code}`); // by code: a stranger who sends one kind of refusal hides no other
      } else tell('request failed');
      const page = say(answered?.status ?? 503, NOT_SIGNED);
      for (const cookie of answered?.headers.getSetCookie() ?? []) page.headers.append('set-cookie', cookie);
      return page;
    }
    if (!isApi && (name !== 'POST /trial' || !isOurs)) return rest ? rest(request) : new Response(null, { status: 404 });
    if (stops && (name === STOP || name === OPEN || name === STATE)) { // the accounts of the games have no part in it
      /** How play is, from where everything asks it: a person of the list never reads « open » while nobody can play. */
      const state = () => ({ stopped: !mayPlay(), cause: cause(), ...stops.state() });
      const me = await stops.here(request);
      if (!me?.id) return new Response(null, { status: 401 });
      if (name === STATE) return Response.json(me.listed ? { id: me.id, listed: true, ...state(), acts: stops.actsFor(me.id), told: stops.told } : { id: me.id, listed: false });
      if (!me.listed) return new Response(null, { status: 404 });
      if (!mayStop(me.id)) return new Response(null, { status: 429 });
      const given = (await request.json().catch(() => null) as { why?: unknown } | null)?.why;
      const why = WHY.find((one) => one === given) ?? 'unsaid'; // a stop never waits for a reason
      if (name === STOP) await stops.stop(me.id, why);
      const said = name === STOP ? null : await stops.open(me.id, why);
      const isDone = said === null ? stops.state().kept : said === 'open' && mayPlay(); // open for its part, and closed by another cause
      return Response.json(state(), { status: isDone ? 200 : said === 'waits' ? 202 : 503 });
    }
    let who: ReturnType<Accounts['who']>;
    try {
      who = accounts.who(incoming);
    } catch (error) {
      if (isHeld) return notWritten();
      throw error;
    }
    if (!who && isApi && request.method !== 'GET' && !OF_FIRST_VISIT.includes(name)) {
      // Each erasure that goes on keeps the entry closed until its answer (fresh.ts): one of nobody never does.
      if (name === ERASE || !pathname.startsWith('/api/games/v1/')) return new Response(null, { status: 401 });
      if (!mayNobody('')) return new Response(null, { status: 429 });
    }
    // An erasure counts for the person, whatever the device: each one makes whoever is signing in at that moment do it again (fresh.ts). Their own counts apart: nothing they did before keeps them here.
    const eraser = name === ERASE && who ? `${who.person} ${idIn(sent) === who.person ? 'self' : 'others'}` : undefined;
    // The page of the trial has one limit for all who hold no device yet: they try its secret.
    if (request.method !== 'GET' && (who || !isApi) && !may(eraser ?? who?.session ?? '')) {
      if (no && mayTell('')) tell('too many noes');
      return new Response(null, { status: 429 });
    }
    if (!isApi) return rest ? welcome(await handTo(rest)) : new Response(null, { status: 404 });
    if (pathname.startsWith('/api/games/v1/')) return welcome(await handTo((one) => accounts.router.fetch(one)));
    if (!who) return new Response(null, { status: 401 });
    if (name === 'GET /api/games/play') return Response.json(rounds.calls(who.person));
    const { game, friend, room } = request.method === 'POST' ? await request.json().catch(() => null) as Record<string, unknown> | null ?? {} : {};
    // A refusal is always the same, and says nothing.
    if (pathname === '/api/games/play' && typeof game === 'string' && typeof friend === 'string') return Response.json(rounds.open(incoming, game, friend));
    if (pathname === '/api/games/play/renew' && typeof room === 'string') return Response.json(rounds.renew(incoming, room));
    if (pathname === '/api/games/play/leave' && typeof room === 'string') {
      rounds.end(incoming, room);
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 404 });
  };

  /** For the pages, on every answer: that nobody plays now, never whom it is about. Whether a person has closed play is told to whoever is signed in alone. */
  const playOf = (incoming: IncomingMessage) => (isOfGames(incoming) && !mayPlay() ? { 'x-play': stops?.cause() && sessionOf(incoming) ? 'closed' : 'later' } : {});
  const server = createServer({ headersTimeout: limits.headersMs, requestTimeout: limits.requestMs, connectionsCheckingInterval: 1000 }, (incoming, outgoing) => {
    void (async () => {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of incoming as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > BODY) return void outgoing.writeHead(413, { ...playOf(incoming), ...HEADERS, connection: 'close' }).end();
        chunks.push(chunk);
      }
      const response = await answer(incoming, Buffer.concat(chunks));
      const cookies = response.headers.getSetCookie(); // a sign-in gives two of them: the entries of the headers would keep the last one alone
      if (isOnLine && !cookies.every(isKept)) throw new Error('A cookie that others can have');
      outgoing.writeHead(response.status, { ...Object.fromEntries(response.headers), ...playOf(incoming), ...(cookies.length > 0 && { 'set-cookie': cookies }), ...HEADERS });
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    })().catch(() => {
      tell('request failed');
      if (!outgoing.headersSent) outgoing.writeHead(503, { ...playOf(incoming), ...HEADERS });
      outgoing.end();
    });
  });
  server.maxConnections = limits.connections;
  const sessionOf = (incoming: IncomingMessage): string => {
    try {
      return accounts.who(incoming)?.session ?? '';
    } catch {
      return ''; // the accounts have failed: the first word of the page asks them again
    }
  };
  server.on('upgrade', (incoming, socket, early) => {
    socket.on('error', () => {});
    const isOurs = incoming.url === '/rooms/ws' && incoming.headers.origin === origin;
    const release = isOurs ? count(sessionOf(incoming)) : null;
    if (release) socket.on('close', release);
    if (!release || !accept(incoming, socket, early, (link) => rounds.attach(incoming, link))) socket.end('HTTP/1.1 403 Forbidden\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n');
  });
  server.on('listening', () => {
    tell(STARTED);
    isUp = true;
    sayPlay();
  });

  return {
    server, rounds,
    /** To call when `isLate` has changed. */
    sayPlay,
    stop: () => new Promise((done) => {
      isUp = false;
      rounds.stop();
      refusals.stop();
      server.close(() => done());
      setTimeout(() => server.closeAllConnections(), 200).unref(); // the ends leave first
    }),
  };
}

const urlOf = (incoming: IncomingMessage, origin: string) => new URL((incoming.url ?? '/').replace(/^\/+/, '/'), origin); // two of them would begin the name of another host
const isOfGames = (incoming: IncomingMessage): boolean => {
  try {
    return urlOf(incoming, 'http://games').pathname.startsWith('/api/games/');
  } catch {
    return false; // no address at all
  }
};

function requestOf(incoming: IncomingMessage, origin: string, body: Buffer): Request {
  const method = incoming.method ?? 'GET';
  const headers = new Headers();
  for (const name of ['cookie', 'content-type', 'origin']) if (typeof incoming.headers[name] === 'string') headers.set(name, incoming.headers[name]);
  return new Request(urlOf(incoming, origin), { method, headers, ...(body.length > 0 && method !== 'GET' && method !== 'HEAD' && { body: new Uint8Array(body) }) });
}
