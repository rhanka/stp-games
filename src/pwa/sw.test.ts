import { describe, expect, it, vi } from 'vitest';
import { writeServiceWorker, type FileSystem } from './plugin';
import template from './sw.js?raw';

type Files = Record<string, string>;
const bytes = (text: string) => new TextEncoder().encode(text);

const build: Files = {
  'index.html': '<script src="./assets/index-1.js">',
  'manifest.webmanifest': '{}',
  'assets/index-1.js': 'one',
  'assets/index-1.css': 'body {}',
  'icons/icon-192.png': 'png',
  'icons/deep/a b.svg': 'svg',
};

/** A build directory in memory. */
function memory(files: Files): FileSystem {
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

async function publish(source: Files, code = template): Promise<Files> {
  const files = { ...source };
  await writeServiceWorker(memory(files), code, 'dist');
  return files;
}

const listOf = (site: Files): [string, string][] => JSON.parse(/const FILES = (\[.*?\n\]);/s.exec(site['sw.js'])![1]);
const versionOf = (site: Files) => /const VERSION = '(.*?)';/.exec(site['sw.js'])![1];

class FakeCaches {
  stores = new Map<string, Map<string, Response>>();
  open = async (name: string) => {
    const store = this.stores.get(name) ?? new Map<string, Response>();
    this.stores.set(name, store);
    return {
      match: async (url: string) => store.get(url)?.clone(),
      put: async (url: string, response: Response) => void store.set(url, response),
    };
  };
  keys = async () => [...this.stores.keys()];
  delete = async (name: string) => this.stores.delete(name);
}

/** Runs the published worker as a browser would, for the site found at `base`. */
function start(site: Files, base: string, caches = new FakeCaches()) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const fetch = vi.fn(async (input: string | { url: string }, options?: { integrity?: string }) => {
    const path = decodeURI((typeof input === 'string' ? input : input.url).slice(base.length)) || 'index.html';
    if (!(path in site)) return new Response('', { status: 404 });
    if (options?.integrity) {
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(site[path])));
      if (options.integrity !== `sha256-${btoa(String.fromCharCode(...digest))}`) throw new TypeError('Failed integrity check');
    }
    return new Response(site[path]);
  });
  const self = {
    location: new URL('sw.js', base),
    registration: { unregister: vi.fn(async () => true) },
    skipWaiting: vi.fn(async () => {}),
    addEventListener: (type: string, listener: (event: unknown) => void) => (listeners[type] = listener),
  };
  new Function('self', 'caches', 'fetch', site['sw.js'])(self, caches, fetch);

  const run = async (type: string, event: object = {}) => {
    let work: unknown;
    listeners[type]({ ...event, waitUntil: (promise: unknown) => (work = promise) });
    await work;
  };
  /** The text of the answer, or null when the worker leaves the request to the browser. */
  const request = async (url: string, { mode = 'no-cors', method = 'GET' } = {}) => {
    let answer: Promise<Response> | null = null;
    listeners.fetch({ request: { url, mode, method }, respondWith: (promise: Promise<Response>) => (answer = promise) });
    return answer && (await (answer as Promise<Response>)).text();
  };
  return { self, caches, fetch, run, request };
}

describe('file list', () => {
  it('holds every published file, at any depth', async () => {
    const site = await publish({ ...build, 'assets/index-1.js.map': 'map', '.nojekyll': '', 'sw.js': 'previous' });
    expect(listOf(site).map(([path]) => path).sort()).toEqual([
      './', './assets/index-1.css', './assets/index-1.js', './icons/deep/a%20b.svg', './icons/icon-192.png', './manifest.webmanifest',
    ]);
  });

  it('leaves the ergonomics debugger out, and its request to the browser', async () => {
    const base = 'https://rhanka.github.io/stp-games/';
    const site = await publish({ ...build, 'assets/ergo-D_x-12ab.js': 'debugger' });
    expect(listOf(site)).toEqual(listOf(await publish(build)));
    const worker = start(site, base);
    await worker.run('install');
    expect(worker.fetch.mock.calls.filter(([url]) => String(url).includes('ergo'))).toEqual([]);
    expect(await worker.request(`${base}?debug=ergo`, { mode: 'navigate' })).toBe(build['index.html']);
    expect(await worker.request(`${base}assets/ergo-D_x-12ab.js`)).toBeNull();
  });

  it('refuses a directory without a page and a worker without its placeholders', async () => {
    await expect(publish({ 'a.js': '' })).rejects.toThrow('index.html');
    await expect(publish(build, '')).rejects.toThrow('__VERSION__');
  });
});

describe('version', () => {
  it('depends on the content alone', async () => {
    const version = versionOf(await publish(build));
    expect(version).toMatch(/^[0-9a-f]{12}$/);
    expect(versionOf(await publish(build))).toBe(version);
    expect(versionOf(await publish({ ...build, 'icons/icon-192.png': 'new' }))).not.toBe(version);
    expect(versionOf(await publish({ ...build, 'assets/new.js': '' }))).not.toBe(version);
    expect(versionOf(await publish(build, `${template}\n`))).not.toBe(version);
  });
});

