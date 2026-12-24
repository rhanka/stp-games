// Where the canvas and the box of the game lie, with a page that has a layout but no style: theme/round.css is read by shell.test.ts.
import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameModule, GameShape, InputEvent, Outcome } from '../core/contract';
import { createSession } from '../core/session';
import type { GLRendererInit } from '../gl/renderer';
import { SceneRenderer } from '../gl3d/renderer';
import { LARGE } from './placeBoard';
import { FakeElement, installPage, one, page } from './testPage';

const calls: { name: string; args: unknown[] }[] = [];
let events: GLRendererInit;
vi.mock('../gl/theme', () => ({ readTheme: () => ({}) }));
vi.mock('../gl/renderer', () => ({
  GLRenderer: class {
    constructor(_: unknown, init: GLRendererInit) { events = init; }
    resize(...args: unknown[]) { calls.push({ name: 'resize', args }); }
    setView(view: object) { calls.push({ name: 'setView', args: [{ ...view }] }); }
    setFree(...args: unknown[]) { calls.push({ name: 'setFree', args }); }
    frame(...args: unknown[]) { calls.push({ name: 'frame', args }); }
    ready() { return true; }
    newRound() { calls.push({ name: 'newRound', args: [] }); }
    level = 'medium';
    dispose() {}
  },
}));
installPage();
vi.stubGlobal('ResizeObserver', class {
  private readonly run: () => void;
  constructor(run: () => void) { this.run = run; }
  observe() { this.run(); }
  disconnect() {}
});
Object.assign(window, { devicePixelRatio: 2, innerWidth: 400 });

// A phone of 400 x 800: the stage lies between a header of 100 px and the bottom, with 10 px on each side.
const STAGE = { left: 10, top: 100, width: 380, height: 690 };
const buttonsBox = (element: FakeElement) => {
  const inColumn = element.classes.has('stage-column');
  const [width, height] = element.childNodes.length === 0 ? [0, 0] : inColumn ? [120, 200] : [300, 44];
  return { left: STAGE.left + parseFloat(element.style.left), top: STAGE.top + parseFloat(element.style.top), width, height };
};
const box = (element: FakeElement) => {
  if (element.localName === 'canvas') return { left: 0, top: 0, width: 400, height: 800 };
  if (element.getAttribute('class') === 'stage') return STAGE;
  if (element.classes.has('stage-column') || element.getAttribute('class') === 'stage-controls') return buttonsBox(element);
  const [width, height] = [parseFloat(element.style.width), parseFloat(element.style.height)];
  const { left, top } = element.style;
  return { left: STAGE.left + parseFloat(left), top: STAGE.top + parseFloat(top), width, height };
};
Object.defineProperties(FakeElement.prototype, {
  getBoundingClientRect: { value(this: FakeElement) { return box(this); } },
  clientWidth: { get(this: FakeElement) { return box(this).width; } },
  clientHeight: { get(this: FakeElement) { return box(this).height; } },
  offsetWidth: { get(this: FakeElement) { return box(this).width; } },
  offsetHeight: { get(this: FakeElement) { return box(this).height; } },
});
const { GameCanvas } = await import('./GameCanvas');

/** The canvas of the last `open`, closed and opened again in the same session. */
let again: () => Promise<void>;

/** What a game with a wide box was told. */
const shapes: GameShape[] = [];
const inputs: InputEvent[] = [];

async function open(vue: '2d' | '3d', controls?: string, fingers?: 2, wide?: GameModule['meta']['wide'], around?: true) {
  const module: GameModule = {
    meta: {
      id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: 1, view: { width: 190, height: 200 }, fingers, wide, around,
      options: [{ id: 'vue', label: 'Vue', choices: ['2d', '3d'].map((value) => ({ value, label: value })), default: vue }],
    },
    create: (ctx) => ({
      status: signal(''), score: signal(null), outcome: signal<Outcome | null>(null), input(event) { inputs.push(event); }, fit(shape) { shapes.push(shape); }, update() {}, render() {}, dispose() {},
      render3d: ctx.options.vue === '3d' ? () => {} : undefined,
    }),
    scene: SceneRenderer,
  };
  const session = createSession(module, { policy: { refusal: () => null, record() {} }, seed: () => 1 });
  session.start({});
  calls.length = shapes.length = inputs.length = 0;
  const mount = () => act(() => render(h(GameCanvas, { meta: module.meta, session, controls }), page.root as unknown as Element));
  await mount();
  again = async () => {
    await act(() => render(null, page.root as unknown as Element));
    await mount();
  };
  const [stage] = page.root.querySelectorAll('div');
  const [board, message, buttons] = stage.querySelectorAll('div');
  return { stage, board, message, buttons, canvas: one('canvas'), session };
}
const last = (name: string) => calls.findLast((call) => call.name === name)?.args;
afterEach(() => act(() => render(null, page.root as unknown as Element)));

