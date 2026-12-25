// The pages around a round between two devices: what is read, and what is never shown. The board itself is seen in a browser.
import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameInstance, GameModule } from '../core/contract';
import type { Session } from '../core/session';
import { all, click, installPage, one, page, submit } from '../shell/testPage';
import { online } from '../games/aligne-4/online';
import { room } from '../games/aligne-4/online/room';
import { createSeat } from '../games/aligne-4/online/seat';
import type { DuoRound, Standing } from './game';
import type { Contact, Person } from './accounts';
import { type Players, type Shut, takePlace } from './players';
import { playersOn } from './service';
import type { Screens } from './screens';
import { createDuo } from './trial/testDuo';

installPage();
const { DuoPage } = await import('./DuoPage');
const { fr: texts } = await import('./texts');
const root = page.root as unknown as Element;

const FOX: Person = { id: 'secret-1', nickname: [0, 0], kind: 'child' };
const PANDA: Contact = { id: 'secret-2', nickname: [1, 1], kind: 'child', state: 'yes' };
const module: GameModule = {
  meta: { id: 'aligne-4', title: 'Aligne 4', summary: '', learning: '', rules: [], players: 2, view: { width: 1, height: 1 } },
  create() { throw new Error('No round here'); },
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  render(null, root);
  vi.useRealTimers();
});

/** Lets the answers arrive, and the page follow. */
const settle = async (ms = 0) => {
  for (let i = 0; i < 4; i++) await vi.advanceTimersByTimeAsync(i === 0 ? ms : 50);
};

async function open({ me = FOX, friends = [PANDA], answer = async () => 'yes', renew = async () => null, own = module, screens }: { renew?: () => Promise<unknown>; own?: GameModule; screens?: () => Promise<Screens>; me?: unknown; friends?: readonly unknown[]; answer?: () => Promise<unknown> } = {}) {
  let tell = (_: unknown, _shut?: Shut | null) => {};
  let session: Session | null = null;
  const asked: unknown[] = [];
  const cancelled: string[] = [];
  const left = vi.fn();
  const state = signal<'opening' | 'open' | 'closed'>('opening');
  const closing = signal<'over' | 'refused' | 'failed' | null>(null);
  const standing = signal<Standing | null>(null);
  const round: DuoRound = { module: own, state, closing, standing, follow: (own) => { session = own; return () => {}; }, again: vi.fn(), here() {}, retry: vi.fn(), leave: vi.fn(), close: vi.fn() };
  const players = {
    me: async () => (typeof me === 'function' ? me() : me),
    follow(next: typeof tell) {
      tell = next;
      next(friends);
      return () => {};
    },
    ask: async (nickname: unknown) => void asked.push(nickname),
    cancel: async (id: string) => void cancelled.push(id),
    mayPlay: answer,
    open: async () => ({ lasts: 60_000, connect() { throw new Error('No network'); }, renew, leave: left }),
  } as unknown as Players;
  const onAlone = vi.fn();
  const onLeave = vi.fn();
  render(h(DuoPage, { module, view: '3d', onView() {}, onLeave, onAlone, game: { start: () => round }, players, screens }), root);
  await settle();
  return { session: () => session!, tell: (next: readonly Contact[] | undefined, shut?: Shut | null) => tell(next, shut), asked, cancelled, onAlone, onLeave, left, state, closing, standing, round };
}
const text = () => page.root.textContent;

it('shows nicknames alone, never what else is known of a person', async () => {
  await open({ friends: [PANDA, { ...PANDA, id: 'x', nickname: 'zoe@example.org' }, { ...PANDA, id: 'y', nickname: [2, 2], age: 9, name: 'Max', email: 'max@example.org' }] });
  expect(text()).toContain('Renard bleu');
  expect(all('strong').map((name) => name.textContent)).toEqual(['Panda vert', 'Lapin rouge']);
  for (const hidden of ['@', 'example', 'secret', 'child', 'Max']) expect(text()).not.toContain(hidden);
});

