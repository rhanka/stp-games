// A whole round through the panel, as a player presses its buttons. The look is checked in a browser: src/games/bac-endormi/play.e2e.ts.
import { h, render } from 'preact';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';
import { tell } from '../core/i18n';
import { createSession, type Session } from '../core/session';
import { advance, createRecordingRenderer, createTestContext } from '../core/testing';
import { all, click, installPage, page } from '../shell/testPage';
import type { Table } from './game';
import type { Gestures } from './parts';
import { SAMPLE } from './testing';

installPage();
const { narrativeGame } = await import('./game');
const [{ Beats }, { Dials }, { Discs }, { light }, { Listen }, { Order }, { reach }, { throwing }, { Turn }] = await Promise.all([
  import('./gestures/Beats'), import('./gestures/Dials'), import('./gestures/Discs'), import('./gestures/light'), import('./gestures/Listen'), import('./gestures/Order'),
  import('./gestures/reach'), import('./gestures/throw'), import('./gestures/Turn'),
]);
const gestures: Gestures = { turn: Turn, listen: Listen, light, reach, throw: throwing, dials: Dials, discs: Discs, order: Order, beats: Beats };
const { BESIDE, fieldIn, frameAbove, frameIn, LITTLE, SAFE, VIEW } = await import('./picture');
const root = page.root as unknown as Element;
afterEach(() => render(null, root));

const module = narrativeGame({ meta: { id: 'essai', learning: '' }, scenario: SAMPLE, gestures, pictures: {} });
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
});

it('asks again, from its place, for a picture that could not come', async () => {
  let asked = 0;
  const made = { ...module, later: async () => {
    if (asked++ < 3) throw new Error('offline');
    return { cour: { draw: () => {} } };
  } };
  await open({}, undefined, made as unknown as GameModule);
  await press(name('sortir'));
  await press('La cour');
  while (asked < 3) await press('Essayer');
  expect(shown()).toContain('L’image n’a pas pu arriver');
  await press('Essayer');
  expect(shown()).not.toContain('n’a pas pu arriver');
  expect(all('button').some((one) => untied(one.textContent) === 'Essayer')).toBe(false);
});

it('never counts as done a gesture whose file could not come: it is asked for again, or left with the round kept', async () => {
  let isThere = false;
  const { turn, ...others } = gestures;
  const made = { ...narrativeGame({ meta: { id: 'perdu', learning: '' }, gestures: others, hasMoreGestures: true, pictures: { cour: { draw: () => {} } }, scenario: SAMPLE }), later: async () => {
    if (isThere) tell('perdu/gestures', { turn });
    return {};
  } };
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { game } = await open({}, undefined, made);
  const { table } = game as typeof game & { table: Table };
  await press(name('sortir'));
  table.play.value = { ...table.play.value, log: [...table.play.value.log, 'bois', 'caisse', 'assembler'] };
  await settle();
  const door = async () => {
    await press('Un levier');
    await press(name('porte'));
  };
  await door();
  expect(shown()).toContain('La suite n’a pas pu arriver. Ta partie est gardée.');
  expect(all('button').some((one) => untied(one.textContent) === 'Continuer')).toBe(false);
  await press('Essayer');
  await settle();
  expect(shown()).toContain('La suite n’a pas pu arriver.');
  // The way out: the sheet closes, and the round goes on elsewhere.
  await press('Fermer');
  expect(table.play.value.log).not.toContain('porte');
  await press('Le grenier');
  expect(JSON.parse(game.saves!.value).log).toContain('assembler');
  await press('La cour');
  isThere = true;
  await door();
  await press('Essayer');
  await settle();
  expect(shown()).toContain('Pousse le levier.');
  await press('Tourner');
  expect(table.play.value.log).not.toContain('porte');
  quiet.mockRestore();
});

