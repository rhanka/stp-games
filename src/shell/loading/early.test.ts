import { afterEach, expect, it, vi } from 'vitest';
import { prepareScene, whenQuiet } from './early';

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

it('has the browser read the files that came, and does nothing without them', async () => {
  const append = vi.fn();
  vi.stubGlobal('document', { createElement: (name: string) => ({ name }), head: { append } });
  await prepareScene({ ensureScene: async () => [] });
  expect(append).not.toHaveBeenCalled();
  await prepareScene({ ensureScene: async () => ['https://games.example/assets/solid.js'] });
  expect(append.mock.calls).toEqual([[{ name: 'link', rel: 'modulepreload', crossOrigin: '', href: 'https://games.example/assets/solid.js' }]]);
});
