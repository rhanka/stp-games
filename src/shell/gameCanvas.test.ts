// Where the canvas and the box of the game lie, with a page that has a layout but no style: theme/round.css is read by shell.test.ts.
import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameModule, GameShape, InputEvent, LateView, Outcome, PadFrame } from '../core/contract';
import { createGamepads } from '../core/gamepads';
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
    setImage() {}
    ready() { return true; }
    newRound() { calls.push({ name: 'newRound', args: [] }); }
    level = 'medium';
    dispose() {}
  },
}));
installPage();
/** One frame of the browser: what was asked for it, then the sizes, that a page says twice while its buttons find their place, then the picture on the screen. */
const observers = new Set<() => void>();
vi.stubGlobal('ResizeObserver', class {
  private readonly run: () => void;
  constructor(run: () => void) { this.run = run; }
  observe() { observers.add(this.run); }
  disconnect() { observers.delete(this.run); }
});
const waiting = new Map<number, (now: number) => void>();
let [asks, now] = [0, 0];
vi.stubGlobal('requestAnimationFrame', (run: (now: number) => void) => waiting.set(++asks, run) && asks);
vi.stubGlobal('cancelAnimationFrame', (id: number) => waiting.delete(id));
const sizes = () => { for (let i = 0; i < 2; i++) for (const run of observers) run(); };
const frame = () => {
  now += 16;
  for (const [id, run] of [...waiting]) if (waiting.delete(id)) run(now);
};
/** The sizes are known, and the picture that follows is there. */
const settle = () => {
  sizes();
  frame();
};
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
const { dark } = await import('./colorMode');
const { imageOf } = await import('./image');

/** The canvas of the last `open`, closed and opened again in the same session. */
let again: () => Promise<void>;

/** What a game with a wide box was told. */
const shapes: GameShape[] = [];
const inputs: InputEvent[] = [];
const outcome = signal<Outcome | null>(null);

async function open(vue: '2d' | '3d', controls?: string, fingers?: 2, wide?: GameModule['meta']['wide'], around?: true, upright?: GameModule['meta']['upright'], shown = settle, withMessage = false, viewSize = { width: 190, height: 200 }) {
  const module: GameModule = {
    meta: {
      id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: 1, view: viewSize, fingers, wide, around, upright,
      options: [{ id: 'vue', label: 'Vue', choices: ['2d', '3d'].map((value) => ({ value, label: value })), default: vue }],
    },
    create: (ctx) => ({
      status: signal(''), score: signal(null), outcome, input(event) { inputs.push(event); }, fit(shape) { shapes.push(shape); }, update() {}, render() {}, dispose() {},
      render3d: ctx.options.vue === '3d' ? () => {} : undefined,
    }),
    scene: SceneRenderer,
  };
  const session = createSession(module, { policy: { refusal: () => null, record() {} }, seed: () => 1 });
  outcome.value = null;
  session.start({});
  calls.length = shapes.length = inputs.length = 0;
  const mount = () => act(() => render(h(GameCanvas, { meta: module.meta, session, controls, message: withMessage ? 'Message' : undefined }), page.root as unknown as Element));
  await mount();
  shown();
  again = async () => {
    await act(() => render(null, page.root as unknown as Element));
    await mount();
    settle();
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
  const { stage, board, canvas, session } = await open('3d');
  expect(events.scene).toBe(SceneRenderer); // the one that the game gives
  expect(stage.classes.has('stage-solid')).toBe(true);
  expect(board.style).toMatchObject({ width: '380px', height: '400px' });
  expect(canvas.style.width).toBeFalsy();
  expect(last('resize')).toEqual([400, 800, 2, { x: 10, y: 245, width: 380 }]);
  expect(last('setFree')).toEqual([{ x: 0, y: -72.5, width: 190, height: 345 }]);
  expect(last('frame')).toEqual([session.render, session.render3d]);
});

it('keeps the 3D scene without drawing the canvas controls for store banners', async () => {
  document.documentElement.dataset.storeScene = '';
  try {
    const { session } = await open('3d');
    const [overlay, scene] = last('frame')!;
    expect(overlay).not.toBe(session.render);
    expect(scene).toBe(session.render3d);
  } finally {
    delete document.documentElement.dataset.storeScene;
  }
});

