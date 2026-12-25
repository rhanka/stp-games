// The page that closes the play between two devices: what each person reads and can press, and that nothing is done without a press.
import { h, render } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { all, click, installPage, one, page } from '../shell/testPage';

installPage();
const { StopPage, TOGETHER } = await import('./StopPage');
const { fr: texts } = await import('./stopTexts');
const root = page.root as unknown as Element;

const ID = 'a'.repeat(43);
const AT = new Date(2026, 11, 28, 14, 22).getTime();
const TOLD = { fr: 'Ce que vous faites ici est gardé.', en: 'What you do here is kept.' };
const OPEN = { id: ID, listed: true, stopped: false, cause: null, kept: false, waits: false, acts: [] as object[], told: TOLD };
const CLOSED = { ...OPEN, stopped: true, cause: 'stopped by a person', kept: true, acts: [{ at: AT, you: false, act: 'stop', why: 'unsaid' }] };
const json = (body: unknown, status = 200) => () => Response.json(body, { status });
const silent = (status: number) => () => new Response(null, { status });

let answers: { state: () => Response | Promise<Response>; stop: () => Response | Promise<Response>; open: () => Response | Promise<Response> };
let asked: string[];
beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  answers = { state: json(OPEN), stop: silent(404), open: silent(404) };
  vi.stubGlobal('location', { pathname: '/', hash: '#/arret' });
  vi.stubGlobal('fetch', (path: string, { method, signal }: RequestInit) => {
    asked.push(`${method} ${path}`);
    const gone = new Promise<Response>((_, no) => signal!.addEventListener('abort', () => no(new Error('aborted'))));
    return Promise.race([answers[method === 'GET' ? 'state' : path.endsWith('/stop') ? 'stop' : 'open'](), gone]);
  });
});
afterEach(() => {
  render(null, root);
  vi.useRealTimers();
});
/** The body of an answer is read by Node itself, which the clock of the test does not turn. */
const turn = setImmediate;
const settle = async (ms = 0) => {
  for (let i = 0; i < 6; i++) {
    await vi.advanceTimersByTimeAsync(i === 1 ? ms : 10);
    await new Promise((done) => { turn(done); });
  }
};
const show = async () => {
  render(h(StopPage, {}), root);
  await settle();
};
const text = () => page.root.textContent;
/** Those that do something, without the way back. */
const buttons = () => all('button').slice(1).map((button) => button.textContent);

it('asks for a sign-in first, that comes back to this page, and says nothing else', async () => {
  answers.state = silent(401);
  await show();
  expect(text()).toContain(texts.first);
  expect(all('a').map((link) => link.getAttribute('href'))).toEqual(['/auth/login?return_to=%2F%23%2Farret']);
  expect([buttons(), asked]).toEqual([[], ['GET /api/games/stop']]);
});

/** To close asks once, in the same place. */
const close = async () => {
  click(one('button', texts.close));
  await settle();
  click(one('button', texts.close));
};

it('asks whether it is so before it closes, in the same place, and a cancel changes nothing', async () => {
  await show();
  click(one('button', texts.close));
  await settle();
  expect([text().includes(texts.sure), page.focused?.textContent, buttons(), text().includes(texts.open)]).toEqual([true, texts.sure, [texts.close, texts.cancel], true]);
  await settle(6000); // what comes by itself does not take the question away
  expect(text()).toContain(texts.sure);
  click(one('button', texts.cancel));
  await settle();
  expect([text().includes(texts.sure), buttons(), asked.filter((one) => !one.startsWith('GET'))]).toEqual([false, [texts.close], []]);
  // Somebody else closes it meanwhile: the question is not the one of an opening.
  click(one('button', texts.close));
  await settle();
  answers.state = json(CLOSED);
  await settle(6000);
  expect([text().includes(texts.sure), buttons()]).toEqual([false, [texts.reopen]]);
});

