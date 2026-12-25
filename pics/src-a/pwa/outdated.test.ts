import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import worker from './sw.js?raw';
import { isOutdated } from './outdated';
import { updateReady } from './update';

const page = (version?: string) => new Response(`<!doctype html><html><head>${version ? `<meta name="version" content="${version}">` : ''}</head></html>`);
const site = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
let own: { content: string } | null;
beforeEach(() => {
  own = { content: '8e8ab5d 1798136384' };
  site.mockReset();
  vi.stubGlobal('fetch', site);
  vi.stubGlobal('document', { querySelector: () => own });
});
afterEach(() => {
  updateReady.value = false;
  vi.unstubAllGlobals();
});

it('compares the version of the page with the one of the site, past every cache', async () => {
  site.mockResolvedValueOnce(page('8f8bd41 1798137504'));
  expect(await isOutdated()).toBe(true);
  site.mockResolvedValueOnce(page('8e8ab5d 1798136384'));
  expect(await isOutdated()).toBe(false);
  const [url, { cache }] = site.mock.calls[0];
  expect([url, cache]).toEqual(['./?version', 'no-store']);
  // The worker drops the search of a page that is opened, and of nothing else: this request is none of its files.
  expect(worker).toContain("if (request.mode === 'navigate') url.search = '';");
});

it('asks nobody when a new version is ready, or when the page has no version', async () => {
  updateReady.value = true;
  expect(await isOutdated()).toBe(true);
  updateReady.value = false;
  own = null;
  expect(await isOutdated()).toBe(false);
  expect(site).not.toHaveBeenCalled();
});

it('waits for the answer one second at most, also for its end', async () => {
  vi.useFakeTimers();
  try {
    const cut = (signal: AbortSignal) => new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason as Error)));
    site.mockImplementationOnce((_, { signal }) => cut(signal!));
    const asked = isOutdated();
    await vi.advanceTimersByTimeAsync(1000);
    expect(await asked).toBe(false);
    site.mockImplementationOnce(async (_, { signal }) => ({ ok: true, text: () => cut(signal!) }) as unknown as Response);
    const half = isOutdated();
    await vi.advanceTimersByTimeAsync(1000);
    expect(await half).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it('says no when nobody can tell', async () => {
  site.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  expect(await isOutdated()).toBe(false);
  site.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect(await isOutdated()).toBe(false);
  site.mockResolvedValueOnce(page());
  expect(await isOutdated()).toBe(false);
});