describe.each(['https://rhanka.github.io/stp-games/', 'https://games.example/'])('worker at %s', (base) => {
  it('answers every file and the page without a connection', async () => {
    const worker = start(await publish(build), base);
    await worker.run('install');
    await worker.run('activate');
    worker.fetch.mockClear();

    for (const [path, content] of Object.entries(build)) expect(await worker.request(new URL(path, base).href)).toBe(content);
    for (const page of ['', '?source=home', 'index.html', '#/jeu/dames']) {
      expect(await worker.request(base + page, { mode: 'navigate' })).toBe(build['index.html']);
    }
    expect(worker.fetch).not.toHaveBeenCalled();
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
  });

  it('leaves other origins, other methods and unknown files to the browser', async () => {
    const worker = start(await publish(build), base);
    await worker.run('install');
    expect(await worker.request('https://elsewhere.example/assets/index-1.js')).toBeNull();
    expect(await worker.request(`${base}assets/index-1.js`, { method: 'POST' })).toBeNull();
    expect(await worker.request(`${base}unknown.js`)).toBeNull();
    expect(await worker.request(`${new URL(base).origin}/other-site/`, { mode: 'navigate' })).toBeNull();
  });

  it('keeps the old version until activation, then deletes only its own old caches', async () => {
    const first = start(await publish(build), base);
    await first.run('install');
    await first.run('activate');
    const others = [`stp-games ${base}preview/ 123`, 'another-site'];
    for (const name of others) await first.caches.open(name);
    const [old] = await first.caches.keys();

    const next = start(await publish({ ...build, 'assets/index-1.js': 'two' }), base, first.caches);
    await next.run('install');
    expect(await first.request(`${base}assets/index-1.js`)).toBe('one');
    expect(next.self.skipWaiting).not.toHaveBeenCalled();

    await next.run('activate');
    const names = await next.caches.keys();
    expect(names).not.toContain(old);
    expect(names).toEqual(expect.arrayContaining(others));
    expect(names).toHaveLength(others.length + 1);
    expect(await next.request(`${base}assets/index-1.js`)).toBe('two');
  });
});

describe('deployments', () => {
  const base = 'https://rhanka.github.io/stp-games/';

  it('applies an update only when asked', async () => {
    const worker = start(await publish(build), base);
    await worker.run('message', { data: 'something else' });
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
    await worker.run('message', { data: 'apply-update' });
    expect(worker.self.skipWaiting).toHaveBeenCalledOnce();
  });

  it('tells its version, unless it is retired', async () => {
    const site = await publish(build);
    const answer = vi.fn();
    await start(site, base).run('message', { data: 'version', ports: [{ postMessage: answer }] });
    expect(answer.mock.calls).toEqual([[versionOf(site)]]);
    const retired = template.replace('const RETIRED = false;', 'const RETIRED = true;');
    await start(await publish(build, retired), base).run('message', { data: 'version', ports: [{ postMessage: answer }] });
    expect(answer).toHaveBeenCalledOnce();
  });

  it('fails the install on a missing or stale file, then resumes it', async () => {
    const site = await publish(build);
    const script = site['assets/index-1.js'];
    const caches = new FakeCaches();
    delete site['assets/index-1.js'];
    await expect(start(site, base, caches).run('install')).rejects.toThrow('404');
    site['assets/index-1.js'] = 'from another deployment';
    await expect(start(site, base, caches).run('install')).rejects.toThrow('integrity');

    site['assets/index-1.js'] = script;
    const worker = start(site, base, caches);
    await worker.run('install');
    expect(worker.fetch).toHaveBeenCalledOnce();
    expect(await worker.request(`${base}assets/index-1.js`)).toBe('one');
  });

  it('goes back to the network when the browser has dropped the cache', async () => {
    const worker = start(await publish(build), base);
    expect(await worker.request(`${base}assets/index-1.js`)).toBe('one');
    expect(worker.fetch).toHaveBeenCalledOnce();
  });

  it('publishes the announcement of a new address as an ordinary update, which waits and plays offline', async () => {
    const first = start(await publish(build), base);
    await first.run('install');
    await first.run('activate');
    const moved = { ...build, 'index.html': '<script src="./assets/index-2.js">', 'assets/index-2.js': 'https://games.example/' };
    const worker = start(await publish(moved), base, first.caches);
    await worker.run('install');
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
    await worker.run('activate');
    expect(worker.self.registration.unregister).not.toHaveBeenCalled();
    worker.fetch.mockClear();
    expect(await worker.request(base, { mode: 'navigate' })).toBe(moved['index.html']);
    expect(await worker.request(`${base}assets/index-2.js`)).toBe('https://games.example/');
    expect(worker.fetch).not.toHaveBeenCalled();
  });

  it('removes itself when retired', async () => {
    const first = start(await publish(build), base);
    await first.run('install');
    const retired = template.replace('const RETIRED = false;', 'const RETIRED = true;');
    expect(retired).not.toBe(template);
    const worker = start(await publish(build, retired), base, first.caches);
    await worker.run('install');
    expect(worker.self.skipWaiting).toHaveBeenCalledOnce();
    await worker.run('activate');
    expect(await worker.caches.keys()).toEqual([]);
    expect(worker.self.registration.unregister).toHaveBeenCalledOnce();
    expect(await worker.request(base, { mode: 'navigate' })).toBeNull();
  });
});
