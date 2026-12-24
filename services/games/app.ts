// The service of the games: the accounts, the requests to play, and the door of the rooms. Who asks is read from the cookie alone, never from what the page says.
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { RoomCode } from '../../src/core/net/contract';
import { type Clock, pageClock } from '../../src/core/net/wire';
import type { Accounts } from './accounts';
import { createCount, createPace, LIMITS } from './limits';
import { createService } from '../../src/core/net/service';
import { createRefusals } from './refusals';
import { simulatedRooms } from './rooms';
import { createRounds, type Rounds } from './rounds';
import { createSigner } from './tickets';
import { accept } from './webSocket';

const BODY = 4096;
const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

const accountsCall = (name: string) => `POST /api/games/v1/${name}`;
/** A no and what closes. They have a limit of their own. */
const NO = new Set([...['connections/refuse', 'connections/cancel', 'devices/detach', 'session/end'].map(accountsCall), 'POST /api/games/play/leave']);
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
const LATER = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Not now</title><body><p>This was not taken: the service cannot keep it at the moment. Please try again in a few minutes.</p><p lang="fr">Ce n’est pas enregistré. Réessaie dans quelques minutes.</p><p><a href="/trial">Back</a></p>';
const KEPT = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Not yet</title><body><p>Your no is not written yet, but it counts: every round has ended. The service writes it by itself as soon as it can.</p><p lang="fr">Ton non n’est pas encore enregistré, mais il compte : toutes les parties sont arrêtées. Il sera enregistré tout seul dès que possible.</p><p><a href="/trial">Back</a></p>';

/** All that a journal can hold: these words, and nothing of a person, an address, a room or a ticket. */
export type Event = 'started' | 'stopped' | 'request failed' | 'copy failed' | 'every yes withdrawn' | 'base refused';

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
  /** Of the copies: what the base lacks, and that it lacks nothing more. */
  doubt?(): void;
  trust?(): void;
  /** Asked by the health address: an exception says no. */
  isWell?(): unknown;
  /** In the trial: the files of the site, which another server gives on line. */
  rest?(request: Request): Response | Promise<Response>;
}

/** A cookie that no script reads, that leaves on a safe connection alone, and that a page of another site does not send. */
export const isKept = (cookie: string): boolean => [/;\s*secure\s*(;|$)/i, /;\s*httponly\s*(;|$)/i, /;\s*samesite=(lax|strict)\s*(;|$)/i].every((one) => one.test(cookie));

export function createApp({ accounts, trial = false, codes, rules, origin, tell, clock = pageClock, limits: own, isLate = () => false, doubt = () => {}, trust = () => {}, isWell, rest }: AppInit): { server: Server; rounds: Rounds; stop(): Promise<void> } {
  if (accounts.madeUp && !trial) throw new Error('These people are made up: only a trial starts with them');
  const isOnLine = !trial || origin.startsWith('https:');
  const limits = { ...LIMITS, ...own };
  const mayWrite = createPace(clock, limits.writes, limits.writeMs);
  const mayRefuse = createPace(clock, limits.refusals, limits.refusalMs);
  const mayErase = createPace(clock, limits.erasures, limits.erasureMs);
  const count = createCount((session) => (session === '' ? limits.ofNobody : limits.ofSession));
  const signer = createSigner();
  const bytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));
  const rooms = simulatedRooms(createService({ codes, rules, read: signer.read, clock, bytes }));
  const refusals = createRefusals({ clock, doubt, trust, changed: () => rounds.changed() });
  const rounds: Rounds = createRounds({ accounts: { ...accounts, isLive: (session) => accounts.isLive(session), agreement: (one, two) => (isLate() || refusals.isShut() ? undefined : accounts.agreement(one, two)) }, rooms, games: Object.keys(codes), sign: signer.sign, clock, bytes });

  const answer = async (incoming: IncomingMessage, sent: Buffer): Promise<Response> => {
    const request = requestOf(incoming, origin, sent);
    const { pathname } = new URL(request.url);
    if (pathname === '/healthz') {
      isWell?.();
      return new Response('ok');
    }
    const isOurs = incoming.headers.origin === origin;
    const name = `${request.method} ${pathname}`;
    const no = await isNo(request, name);
    const may = name === ERASE ? mayErase : no ? mayRefuse : mayWrite;
    /** A no is kept until it is written. An erasure is not: it holds the code of the parent. */
    const handTo = async (to: (request: Request) => Response | Promise<Response>): Promise<Response> => {
      if (!no && name !== ERASE) return to(request);
      const own = request.clone();
      const key = no ? [incoming.headers.cookie, name, await request.clone().text()].join('\n') : null;
      const response = await refusals.send(key, () => to(own.clone()));
      if (response) return response;
      tell('request failed');
      return new Response(no ? KEPT : null, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
    };
    // The store is asked last, right before the request goes on. A yes that is written while it becomes late is in force for nobody: there is no agreement until the store has it.
    if (isOurs && await hasToWait(request, name) && (isLate() || refusals.isShut())) return new Response(LATER, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (!pathname.startsWith('/api/games/')) return rest ? handTo(rest) : new Response(null, { status: 404 });
    if (request.method !== 'GET' && !isOurs) return new Response(null, { status: 403 });
    const who = accounts.who(incoming);
    if (request.method !== 'GET' && who && !may(who.session)) return new Response(null, { status: 429 });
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
    const isOurs = incoming.url === '/rooms/ws' && incoming.headers.origin === origin;
    const release = isOurs ? count(sessionOf(incoming)) : null;
    if (release) socket.on('close', release);
    if (!release || !accept(incoming, socket, early, (link) => rounds.attach(incoming, link))) socket.end('HTTP/1.1 403 Forbidden\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n');
  });
  server.on('listening', () => tell('started'));

  return {
    server, rounds,
    stop: () => new Promise((done) => {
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
