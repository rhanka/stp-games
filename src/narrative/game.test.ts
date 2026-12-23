// A whole round through the panel, as a player presses its buttons. The look is checked in a browser: src/games/bac-endormi/play.e2e.ts.
import { h, render } from 'preact';
import { afterEach, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { createSession, type Session } from '../core/session';
import { advance, createRecordingRenderer, createTestContext } from '../core/testing';
import { all, click, installPage, page } from '../shell/testPage';
import type { Table } from './game';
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

it('keeps the clock, and says it, when the saved round cannot be read', async () => {
  const { game } = await open({ chrono: 'oui' }, 'damaged');
  expect(game.chapter!.value.count).toBe('15:00');
  expect(shown()).toContain('ne peut plus être lue');
  render(null, root);
  expect((await open({ chrono: 'non' }, 'damaged')).game.chapter!.value.count).toBe('');
});

it('says the price of a thing in the hand, then makes every wrong answer past the limit wait', async () => {
  const { session, game } = await open();
  await press(name('sortir'));
  await press(name('bois'));
  await press('Un manche');
  expect(shown()).toContain('Une erreur coûte 1 min.');
  await press('Un manche');
  await press('Le grenier');
  await press(name('caisse'));
  await press('Un manche');
  await press('Un fer');
  await press('La cour');
  await press(name('mur'));
  session.input({ type: 'pointer', phase: 'down', x: 72, y: 120 });
  await settle();
  // The light has found all: the keyboard is on the button that goes on.
  expect(page.focused?.textContent).toBe('Continuer');
  await press('Continuer');
  await press('Un levier');
  await press(name('porte'));
  for (let i = 0; i < 8; i++) await press('Tourner');
  await press('La cave');
  await press(name('ecouter'));
  session.act(() => (game as typeof game & { table: Table }).table.complete()); // without waiting for the notes
  await settle();
  await press(name('code'));
  expect(shown()).toContain('Une erreur coûte 2 min.');
  const wrong = async () => {
    await press('Coups : Suivant');
    await press('Essayer');
  };
  await wrong();
  await wrong();
  expect(shown()).toContain('Une erreur coûte 1 min.');
  await wrong();
  expect(shown()).toContain('Plus de pénalité ici');
  await wrong();
  expect(shown()).toContain('Encore 20 s');
  const heard = () => untied(all('p').find((one) => one.getAttribute('role') === 'status' && one.getAttribute('class') === 'visually-hidden')!.textContent);
  expect(heard()).toBe('Encore 20 s');
  // The page loaded again: the wait is still there, and so is every answer already tried.
  const position = JSON.parse(game.saves!.value);
  expect(position).toMatchObject({ pause: 20, tried: [expect.stringMatching(/^code:answer:/)] });
  const again = createSession(module);
  again.start({}, game.saves!.value);
  const state = again.state.peek() as unknown as { game: typeof game & { table: Table } };
  expect(state.game.table.pause.peek()).toBe(20);
  for (let i = 0; i < 60 * 12; i++) session.tick(1 / 60);
  await settle();
  expect(heard()).toBe('Encore 10 s'); // not one sentence a second
  for (let i = 0; i < 60 * 9; i++) session.tick(1 / 60);
  await settle();
  expect(heard()).toBe('Essayer');
});


it('tells a search in words when its picture cannot come, and goes on', async () => {
  let asked = 0;
  const made = { ...module, later: async () => { asked++; throw new Error('offline'); } };
  await open({}, undefined, made as unknown as GameModule);
  await press(name('sortir'));
  await press('La cour');
  await press(name('mur'));
  const { alt } = SAMPLE.play!.moves!.mur as { alt: { fr: string } };
  expect(shown()).toContain('n’a pas pu arriver');
  expect(shown()).toContain(alt.fr);
  const before = asked;
  await press('Essayer');
  expect(asked).toBe(before + 1);
  await press('Continuer');
  expect(all('section').some((one) => one.getAttribute('role') === 'dialog')).toBe(false);
  expect(all('button').some((one) => untied(one.textContent) === 'Essayer')).toBe(false);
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

it('finds under a finger the same thing in a wide box as in its own', async () => {
  const step = SAMPLE.scenes[0].steps![0];
  const spot = { x: 200, y: 70, width: 60, height: 50 };
  const pictures = { [SAMPLE.scenes[0].picture ?? '']: { draw: () => {}, spots: { [step.id]: spot } } };
  const scenario = { ...SAMPLE, scenes: SAMPLE.scenes.map((scene, i) => (i ? scene : { ...scene, picture: scene.picture ?? '' })) };
  const touchedAt = (shape: { width: number; height: number; wide: boolean }, x: number, y: number) => {
    const { create } = narrativeGame({ meta: { id: 'essai', learning: '' }, scenario, pictures });
    const game = create(createTestContext()) as ReturnType<typeof create> & { table: Table };
    game.fit!({ ...shape, over: { left: 0, right: 0 } });
    const before = game.table.said.peek().turn;
    game.input({ type: 'pointer', phase: 'down', x, y });
    game.input({ type: 'pointer', phase: 'up', x, y });
    return game.table.said.peek().turn > before || game.table.sheet.peek() !== null;
  };
  expect(touchedAt({ ...VIEW, wide: false }, 230, 95)).toBe(true);
  // 1280 x 720: the picture is 1.203 times larger, and as wide as the box.
  expect(touchedAt({ width: 433, height: 240, wide: true }, 230 * 1.203, 120 + (95 - 120) * 1.203)).toBe(true);
  expect(touchedAt({ width: 433, height: 240, wide: true }, 60, 200)).toBe(false);
});