it('gives the canvas the size of the box of the game in 2D', async () => {
  const { stage, board, canvas } = await open('2d');
  expect(stage.classes.has('stage-solid')).toBe(false);
  for (const { style } of [board, canvas]) expect(style).toMatchObject({ width: '380px', height: '400px' });
  expect(last('resize')).toEqual([380, 400, 2]);
  expect(last('setFree')).toBeUndefined();
  expect(last('frame')![1]).toBeUndefined();
  expect(events.scene).toBeUndefined();
});

it('spreads the canvas of a scene on the whole screen, with the box of the game where it was', async () => {
  const { stage, board, canvas } = await open('3d');
  expect(events.scene).toBe(SceneRenderer); // the one that the game gives
  expect(stage.classes.has('stage-solid')).toBe(true);
  expect(board.style).toMatchObject({ width: '380px', height: '400px' });
  expect(canvas.style.width).toBeFalsy();
  expect(last('resize')).toEqual([400, 800, 2, { x: 10, y: 245, width: 380 }]);
  expect(last('setFree')).toEqual([{ x: 0, y: -72.5, width: 190, height: 345 }]);
  expect(last('frame')![1]).toBeTypeOf('function');
});

it('puts the canvas back in its box when the scene cannot come back', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { stage, canvas } = await open('3d');
  events.onLost();
  events.onRestore(new Error('no scene'));
  expect(stage.classes.has('stage-solid')).toBe(false);
  expect(canvas.style).toMatchObject({ width: '380px', height: '400px' });
  expect(last('resize')).toEqual([380, 400, 2]);
  expect(last('frame')![1]).toBeUndefined();
});

it('puts the buttons under the box and the message between them: the box keeps its size and its place in 2D and in 3D', async () => {
  for (const vue of ['2d', '3d'] as const) {
    const { stage, board, message, buttons, canvas } = await open(vue, 'Vue');
    expect(stage.classes.has('stage-under')).toBe(true);
    // 690 px for a box of 400, a message of 58 and a row of 44: all the rest of the room is over the box.
    expect(board.style).toMatchObject({ width: '380px', height: '400px', left: '0px', top: '188px' });
    expect(message.style).toMatchObject({ top: '588px', height: '50px' });
    expect(buttons.style).toMatchObject({ left: '40px', top: '646px' });
    expect(buttons.classes.has('stage-column')).toBe(false);
    if (vue === '2d') {
      expect(canvas.style).toMatchObject({ width: '380px', height: '400px', left: '0px', top: '188px' });
    } else {
      expect(canvas.style.left).toBeFalsy();
      expect(last('resize')).toEqual([400, 800, 2, { x: 10, y: 288, width: 380 }]);
      expect(last('setFree')).toEqual([{ x: 0, y: -94, width: 190, height: 323 }]); // up to the buttons
    }
    await act(() => render(null, page.root as unknown as Element));
  }
});

it('keeps the box in the middle of the stage without buttons, with the message over it', async () => {
  const { stage, board, message } = await open('3d');
  expect(stage.classes.has('stage-under')).toBe(false);
  expect(board.style).toMatchObject({ left: '0px', top: '145px' });
  expect(message.style).toMatchObject({ top: '0px', height: '137px' });
});

it('shows a flat board as a card on the table, and a scene without edge', async () => {
  expect((await open('2d')).stage.classes.has('stage-flat')).toBe(true);
  await act(() => render(null, page.root as unknown as Element));
  const { stage, canvas } = await open('3d');
  expect(stage.classes.has('stage-flat')).toBe(false);
  expect(canvas.style.clipPath).toBe('inset(0)');
});

it('spreads the canvas of a game that draws its place around the box, in 2D too, and the box stays where it was', async () => {
  const { stage, board, canvas } = await open('2d', undefined, undefined, undefined, true);
  expect(stage.classes.has('stage-solid')).toBe(true);
  expect(stage.classes.has('stage-flat')).toBe(false);
  expect(canvas.style.clipPath).toBeFalsy();
  expect(board.style).toMatchObject({ width: '380px', height: '400px' });
  expect(last('resize')).toEqual([400, 800, 2, { x: 10, y: 245, width: 380 }]);
  expect(last('frame')![1]).toBeUndefined();
});

