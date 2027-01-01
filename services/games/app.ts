// The service of the games: the accounts, the requests to play, and the door of the rooms. Who asks is read from the cookie alone, never from what the page says.
import { createServer, type IncomingMessage } from 'node:http';
import type { RoomCode } from '../../src/core/net/contract';
import { type Clock, pageClock } from '../../src/core/net/wire';
import type { Accounts } from './accounts';
import { createCount, createPace, LIMITS } from './limits';
import { createRefusals } from './refusals';
import type { RoomsOn } from './rooms';
import { createRounds, type Rounds } from './rounds';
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
 * All that is taken while the store is late, each by its method and its whole name. Every other write waits, a route that is added later too: it passes once somebody has read it and
 * named it here.
 */
const ALWAYS = new Set([
  ...NO, ERASE,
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

/** Whether this request has to wait while the store is late. */
async function hasToWait(request: Request, name: string): Promise<boolean> {
  if (request.method === 'GET' || request.method === 'HEAD' || ALWAYS.has(name)) return false;
  if (await isNo(request, name)) return false;
  if (name !== 'POST /trial') return true;
  const said = new URLSearchParams(await request.clone().text());
  return !said.has('secret') || said.has('as') || said.has('yes'); // the secret alone writes nothing, to open a device does
}
const LATER = (name: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Not now</title><body><p>This was not taken: the service cannot keep it at the moment. ${isAdults(name) ? 'Please try again in a few minutes.' : 'Try again in a moment.'}</p><p lang="fr">Ce n’est pas enregistré. ${isAdults(name) ? 'Réessayez dans quelques minutes.' : 'Réessaie dans un moment.'}</p><p><a href="/trial">Back</a></p>`;
const KEPT = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>This counts</title><body><p>This counts: every round has ended, and nobody plays before each family has agreed again.</p><p lang="fr">C’est pris en compte : toutes les parties sont arrêtées, et personne ne joue avant que chaque famille ait redonné son accord.</p><p><a href="/trial">Back</a></p>';
/** Never « try again »: the person is no longer there to be erased. */
const PENDING = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Pending</title><body><p>Pending. The change applies here. The service is waiting for the far copy.</p><p><a href="/trial">Back</a></p>';

/** The port is open. `play open` comes once an agreement can be in force, right after on an ordinary start; then `play closed` and `play open` in turn: the last one is how it is now. */
export const STARTED = 'started, play closed until the list of the erased is read';

/** All that a journal can hold: these words, and nothing of a person, an address, a room or a ticket. */
export type Event = typeof STARTED | 'play open' | 'play closed' | 'stopped' | 'request failed' | 'copy failed' | 'every yes withdrawn' | 'base refused' | 'a no is not kept' | 'too many noes' | 'strange name in the bucket';

export interface AppInit {
  accounts: Accounts;
  roomsOn: RoomsOn;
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
  /** A complete recovery proof must be available before anyone can enter. */
  isReady(): boolean;
  /** Of the copies: see refusals.ts. */
  doubt?(): Promise<boolean>;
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

export function createApp({ accounts, roomsOn, trial = false, codes, rules, origin, tell, clock = pageClock, limits: own, isLate = () => false, isReady, doubt = async () => true, withdraw = () => {}, arrived = async () => true, isWell, rest }: AppInit) {
  if (accounts.madeUp && !trial) throw new Error('These people are made up: only a trial starts with them');
  const isOnLine = !trial || origin.startsWith('https:');
  const limits = { ...LIMITS, ...own };
  const mayRead = createPace(clock, limits.reads, limits.readMs);
  const mayEnter = createPace(clock, limits.ingress, limits.ingressMs);
  const mayEnterRefusal = createPace(clock, limits.ingress, limits.ingressMs);
  const mayEnterErasure = createPace(clock, limits.ingress, limits.ingressMs);
  const mayEnterAnonymous = createPace(clock, limits.anonymous, limits.anonymousMs);
  const mayWrite = createPace(clock, limits.writes, limits.writeMs);
  const mayRefuse = createPace(clock, limits.refusals, limits.refusalMs);
  const mayErase = createPace(clock, limits.erasures, limits.erasureMs);
  const mayTell = createPace(clock, 1, 60_000); // one line a minute, whatever somebody sends
  const count = createCount((session) => (session === '' ? limits.ofNobody : limits.ofSession));
  const signer = createSigner();
  const bytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));
  const rooms = roomsOn({
    codes, rules, read: signer.read, clock, bytes,
    access: {
      ticketOf: (request, room) => rounds.ticketOf(request, room),
      mayPass: (request, room) => rounds.mayPass(request, room),
    },
  });
  const refusals = createRefusals({ clock, doubt, withdraw, tell, changed() {
    rounds.changed();
    sayPlay();
  } });
  const mayPlay = () => isReady() && !isLate() && !refusals.isShut();
  let isUp = false;
  let isSaid = false; // that play is open
  const sayPlay = () => {
    if (!isUp || mayPlay() === isSaid) return;
    isSaid = !isSaid;
    tell(isSaid ? 'play open' : 'play closed');
  };
  const rounds: Rounds = createRounds({ accounts: { ...accounts, isLive: (session) => accounts.isLive(session), pair: (one, two) => (mayPlay() ? accounts.pair?.(one, two) : undefined) }, rooms, games: Object.keys(codes), sign: signer.sign, clock, bytes });

  const answer = async (incoming: IncomingMessage, sent: Buffer): Promise<Response> => {
    const request = requestOf(incoming, origin, sent);
    const { pathname } = new URL(request.url);
    if (pathname === '/healthz') {
      isWell?.();
      return new Response('ok');
    }
    if (!isReady()) return new Response(null, { status: 503 });
    const isApi = pathname.startsWith('/api/games/');
    const isOurs = incoming.headers.origin === origin;
    const name = `${request.method} ${pathname}`;
    const no = await isNo(request, name);
    if (isApi) {
      const enter = name === ERASE ? mayEnterErasure : no ? mayEnterRefusal : mayEnter;
      if (!enter('') || (!incoming.headers.cookie && !mayEnterAnonymous(''))) return new Response(null, { status: 429 });
    }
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
      const accepted = response.ok || (name === 'POST /trial' && response.status === 303);
      return accepted && !await arrived() ? say(202, PENDING) : response;
    };
    // The store is asked last, right before the request goes on. A yes that is written while it becomes late is in force for nobody: there is no agreement until the store has it.
    if (isOurs && await hasToWait(request, name) && !mayPlay()) return say(503, LATER(name));
    if (isApi && request.method !== 'GET' && !isOurs) return new Response(null, { status: 403 });
    if (!isApi && (name !== 'POST /trial' || !isOurs)) return rest ? rest(request) : new Response(null, { status: 404 });
    let who: ReturnType<Accounts['who']>;
    try {
      who = accounts.who(incoming);
    } catch (error) {
      if (isHeld) return notWritten();
      throw error;
    }
    if (isApi && who && (request.method === 'GET' || request.method === 'HEAD') && !mayRead(who.session)) return new Response(null, { status: 429 });
    // The page of the trial has one limit for all who hold no device yet: they try its secret.
    if (request.method !== 'GET' && (who || !isApi) && !may(who?.session ?? '')) {
      if (no && mayTell('')) tell('too many noes');
      return new Response(null, { status: 429 });
    }
    if (!isApi) return rest ? handTo(rest) : new Response(null, { status: 404 });
    if (pathname.startsWith('/api/games/v1/')) return handTo((one) => accounts.router.fetch(one));
    if (!who) return new Response(null, { status: 401 });
    if (name === 'GET /api/games/play') return Response.json(rounds.calls(who.person));
    const { game, friend, room } = request.method === 'POST' ? await request.json().catch(() => null) as Record<string, unknown> | null ?? {} : {};
    // A refusal is always the same, and says nothing.
    if (pathname === '/api/games/play' && typeof game === 'string' && typeof friend === 'string') return Response.json(rounds.open(incoming, game, friend));
    if (pathname === '/api/games/play/renew' && typeof room === 'string') return Response.json(rounds.renew(incoming, room));
    if (pathname === '/api/games/play/leave' && typeof room === 'string') {
      rounds.leave(incoming, room);
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 404 });
  };

  const server = createServer({ headersTimeout: limits.headersMs, requestTimeout: limits.requestMs, connectionsCheckingInterval: 1000 }, (incoming, outgoing) => {
    void (async () => {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of incoming as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > BODY) return void outgoing.writeHead(413, { ...HEADERS, connection: 'close' }).end();
        chunks.push(chunk);
      }
      const response = await answer(incoming, Buffer.concat(chunks));
      const cookies = response.headers.getSetCookie(); // a sign-in gives two of them: the entries of the headers would keep the last one alone
      if (isOnLine && !cookies.every(isKept)) throw new Error('A cookie that others can have');
      outgoing.writeHead(response.status, { ...Object.fromEntries(response.headers), ...(cookies.length > 0 && { 'set-cookie': cookies }), ...HEADERS });
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    })().catch(() => {
      tell('request failed');
      if (!outgoing.headersSent) outgoing.writeHead(503, HEADERS);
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
    const isOurs = isReady() && incoming.url === '/rooms/ws' && incoming.headers.origin === origin;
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
    server, rounds, answer,
    /** To call when `isLate` has changed. */
    sayPlay,
    stop: () => new Promise<void>((done) => {
      isUp = false;
      rounds.stop();
      refusals.stop();
      server.close(() => done());
      setTimeout(() => server.closeAllConnections(), 200).unref(); // the ends leave first
    }),
  };
}

function requestOf(incoming: IncomingMessage, origin: string, body: Buffer): Request {
  const method = incoming.method ?? 'GET';
  const headers = new Headers();
  for (const name of ['cookie', 'content-type', 'origin']) if (typeof incoming.headers[name] === 'string') headers.set(name, incoming.headers[name]);
  return new Request(new URL(incoming.url ?? '/', origin), { method, headers, ...(body.length > 0 && method !== 'GET' && method !== 'HEAD' && { body: new Uint8Array(body) }) });
}