describe('the screens of the accounts', () => {
  const ADULT = { ...FOX, kind: 'adult' };
  const names = [texts.screens.device, texts.screens.join, texts.screens.family];
  const offered = () => all('button').map((button) => button.textContent).filter((name) => names.includes(name));

  it.each<[string, unknown, string[]]>([['nobody', null, [texts.screens.device, texts.screens.join]], ['a child', FOX, []], ['an adult', ADULT, [texts.screens.family]]])('are offered to %s, once they exist', async (_, me, buttons) => {
    const load = vi.fn();
    await open({ me, screens: load });
    expect(offered()).toEqual(buttons);
    expect(load).not.toHaveBeenCalled(); // only when asked
    render(null, root);
    await open({ me });
    expect(offered()).toEqual([]);
  });

  it('fill the page, stop on the way back, and the page then asks who holds this device', async () => {
    let me: unknown = null;
    const stop = vi.fn();
    const show = vi.fn(() => stop);
    await open({ me: () => me, screens: async () => ({ open: show }) });
    click(one('button', texts.screens.device));
    await settle();
    expect(show.mock.calls.map((of: unknown[]) => of[1])).toEqual(['device']);
    expect(stop).not.toHaveBeenCalled();
    me = FOX;
    click(one('button', texts.back));
    await settle();
    expect(stop).toHaveBeenCalledOnce();
    expect(text()).toContain('Renard bleu');
    expect(offered()).toEqual([]);
  });

  it('say that they have not come, and try again; one that comes after the way back opens nothing', async () => {
    const show = vi.fn();
    let fails = true;
    let come = () => {};
    await open({ me: ADULT, screens: () => (fails ? Promise.reject(new Error('gone')) : new Promise((done) => { come = () => done({ open: show }); })) });
    click(one('button', texts.screens.family));
    await settle(10_000);
    expect(text()).toContain(texts.notLoaded);
    fails = false;
    click(one('button', texts.retry));
    await settle();
    click(one('button', texts.back));
    await settle();
    come();
    await settle();
    expect(show).not.toHaveBeenCalled();
    click(one('button', texts.screens.family));
    await settle();
    come();
    await settle();
    expect(show).toHaveBeenCalledOnce();
  });
});

it('says to a child who has asked that an adult has to say yes, with a way back and the computer', async () => {
  const { tell, asked, cancelled, onAlone } = await open({ friends: [] });
  submit();
  await settle();
  expect(asked).toEqual([[0, 0]]);
  tell([{ id: 'z', nickname: [2, 2], kind: 'child', state: 'waiting' }]);
  await settle();
  expect(one('li').textContent).toContain('Lapin rouge');
  expect(one('li').textContent).toContain('Demande envoyée. Un adulte doit dire oui.');
  click(one('button', texts.meanwhile));
  expect(onAlone).toHaveBeenCalledOnce();
  click(one('button', texts.cancel));
  expect(cancelled).toEqual(['z']);
});

it('has no field where a text can be written: a nickname is chosen in two closed lists', async () => {
  await open();
  expect([...all('input'), ...all('textarea')]).toEqual([]);
  expect(all('select').map((list) => all('option', list).length)).toEqual([24, 20]);
});

it.each<[string, () => Promise<unknown>]>([
  ['no', async () => 'no'], ['nothing', () => new Promise(() => {})], ['a word that it does not know', async () => 'maybe'], ['a failure', () => Promise.reject(new Error('gone'))],
])('says the same refusal, without a reason, after %s', async (_, answer) => {
  await open({ answer });
  click(all('button', one('li'))[0]);
  await settle(10_000);
  expect(all('p').map((line) => line.textContent)).toEqual(['Tu ne peux pas jouer avec Panda vert pour le moment.']);
});

it.each(['over', 'refused', 'failed'] as const)('says the same words for every end that the board has not decided: %s', async (why) => {
  const { state, closing, standing } = await open();
  click(all('button', one('li'))[0]);
  await settle();
  standing.value = { other: 'waiting', ended: false, again: { mine: false, theirs: false } };
  await settle();
  expect(text()).toContain('On attend Panda vert.');
  closing.value = why;
  state.value = 'closed';
  await settle();
  expect(all('p').map((line) => line.textContent)).toEqual(['La partie est terminée.']);
});