it('gives the stage to a game with a wide box, only on a screen held flat, and a touch falls on the right place', async () => {
  const upright = { ...STAGE };
  const flat = vi.spyOn(window, 'matchMedia').mockImplementation((query) => Object.assign(new EventTarget(), { matches: query === '(min-aspect-ratio: 6/5)' }) as MediaQueryList);
  Object.assign(STAGE, { left: 10, top: 10, width: 800, height: 400 });
  try {
    for (const vue of ['2d', '3d'] as const) {
      const { stage, board, message, canvas, session } = await open(vue, undefined, undefined, { height: 200 });
      expect([...stage.classes]).toEqual(expect.arrayContaining(['stage-wide', 'stage-solid']));
      expect(stage.classes.has('stage-flat')).toBe(false);
      expect(canvas.style.clipPath).toBeFalsy();
      expect(shapes.at(-1)).toMatchObject({ wide: true, width: 400, height: 200 });
      expect(last('setView')).toEqual([{ width: 400, height: 200 }]);
      expect(board.style).toMatchObject({ left: '0px', top: '0px', width: '800px', height: '400px' });
      expect(message.style).toMatchObject({ top: '116px', width: '240px' });
      canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 610, clientY: 110 }));
      expect(inputs.at(-1)).toEqual({ type: 'pointer', phase: 'down', x: 300, y: 50 });
      // The game of the next round has the same box from its start.
      shapes.length = 0;
      session.restart();
      expect(shapes).toHaveLength(1);
      await act(() => render(null, page.root as unknown as Element));
    }
  } finally {
    flat.mockRestore();
    Object.assign(STAGE, upright);
  }
  const { stage } = await open('3d', undefined, undefined, { height: 200 });
  expect(stage.classes.has('stage-wide')).toBe(false);
  expect(shapes).toEqual([{ width: 190, height: 200, wide: false, over: { left: 0, right: 0 } }]);
});

it('tells the renderer about each new round, and not about the help opened in the middle of one', async () => {
  const { session } = await open('3d');
  const count = () => calls.filter(({ name }) => name === 'newRound').length;
  expect(count()).toBe(1);
  expect(calls.findIndex(({ name }) => name === 'newRound')).toBeLessThan(calls.findIndex(({ name }) => name === 'frame'));
  session.pause();
  await again();
  expect(count()).toBe(1);
  expect(events.level).toBe('medium'); // no better than what it was
  session.change({ vue: '3d' }); // still the same round
  await again();
  expect(count()).toBe(1);
  session.restart();
  await again();
  expect(count()).toBe(2);
});

it('gives the whole screen to two thumbs, in 2D and in 3D, with the box at the foot of it and the buttons in a corner', async () => {
  for (const vue of ['2d', '3d'] as const) {
    const { stage, board, message, buttons, canvas } = await open(vue, 'Vue', 2);
    expect([...stage.classes]).toEqual(expect.arrayContaining(['stage-hands', 'stage-solid']));
    expect(stage.classes.has('stage-flat')).toBe(false);
    expect(canvas.style.width).toBeFalsy();
    expect(canvas.style.clipPath).toBeFalsy(); // a clipped canvas would not feel a thumb at the edge
    const [, , , { x, y, width }] = last('resize') as [number, number, number, { x: number; y: number; width: number }];
    expect([x, width]).toEqual([0, 400]);
    expect(y + (400 * 200) / 190).toBeCloseTo(790, 6);
    expect(parseFloat(board.style.top)).toBeCloseTo(690 - (400 * 200) / 190, 6);
    const [free] = last('setFree') as [{ x: number; width: number }];
    expect([free.x, free.width]).toEqual([0, 190]);
    expect(buttons.style).toMatchObject({ left: '260px', top: '0px' });
    expect(buttons.classes.has('stage-column')).toBe(true);
    expect(message.style).toMatchObject({ top: '0px', width: '252px' });
    await act(() => render(null, page.root as unknown as Element));
  }
});

it('gives a game of two thumbs all the height of a large screen, and tells it that nothing lies over it', async () => {
  const { matchMedia } = window;
  for (const [name, query] of Object.entries(LARGE)) {
    vi.stubGlobal('window', Object.assign(window, { matchMedia: (asked: string) => Object.assign(matchMedia(asked), { matches: asked === query }) }));
    const { message, buttons } = await open('3d', 'Vue', 2);
    const [, , , { y }] = last('resize') as [number, number, number, { y: number }];
    const [free] = last('setFree') as [{ y: number; height: number; clear?: boolean }];
    const scale = 400 / 190;
    expect(free.clear).toBe(true);
    // Up to the top of the screen when the bar is on both sides, and up to the bar when it is over the stage.
    expect(y + free.y * scale, name).toBeCloseTo(name === 'wide' ? 0 : 100, 6);
    expect(y + (free.y + free.height) * scale, name).toBeCloseTo(790, 6);
    expect([message.style.top, buttons.style.top], name).toEqual(name === 'wide' ? ['116px', '56px'] : ['-60px', '0px']);
    expect(message.style.left, name).toBe(name === 'wide' ? '' : '336px');
    await act(() => render(null, page.root as unknown as Element));
    // Another game keeps its place.
    await open('3d', 'Vue');
    expect(last('setFree')![0]).not.toHaveProperty('clear');
    await act(() => render(null, page.root as unknown as Element));
  }
  Object.assign(window, { matchMedia });
});
