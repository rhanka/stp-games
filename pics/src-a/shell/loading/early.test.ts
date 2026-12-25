import { afterEach, expect, it, vi } from 'vitest';
import { stops } from '../../pwa/update';
import { prepareEarly, whenQuiet } from './early';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('waits for the end of the first load, then for a quiet moment', () => {
  const page = new EventTarget();
  const document = { readyState: 'interactive' };
  const idle: (() => void)[] = [];
  vi.stubGlobal('window', Object.assign(page, { requestIdleCallback: (run: () => void) => idle.push(run) }));
  vi.stubGlobal('document', document);
  const run = vi.fn();
  whenQuiet(run);
  expect(idle).toEqual([]);
  page.dispatchEvent(new Event('load'));
  expect(run).not.toHaveBeenCalled();
  idle[0]();
  expect(run).toHaveBeenCalledOnce();
  document.readyState = 'complete';
  whenQuiet(run);
  expect(idle).toHaveLength(2);
});

it('waits a little where the browser does not tell when it is quiet', () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', { readyState: 'complete' });
  const run = vi.fn();
  whenQuiet(run);
  expect(run).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(run).toHaveBeenCalledOnce();
});

it('does not wait for the end of a load that the page itself has cut', () => {
  const page = new EventTarget();
  const idle = vi.fn();
  vi.stubGlobal('window', Object.assign(page, { requestIdleCallback: idle }));
  vi.stubGlobal('document', { readyState: 'interactive' });
  whenQuiet(() => {});
  expect(idle).not.toHaveBeenCalled();
  stops.value++;
  expect(idle).toHaveBeenCalledOnce();
  page.dispatchEvent(new Event('load'));
  stops.value++;
  expect(idle).toHaveBeenCalledOnce();
});

const SOLID = 'https://games.example/assets/solid.js';
/** A page, with the links that it holds and a worker that answers it or not. */
function openPage(workers?: EventTarget & { controller: unknown }) {
  const links: { href: string; rel: string; onerror(): void }[] = [];
  const createElement = () => {
    const link = { remove: () => links.splice(links.indexOf(link), 1) } as unknown as (typeof links)[number];
    return link;
  };
  vi.stubGlobal('document', { createElement, head: { append: (link: (typeof links)[number]) => links.push(link) } });
  vi.stubGlobal('navigator', { serviceWorker: workers });
  return links;
}
const worker = (controller: unknown) => Object.assign(new EventTarget(), { controller });

it('has the browser read the files that came, and does nothing without them', async () => {
  const links = openPage(worker({}));
  await prepareEarly({ ensureEarly: async () => [] });
  expect(links).toEqual([]);
  await prepareEarly({ ensureEarly: async () => [SOLID] });
  expect(links).toMatchObject([{ rel: 'modulepreload', crossOrigin: '', href: SOLID }]);
});

it('does not download the part a second time while no worker answers the page', async () => {
  const none = openPage();
  await prepareEarly({ ensureEarly: async () => [SOLID] });
  expect(none).toEqual([]);
  const first = worker(null);
  const links = openPage(first);
  await prepareEarly({ ensureEarly: async () => [SOLID] });
  expect(links).toEqual([]);
  first.dispatchEvent(new Event('controllerchange')); // the end of the first install
  first.dispatchEvent(new Event('controllerchange'));
  expect(links).toMatchObject([{ href: SOLID }]);
});

it('has the part read again when the page itself has cut it, and only then', async () => {
  const links = openPage(worker({}));
  await prepareEarly({ ensureEarly: async () => [SOLID] });
  const [cut] = links;
  stops.value++;
  cut.onerror();
  expect(links).toMatchObject([{ href: SOLID }]);
  expect(links[0]).not.toBe(cut);
  links[0].onerror();
  expect(links).toEqual([]);
});