it('puts the canvas back in its box when the scene cannot come back', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { stage, canvas } = await open('3d');
  events.onLost();
  events.onRestore(new Error('no scene'));
  frame();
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

it('gives the usable stage to a game that asks for it upright, under the message, in 2D and in 3D, and a touch falls on the right place', async () => {
  for (const vue of ['2d', '3d'] as const) {
    const { stage, board, message, canvas } = await open(vue, undefined, undefined, undefined, undefined, { width: 190 }, undefined, true);
    expect(stage.classes.has('stage-upright')).toBe(true);
    expect(stage.classes.has('stage-solid')).toBe(true);
    expect(stage.classes.has('stage-flat')).toBe(false);
    expect(canvas.style.clipPath).toBeFalsy();
    // The stage is 380 x 690: the message keeps 58 px, the box fills what is left below it, at the width of the game.
    expect(board.style).toMatchObject({ width: '380px', height: '632px', left: '0px', top: '58px' });
    expect(message.style).toMatchObject({ top: '0px', height: '50px' });
    expect(shapes.at(-1)).toEqual({ width: 190, height: 316, wide: false, upright: true, pixels: 2, over: { left: 0, right: 0 } });
    expect(last('setView')).toEqual([{ width: 190, height: 316 }]);
    canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 200, clientY: 258 }));
    expect(inputs.at(-1)).toEqual({ type: 'pointer', phase: 'down', x: 95, y: 50 });
    if (vue === '3d') {
      expect(last('resize')).toEqual([400, 800, 2, { x: 10, y: 158, width: 380 }]);
      expect(last('setFree')).toEqual([{ x: 0, y: -29, width: 190, height: 345 }]);
    }
    await act(() => render(null, page.root as unknown as Element));
  }
});

it('puts the buttons of the view in one row at the foot of an upright stage, square board, their height off the box', async () => {
  // Three buttons (the row the fake page measures at 300 x 44) and a square board.
  const { stage, board, buttons } = await open('2d', 'Vue', undefined, undefined, undefined, { width: 200 }, undefined, true, { width: 200, height: 200 });
  expect(stage.classes.has('stage-upright')).toBe(true);
  expect(stage.classes.has('stage-under')).toBe(true);
  expect(buttons.classes.has('stage-column')).toBe(false);
  expect(buttons.style).toMatchObject({ left: '40px', top: '646px' });
  // The stage is 380 x 690: the message keeps 58 px, the row 44 px at the foot, the box fills what is left between them.
  expect(board.style).toMatchObject({ width: '380px', height: '588px', left: '0px', top: '58px' });
  expect(shapes.at(-1)).toMatchObject({ width: 200, wide: false, upright: true, over: { left: 0, right: 0 } });
  expect(shapes.at(-1)!.height * shapes.at(-1)!.pixels!).toBeCloseTo(588, 9);
  await act(() => render(null, page.root as unknown as Element));
  // No button: the box ends at the foot of the stage, over nothing.
  const bare = await open('2d', undefined, undefined, undefined, undefined, { width: 200 }, undefined, true, { width: 200, height: 200 });
  expect(bare.board.style).toMatchObject({ width: '380px', height: '632px', left: '0px', top: '58px' });
  expect(bare.buttons.style.left).toBeFalsy();
  expect(shapes.at(-1)).toMatchObject({ width: 200, upright: true, over: { left: 0, right: 0 } });
});