it('leaves the round when the player goes back, and no longer calls the friend', async () => {
  const { left, round } = await open();
  click(all('button', one('li'))[0]);
  await settle();
  click(one('button', texts.stopWaiting));
  await settle();
  expect(round.leave).toHaveBeenCalledOnce();
  expect(left).toHaveBeenCalledOnce();
  expect(text()).toContain(texts.friends);
});

it.each([null, { ...FOX, kind: undefined }, { ...FOX, kind: 'parent' }, { ...FOX, id: 7 }, { ...FOX, nickname: 'Max' }])('knows no account in %j: it sends to an adult, and leaves the computer to play with', async (me) => {
  const { onAlone } = await open({ me });
  expect(text()).toContain(texts.noAccount);
  expect(all('form')).toEqual([]);
  click(one('button', texts.alone));
  expect(onAlone).toHaveBeenCalledOnce();
});

it('sends nothing for a choice that is not in the lists, and names nobody', async () => {
  const { asked } = await open();
  const list = all('select')[0] as unknown as { value: string; dispatchEvent(event: Event): void };
  list.value = '99';
  list.dispatchEvent(new Event('change'));
  await settle();
  submit();
  await settle();
  expect(asked).toEqual([]);
  expect(text()).toContain(texts.notSent);
  expect(text()).not.toContain('null');
});

it('keeps the round of a page that goes without a word of its player: only a button leaves', async () => {
  const { round, left } = await open();
  click(all('button', one('li'))[0]);
  await settle();
  render(null, root);
  await settle();
  expect(round.close).toHaveBeenCalledOnce();
  expect(round.leave).not.toHaveBeenCalled();
  expect(left).not.toHaveBeenCalled();
});