it('keeps the picture of a search whole beside its sheet on a screen held flat', async () => {
  const { session, game } = await open();
  const { table } = game as typeof game & { table: Table };
  await press(name('sortir'));
  await press(name('bois'));
  await press('La cour');
  await press(name('mur'));
  // 740 x 360: the sheet has the right of it.
  const shape = { width: 493, height: 240 };
  game.fit!({ ...shape, wide: true, over: { left: 0, right: 0 } });
  const { left, top, zoom } = frameIn({ ...shape, width: shape.width * (1 - BESIDE) });
  expect(left + (SAFE.x + SAFE.width) * zoom).toBeLessThanOrEqual(shape.width * (1 - BESIDE) + 1);
  const [find] = (SAMPLE.play!.moves!.mur as { finds: { x: number; y: number }[] }).finds;
  session.input({ type: 'pointer', phase: 'down', x: left + find.x * 3.6 * zoom, y: top + find.y * 2.4 * zoom });
  expect(table.found.value).toEqual([0]);
  await settle();
  await press('Continuer');
});

it('stands beside the texts of the place on a small phone on its side, and nowhere else', async () => {
  const { game } = await open();
  const shape = { width: 493, height: 240 };
  const fit = () => {
    game.fit!({ ...shape, wide: true, over: { left: 0, right: 0 } });
    return game.field!();
  };
  expect(fit()).toEqual(fieldIn(frameIn(shape)));
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === LITTLE }));
  try {
    (game as typeof game & { table: Table }).table.measured(0.2, 0.6);
    expect(fit()).toEqual(fieldIn(frameAbove(shape, [0.2, 0.6])));
  } finally {
    vi.stubGlobal('matchMedia', undefined);
  }
});

const FLAT = [[568, 320], [640, 320], [640, 360], [667, 375], [740, 360], [844, 390], [932, 430]] as const;

it.each(FLAT)('keeps all that is touched between the bar and the foot at %i x %i', (width, height) => {
  const { left, top, zoom } = frameAbove({ width, height }, [62 / height, 1 - 118 / height]);
  expect(top + SAFE.y * zoom).toBeGreaterThanOrEqual(61.99);
  expect(top + (SAFE.y + SAFE.height) * zoom).toBeLessThanOrEqual(height - 117.99);
  expect(left + SAFE.x * zoom).toBeGreaterThanOrEqual(-0.01);
  expect(left + (SAFE.x + SAFE.width) * zoom).toBeLessThanOrEqual(width * (1 - BESIDE) + 0.01);
  expect(44 * zoom).toBeGreaterThanOrEqual(44); // the least side of a spot, in CSS px
});

it.each([...FLAT, [370, 180], [320, 256]] as const)('never lays the picture over the bar nor the foot at %i x %i, however large the words are', (width, height) => {
  for (const scale of [0.875, 1, 1.25, 1.5, 2, 4]) {
    const [from, to] = [(62 * scale) / height, 1 - (118 * scale) / height];
    const field = fieldIn(frameAbove({ width, height }, [from, to]));
    const [xs, ys] = [0, 1].map((side) => field.filter((_, at) => at % 2 === side));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-0.01);
    expect(Math.max(...xs)).toBeLessThanOrEqual(width * (1 - BESIDE) + 0.01);
    const middle = ((from + to) * height) / 2; // with no room at all, a point between the two
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(Math.min(from * height, middle - 1) - 0.01);
    expect(Math.max(...ys)).toBeLessThanOrEqual(Math.max(to * height, middle + 1) + 0.01);
  }
});

it('shows a new text from its first line', async () => {
  await open();
  const body = () => root.querySelector('.n-body')!;
  body().scrollTop = 80;
  await press(name('sortir'));
  expect(body().scrollTop).toBe(0);
});

