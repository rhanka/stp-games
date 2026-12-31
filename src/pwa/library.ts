// The games of this device: what is stored, downloads and removals. No component and no DOM here.
import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { shareOf } from '../core/shares';
import { gamesCache, keptMark, type Pack, type PackFile, type Share } from './pack';

/** Sizes are in bytes, once decompressed. */
export type PackState =
  /** `missing` is less than `total` after a download that was cut. */
  | { phase: 'absent'; missing: number }
  | { phase: 'loading'; done: number }
  | { phase: 'ready' }
  /**
   * `offline`: the server cannot be reached. `replaced`: it no longer has this file, or another one in its place, most likely
   * because it has a new version. `full`: no room left on the device.
   */
  | { phase: 'failed'; reason: 'offline' | 'replaced' | 'full'; missing: number };

/** The parts of the browser that the library uses, so that tests can replace them. */
export interface Device {
  /** Address of the page, without its hash. */
  base: string;
  fetch(url: string, init: RequestInit): Promise<Response>;
  /** Missing in some private windows. */
  caches?: Pick<CacheStorage, 'open' | 'match' | 'has'>;
  /** `navigator.storage`, missing in some browsers. */
  storage?: Partial<Pick<StorageManager, 'estimate' | 'persist'>>;
  /** How many times the page has cut its own downloads: see `stops` in update.ts. */
  stops?(): number;
}

/** Downloads at the same time. */
export const AT_ONCE = 4;
/** Without a byte for this long, in milliseconds, the connection counts as lost. */
export const SILENCE = 20_000;

/** The download stops for a reason that the player has to know. */
class Failure extends Error {
  constructor(readonly reason: 'offline' | 'replaced' | 'full') {
    super(reason);
  }
}
/** The connection is open but nothing comes. */
class Silence extends Error {}

const ALWAYS_READY: ReadonlySignal<PackState> = signal<PackState>({ phase: 'ready' });

interface Entry {
  pack: Pack;
  total: number;
  state: Signal<PackState>;
  /** The download under way. */
  work: { stop: AbortController; result: Promise<boolean> } | null;
}

/** The lists of files, in shares that the library asks for when it needs them. */
export interface Shares {
  files: readonly PackFile[];
  read(text: string): Pick<Share, 'packs' | 'early' | 'rest'>;
}

export type Library = ReturnType<typeof createLibrary>;

/** One file on its way, for all those that need it. */
interface Coming {
  stop: AbortController;
  received: number;
  /** Told about each part as it comes. */
  followers: Set<(count: number) => void>;
  /** Resolves once the file is checked and stored, or with why it could not be stored. */
  result: Promise<unknown>;
}