describe('when nobody can play with a friend', () => {
  const playing = () => all('button', one('li'))[0] as unknown as HTMLButtonElement;

  it.each(['closed', 'away'] as const)('says it above the friends, who stay, and plays again as soon as it can (%s)', async (why) => {
    const { tell, onAlone } = await open();
    expect(playing().disabled).not.toBe(true);
    tell(undefined, why);
    await settle();
    expect(text()).toContain(texts.shut[why]);
    expect([text().includes('Panda vert'), text().includes(texts.none), text().includes(texts.noAccount), playing().disabled]).toEqual([true, false, false, true]);
    click(one('button', texts.alone));
    expect(onAlone).toHaveBeenCalledOnce();
    tell([PANDA], null);
    await settle();
    expect([text().includes(texts.shut[why]), playing().disabled]).toEqual([false, false]);
  });

  it('says it in the place of a refusal', async () => {
    const { tell } = await open({ answer: async () => 'no' });
    click(all('button', one('li'))[0]);
    await settle();
    expect(text()).toContain(texts.refused('Panda vert'));
    tell(undefined, 'away');
    await settle();
    expect(all('p').map((line) => line.textContent)).toEqual([texts.shut.away]);
  });

  /** The whole page over the network, which this answers for. */
  const over = async (answer: (path: string) => Response | Promise<Response>) => {
    const players = playersOn({ rules: '', fetch: async (path) => answer(String(path)), open: () => { throw new Error('No connection expected'); } });
    render(h(DuoPage, { module, view: '3d', onView() {}, onLeave() {}, onAlone() {}, game: { start() { throw new Error('No round here'); } }, players, screens: vi.fn() }), root);
    await settle();
  };
  const well = (path: string) => (path.endsWith('/me') ? Response.json(FOX) : path.endsWith('/friends') ? Response.json([PANDA]) : Response.json({}));
  const html = (status: number) => new Response('<!doctype html><title>Proxy</title>', { status, headers: { 'content-type': 'text/html' } });
  const CUTS: [string, () => Response | Promise<Response>, number][] = [
    ['503 without a body', () => new Response(null, { status: 503 }), 0], ['503 with a page of the proxy', () => html(503), 0], ['404 of the proxy', () => html(404), 0],
    ['the page of the site', () => html(200), 0], ['a refused connection', () => Promise.reject(new TypeError('No network')), 0], ['no answer at all', () => new Promise(() => {}), 8000],
  ];

  it.each(CUTS)('never asks for an account nor waits for ever: %s', async (_, cut, ms) => {
    let answer: (path: string) => Response | Promise<Response> = cut;
    await over((path) => answer(path));
    await settle(ms);
    expect([text().includes(texts.shut.away), text().includes(texts.noAccount), text().includes(texts.loading), all('button').some((button) => button.textContent === texts.screens.join)]).toEqual([true, false, false, false]);
    answer = well;
    await settle(12_000); // by itself
    await settle();
    expect([text().includes('Renard bleu'), text().includes('Panda vert'), text().includes(texts.shut.away)]).toEqual([true, true, false]);
    // Cut again, with the page open.
    answer = cut;
    await settle(3500 + ms);
    expect([text().includes('Panda vert'), text().includes(texts.none), text().includes(texts.shut.away)]).toEqual([true, false, true]);
    answer = well;
    click(one('button', texts.retry));
    await settle();
    expect(text()).not.toContain(texts.shut.away);
  });

  it.each(CUTS)('takes it for no answer about the round either: %s', async (_, cut, ms) => {
    let answer: (path: string) => Response | Promise<Response> = (path) => (path.endsWith('/play') ? Response.json({ room: 'r', lasts: 60_000 }) : Response.json(60_000));
    let signal: AbortSignal | null | undefined;
    const players = playersOn({ rules: '', fetch: async (path, init) => { signal = init?.signal; return answer(String(path)); }, open: () => { throw new Error('No connection expected'); } });
    const place = (await players.open('aligne-4', 'x'))!;
    expect(await place.renew()).toBe(60_000);
    answer = cut;
    let said = 'nothing';
    void place.renew().then(() => { said = 'an answer'; }, () => { said = 'a failure'; });
    await settle(ms);
    expect([said, signal!.aborted]).toEqual([ms > 0 ? 'nothing' : 'a failure', ms > 0]); // this stand-in does not hear that it is given up: a browser does
    answer = () => new Response(null, { status: 404 });
    expect(await place.renew()).toBe(null);
  });

  it('knows a device that nobody holds, and a stop that the service tells', async () => {
    await over(() => new Response(null, { status: 401 }));
    expect([text().includes(texts.noAccount), text().includes(texts.shut.away)]).toEqual([true, false]);
    render(null, root);
    await over((path) => {
      const response = well(path);
      response.headers.set('x-play', 'closed');
      return response;
    });
    expect([text().includes(texts.shut.closed), text().includes('Panda vert'), playing().disabled]).toEqual([true, true, true]);
  });

  it.each([true, false])('says it over the end of a round, and « La partie est terminée. » only once the service has said so (the round goes on: %s)', async (goesOn) => {
    let renew = (): Promise<unknown> => Promise.reject(new Error('503'));
    const outcome = signal({ result: 'won' as const, message: 'Bravo.' });
    const own: GameModule = { ...module, create: () => ({ status: signal(''), score: signal(null), outcome, input() {}, update() {}, render() {}, dispose() {} } satisfies GameInstance) };
    const { state, standing, session, round, closing } = await open({ own, renew: () => renew() });
    click(all('button', one('li'))[0]);
    await settle();
    session().restart();
    session().tick(0.1);
    expect(session().state.value.phase).toBe('ended');
    state.value = 'open';
    standing.value = { other: 'here', ended: true, again: { mine: true, theirs: false } };
    await settle(50_000);
    expect(text()).toContain(texts.againSent('Panda vert'));
    await settle(15_000);
    expect([text().includes('Bravo.'), text().includes(texts.shut.away), text().includes(texts.over)]).toEqual([true, true, false]);
    renew = async () => (goesOn ? 60_000 : null);
    click(one('button', texts.retry));
    await settle();
    expect(round.retry).toHaveBeenCalledOnce();
    if (goesOn) {
      expect([text().includes(texts.againSent('Panda vert')), text().includes(texts.shut.away)]).toEqual([true, false]);
      return;
    }
    expect(round.close).not.toHaveBeenCalled(); // one no can be a moment of the accounts
    await settle(3000);
    expect(round.close).toHaveBeenCalledOnce();
    closing.value = null;
    state.value = 'closed';
    await settle();
    expect([text().includes(texts.over), text().includes(texts.shut.away)]).toEqual([true, false]);
  });
});