it.each(['reach', 'throw'] as const)('goes on in words when the picture of a gesture cannot come: %s', async (how) => {
  const mur = { kind: 'move', how, picture: 'cour', alt: { fr: 'Un mur.', en: 'A wall.' }, text: { fr: 'Vas-y.', en: 'Go.' }, from: { x: 20, y: 66 }, finds: [{ x: 75, y: 42, name: { fr: 'Pris', en: 'Held' } }] };
  const made = { ...narrativeGame({ meta: { id: 'essai', learning: '' }, gestures, pictures: {}, scenario: changed({ mur }) }), later: async () => { throw new Error('offline'); } };
  await open({}, undefined, made as unknown as GameModule);
  await press(name('sortir'));
  await press('La cour');
  await press(name('mur'));
  expect(shown()).toContain('Un mur.');
  await press('Continuer');
  expect(all('section').some((one) => one.getAttribute('role') === 'dialog')).toBe(false);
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
  expect(() => narrativeGame({ meta: { id: 'x', learning: '' }, scenario: SAMPLE, gestures, pictures: {}, cover: ['monter'] })).toThrow('monter');
});

it('draws without its pictures, and takes a finger anywhere', () => {
  const game = module.create(createTestContext(module));
  const r = createRecordingRenderer(VIEW);
  advance(game, 1);
  expect(() => game.render(r)).not.toThrow();
  for (let x = 0; x < VIEW.width; x += 60) game.input({ type: 'pointer', phase: 'up', x, y: 100 });
  game.dispose();
});

/** The sample with other gestures, and a file of its own that comes when the test wants. */
const changed = (moves: object, play: object = {}, change = (_story: typeof SAMPLE) => {}) => {
  const story = structuredClone(SAMPLE);
  change(story);
  return { ...story, play: { ...story.play!, ...play, moves: { ...story.play!.moves, ...moves } } };
};

it('waits for the second part of a story, says when it cannot come, and asks again', async () => {
  let isThere = false;
  const story = changed({}, { cut: ['bois'] }, (one) => { (one.scenes[3].text[0] as unknown as Record<string, unknown>).fr = 0; });
  const made = narrativeGame({ meta: { id: 'essai', learning: '' }, scenario: story, gestures, pictures: {} });
  const later = async () => {
    if (!isThere) throw new Error('offline');
    tell('essai/rest', ['La caisse est revenue.']);
    return {};
  };
  const { session, game } = await open({}, undefined, { ...made, later });
  await press(name('sortir'));
  expect(shown()).toContain('La porte est fermée.'); // the first part goes on without it
  await press(name('bois'));
  expect(shown()).toContain('La suite n’a pas pu arriver. Ta partie est gardée.');
  const { count } = game.chapter!.value;
  for (let i = 0; i < 60 * 3; i++) session.tick(1 / 60);
  expect(game.chapter!.value.count).toBe(count);
  isThere = true;
  await press('Essayer');
  await press('Le grenier');
  expect(shown()).toContain('La caisse est revenue.');
});

it('keeps the help and the notebook before the second part has come, and takes up a round again past it', async () => {
  let end = () => {};
  const coming = new Promise<void>((resolve) => { end = resolve; });
  const cutAt = () => changed({}, { cut: ['assembler'] }, (one) => { (one.bag![0].reply![0] as unknown as Record<string, unknown>).fr = 0; });
  const later = async () => {
    await coming;
    tell('essai/rest', ['Cela tient bien.']);
    return {};
  };
  const madeOf = () => ({ ...narrativeGame({ meta: { id: 'essai', learning: '' }, scenario: cutAt(), gestures, pictures: {} }), later });
  const { game } = await open({}, undefined, madeOf());
  for (const button of [name('sortir'), name('bois'), 'Le grenier', name('caisse')]) await press(button);
  await press('Carnet');
  expect(shown()).toContain('Le réveilAucun indice pour le moment');
  await press('Fermer');
  await press('Aide');
  await press('Faire un levier');
  await press('Ce qu’il faut');
  expect(shown()).toContain('Il faut deux choses.');
  await press('Fermer');
  expect(shown()).not.toContain('La suite arrive');
  await press('Un manche');
  await press('Un fer');
  expect(shown()).toBe('La suite arrive…');
  const position = game.saves!.value;
  render(null, root);
  await open({}, position, madeOf());
  expect(shown()).toBe('La suite arrive…');
  end();
  await settle();
  await settle();
  expect(shown()).toContain('Le grenier');
  expect(shown()).toContain('Un levier');
  await press('Aide');
  expect(shown()).toContain('Aide');
});

