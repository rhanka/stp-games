// The pages around a round between two devices: what is read, and what is never shown. The board itself is seen in a browser.
import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';
import { all, click, installPage, one, page, submit } from '../shell/testPage';
import { online } from '../games/aligne-4/online';
import { room } from '../games/aligne-4/online/room';
import { createSeat } from '../games/aligne-4/online/seat';
import type { DuoRound, Standing } from './game';
import type { Contact, Person } from './accounts';
import { type Players, takePlace } from './players';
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

async function open({ me = FOX, friends = [PANDA], answer = async () => 'yes' }: { me?: unknown; friends?: readonly unknown[]; answer?: () => Promise<unknown> } = {}) {
  let tell = (_: unknown) => {};
  const asked: unknown[] = [];
  const cancelled: string[] = [];
  const left = vi.fn();
  const state = signal<'opening' | 'open' | 'closed'>('opening');
  const closing = signal<'over' | 'refused' | 'failed' | null>(null);
  const standing = signal<Standing | null>(null);
  const round: DuoRound = { module, state, closing, standing, follow: () => () => {}, again() {}, here() {}, retry() {}, leave: vi.fn(), close: vi.fn() };
  const players = {
    me: async () => me,
    follow(next: typeof tell) {
      tell = next;
      next(friends);
      return () => {};
    },
    ask: async (nickname: unknown) => void asked.push(nickname),
    cancel: async (id: string) => void cancelled.push(id),
    mayPlay: answer,
    open: async () => ({ lasts: 60_000, connect() { throw new Error('No network'); }, renew: async () => null, leave: left }),
  } as unknown as Players;
  const onAlone = vi.fn();
  const onLeave = vi.fn();
  render(h(DuoPage, { module, view: '3d', onView() {}, onLeave, onAlone, game: { start: () => round }, players }), root);
  await settle();
  return { tell: (next: readonly Contact[]) => tell(next), asked, cancelled, onAlone, onLeave, left, state, closing, standing, round };
}
const text = () => page.root.textContent;

it('shows nicknames alone, never what else is known of a person', async () => {
  await open({ friends: [PANDA, { ...PANDA, id: 'x', nickname: 'zoe@example.org' }, { ...PANDA, id: 'y', nickname: [2, 2], age: 9, name: 'Max', email: 'max@example.org' }] });
  expect(text()).toContain('Renard bleu');
  expect(all('strong').map((name) => name.textContent)).toEqual(['Panda vert', 'Lapin rouge']);
  for (const hidden of ['@', 'example', 'secret', 'child', 'Max']) expect(text()).not.toContain(hidden);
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

describe('with the real seat, and the service of the trial', () => {
  /** The page of the one, in front of the device of the other. */
  async function play() {
    const duo = createDuo(room);
    vi.setSystemTime(duo.simulator.clock.now());
    const { default: game } = await import('../games/aligne-4');
    render(h(DuoPage, { module: game, view: '2d', onView() {}, onLeave() {}, onAlone() {}, game: online, players: duo.playersOf('p1') }), root);
    const run = async (ms: number) => {
      for (let left = ms; left > 0; left -= 100) {
        await duo.run(100);
        await vi.advanceTimersByTimeAsync(100);
      }
    };
    await run(200);
    click(all('button', one('li'))[0]);
    await run(1000);
    expect(text()).toContain('On attend Panda vert.');
    return { ...duo, run };
  }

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