describe('with the real seat, and the service of the trial', () => {
  let simulatorOf: ReturnType<typeof createDuo>['simulator'];
  /** The page of the one, in front of the device of the other. */
  async function play(over: (players: Players) => Players = (players) => players, wait = true) {
    const duo = createDuo(room, { lasts: 600_000 });
    simulatorOf = duo.simulator;
    vi.setSystemTime(duo.simulator.clock.now());
    const { default: game } = await import('../games/aligne-4');
    render(h(DuoPage, { module: game, view: '2d', onView() {}, onLeave() {}, onAlone() {}, game: online, players: over(duo.playersOf('p1')) }), root);
    const run = async (ms: number) => {
      for (let left = ms; left > 0; left -= 100) {
        await duo.run(100);
        await vi.advanceTimersByTimeAsync(100);
      }
    };
    await run(200);
    click(all('button', one('li'))[0]);
    if (wait) {
      await run(1000);
      expect(text()).toContain('On attend Panda vert.');
    }
    return { ...duo, run };
  }

  const away = () => [text().includes(texts.shut.away), text().includes(texts.over), all('canvas').length];

  it.each<[string, 'fails' | 'waits', boolean]>([['refused', 'fails', true], ['refused', 'fails', false], ['held', 'waits', true], ['held', 'waits', false]])('never says that a round is over because nobody answers (%s, %s; it goes on: %s)', async (_, how, goesOn) => {
    let cut = false;
    const { run, simulator, playersOf } = await play((players) => ({
      ...players,
      async open(...of) {
        const place = await players.open(...of);
        const renew = async () => (cut ? how === 'fails' ? Promise.reject(new Error('503')) : new Promise(() => {}) : await place!.renew() === null ? null : 60_000);
        return place && { ...place, lasts: 60_000, renew };
      },
    }));
    const place = (await takePlace(playersOf('p2'), 'aligne-4', 'p1', simulator.clock))!;
    const friend = createSeat({ connect: place.connect });
    await run(2000);
    expect(away()).toEqual([false, false, 1]);
    cut = true;
    simulator.silence('p1', 90_000);
    await run(20_000);
    expect([away(), text().includes(texts.lost)]).toEqual([[false, false, 1], true]);
    await run(50_000);
    expect([away(), all('button').map((button) => button.textContent)]).toEqual([[true, false, 0], [texts.back, texts.retry, texts.alone]]); // no board: nothing to play on
    if (!goesOn) friend.leave();
    cut = false;
    await run(30_000);
    expect(away()).toEqual(goesOn ? [false, false, 1] : [false, true, 0]);
    friend.close();
  }, 30_000);

  it('says it when the room does not answer at the start, and goes in once it does', async () => {
    const { run, simulator } = await play((players) => ({
      ...players,
      async open(...of) {
        simulatorOf.silence('p1', 20_000);
        return players.open(...of);
      },
    }), false);
    expect(simulator).toBe(simulatorOf);
    await run(7000);
    expect(text()).toContain(texts.opening);
    await run(2000);
    expect(away()).toEqual([true, false, 0]);
    await run(16_000);
    expect(text()).toContain('On attend Panda vert.');
  }, 30_000);

  it.each(['the friend leaves', 'an adult of the friend withdraws', 'an adult of mine withdraws', 'the service has lost the room'])('says « La partie est terminée. », and nothing else, when %s', async (how) => {
    const { run, world, simulator, playersOf } = await play();
    const place = (await takePlace(playersOf('p2'), 'aligne-4', 'p1', simulator.clock))!;
    const friend = createSeat({ connect: place.connect });
    await run(300);
    expect(text()).not.toContain('On attend');
    if (how === 'the friend leaves') friend.leave();
    else if (how === 'the service has lost the room') simulator.service.forget();
    else if (how === 'an adult of mine withdraws') world.withdraw('p1', 'p2');
    else world.withdraw('p2', 'p1');
    await run(6000);
    expect(all('p').map((line) => line.textContent)).toEqual(['La partie est terminée.']);
    expect(all('h1').map((line) => line.textContent)).toEqual(['Panda vert']);
  });
});
