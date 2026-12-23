// A whole round through the panel, as a player presses its buttons. The look is checked in a browser: src/games/bac-endormi/play.e2e.ts.
import { h, render } from 'preact';
import { afterEach, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { createSession, type Session } from '../core/session';
import { advance, createRecordingRenderer, createTestContext } from '../core/testing';
import { all, click, installPage, page } from '../shell/testPage';
import { SAMPLE } from './testing';

installPage();
const { narrativeGame } = await import('./game');
const { VIEW } = await import('./picture');
const root = page.root as unknown as Element;
afterEach(() => render(null, root));

const module = narrativeGame({ meta: { id: 'essai', learning: '' }, scenario: SAMPLE, pictures: {} });
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const untied = (text: string) => text.replaceAll('\u00a0', ' ').replaceAll('\u202f', ' ');
const shown = () => untied(page.root.textContent);

async function show(session: Session) {
  const state = session.state.value;
  if (!('game' in state)) throw new Error(state.phase);
  render(h(state.game.panel!, { act: session.act }), root);
  await settle();
  return state.game;
}
async function press(name: string) {
  const found = all('button').filter((button) => untied(button.getAttribute('aria-label') ?? button.textContent).startsWith(name));
  if (!found.length) throw new Error(`No "${name}" in: ${all('button').map((button) => button.textContent).join(' | ')}`);
  click(found.at(-1)!);
  await settle();
}

async function open(options: Record<string, string> = {}, prepared?: string, made: GameModule = module) {
  const session = createSession(made);
  session.start(options, prepared);
  return { session, game: await show(session) };
}
const name = (id: string) => [...SAMPLE.bag!, ...SAMPLE.scenes.flatMap(({ steps = [] }) => steps)].find((step) => step.id === id)!.label.fr;

it('counts down in the capsule, and stops with the round', async () => {
  const { session, game } = await open();
  expect(game.chapter!.value.count).toBe('15:00');
  for (let i = 0; i < 60 * 3; i++) session.tick(1 / 60);
  expect(game.chapter!.value.count).toBe('14:57');
  session.pause();
  for (let i = 0; i < 60 * 3; i++) session.tick(1 / 60);
  expect(game.chapter!.value.count).toBe('14:57');
});

it('has no clock in the calm mode', async () => {
  const { session, game } = await open({ chrono: 'non' });
  session.tick(1);
  expect(game.chapter!.value.count).toBe('');
});

it('says nothing to keep before the first step, then resumes at the same place with the same time', async () => {
  const first = await open();
  expect(first.game.saves!.value).toBe('');
  await press(name('sortir'));
  await press(name('bois'));
  for (let i = 0; i < 60 * 7; i++) first.session.tick(1 / 60);
  const position = first.game.saves!.value;
  render(null, root);
  const next = await open({}, position);
  expect(shown()).toContain(first.game.status.value);
  expect(next.game.chapter!.value.count).toBe('14:55'); // saved every five seconds
});

it('shows the price of a hint before it, and each rung alone', async () => {
  await open();
  await press(name('sortir'));
  await press('Aide');
  await press(name('porte'));
  const { hints } = SAMPLE.scenes.flatMap(({ steps = [] }) => steps).find(({ id }) => id === 'porte')!;
  expect(shown()).not.toContain(hints![0].fr);
  const buttons = all('button').filter((button) => button.getAttribute('class')?.includes('n-main'));
  click(buttons.at(-1)!);
  await settle();
  expect(shown()).toContain(hints![0].fr);
  expect(shown()).not.toContain(hints![1].fr);
  expect(shown()).toContain('+ 1 min');
});

it('refuses a picture of the catalogue that no player can reach', () => {
  expect(() => narrativeGame({ meta: { id: 'x', learning: '' }, scenario: SAMPLE, pictures: {}, cover: ['monter'] })).toThrow('monter');
});

it('draws without its pictures, and takes a finger anywhere', () => {
  const game = module.create(createTestContext(module));
  const r = createRecordingRenderer(VIEW);
  advance(game, 1);
  expect(() => game.render(r)).not.toThrow();
  for (let x = 0; x < VIEW.width; x += 60) game.input({ type: 'pointer', phase: 'up', x, y: 100 });
  game.dispose();
});
