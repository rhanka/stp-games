import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import page from '../../index.html?raw';
import main from '../main.tsx?raw';
import start from '../start.ts?raw';
import source from './firstLoad.ts?raw';

const reload = vi.fn();
const asked = vi.fn<(address: string) => Promise<{ arrayBuffer(): Promise<null> }>>();
let state: { tries?: number } | null;
let dataset: { start?: string };
let sheet: { cssRules: object[] } | null;
let isWaiting: boolean;
const shown = vi.fn();
const anew = vi.fn();
const stop = vi.fn();
const heard = new Map<string, () => void>();

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  [state, dataset, sheet, isWaiting] = [null, {}, { cssRules: [{}] }, true];
  heard.clear();
  asked.mockResolvedValue({ arrayBuffer: () => Promise.resolve(null) });
  const style = { get sheet() { return sheet; }, getAttribute: (name: string) => (name === 'href' ? './a.css' : null), replaceWith: anew, cloneNode: vi.fn() };
  vi.stubGlobal('document', {
    documentElement: { dataset }, readyState: 'complete',
    getElementById: () => ({ get isConnected() { return isWaiting; }, setAttribute: shown, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} }),
    querySelectorAll: () => [style], querySelector: () => null,
  });
  vi.stubGlobal('history', { get state() { return state; }, replaceState: (next: typeof state) => { state = next; } });
  vi.stubGlobal('location', { href: 'https://games.example/#/jeu/dames', reload });
  vi.stubGlobal('navigator', { languages: ['fr-FR', 'en'] });
  vi.stubGlobal('stop', stop);
  vi.stubGlobal('fetch', asked);
  vi.stubGlobal('addEventListener', (name: string, listen: () => void) => heard.set(name, listen));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetAllMocks();
});
const load = () => import('./firstLoad');

it('leaves a page alone that has come, or whose first script is at work', async () => {
  dataset.start = 'run';
  await load();
  await vi.advanceTimersByTimeAsync(19_000);
  expect([asked.mock.calls, reload.mock.calls, shown.mock.calls]).toEqual([[], [], []]);
  isWaiting = false;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(shown).not.toHaveBeenCalled();
});

it.each([['its first script', () => {}], ['its style', () => { sheet = null; }], ['its style, given empty', () => { sheet = { cssRules: [] }; }]])('loads the page again once all its files answer: without %s', async (_, miss) => {
  miss();
  await load();
  await vi.advanceTimersByTimeAsync(499);
  expect(asked).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(asked.mock.calls.map(([address]) => address)).toEqual(['https://games.example/#/jeu/dames', './a.css']);
  expect([reload.mock.calls.length, state]).toEqual([1, { tries: 1 }]);
});

it('takes the word of the first script for a file that it asks for', async () => {
  dataset.start = 'run';
  await load();
  dataset.start = 'missed';
  heard.get('startmissed')!();
  heard.get('startmissed')!();
  await vi.advanceTimersByTimeAsync(500);
  expect(reload).toHaveBeenCalledTimes(1);
});

it('says at once that the page has a fault of its own, and never loads it again by itself', async () => {
  dataset.start = 'draw';
  await load();
  dataset.start = 'broken';
  heard.get('startmissed')!();
  expect(shown).toHaveBeenCalledWith('visibility', 'visible');
  await vi.advanceTimersByTimeAsync(600_000);
  expect([asked.mock.calls.length, reload.mock.calls.length]).toEqual([0, 0]);
});

it('never loads the page again without the network, and shows the notice after the last try', async () => {
  asked.mockRejectedValue(new TypeError('Failed to fetch'));
  await load();
  await vi.advanceTimersByTimeAsync(7499);
  expect(shown).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(shown).toHaveBeenCalledWith('visibility', 'visible');
  await vi.advanceTimersByTimeAsync(600_000);
  expect([asked.mock.calls.length, reload.mock.calls.length]).toEqual([3 * 2, 0]);
});

it('never loads a page again that is drawn: a round can be under way. It asks for its style alone', async () => {
  [sheet, isWaiting] = [null, false];
  anew.mockImplementation(() => { sheet = { cssRules: [{}] }; });
  await load();
  await vi.advanceTimersByTimeAsync(600_000);
  expect([anew.mock.calls.length, asked.mock.calls.length, reload.mock.calls.length]).toEqual([1, 2, 0]);
});

it('nor when the page is drawn while its files are asked for', async () => {
  asked.mockImplementation(() => { isWaiting = false; return Promise.resolve({ arrayBuffer: () => Promise.resolve(null) }); });
  await load();
  await vi.advanceTimersByTimeAsync(600_000);
  expect(reload).not.toHaveBeenCalled();
});

it('does not load the page again when the browser refuses to count, and shows the notice', async () => {
  vi.stubGlobal('history', { state: null, replaceState: () => { throw new DOMException('refused', 'SecurityError'); } });
  await load();
  await vi.advanceTimersByTimeAsync(600_000);
  expect([reload.mock.calls.length, shown.mock.calls.length > 0]).toEqual([0, true]);
});

it('goes on counting after a reload: three at the most', async () => {
  state = { tries: 3 };
  await load();
  await vi.advanceTimersByTimeAsync(600_000);
  expect(reload).not.toHaveBeenCalled();
  expect(shown).toHaveBeenCalled();
});

it('shows the notice after 20 s when nothing is refused and nothing comes', async () => {
  vi.stubGlobal('document', { ...document, readyState: 'interactive' });
  await load();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(shown).toHaveBeenCalledWith('visibility', 'visible');
  expect(stop).toHaveBeenCalledTimes(1); // or the page would be drawn without the style that is awaited
});

it('has its notice in index.html, hidden for 10 s, in both languages, with a link that needs no script', () => {
  const [notice] = /<svg id="notice"[\s\S]*<\/svg>/.exec(page)!;
  expect(notice).toMatch(/^<svg id="notice" visibility="hidden"/);
  expect(notice).toContain('<set attributeName="visibility" to="visible" begin="10s" fill="freeze" />');
  expect(notice).toMatch(/<g systemLanguage="fr, fr-FR[^"]*">\s*<text role="alert"[^>]*>La page a du mal à s’ouvrir\.[^]*<a href="">[^]*Réessayer[^]*<g>[^]*The page has trouble opening\.[^]*<a href="">[^]*Try again/);
});

it('needs no other file, and says nothing on the device', () => {
  expect(source).not.toMatch(/^import |import\(|localStorage|sessionStorage/m);
  expect(main).toMatch(/place\.replaceChildren\(\);\ntry {\n  render\(<Site \/>, place\);\n} catch \(error\) {\n  place\.replaceChildren\(notice\);\n  throw error;/);
  expect(start).toMatch(/dataset\.start = dataset\.start === 'draw' \? 'broken' : 'missed';[^\n]*\n  dispatchEvent\(new Event\('startmissed'\)\);/);
});
