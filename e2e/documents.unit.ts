import { expect, test, vi } from 'vitest';
import { followDocuments } from './documents';

/** A page whose documents come when the test says so. */
function openPage() {
  let come = () => {};
  const answers: ((response: object | null | Promise<never>) => void)[] = [];
  const ask = () => new Promise<object | null>((resolve) => answers.push(resolve));
  const page = {
    address: 'about:blank',
    goto: ask as (address: string) => Promise<object | null>,
    reload: ask as () => Promise<object | null>,
    url: () => page.address,
    on: (_: string, run: () => void) => { come = run; },
    waitForLoadState: async () => {},
  };
  const documents = followDocuments(page as unknown as Parameters<typeof followDocuments>[0]);
  return {
    page,
    documents,
    /** A new document is shown. */
    show(address: string) {
      page.address = address;
      come();
    },
    /** The oldest call of the test ends: null when only the part after the # has changed. */
    answer: (response: object | null) => answers.shift()!(response),
    fail: () => answers.shift()!(Promise.reject(new Error('cut'))),
  };
}

test('the documents of the test are not those of the page, which are all told', async () => {
  const { page, documents, show, answer } = openPage();
  for (const ask of [() => page.goto('./'), () => page.reload()]) {
    const asked = ask();
    show('site');
    answer({});
    await asked;
  }
  expect(documents.alone).toEqual([]);
  show('site#round');
  expect(documents.alone).toEqual(['site#round']);
});

test('a reload of the page is told even while the test opens an address', async () => {
  const { page, documents, show, answer } = openPage();
  const full = page.goto('./');
  show('first');
  show('second');
  answer({});
  await full;
  expect(documents.alone).toEqual(['second']);
  const sameDocument = page.goto('./#/jeu/a');
  show('third');
  answer(null);
  await sameDocument;
  expect(documents.alone).toEqual(['second', 'third']);
});

test('the empty page that the test opens is its own, and nothing else that comes then', async () => {
  const { page, documents, show, answer } = openPage();
  for (const shown of ['about:blank', 'site']) {
    const asked = page.goto('about:blank');
    show(shown);
    answer(null);
    await asked;
  }
  expect(documents.alone).toEqual(['site']);
  show('about:blank');
  expect(documents.alone).toEqual(['site', 'about:blank']);
});

test.each(['goto', 'reload'] as const)('a %s that fails does not cover the next reload of the page', async (name) => {
  const { page, documents, show, fail } = openPage();
  const cut = page[name]('./');
  fail();
  await expect(cut).rejects.toThrow('cut');
  show('chrome-error://chromewebdata/'); // what the browser shows for the failure itself
  expect(documents.alone).toEqual([]);
  show('site');
  expect(documents.alone).toEqual(['site']);
});

test('a reload of the page that comes before the document of the test is told once, and nothing is told without one', async () => {
  const { page, documents, show, answer } = openPage();
  const full = page.goto('./');
  show('by itself');
  show('of the test');
  answer({});
  await full;
  expect(documents.alone).toHaveLength(1);
  const next = page.goto('./');
  show('of the test');
  answer({});
  await next;
  expect(documents.alone).toHaveLength(1);
});

test('what a time limit has cut opens nothing more, and its last document is waited for', async () => {
  const { page, documents, show, answer } = openPage();
  const cut = page.goto('./');
  let over = false;
  const end = documents.end().then(() => { over = true; });
  await new Promise((resolve) => setImmediate(resolve));
  expect(over).toBe(false);
  show('site');
  answer({});
  await Promise.all([cut, end]);
  expect(documents.alone).toEqual([]);
  await expect(page.goto('./')).rejects.toThrow('The test has ended');
  await expect(page.reload()).rejects.toThrow('The test has ended');
});

test('a measure that was cut is put down to the page only when a document comes, even a little later', async () => {
  vi.useFakeTimers();
  try {
    const { documents, show } = openPage();
    const nothing = documents.cut();
    await vi.runAllTimersAsync();
    expect(await nothing).toBe(false);
    const cut = documents.cut();
    show('site');
    expect(await cut).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    expect(await documents.cut()).toBe(true);
    expect(documents.alone).toEqual(['site']);
  } finally {
    vi.useRealTimers();
  }
});