it('moves a thing to its place, and throws another, by the keys alone', async () => {
  const spot = { picture: 'cour', alt: { fr: 'Un mur.', en: 'A wall.' }, text: { fr: 'Vas-y.', en: 'Go.' } };
  const made = narrativeGame({
    meta: { id: 'essai', learning: '' }, gestures, pictures: {},
    scenario: changed({
      bois: { kind: 'move', how: 'reach', ...spot, from: { x: 30, y: 24 }, finds: [{ x: 40, y: 24, name: { fr: 'Pris', en: 'Held' } }] },
      mur: { kind: 'move', how: 'throw', ...spot, from: { x: 20, y: 66 }, finds: [{ x: 75, y: 42, name: { fr: 'Attrapé', en: 'Caught' } }] },
    }),
  });
  const { session } = await open({}, undefined, made);
  const keys = async (key: string, count: number) => {
    const panel = all('div').find((one) => one.getAttribute('class')?.startsWith('n-panel'))!;
    for (let i = 0; i < count; i++) panel.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key }));
    await settle();
  };
  await press(name('sortir'));
  await press(name('bois'));
  await keys('ArrowRight', 3);
  expect(shown()).toContain('Pris');
  await press('Continuer');
  await press(name('mur'));
  expect(shown()).toContain('Crans de flèche : 2 à gauche, 2 en bas.'); // the pull, for who does not see it
  await press('Lancer');
  expect(shown()).not.toContain('Crans de flèche');
  for (let i = 0; i < 60 * 4; i++) session.tick(1 / 60);
  await settle();
  expect(shown()).toContain('Raté, et sans conséquence.');
  expect(shown()).toContain('Trop bas. Crans de flèche : 2 à gauche, 2 en bas.');
  await keys('ArrowRight', 2);
  expect(shown()).toContain('Crans de flèche : 2 en bas.'); // no direction for a pull of nothing
  await keys('ArrowUp', 2);
  expect(shown()).toContain('Crans de flèche : 0.');
  await keys('ArrowLeft', 2);
  await keys('ArrowDown', 2);
  await keys('ArrowLeft', 1);
  await keys('ArrowDown', 2);
  expect(shown()).toContain('3 à gauche, 4 en bas.');
  await press('Lancer');
  for (let i = 0; i < 60 * 4; i++) session.tick(1 / 60);
  await settle();
  expect(shown()).toContain('Attrapé');
});

