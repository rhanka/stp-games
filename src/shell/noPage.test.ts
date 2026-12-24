import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import start from '../start.ts?raw';
import source from './noPage.ts?raw';
import { noPage, words } from './noPage';

interface Part { tag: string; children: Part[]; firstChild: Part | null; textContent: string; style: Record<string, string>; role?: string; press?: () => void; focus(): void }
const part = (tag: string): Part => {
  const self = {
    tag, children: [] as Part[], textContent: '', style: {}, get firstChild() { return self.children[0] ?? null; },
    focus: () => { focused = app.firstChild?.children.includes(self) ? self : null; },
    append: (...parts: Part[]) => void self.children.push(...parts),
    setAttribute(_: string, value: string) { (self as Part).role = value; },
    addEventListener(_: string, press: () => void) { (self as Part).press = press; },
  };
  return self;
};
let app: Part;
/** What has the focus, once it is in the page: before, a browser gives none. */
let focused: Part | null = null;
const reload = vi.fn();
beforeEach(() => {
  app = part('div');
  reload.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('document', { getElementById: () => app, createElement: part });
  vi.stubGlobal('location', { reload });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each(['fr', 'en'] as const)('says in one sentence that the page did not open, with a button that loads it again: %s', (language) => {
  noPage(language, new TypeError('Failed to fetch dynamically imported module'));
  const [line, button] = app.children[0].children;
  expect([line.tag, line.role, line.textContent]).toEqual(['p', 'alert', words[language].text]);
  expect([button.tag, button.textContent]).toEqual(['button', words[language].button]);
  expect(focused).toBe(button);
  expect(reload).not.toHaveBeenCalled(); // never by itself: it could go on without an end
  button.press!();
  expect(reload).toHaveBeenCalledOnce();
});

it('leaves a page that is already drawn alone', () => {
  app.children.push(part('main'));
  noPage('fr', new Error('late'));
  expect(app.children).toHaveLength(1);
});

it('needs no other file, and is told of the texts and of the page that do not come', () => {
  expect([...source.matchAll(/^import (?!type\b).*/gm)]).toEqual([]);
  expect(start).toMatch(/Promise\.all\(\[told, cards\]\)\.then\(\(\) => import\('\.\/main'\)\)\.catch\(/);
});