it('decides the upright stage once, with the real row: within the row of its least height, the game keeps its view', async () => {
  // The stage is 380 x 690, the message keeps 58 px and the row of the fake page is 44 px: the upright box is
  // (690 - 58 - 44) / 2 = 294 units high at 2 px per unit. A least height of 300 is within that row of it: without
  // the row the box would be 316 units and pass, so the stage, `data-shape` and the shape told must all agree
  // that the game keeps `meta.view` — decided once, not again without the row.
  const under = await open('2d', 'Vue', undefined, undefined, undefined, { width: 190, height: 300 }, undefined, true);
  expect(under.stage.classes.has('stage-upright')).toBe(false);
  expect(under.stage.getAttribute('data-shape')).toBe('');
  expect(shapes.at(-1)).toEqual({ width: 190, height: 200, wide: false, over: { left: 0, right: 0 } });
  await act(() => render(null, page.root as unknown as Element));
  const over = await open('2d', 'Vue', undefined, undefined, undefined, { width: 190, height: 290 }, undefined, true);
  expect(over.stage.classes.has('stage-upright')).toBe(true);
  expect(over.stage.getAttribute('data-shape')).toBe('upright');
  expect(shapes.at(-1)).toMatchObject({ width: 190, height: 294, wide: false, upright: true, pixels: 2, over: { left: 0, right: 0 } });
  await act(() => render(null, page.root as unknown as Element));
});

it('never gives the upright stage to a game of two thumbs, even when it asks for it', async () => {
  const { stage, buttons } = await open('2d', 'Vue', 2, undefined, undefined, { width: 190 }, undefined, true);
  expect(stage.classes.has('stage-upright')).toBe(false);
  expect(shapes.every((shape) => shape.upright !== true)).toBe(true);
  expect(shapes.at(-1)).toEqual({ width: 190, height: 200, wide: false, over: { left: 0, right: 0 } });
  expect(buttons.classes.has('stage-column')).toBe(true);
});

