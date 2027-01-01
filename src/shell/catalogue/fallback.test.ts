// A painted picture that cannot be loaded leaves its place to a drawing.
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { expect, it, vi } from 'vitest';
import { all, FakeElement, installPage, page } from '../testPage';

const drawing = { from: 'the game' };
const solid = { parts: [] };
vi.mock('virtual:pictures-fr', () => ({ default: { nouveau: () => Promise.resolve({ default: { nouveau: solid, voisin: solid } }) } }));
vi.mock('virtual:spare-pictures-fr', () => ({ default: { serpent: drawing } }));

/** The script of the boxes made by the games does not come. The painter of the 2D views is the real one: only its graphics card is not. */
const asksForBoxes = vi.hoisted(() => vi.fn());
vi.mock('./solidPainter', () => {
  asksForBoxes();
  throw new Error('no answer');
});
const drawn = vi.hoisted(() => vi.fn());
vi.mock('../../gl/renderer', () => ({
  GLRenderer: class {
    setView() {}
    resize() {}
    frame(draw: (renderer: unknown) => void) {
      draw({ clear: drawn });
      return true;
    }
  },
}));
vi.mock('../../gl/theme', () => ({ readTheme: () => ({}) }));

installPage();
const { groundOf, painted } = await import('../theme/painted');
const { stops } = await import('../../pwa/update');
const { pictures } = await import('./pictures');
const { Cover } = await import('./Cover');
const { LevelChoice, StartScene } = await import('../StartScene');
const { default: cards } = await import('virtual:cards');
const { modules } = await import('../build/modules');
const { planStart } = await import('../startPlan');

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const addresses = () => all('img').map((image) => image.getAttribute('src'));
const fail = (index: number) => act(() => { all('img')[index].dispatchEvent(new Event('error')); });

it('asks again for a picture that the page itself has cut, and only then', async () => {
  painted.value = { 'box-serpent': 'box.webp', 'place-table-light': 'table.webp' };
  await show(h(Cover, { id: 'serpent' }));
  const first = all('img')[0];
  expect(groundOf('place-table')).toBe('url("table.webp")');
  stops.value++;
  expect(groundOf('place-table')).toBe('url("table.webp#1")');
  await fail(0);
  expect(addresses()).toEqual(['box.webp']);
  expect(all('img')[0]).not.toBe(first);
  await show(null);
});

it('shows the drawing of the game in place of its box, and asks for it only then', async () => {
  painted.value = { 'box-serpent': 'box.webp' };
  await show(h(Cover, { id: 'serpent' }));
  expect(addresses()).toEqual(['box.webp']);
  expect(pictures.value).toEqual({});

  await fail(0);
  expect(addresses()).toEqual([]);
  expect(all('canvas')).toHaveLength(1);
  expect(all('span')[0].getAttribute('class')).toBe('cover'); // without the class that takes the tint away
  await vi.waitFor(() => expect(pictures.value).toEqual({ serpent: drawing }));
});

it('asks for the shelf of a game that has drawn its box, and only once the box is near the screen', async () => {
  painted.value = { 'box-serpent': 'box.webp' };
  await show(h(Cover, { id: 'nouveau' }));
  expect(all('span')[0].getAttribute('class')).toBe('cover cover-painted'); // its light is its own: no tint
  expect(pictures.value).not.toHaveProperty('nouveau');
  const { loadShelf } = await import('./pictures');
  await loadShelf('nouveau');
  expect(pictures.value).toMatchObject({ nouveau: solid, voisin: solid });
  const before = pictures.value;
  await loadShelf('nouveau');
  expect(pictures.value).toBe(before);
  await show(null);
});

it('draws the 2D view of a game without the script of the boxes, even when that one does not come', async () => {
  const near = new Set<() => void>();
  const usual = globalThis.IntersectionObserver;
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  Object.assign(FakeElement.prototype, { getContext: () => ({ drawImage() {} }), clientWidth: 100 });
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private tell: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() { near.add(() => this.tell([{ isIntersecting: true }])); }
    unobserve() {}
    disconnect() {}
  });
  const comesNear = () => { near.forEach((report) => report()); near.clear(); };
  const isDrawn = () => all('canvas').map((canvas) => canvas.classes.has('cover-drawn'));
  try {
    painted.value = {};
    pictures.value = { plat: { view: { width: 100, height: 100 }, area: { x: 0, y: 0, size: 100 }, colors: [['ffffffff', 'ffffffff']], marks: [['c', 0]] }, boite: solid as never };
    await show(h(Cover, { id: 'plat' }));
    comesNear();
    await vi.waitFor(() => expect(isDrawn()).toEqual([true]));
    expect(drawn).toHaveBeenCalledWith([1, 1, 1, 1]);
    expect(asksForBoxes).not.toHaveBeenCalled();

    // Only a box asks for its script. Its failure leaves the box empty, and the 2D view beside it is still drawn.
    await show([h(Cover, { id: 'boite', key: 'boite' }), h(Cover, { id: 'plat', key: 'other' })]);
    comesNear();
    await vi.waitFor(() => expect(asksForBoxes).toHaveBeenCalled());
    await vi.waitFor(() => expect(isDrawn()).toEqual([false, true]));
    await vi.waitFor(() => expect(errors).toHaveBeenCalled());
  } finally {
    await show(null);
    errors.mockRestore();
    vi.stubGlobal('IntersectionObserver', usual);
  }
});

it('shows the drawn pawn in place of one character, and leaves the others', async () => {
  painted.value = Object.fromEntries([1, 2, 3].map((level) => [`level-pawns-${level}-light`, `${level}.webp`]));
  const choices = ['a', 'b', 'c'].map((value) => ({ value, label: value }));
  const plan = { level: { id: 'level', label: 'Niveau', choices, default: 'a' }, pawns: true, ranked: false, waiting: false } as never;
  await show(h(LevelChoice, { characters: 'pawns', plan, value: 'a', onChange: () => {} }));
  expect(addresses()).toEqual(['1.webp', '2.webp', '3.webp']);

  await fail(1);
  expect(addresses()).toEqual(['1.webp', '3.webp']);
  expect(all('svg').map((image) => image.getAttribute('class')).filter((name) => name?.startsWith('g-pawn'))).toEqual(['g-pawn g-pawn-m']);
});

it('stands the thing of a game before its place, once it is loaded and unless three characters are there', async () => {
  const [{ meta }] = cards.filter((card) => card.meta.look?.figure);
  const figures = () => all('span').filter((one) => one.getAttribute('class') === 'g-figure').length;
  for (const [asked, count] of [[{ onHelp() {} }, 1], [{}, 0], [{ onHelp() {}, characters: true }, 0]] as const) {
    await show(h(StartScene, { meta, ...asked }));
    expect(figures()).toBe(count);
  }
  await show(null);
});

it('leaves no story with a time and an empty place', () => {
  const stories = Object.values(modules).filter(({ meta }) => meta.categories?.includes('escape'));
  expect(stories.length).toBeGreaterThan(2);
  for (const { meta, cover } of stories) {
    const card = cards.find((one) => one.meta.id === meta.id)!;
    const { pawns } = planStart(meta, Object.fromEntries((meta.options ?? []).map((option) => [option.id, option.default])));
    expect(pawns || (card.meta.look?.figure && cover?.box !== undefined), meta.id).toBe(true);
  }
});
