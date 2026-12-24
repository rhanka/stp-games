// The pages around a round between two devices: what is read, and what is never shown. The board itself is seen in a browser.
import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';
import { all, click, installPage, one, page, submit, type } from '../shell/testPage';
import type { DuoRound, Standing } from './game';
import type { Friend, Me, Players } from './players';

installPage();
const { DuoPage } = await import('./DuoPage');
const { fr: texts } = await import('./texts');
const root = page.root as unknown as Element;

const LEA: Me = { id: 'secret-1', nickname: 'Léa', kind: 'child' };
const NOE: Friend = { id: 'secret-2', nickname: 'Noé', link: 'friend' };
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

async function open({ me = LEA, friends = [NOE], answer = async () => 'yes' }: { me?: Me | null; friends?: readonly unknown[]; answer?: () => Promise<unknown> } = {}) {
  let tell = (_: readonly Friend[]) => {};
  const asked: string[] = [];
  const cancelled: string[] = [];
  const left = vi.fn();
  const state = signal<'opening' | 'open' | 'closed'>('opening');
  const closing = signal<'over' | 'refused' | 'failed' | null>(null);
  const standing = signal<Standing | null>(null);
  const round: DuoRound = { module, state, closing, standing, follow: () => () => {}, again() {}, here() {}, retry() {}, leave: vi.fn(), close() {} };
  const players = {
    me: async () => me,
    follow(next: typeof tell) {
      tell = next;
      next(friends as Friend[]);
      return () => {};
    },
    ask: async (nickname: string) => void asked.push(nickname),
    cancel: async (id: string) => void cancelled.push(id),
    mayPlay: answer,
    open: async () => ({ lasts: 60_000, connect() { throw new Error('No network'); }, renew: async () => null, leave: left }),
  } as unknown as Players;
  const onAlone = vi.fn();
  const onLeave = vi.fn();
  render(h(DuoPage, { module, view: '3d', onView() {}, onLeave, onAlone, game: { start: () => round }, players }), root);
  await settle();
  return { tell: (next: readonly Friend[]) => tell(next), asked, cancelled, onAlone, onLeave, left, state, closing, standing, round };
}
const text = () => page.root.textContent;

it('shows nicknames alone, never what else is known of a person', async () => {
  await open({ friends: [NOE, { id: 'x', nickname: 'zoe@example.org', link: 'friend' }, { id: 'y', nickname: 'Max', link: 'friend', age: 9, email: 'max@example.org' }] });
  expect(text()).toContain('Léa');
  expect(all('strong').map((name) => name.textContent)).toEqual(['Noé', 'Max']);
  for (const hidden of ['@', 'example', 'secret', 'child']) expect(text()).not.toContain(hidden);
});

it('says to a child who has asked that an adult has to say yes, with a way back and the computer', async () => {
  const { tell, asked, cancelled, onAlone } = await open({ friends: [] });
  type(texts.nickname, 'Zoé');
  await settle();
  submit();
  await settle();
  expect(asked).toEqual(['Zoé']);
  tell([{ id: 'z', nickname: 'Zoé', link: 'waiting' }]);
  await settle();
  expect(one('li').textContent).toContain('Zoé');
  expect(one('li').textContent).toContain('Demande envoyée. Un adulte doit dire oui.');
  click(one('button', texts.meanwhile));
  expect(onAlone).toHaveBeenCalledOnce();
  click(one('button', texts.cancel));
  expect(cancelled).toEqual(['z']);
});

it('does not send an address or a number', async () => {
  const { asked } = await open();
  for (const wrong of ['zoe@example.org', '0612345678', '  ']) {
    type(texts.nickname, wrong);
    await settle();
    submit();
    await settle();
    expect(text()).toContain(texts.notNickname);
  }
  expect(asked).toEqual([]);
});

it.each<[string, () => Promise<unknown>]>([
  ['no', async () => 'no'], ['nothing', () => new Promise(() => {})], ['a word that it does not know', async () => 'maybe'], ['a failure', () => Promise.reject(new Error('gone'))],
])('says the same refusal, without a reason, after %s', async (_, answer) => {
  await open({ answer });
  click(all('button', one('li'))[0]);
  await settle(10_000);
  expect(all('p').map((line) => line.textContent)).toEqual(['Tu ne peux pas jouer avec Noé pour le moment.']);
});

it.each(['over', 'refused', 'failed'] as const)('says the same words for every end that the board has not decided: %s', async (why) => {
  const { state, closing, standing } = await open();
  click(all('button', one('li'))[0]);
  await settle();
  standing.value = { other: 'waiting', ended: false, again: { mine: false, theirs: false } };
  await settle();
  expect(text()).toContain('On attend Noé.');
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

it('sends to an adult whoever has no account, and leaves the computer to play with', async () => {
  const { onAlone } = await open({ me: null });
  expect(text()).toContain(texts.noAccount);
  expect(all('form')).toEqual([]);
  click(one('button', texts.alone));
  expect(onAlone).toHaveBeenCalledOnce();
});