it('keeps the round when a game that asks for the upright stage is turned flat and back, and never tells a game that does not ask', async () => {
  const uprightStage = { ...STAGE };
  const media = Object.assign(new EventTarget(), { matches: false });
  const flat = vi.spyOn(window, 'matchMedia').mockImplementation(() => media as unknown as MediaQueryList);
  try {
    const { session } = await open('2d', undefined, undefined, undefined, undefined, { width: 190 }, undefined, true);
    const round = session.state.peek();
    expect('game' in round && shapes.at(-1)?.upright).toBe(true);
    // Turned flat: the upright box goes away, the round is the same instance.
    media.matches = true;
    Object.assign(STAGE, { left: 10, top: 10, width: 800, height: 400 });
    sizes();
    frame();
    expect(shapes.at(-1)).toEqual({ width: 190, height: 200, wide: false, over: { left: 0, right: 0 } });
    expect(session.state.peek()).toMatchObject({ phase: 'playing' });
    if ('game' in round) expect(session.state.peek()).toMatchObject({ game: round.game });
    // Upright again: the stage box is told again, to the same round.
    media.matches = false;
    Object.assign(STAGE, uprightStage);
    sizes();
    frame();
    expect(shapes.at(-1)).toMatchObject({ wide: false, upright: true, width: 190, height: 316 });
    if ('game' in round) expect(session.state.peek()).toMatchObject({ game: round.game });
    await act(() => render(null, page.root as unknown as Element));
  } finally {
    flat.mockRestore();
    Object.assign(STAGE, uprightStage);
  }
  // Without the declaration, no shape is told at all: the box stays that of `meta.view`, as before.
  await open('3d');
  expect(shapes).toEqual([]);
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

describe('one picture', () => {
  const pictures = () => calls.filter(({ name }) => name === 'frame').length;
  /** How many pictures are drawn in the next frames of the browser, one number for each. */
  const count = (frames: number, change = () => {}) => {
    change();
    return Array.from({ length: frames }, () => {
      const before = pictures();
      frame();
      return pictures() - before;
    });
  };

  it.each(['2d', '3d'] as const)('draws nothing until the size is known, then one picture in each frame, of that size: %s', async (vue) => {
    await open(vue, 'Vue', undefined, undefined, undefined, undefined, () => {});
    expect(count(2)).toEqual([0, 0]);
    expect(count(3, sizes)).toEqual([1, 1, 1]);
    // The first picture already has the size of the screen.
    const [first] = calls.filter(({ name }) => name === 'resize' || name === 'frame');
    expect(first.name).toBe('resize');
  });

  it.each(['2d', '3d'] as const)('draws one picture at the opening of a page that waits, and no other: %s', async (vue) => {
    const { session } = await open(vue);
    session.pause();
    await again();
    calls.length = 0;
    expect(count(3)).toEqual([0, 0, 0]);
    await act(() => render(null, page.root as unknown as Element));
  });

  it('draws once for each thing that changes while the round waits, and once for many in the same frame', async () => {
    let motion = () => {};
    const media = vi.spyOn(window, 'matchMedia').mockImplementation(() => Object.assign(new EventTarget(), {
      matches: false, addEventListener: (_: string, run: () => void) => { motion = run; },
    }) as unknown as MediaQueryList);
    const { session } = await open('3d');
    session.pause();
    frame();
    const look = () => { dark.value = !dark.peek(); };
    const context = () => {
      events.onLost();
      events.onRestore();
    };
    try {
      for (const [name, change] of Object.entries({
        'a turn of the phone': sizes, 'a zoom': () => window.dispatchEvent(new Event('resize')), 'the colours': look,
        'reduced motion': () => motion(), 'the choice of the pictures': () => { imageOf('demo').choose('belle'); }, 'a context that comes back': context,
      })) expect(count(3, change), name).toEqual([1, 0, 0]);
      expect(count(3, () => {
        sizes();
        look();
        context();
        sizes();
      }), 'all at once').toEqual([1, 0, 0]);
    } finally {
      media.mockRestore();
    }
  });

  it('keeps the canvas as it is until the picture of the new size is ready', async () => {
    const { session } = await open('3d');
    session.pause();
    frame();
    calls.length = 0;
    sizes();
    expect(calls).toEqual([]); // an empty canvas would be seen
    frame();
    expect(calls.map(({ name }) => name)).toEqual(['resize', 'setFree', 'frame']);
  });

  it('shows what was asked for when the round stops before its loop has drawn it', async () => {
    const { session } = await open('3d');
    calls.length = 0;
    sizes();
    session.pause();
    expect(count(4).reduce((a, b) => a + b)).toBe(1);
    expect(last('resize')).toBeDefined();
  });

  it('draws the end of the round, and what was asked for in a tab that nobody saw, once it is back', async () => {
    const { session } = await open('2d');
    outcome.value = { result: 'won', message: '' } as unknown as Outcome;
    for (let i = 0; i < 5 && session.state.value.phase === 'playing'; i++) expect(count(1)[0]).toBeLessThan(2);
    expect(session.state.value.phase).toBe('ended');
    expect(count(3)).toEqual([1, 0, 0]);
    // No frame at all in a hidden tab: the change waits, and one picture shows it.
    for (let i = 0; i < 5; i++) sizes();
    expect(count(3)).toEqual([1, 0, 0]);
  });

  it('asks for nothing more once the page is closed', async () => {
    const { session } = await open('3d');
    session.pause();
    sizes();
    await act(() => render(null, page.root as unknown as Element));
    calls.length = 0;
    expect(count(2)).toEqual([0, 0]);
  });
});

describe('opt-in gamepads with GameCanvas composition', () => {
  interface FakePad {
    id: string;
    index: number;
    connected: boolean;
    mapping: GamepadMappingType;
    axes: number[];
    buttons: { pressed: boolean; touched: boolean; value: number }[];
    timestamp: number;
  }
  const makePad = (index: number): FakePad => ({
    id: `Pad ${index}`,
    index,
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 })),
    timestamp: 100,
  });
  const press = (pad: FakePad, idx: number, on: boolean, value = on ? 1 : 0) => {
    pad.buttons[idx] = { pressed: on, touched: on || value > 0, value };
  };
  const joinAndReady = (channel: ReturnType<typeof createGamepads>, ...pads: FakePad[]) => {
    channel.poll();
    for (const p of pads) press(p, 0, true);
    channel.poll();
    for (const p of pads) press(p, 0, false);
    channel.poll();
    channel.poll();
    for (const p of pads) press(p, 0, true);
    channel.poll();
    for (const p of pads) press(p, 0, false);
    channel.poll();
  };

  it('M1: delivers reset on a lost-3D-context blocked pause and composes pointer + gamepad release', async () => {
    const [p0, p1] = [makePad(0), makePad(1)];
    const padFrames: PadFrame[] = [];
    const module: GameModule = {
      meta: { id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: '1-4', view: { width: 190, height: 200 } },
      scene: SceneRenderer,
      create: () => ({
        status: signal(''), score: signal(null), outcome: signal<Outcome | null>(null),
        input(event) { inputs.push(event); },
        gamepads(f) { padFrames.push(f); },
        update() {}, render() {}, render3d() {}, dispose() {},
      }),
    };
    const session = createSession(module, { policy: { refusal: () => null, record() {} }, seed: () => 1 });
    const channel = createGamepads({ session, max: 2, target: 2, events: null, getGamepads: () => [p0, p1] as unknown as (Gamepad | null)[] });
    joinAndReady(channel, p0, p1);
    inputs.length = 0;
    session.start({});
    await act(() => render(h(GameCanvas, { meta: module.meta, session }), page.root as unknown as Element));
    settle();

    // Hold pointer + button 0 + trigger 7 and advance a real frame through GameCanvas.
    const canvas = one('canvas');
    canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 50, clientY: 260 }));
    press(p0, 0, true);
    press(p0, 7, true, 0.9);
    frame();
    frame();
    expect(padFrames.at(-1)?.[0]).toMatchObject({ held: { 0: true, 7: true } });

    // Trigger real 3D context loss -> openView calls session.block(texts.lost) -> blocks THEN pauses.
    inputs.length = padFrames.length = 0;
    events.onLost();
    expect(session.blocked.value).not.toBeNull();
    expect(session.state.value.phase).toBe('paused');
    // Both pointer cancel and gamepad reset frame must reach the game even though blocked is set.
    expect(inputs).toMatchObject([{ type: 'pointer', phase: 'cancel' }]);
    expect(padFrames).toHaveLength(1);
    expect(padFrames[0][0]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [], reset: true });

    // After restore and resume, still-held button 0 stays muted until released.
    padFrames.length = 0;
    events.onRestore();
    session.resume();
    frame();
    frame();
    expect(padFrames.at(-1)?.[0]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [] });
    channel.dispose();
  });

  it('M2: preserves ordered button presses made while LateView.held is true through GameCanvas', async () => {
    const [p0, p1] = [makePad(0), makePad(1)];
    const padFrames: PadFrame[] = [];
    const late = signal<LateView | null>({ phase: 'coming', held: true });
    const module: GameModule = {
      meta: { id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: '1-4', view: { width: 190, height: 200 } },
      create: () => ({
        status: signal(''), score: signal(null), outcome: signal<Outcome | null>(null),
        view: { shown: signal('2d' as const), moved: signal(false), turn() {}, show() {}, late },
        input() {}, gamepads(f) { padFrames.push(f); }, update() {}, render() {}, dispose() {},
      }),
    };
    const session = createSession(module, { policy: { refusal: () => null, record() {} }, seed: () => 1 });
    const channel = createGamepads({ session, max: 2, target: 2, events: null, getGamepads: () => [p0, p1] as unknown as (Gamepad | null)[] });
    joinAndReady(channel, p0, p1);
    session.start({});
    await act(() => render(h(GameCanvas, { meta: module.meta, session }), page.root as unknown as Element));
    settle();
    padFrames.length = 0;

    // While view is held: press and release button 0 across browser frames.
    press(p0, 0, true);
    frame();
    press(p0, 0, false);
    frame();
    expect(padFrames).toHaveLength(0);

    // Once unheld, the next step receives down then up in order.
    late.value = null;
    frame();
    frame();
    expect(padFrames[0][0]).toMatchObject({
      held: { 0: false, 1: false, 7: false },
      edges: [{ button: 0, phase: 'down' }, { button: 0, phase: 'up' }],
    });
    channel.dispose();
  });

  it('never touches navigator.getGamepads for a game that does not opt in', async () => {
    const getGamepads = vi.fn(() => []);
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: { getGamepads }, configurable: true });
    try {
      await open('2d');
      frame();
      expect(getGamepads).not.toHaveBeenCalled();
    } finally {
      if (previous) Object.defineProperty(globalThis, 'navigator', previous);
      else delete (globalThis as { navigator?: unknown }).navigator;
    }
  });
});