it('finds under a finger the same thing in a wide box as in its own', async () => {
  const step = SAMPLE.scenes[0].steps![0];
  const spot = { x: 200, y: 70, width: 60, height: 50 };
  const pictures = { [SAMPLE.scenes[0].picture ?? '']: { draw: () => {}, spots: { [step.id]: spot } } };
  const scenario = { ...SAMPLE, scenes: SAMPLE.scenes.map((scene, i) => (i ? scene : { ...scene, picture: scene.picture ?? '' })) };
  const touchedAt = (shape: { width: number; height: number; wide: boolean }, x: number, y: number) => {
    const { create } = narrativeGame({ meta: { id: 'essai', learning: '' }, scenario, gestures, pictures });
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

it.each([['mur', false], ['porte', false], ['ecouter', false], ['porte', true]] as const)('tells a gesture in words, with a way on, when no file of the title has it: %s, more files %s', async (id, more) => {
  const wall = { picture: 'cour', alt: { fr: 'Un mur.', en: 'A wall.' }, text: { fr: 'Vas-y.', en: 'Go.' } };
  const moves = { mur: { kind: 'move', ...wall, finds: [{ x: 75, y: 42, name: { fr: 'Pris', en: 'Held' } }] }, porte: { kind: 'set', text: wall.text, right: { turns: 2 } }, ecouter: { kind: 'listen', text: wall.text, notes: ['long'] } };
  // The second file has come, and does not have it either.
  const later = async () => {
    tell('aucun/gestures', { listen: gestures.listen });
    return {};
  };
  const made = { ...narrativeGame({ meta: { id: 'aucun', learning: '' }, gestures: {}, ...(more && { hasMoreGestures: true }), pictures: {}, scenario: changed({ bois: moves[id] }) }), ...(more && { later }) };
  const { game } = await open({}, undefined, made);
  const { table } = game as typeof game & { table: Table };
  await press(name('sortir'));
  await press(name('bois'));
  expect(shown()).toContain('Cette page ne connaît pas ce geste.');
  expect(shown()).toContain(id === 'mur' ? 'Un mur.' : 'Vas-y.');
  expect(all('button').some((one) => untied(one.textContent) === 'Essayer')).toBe(false);
  expect(table.play.value.log).not.toContain('bois');
  await press('Continuer');
  expect(table.play.value.log).toContain('bois');
  expect(all('section').some((one) => one.getAttribute('role') === 'dialog')).toBe(false);
});

it('goes on without the gestures that a title promised and did not bring, and shows those that come under an open sheet', async () => {
  let isThere = false;
  const { turn, ...others } = gestures;
  const bois = { kind: 'set', text: { fr: 'Vas-y.', en: 'Go.' }, right: { turns: 2 } };
  const make = (id: string) => ({ ...narrativeGame({ meta: { id, learning: '' }, gestures: others, hasMoreGestures: true, pictures: {}, scenario: changed({ bois }) }), later: async () => {
    if (!isThere) throw new Error('offline');
    return {};
  } });
  const { game } = await open({}, undefined, make('avec'));
  const { table } = game as typeof game & { table: Table };
  await press(name('sortir'));
  await press(name('bois'));
  expect(shown()).toContain('La suite n’a pas pu arriver.');
  expect(all('button').some((one) => untied(one.textContent) === 'Continuer')).toBe(false);
  isThere = true;
  tell('avec/gestures', { turn });
  table.bring();
  await settle();
  expect(shown()).toContain('Tourner');
  render(null, root);
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { game: without } = await open({}, undefined, make('sans'));
  await settle();
  expect((without as typeof without & { table: Table }).table.lacks.value).toBe(false);
  expect(quiet).toHaveBeenCalledOnce();
  quiet.mockRestore();
});

it('tells what the taps leave with the plain control too', async () => {
  const code = { kind: 'code', control: 'taps', weighs: { full: 9, of: { 'nb-lunes': 4, 'nb-coups': 3 } } };
  const { game } = await open({}, undefined, narrativeGame({ meta: { id: 'essai', learning: '' }, gestures: {}, pictures: {}, scenario: changed({ code }) }));
  const { table } = game as typeof game & { table: Table };
  const step = SAMPLE.scenes.flatMap(({ steps = [] }) => steps).find((one) => one.id === 'code')!;
  table.play.value = { ...table.play.value, log: [...table.play.value.log, 'cour', 'mur', 'cave', 'ecouter'], at: 'cave' };
  table.sheet.value = { kind: 'ask', step };
  await settle();
  expect(shown()).toContain('9 t');
});

it.each([true, false])('holds a question until its control has come, with the clock stopped, and gives the plain one only when it cannot: %s', async (comes) => {
  let end = (_comes: boolean) => {};
  const coming = new Promise<boolean>((resolve) => { end = resolve; });
  const { dials, ...others } = gestures;
  const id = comes ? 'vient' : 'manque';
  let tries = 0;
  const made = { ...narrativeGame({ meta: { id, learning: '' }, gestures: others, hasMoreGestures: true, pictures: {}, scenario: SAMPLE }), later: async () => {
    if (tries++) return new Promise(() => {}); // another try, which lasts
    if (!await coming) throw new Error('offline');
    tell(`${id}/gestures`, { dials });
    return {};
  } };
  const { session, game } = await open({}, undefined, made);
  const { table } = game as typeof game & { table: Table };
  table.play.value = { ...table.play.value, log: [...table.play.value.log, 'cour', 'mur', 'cave', 'ecouter'], at: 'cave' };
  table.sheet.value = { kind: 'ask', step: SAMPLE.scenes.flatMap(({ steps = [] }) => steps).find((one) => one.id === 'code')! };
  await settle();
  expect(shown()).toContain('La suite arrive');
  const { count } = game.chapter!.value;
  for (let i = 0; i < 60 * 3; i++) session.tick(1 / 60);
  expect(game.chapter!.value.count).toBe(count);
  end(comes);
  await settle();
  await settle();
  expect(shown()).toContain('Des lunes, des coups.');
  expect(all('div').some((one) => one.getAttribute('class') === 'n-dials')).toBe(comes);
  expect(all('div').some((one) => one.getAttribute('class') === 'n-options')).toBe(!comes);
  if (comes) return;
  // The page asks for the file again by itself: the player answers meanwhile, and the clock runs.
  table.bring();
  await settle();
  expect(shown()).toContain('Des lunes, des coups.');
  for (let i = 0; i < 60 * 3; i++) session.tick(1 / 60);
  expect(game.chapter!.value.count).not.toBe(count);
});

it('stops the clock whenever nothing can be done without a file, at each new try too', async () => {
  let end = (_comes: boolean) => {};
  const next = () => new Promise<boolean>((resolve) => { end = resolve; });
  const { turn, light, ...others } = gestures;
  const bois = { kind: 'set', text: { fr: 'Vas-y.', en: 'Go.' }, right: { turns: 2 } };
  const made = { ...narrativeGame({ meta: { id: 'horloge', learning: '' }, gestures: others, hasMoreGestures: true, pictures: {}, scenario: changed({ bois }) }), later: async () => {
    if (!await next()) throw new Error('offline');
    tell('horloge/gestures', { turn, light });
    return {};
  } };
  const { session, game } = await open({}, undefined, made);
  const passes = () => {
    const { count } = game.chapter!.value;
    for (let i = 0; i < 60 * 3; i++) session.tick(1 / 60);
    return game.chapter!.value.count !== count;
  };
  await press(name('sortir'));
  expect(passes()).toBe(true);
  await press(name('bois'));
  expect(passes()).toBe(false);
  for (let tries = 0; tries < 2; tries++) {
    end(false);
    await settle();
    expect(shown()).toContain('La suite n’a pas pu arriver.');
    expect(passes(), 'the player cannot go on').toBe(false);
    await press('Essayer');
    expect(shown()).toContain('La suite arrive…');
    expect(passes(), 'a new try').toBe(false);
  }
  end(false);
  await settle();
  // Away from it, the round goes on, and its clock too. A search is told in words: the player can go on.
  await press('Fermer');
  expect(passes()).toBe(true);
  await press(name('mur'));
  expect(shown()).toContain('Continuer');
  expect(passes()).toBe(true);
  await press('Fermer');
  await press(name('bois'));
  await press('Essayer');
  end(true);
  await settle();
  expect(shown()).toContain('Tourner');
  expect(passes()).toBe(true);
});

it('stops the clock too while a gesture made in the picture is on its way', async () => {
  let end = () => {};
  const coming = new Promise<void>((resolve) => { end = resolve; });
  const { light, ...others } = gestures;
  const made = { ...narrativeGame({ meta: { id: 'lueur', learning: '' }, gestures: others, hasMoreGestures: true, pictures: {}, scenario: SAMPLE }), later: async () => {
    await coming;
    tell('lueur/gestures', { light });
    return {};
  } };
  const { session, game } = await open({}, undefined, made);
  await press(name('sortir'));
  await press(name('bois'));
  await press('La cour');
  await press(name('mur'));
  expect(shown()).toContain('La suite arrive');
  const { count } = game.chapter!.value;
  for (let i = 0; i < 60 * 3; i++) session.tick(1 / 60);
  expect(game.chapter!.value.count).toBe(count);
  end();
  await settle();
  await settle();
  expect(shown()).toContain('0 sur');
});

it('keeps an hour on one line', async () => {
  const { say } = await import('./parts');
  expect(say({ fr: 'À 11 h, puis à 23 h 05 : 11 heures.', en: '' })).toBe('À 11\u00a0h, puis à 23\u00a0h\u00a005\u00a0: 11 heures.');
});
