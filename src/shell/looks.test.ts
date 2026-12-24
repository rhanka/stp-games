// The looks of a game on its page: the choice of the visit, and a kept round whose look is not there. The session and what is kept are real.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameContext, GameModule } from '../core/contract';
import type { Session } from '../core/session';
import { all, choose, installPage, one, page, submit } from './testPage';

let shown: Session;
vi.mock('./GameCanvas', () => ({
  GameCanvas: ({ session }: { session: Session }) => {
    shown = session;
    return h('canvas', {});
  },
}));
/** Whether the files of the night are on the device. */
const night = signal<'open' | 'waiting'>('open');
vi.mock('./loading/opening', () => ({ openings: { part: () => night, askPart: async () => {} } }));

installPage();
const { GamePage } = await import('./GamePage');
const { chosenAge } = await import('./catalogue/age');
const { saved } = await import('./saved');

/** Each test has a game of its own: what is chosen for a game lasts for the visit. */
let id = 0;
let begun: GameContext[];
function game(): GameModule {
  return {
    meta: {
      id: `demo-${++id}`, title: 'Démo', summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.'], players: 1, view: { width: 1, height: 1 },
      parts: { option: 'decor', only: ['nuit'] },
      options: [{ id: 'decor', label: 'Décor', choices: [{ value: 'jour', label: 'Jour' }, { value: 'nuit', label: 'Nuit', ages: ['11-14', '15'] }], default: 'jour' }],
    },
    create(ctx) {
      begun.push(ctx);
      const saves = signal(ctx.prepared ?? 'first step');
      return { status: signal('En jeu'), score: signal(null), outcome: signal(null), saves, update: () => {}, render: () => {}, dispose: () => {}, input: () => {} };
    },
  };
}
const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const open = async (module: GameModule) => {
  await show(null);
  await show(h(GamePage, { module, games: [] }));
};
const go = () => act(() => { submit(); });
const pick = (label: string) => act(() => { choose(label); });
const main = () => one('button', saved.of(`demo-${id}`).round ? 'Reprendre' : 'Jouer');
const isOpen = () => !(main() as unknown as { disabled?: boolean }).disabled && main().getAttribute('disabled') === null;
const looked = () => all('input').find(({ checked, value }) => checked && ['jour', 'nuit'].includes(value))?.value;
const kept = () => saved.of(`demo-${id}`).round;
const keep = (module: GameModule, options: Record<string, string>) => saved.keepRound(module.meta.id, { position: 'step 7', options, at: 1 });

beforeEach(() => {
  vi.useFakeTimers();
  begun = [];
  night.value = 'open';
  chosenAge.value = undefined;
});
afterEach(async () => {
  await show(null);
  vi.useRealTimers();
});

it('lets a kept round go on in the first look when the files of its own are not there, and forgets nothing', async () => {
  const module = game();
  keep(module, { decor: 'nuit' });
  night.value = 'waiting';
  await open(module);
  expect(isOpen()).toBe(false);
  // The form shows the look of the kept round: the other one is then a real choice.
  expect(looked()).toBe('nuit');
  await pick('Jour');
  expect(isOpen()).toBe(true);
  expect(kept()).toMatchObject({ position: 'step 7', options: { decor: 'nuit' } });
  await go();
  expect(shown.state.value.phase).toBe('playing');
  expect(begun.map(({ prepared, options }) => [prepared, options.decor])).toEqual([['step 7', 'jour']]);
  expect(kept()?.position).toBe('step 7');
});

it('gives a kept round its own look, whatever the age and the form', async () => {
  const module = game();
  keep(module, { decor: 'jour' });
  chosenAge.value = '15';
  await open(module);
  await go();
  expect(begun.map(({ options }) => options.decor)).toEqual(['jour']);
});

it('gives the first look to a round kept before there were any, at every age', async () => {
  for (const age of ['7-10', '11-14', '15'] as const) {
    const module = game();
    keep(module, {});
    chosenAge.value = age;
    // Not even the files of the other look are asked for.
    night.value = 'waiting';
    begun = [];
    await open(module);
    expect([isOpen(), looked()], age).toEqual([true, 'jour']);
    await go();
    expect(begun.map(({ prepared, options }) => [prepared, options.decor]), age).toEqual([['step 7', 'jour']]);
  }
});

it('gives the first look to such a round even after another one was chosen in the visit, until the player chooses on its page', async () => {
  const module = game();
  await open(module);
  await pick('Nuit');
  keep(module, {});
  await open(module);
  expect(looked()).toBe('jour');
  await go();
  expect(begun.at(-1)?.options.decor).toBe('jour');
  keep(module, {});
  await open(module);
  await pick('Nuit');
  await go();
  expect(begun.at(-1)).toMatchObject({ prepared: 'step 7', options: { decor: 'nuit' } });
});

it('shows a look by its name of today, and goes on in the same one', async () => {
  for (const [name, today] of [['soir', 'nuit'], ['unknown', 'jour']]) {
    const module = game();
    module.meta.options![0].was = { soir: 'nuit' };
    keep(module, { decor: name });
    begun = [];
    await open(module);
    expect(looked(), name).toBe(today);
    await go();
    expect(begun.map(({ prepared, options }) => [prepared, options.decor]), name).toEqual([['step 7', today]]);
  }
});

it('keeps the look that was chosen for the whole visit, on the page only', async () => {
  const module = game();
  chosenAge.value = '15';
  const look = async () => {
    begun = [];
    saved.erase(module.meta.id);
    await open(module);
    await go();
    return begun[0].options.decor;
  };
  expect(await look()).toBe('nuit');
  await open(module);
  await pick('Jour');
  expect(await look()).toBe('jour');
  // Another age changes nothing to it, and another game has its own.
  chosenAge.value = '11-14';
  expect(await look()).toBe('jour');
  await open(module);
  await pick('Nuit');
  expect(await look()).toBe('nuit');
  expect(all('canvas')).toHaveLength(1);
  // A new visit, which reads the device only, begins with the look of the age.
  vi.resetModules();
  const { createStartForm } = await import('./startForm');
  expect(createStartForm(module.meta, '7-10').options.value.decor).toBe('jour');
  expect(createStartForm(module.meta, '15').options.value.decor).toBe('nuit');
});