it('closes once it is confirmed, never by itself, and says when it is kept', async () => {
  await show();
  await settle(30_000);
  expect([text().includes(texts.open), buttons(), asked.filter((one) => !one.startsWith('GET'))]).toEqual([true, [texts.close], []]);
  let give = () => {};
  answers.stop = () => new Promise((done) => { give = () => done(Response.json({ ...CLOSED, kept: false }, { status: 503 })); });
  answers.state = json({ ...CLOSED, kept: false });
  await close();
  await settle();
  expect(buttons()).toEqual([texts.loading]);
  click(all('button').at(-1)!); // again, while it is on its way
  give();
  await settle();
  expect(asked.filter((one) => !one.startsWith('GET'))).toEqual(['POST /api/games/stop']);
  expect([text().includes(texts.notKept), text().includes(texts.notOpened)]).toEqual([true, false]);
  answers.state = json(CLOSED);
  await settle(5000);
  expect(text()).toContain(texts.closed);
  expect(text()).not.toContain(texts.notKept);
});

it('says who has to come and until when, to the one who has said yes and to the other', async () => {
  answers.state = json(CLOSED);
  await show();
  expect([text().includes(texts.two), text().includes(texts.other.stop), buttons()]).toEqual([true, true, [texts.reopen]]);
  const waits = (you: boolean) => ({ ...CLOSED, waits: true, acts: [{ at: AT, you, act: 'first yes', why: 'unsaid' }, ...CLOSED.acts] });
  answers.open = json(waits(true), 202);
  answers.state = json(waits(true));
  click(one('button', texts.reopen));
  await settle();
  expect(TOGETHER).toBe(600_000);
  expect([text().includes(texts.yours('14:32')), buttons()]).toEqual([true, []]); // the same person twice opens nothing
  render(null, root);
  answers.state = json(waits(false));
  await show();
  expect([text().includes(texts.theirs('14:32')), buttons()]).toEqual([true, [texts.reopen]]);
  answers.open = json(CLOSED, 503);
  answers.state = json(CLOSED);
  click(one('button', texts.reopen));
  await settle();
  expect(text()).toContain(texts.notOpened);
});

it('asks to sign in again once the minute is over, and does not press in the place of the person', async () => {
  await show();
  answers.stop = silent(401);
  answers.state = silent(401);
  await close();
  await settle();
  expect([text().includes(texts.again), buttons(), all('a').length]).toEqual([true, [], 1]);
  await settle(60_000);
  expect(asked).toEqual(['GET /api/games/stop', 'POST /api/games/stop']);
});

it('gives their own number to whoever is not on the list, to be copied, and nothing to press on play', async () => {
  answers.state = json({ id: ID, listed: false });
  await show();
  expect([text().includes(ID), text().includes(texts.aloud), buttons(), text().includes(texts.open), text().includes(texts.closed)]).toEqual([true, true, [texts.copy], false, false]);
  expect(all('span').map((group) => group.textContent).filter((group) => /^a+$/.test(group)).map((group) => group.length)).toEqual([...Array(10).fill(4), 3]);
  const copied: string[] = [];
  vi.stubGlobal('navigator', { clipboard: { writeText: async (words: string) => void copied.push(words) } });
  click(one('button', texts.copy));
  await settle();
  expect([copied, text().includes(texts.copied)]).toEqual([[ID], true]);
  vi.stubGlobal('navigator', {}); // an older browser
  click(one('button', texts.copy));
  await settle();
  expect(text()).toContain(texts.notCopied);
});

it('lets a person close for good what a fault has closed, and does not offer to open it', async () => {
  answers.state = json({ ...OPEN, stopped: true, cause: 'the bucket lacks the last changes' });
  await show();
  expect([text().includes(texts.byItself), buttons()]).toEqual([true, [texts.close]]);
  render(null, root);
  answers.state = json({ ...OPEN, stopped: true, cause: 'the volume was lost, two people of GAMES_STOP_LIST have to open it' });
  await show();
  expect([text().includes(texts.lost), buttons()]).toEqual([true, [texts.reopen]]);
});

it('never says that it is open or closed when something else answers, or nothing', async () => {
  for (const state of [() => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }), silent(503), json({ listed: true }), () => new Promise<Response>(() => {}), () => Promise.reject(new TypeError('gone'))]) {
    answers.state = state;
    await show();
    await settle(9000);
    expect([text().includes(texts.failed), text().includes(texts.open), text().includes(texts.closed), buttons()]).toEqual([true, false, false, [texts.retry]]);
    render(null, root);
  }
});