/** Without `open`, outside a build for instance, every game is ready. */
export function createLibrary() {
  let device: Device;
  const entries = signal<ReadonlyMap<string, Entry>>(new Map());
  let early: readonly PackFile[] = [];
  let shares: Shares | null = null;
  /** The shares on their way or here, by their place. */
  const asked = new Map<number, Promise<void>>();
  /** Those that are here. */
  const listed = signal<ReadonlySet<number>>(new Set());
  /** What is said of a game before its share is here. */
  const unlisted = new Map<string, Signal<PackState>>();
  /** Paths of the rest of the shell. */
  let shell: ReadonlySet<string> = new Set();
  /** By path. Two games, or a game and the page, can need the same file at the same time: it is asked for once. */
  const coming = new Map<string, Coming>();

  const sum = (files: readonly PackFile[]) => files.reduce((total, [, , size]) => total + size, 0);
  const address = (path: string) => new URL(path, device.base).href;

  function add(packs: readonly Pack[], more: readonly PackFile[], shellFiles: readonly PackFile[]) {
    shell = new Set([...shell, ...shellFiles.map(([path]) => path)]);
    const known = new Set(early.map(([path]) => path));
    early = [...early, ...more.filter(([path]) => !known.has(path))];
    entries.value = new Map([...entries.peek(), ...packs.map((pack) => {
      const total = sum(pack.files);
      return [pack.id, { pack, total, state: signal<PackState>({ phase: 'absent', missing: total }), work: null }] as const;
    })]);
  }

  const placeOf = (id: string) => shareOf(id.split('/')[0], shares!.files.length);
  const isListed = (id: string) => !shares || listed.value.has(placeOf(id));
  /** Asks for one share, once. A failure can be tried again. */
  function list(place: number): Promise<void> {
    const { files, read: readShare } = shares!;
    const run = async () => {
      const response = await insistOn(files[place], new AbortController().signal, () => {});
      const { packs, early: more, rest } = readShare(await response.text());
      add(packs, more, rest);
      listed.value = new Set([...listed.peek(), place]);
    };
    const work = asked.get(place) ?? run();
    asked.set(place, work);
    work.catch(() => asked.delete(place));
    return work;
  }
  const listOf = async (id: string) => {
    if (!isListed(id)) await list(placeOf(id));
  };
  /** Every share that comes. Those that do not are asked for again by the next look, or by the game that needs them. */
  const listAll = async () => void await Promise.allSettled((shares?.files ?? []).map((_, place) => list(place)));

  async function isStored([path]: PackFile): Promise<boolean> {
    try {
      return (await device.caches?.match(address(path), { ignoreVary: true })) !== undefined;
    } catch {
      return false;
    }
  }
  async function missingOf({ pack }: Entry): Promise<PackFile[]> {
    const stored = await Promise.all(pack.files.map(isStored));
    return pack.files.filter((_, index) => !stored[index]);
  }

  /** Reads one file and tells each part as it comes. Resolves with its content once checked. */
  async function read([path, integrity]: PackFile, stop: AbortSignal, onBytes: (count: number) => void): Promise<Response> {
    const attempt = new AbortController();
    let silent = false;
    const giveUp = () => {
      silent = true;
      attempt.abort();
    };
    let timer = setTimeout(giveUp, SILENCE);
    const abort = () => attempt.abort();
    stop.addEventListener('abort', abort);
    let received = 0;
    try {
      const response = await device.fetch(address(path), { cache: 'no-cache', signal: attempt.signal });
      if (response.status === 404 || response.status === 410) throw new Failure('replaced');
      if (!response.ok || !response.body) throw new Failure('offline');
      const parts: Uint8Array<ArrayBuffer>[] = [];
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        clearTimeout(timer);
        timer = setTimeout(giveUp, SILENCE);
        parts.push(value);
        received += value.length;
        onBytes(value.length);
      }
      const content = await new Blob(parts).arrayBuffer();
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', content));
      if (!`sha256-${btoa(String.fromCharCode(...digest))}`.startsWith(integrity)) throw new Failure('replaced');
      return new Response(content, { headers: { 'Content-Type': response.headers.get('Content-Type') ?? 'application/octet-stream' } });
    } catch (error) {
      onBytes(-received);
      if (error instanceof Failure || stop.aborted) throw error;
      throw silent ? new Silence() : new Failure('offline');
    } finally {
      clearTimeout(timer);
      stop.removeEventListener('abort', abort);
    }
  }

  /** Reads one file, once more after a silence, and again each time that the page itself has cut it. */
  async function insistOn(file: PackFile, stop: AbortSignal, onBytes: (count: number) => void): Promise<Response> {
    for (let silences = 0; ;) {
      const stops = device.stops?.();
      try {
        return await read(file, stop, onBytes);
      } catch (error) {
        if (stop.aborted) throw error;
        const cut = device.stops?.() !== stops;
        if (!cut && !(error instanceof Silence && ++silences === 1)) throw error;
      }
    }
  }

  /** Stores a checked file. Without storage, the game still works from the network. False: it is not kept, for a reason that the player need not know. */
  async function store(url: string, response: Response): Promise<boolean> {
    if (!device.caches) return false;
    try {
      await (await device.caches.open(gamesCache(device.base))).put(url, response);
      return true;
    } catch (error) {
      if (error instanceof Error && error.name === 'QuotaExceededError') throw new Failure('full');
      console.warn('This file is not kept on the device.', error);
      return false;
    }
  }

  /**
   * Asks for one file and stores it, or follows the request that is already under way. The last one that stops waiting ends the request.
   * Resolves with `false` or a `Failure` when the file has come but is not kept.
   */
  async function obtain(file: PackFile, stop: AbortSignal, onBytes: (count: number) => void): Promise<unknown> {
    const [path, , size] = file;
    let work = coming.get(path);
    if (!work) {
      const started: Coming = { stop: new AbortController(), received: 0, followers: new Set(), result: Promise.resolve() };
      const tell = (count: number) => {
        started.received += count;
        for (const follower of started.followers) follower(count);
      };
      const run = async () => {
        if (await isStored(file)) return tell(size); // it has just come for another one
        started.stop.signal.throwIfAborted();
        const response = await insistOn(file, started.stop.signal, tell);
        return store(address(path), response).catch((error: unknown) => error);
      };
      coming.set(path, started);
      started.result = run().finally(() => {
        if (coming.get(path) === started) coming.delete(path);
      });
      work = started;
    }
    const { followers, received, result, stop: end } = work;
    followers.add(onBytes);
    if (received > 0) onBytes(received);
    let leave = () => {};
    const left = new Promise<void>((resolve) => (leave = resolve));
    const onStop = () => {
      followers.delete(onBytes);
      if (followers.size > 0) return leave();
      if (coming.get(path)?.stop === end) coming.delete(path); // who asks now needs a new request
      end.abort();
    };
    if (stop.aborted) onStop();
    else stop.addEventListener('abort', onStop);
    try {
      return await Promise.race([result, left]);
    } finally {
      stop.removeEventListener('abort', onStop);
      followers.delete(onBytes);
    }
  }

  async function download(entry: Entry, stop: AbortSignal) {
    const { pack } = entry;
    const missing = await missingOf(entry);
    let done = entry.total - sum(missing);
    const onBytes = (count: number) => {
      done += count;
      if (!stop.aborted) entry.state.value = { phase: 'loading', done: Math.min(done, entry.total) };
    };
    onBytes(0);
    if (pack.large && missing.length > 0) {
      const { quota, usage } = (await device.storage?.estimate?.().catch(() => undefined)) ?? {};
      if (quota !== undefined && usage !== undefined && quota - usage < sum(missing)) throw new Failure('full');
      // Short of space, a browser deletes first the sites that did not ask.
      await device.storage?.persist?.().catch(() => false);
    }
    // The first failure stops the other files too, and everything has settled before the result is told.
    const halt = new AbortController();
    const onStop = () => halt.abort();
    stop.addEventListener('abort', onStop);
    const failures: unknown[] = [];
    let unstored = false;
    const get = async (file: PackFile) => {
      const refused = await obtain(file, halt.signal, onBytes);
      if (refused instanceof Failure && pack.large) throw refused; // a small game is played without being stored: the worker keeps it
      if (refused === false || refused instanceof Failure) unstored = true;
    };
    const queue = [...missing];
    const next = async () => {
      for (let file = queue.shift(); file && !halt.signal.aborted; file = queue.shift()) {
        try {
          await get(file);
        } catch (error) {
          failures.push(error);
          halt.abort();
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, next));
    stop.removeEventListener('abort', onStop);
    stop.throwIfAborted();
    if (failures.length > 0) throw failures[0];
    // The mark tells the worker to bring what is kept to the next version: never when a file is missing, which the worker would then ask for,
    // perhaps without a connection. A part is played without being stored, like a small game.
    if ((pack.large || pack.part) && !unstored) await store(keptMark(device.base, pack.id), new Response('')).catch((error: unknown) => {
      if (pack.large) throw error;
    });
  }

  /** The same with the share of the game first, which can be missing like any file of the game. */
  async function ensureUnlisted(id: string): Promise<boolean> {
    const state = library.state(id) as Signal<PackState>;
    state.value = { phase: 'loading', done: 0 };
    try {
      await listOf(id);
    } catch (error) {
      if (!(error instanceof Failure || error instanceof Silence)) console.error(error);
      state.value = { phase: 'failed', reason: error instanceof Failure ? error.reason : 'offline', missing: 0 };
      return false;
    }
    return library.ensure(id);
  }

  const library = {
    /** Takes the lists of files themselves, with those that the page wants early and those of the rest of the shell, and looks at what is stored. */
    async open(packs: readonly Pack[], given: Device, earlyFiles: readonly PackFile[] = [], shellFiles: readonly PackFile[] = []) {
      device = given;
      early = [];
      shell = new Set();
      entries.value = new Map();
      add(packs, earlyFiles, shellFiles);
      await library.look();
    },
    /** Takes the names of the shares of the lists. Nothing is asked for before a game needs its own, or before the first look. */
    openShares(given: Shares, on: Device) {
      device = on;
      shares = given;
    },
    /** There are lists, here or to come: this is a published site. */
    get hasLists() {
      return shares !== null || entries.value.size > 0;
    },

    /** Looks again at what is stored: the worker, another tab or the browser can have changed it. */
    async look() {
      await listAll();
      await Promise.all([...entries.peek().values()].map(async (entry) => {
        if (entry.work) return;
        const missing = sum(await missingOf(entry));
        // A failure stays until the next attempt.
        if (entry.work || (entry.state.peek().phase === 'failed' && missing > 0)) return;
        entry.state.value = missing === 0 ? { phase: 'ready' } : { phase: 'absent', missing };
      }));
    },

    state: (id: string): ReadonlySignal<PackState> => {
      const entry = entries.value.get(id);
      if (entry || isListed(id)) return entry?.state ?? ALWAYS_READY;
      if (!unlisted.has(id)) unlisted.set(id, signal<PackState>({ phase: 'absent', missing: 0 }));
      return unlisted.get(id)!;
    },
    /** Every file of the game, in bytes. */
    total: (id: string): number => entries.value.get(id)?.total ?? 0,
    isLarge: (id: string): boolean => entries.value.get(id)?.pack.large ?? false,
    /** Ids of the games of this size, without their parts. */
    ids: (large: boolean): string[] => [...entries.value.values()].filter(({ pack }) => !pack.part && (pack.large ?? false) === large).map(({ pack }) => pack.id),
    /** Bytes of all the small games. A file that several of them share counts once. The rest of the shell is in their lists, and belongs to the app: it does not count. */
    smallTotal: computed(() => {
      const files = new Map([...entries.value.values()].flatMap(({ pack }) => (pack.large || pack.part ? [] : pack.files.map((file) => [file[0], file[2]] as const))));
      return [...files].reduce((total, [path, size]) => (shell.has(path) ? total : total + size), 0);
    }),
    /** A download is under way: loading the page again would cut it. */
    busy: computed(() => [...entries.value.values()].some(({ state }) => state.value.phase === 'loading')),

    /** False too when nothing can be said of the game yet, for want of its share of the lists. */
    async isReady(id: string): Promise<boolean> {
      try {
        await listOf(id);
      } catch {
        return false;
      }
      const entry = entries.peek().get(id);
      return !entry || (await missingOf(entry)).length === 0;
    },

    /** Downloads what is missing. Two callers share one download. Never rejects: false when it failed or was stopped. */
    ensure(id: string): Promise<boolean> {
      const entry = entries.peek().get(id);
      if (!entry) return isListed(id) ? Promise.resolve(true) : ensureUnlisted(id);
      if (entry.work) return entry.work.result;
      const stop = new AbortController();
      const run = async () => {
        try {
          await download(entry, stop.signal);
          entry.state.value = { phase: 'ready' };
          return true;
        } catch (error) {
          const stopped = stop.signal.aborted;
          const missing = sum(await missingOf(entry));
          if (stopped) entry.state.value = { phase: 'absent', missing };
          else {
            if (!(error instanceof Failure || error instanceof Silence)) console.error(error);
            entry.state.value = { phase: 'failed', reason: error instanceof Failure ? error.reason : 'offline', missing };
          }
          return false;
        } finally {
          entry.work = null;
        }
      };
      entry.state.value = { phase: 'loading', done: 0 };
      const work = { stop, result: Promise.resolve(false) };
      entry.work = work;
      work.result = run();
      return work.result;
    },

    /**
     * Downloads the rest of the shell and the 3D part before any game needs them, unless they are there. Resolves with the addresses of its files, or with none when they
     * are not all on the device: nobody waits for it, and a game, which has the same files in its list, will ask again and say what is
     * wrong. It does not count as `busy`: a new version does not wait for it.
     */
    async ensureEarly(): Promise<string[]> {
      await listAll();
      const { signal: never } = new AbortController();
      await Promise.allSettled(early.map(async (file) => {
        if (!(await isStored(file))) await obtain(file, never, () => {});
      }));
      return (await Promise.all(early.map(isStored))).every(Boolean) ? early.map(([path]) => address(path)) : [];
    },

    /** Stops a download. What is already stored stays, for the next time. */
    async stop(id: string) {
      const work = entries.peek().get(id)?.work;
      work?.stop.abort();
      await work?.result;
    },

    /** Removes a large game from the device with its parts, except the files that another kept game needs. */
    async remove(id: string) {
      const entry = entries.peek().get(id);
      if (!entry || !device.caches) return;
      const removed = [entry, ...[...entries.peek().values()].filter(({ pack }) => pack.part && pack.id.startsWith(`${id}/`))];
      await Promise.all(removed.map(({ pack }) => library.stop(pack.id)));
      const cache = await device.caches.open(gamesCache(device.base));
      await Promise.all(removed.map(({ pack }) => cache.delete(keptMark(device.base, pack.id))));
      const needed = new Set<string>();
      for (const other of entries.peek().values()) {
        const { pack, work } = other;
        if (removed.includes(other) || !(pack.large || pack.part) || !(work || (await cache.match(keptMark(device.base, pack.id))))) continue;
        for (const [path] of pack.files) needed.add(path);
      }
      await Promise.all(removed.flatMap(({ pack }) => pack.files).filter(([path]) => !needed.has(path)).map(([path]) => cache.delete(address(path), { ignoreVary: true })));
      entry.state.value = { phase: 'absent', missing: sum(await missingOf(entry)) };
      await library.look();
    },
  };
  return library;
}

/** Reads artwork kept with a game pack. Its fallback remains available if the asset cannot come. */
export async function readPackAsset(url: string, signal: AbortSignal) {
  const reply = await fetch(url, { signal });
  if (!reply.ok || !reply.body) throw new Error('Asset unavailable');
  return reply;
}
