/** A published site, its server, the caches and the workers of a browser, in memory: just enough for the unit tests. */
import { vi } from 'vitest';
import type { Language } from '../core/i18n';
import { type PackFile, readShare, readShares, type Share } from './pack';
import type { GameWeight } from './packs';
import { writePacks, writeServiceWorker, type FileSystem } from './plugin';
import template from './sw.js?raw';

export { template };
export type Files = Record<string, string>;
const bytes = (text: string) => new TextEncoder().encode(text);

/** A build directory in memory. */
export function memory(files: Files): FileSystem {
  const read = (path: string) => path.replace(/^dist\//, '');
  return {
    readdir: async (path) => {
      const prefix = read(path);
      const names = new Set(Object.keys(files).filter((file) => file.startsWith(prefix)).map((file) => file.slice(prefix.length).split('/')[0]));
      return [...names].map((name) => ({ name, isDirectory: () => !(prefix + name in files) }));
    },
    readFile: async (path) => bytes(files[read(path)]),
    writeFile: async (path, data) => void (files[read(path)] = data),
  };
}

/** The files of each game, beside those of the page. A part is `<game>/<value>`. */
export type Games = Record<string, { weight?: GameWeight['weight']; files: string[] }>;

export async function publish(source: Files, code = template, games: Games = {}, later: readonly string[] = []): Promise<Files> {
  const files = { ...source };
  const list = Object.entries(games).map(([id, { weight }]) => ({ id, weight }));
  const { packs } = list.length > 0 ? await writePacks(memory(files), 'dist', list, new Map(Object.entries(games).map(([id, game]) => [id, game.files]))) : { packs: [] };
  await writeServiceWorker(memory(files), code, 'dist', packs, later);
  return files;
}

/** The shares of the lists of files that the page of this site names, as the library takes them. */
export const sharesOf = (site: Files): PackFile[] => readShares(/<meta name="packs" content="([^"]*)">/.exec(site['index.html'])?.[1]) ?? [];
/** What all these shares say. */
export function readSite(site: Files, language?: Language): Share {
  const shares = sharesOf(site).map(([path]) => readShare(site[path.replace('./', '')], language));
  const all = <T>(of: (share: Share) => T[]) => shares.flatMap(of);
  return { packs: all(({ packs }) => packs).sort((a, b) => (a.id < b.id ? -1 : 1)), early: all(({ early }) => early), scene: all(({ scene }) => scene), rest: all(({ rest }) => rest), own: all(({ own }) => own) };
}

export class FakeCaches {
  stores = new Map<string, Map<string, Response>>();
  /** Makes the next writes fail with this error. */
  refuse: Error | null = null;
  open = async (name: string) => {
    if (!this.stores.has(name)) this.stores.set(name, new Map());
    const store = this.stores.get(name)!;
    const address = (request: string | { url: string }) => (typeof request === 'string' ? request : request.url);
    return {
      match: async (request: string | { url: string }) => store.get(address(request))?.clone(),
      put: async (url: string, response: Response) => {
        if (this.refuse) throw this.refuse;
        const body = await response.arrayBuffer(); // as a browser does: a body that fails is not stored
        store.set(url, new Response(body, { headers: response.headers }));
      },
      keys: async () => [...store.keys()].map((url) => ({ url })),
      delete: async (request: string | { url: string }) => store.delete(address(request)),
    };
  };
  has = async (name: string) => this.stores.has(name);
  keys = async () => [...this.stores.keys()];
  delete = async (name: string) => this.stores.delete(name);
  match = async (url: string) => [...this.stores.values()].find((store) => store.has(url))?.get(url)?.clone();
  /** The addresses stored in the caches whose name ends like this, relative to `base`. */
  paths(base: string, end = '') {
    return [...this.stores].filter(([name]) => name.endsWith(end)).flatMap(([, store]) => [...store.keys()]).map((url) => url.slice(base.length)).sort();
  }
}

/** What the server answers for the files of `site` under `base`. An `integrity` is checked as a browser does. */
export function serve(site: Files, base: string) {
  return vi.fn(async (input: string | { url: string }, options?: { integrity?: string }) => {
    const path = decodeURI((typeof input === 'string' ? input : input.url).slice(base.length)) || 'index.html';
    if (!(path in site)) return new Response('', { status: 404 });
    if (options?.integrity) {
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(site[path])));
      if (options.integrity !== `sha256-${btoa(String.fromCharCode(...digest))}`) throw new TypeError('Failed integrity check');
    }
    return new Response(site[path]);
  });
}

export interface FakeWindow {
  id: string;
  url: string;
}

/**
 * Runs the worker published in `site` as a browser would, for the address `base`. `windows` are the open pages of the origin, and
 * `server` the files that the server has now, when they are no longer those of `site`.
 */
export function start(site: Files, base: string, caches = new FakeCaches(), windows: FakeWindow[] = [], server = site) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const fetch = serve(server, base);
  const self = {
    location: new URL('sw.js', base),
    registration: { unregister: vi.fn(async () => true), installing: null as unknown, waiting: null as unknown },
    clients: { claim: vi.fn(async () => {}), matchAll: vi.fn(async () => [...windows]) },
    skipWaiting: vi.fn(async () => {}),
    addEventListener: (type: string, listener: (event: unknown) => void) => (listeners[type] = listener),
  };
  new Function('self', 'caches', 'fetch', site['sw.js'])(self, caches, fetch);

  const run = async (type: string, event: object = {}) => {
    let work: unknown;
    listeners[type]({ ...event, waitUntil: (promise: unknown) => (work = promise) });
    await work;
  };
  /** The answer, or null when the worker leaves the request to the browser. */
  const respond = async (url: string, { mode = 'no-cors', method = 'GET' } = {}) => {
    let answer: Promise<Response> | null = null;
    let work: Promise<unknown> | undefined;
    listeners.fetch({
      request: { url, mode, method },
      respondWith: (promise: Promise<Response>) => (answer = promise),
      waitUntil: (promise: Promise<unknown>) => (work = promise),
    });
    await work;
    return answer as Promise<Response> | null;
  };
  /** The text of the answer, or null. */
  const request = async (url: string, options?: { mode?: string; method?: string }) => (await respond(url, options))?.text() ?? null;
  return { self, caches, fetch, run, request, respond };
}
