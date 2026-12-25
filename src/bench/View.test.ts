// The finger on a thing of the bench, and what is left when 3D goes. The pictures themselves are seen in a browser.
import { h, render } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { darkTestTheme } from '../core/testing';
import type { GLRendererInit } from '../gl/renderer';
import { FakeElement, installPage, page } from '../shell/testPage';
import type { BenchLook } from './bench';

installPage();
let init: GLRendererInit | undefined;
let [starts, frames, contexts] = [true, 0, 0];
let dots: [number, number][] = [];
const nothing = () => {};
const r3 = new Proxy({}, { get: () => nothing });
vi.mock('../gl/theme', () => ({ readTheme: () => darkTestTheme }));
vi.mock('../gl3d/renderer', () => ({ SceneRenderer: class {} }));
vi.mock('./flat', () => ({ drawFlat: () => { frames++; } }));
vi.mock('../gl/renderer', () => ({ GLRenderer: class {
  constructor(_canvas: unknown, given: GLRendererInit) {
    if (!starts) throw new Error('no 3D here');
    init = given;
  }
  frame(draw: (r: unknown) => void, scene: (r: unknown) => void) {
    frames++;
    dots = [];
    scene(r3);
    draw({ line: nothing, circle: (x: number, y: number, size: number) => size < 5 && dots.push([x, y]) });
  }
  setView() {}
  resize() {}
  dispose() {}
} }));
const { View } = await import('./View');

const look: BenchLook = {
  mood: 'lamp' as unknown as BenchLook['mood'],
  things: { box: { size: [1, 1, 0.5], at: { left: [-0.6, 0.5, 0.5], right: [0.6, 0.5, 0.5], back: [0, 0.5, -0.5] } } },
  places: () => [0], draw: nothing, lamps: () => [],
};
const pen = new Proxy({}, { get: (_, name) => (name === 'arc' ? (x: number, y: number) => dots.push([x / 1.5, y / 1.5]) : () => ({ width: 1, height: 1, data: [] })), set: () => true });

let queue: FrameRequestCallback[] = [];
let time = 0;
/** Lets the time go, by frames. */
const wait = async (ms: number) => {
  for (let i = 0; i < ms / 40; i++) {
    time += 40;
    vi.advanceTimersByTime(40);
    for (const run of queue.splice(0)) run(time);
    await Promise.resolve();
  }
};
const onFace = vi.fn();
const onSpot = vi.fn();
let face = 0;
const show = async () => {
  const spots = face === 0 ? ['left', 'right'] : face === 2 ? ['back'] : [];
  render(h(View, { look, thing: 'box', face, has: () => false, spots, label: 'box', onFace, onSpot, onKey: nothing }), page.root as unknown as Element);
  await wait(200);
};
const finger = (type: string, id: number, x: number, y: number) =>
  page.root.querySelector('.g-bench-view')!.dispatchEvent(Object.assign(new Event(type), { pointerId: id, clientX: x, clientY: y }));
const tap = ([x, y]: [number, number], id = 1) => {
  finger('pointerdown', id, x, y);
  finger('pointerup', id, x, y);
};

/** What the browser calls when the size of the view changes. */
let resized: () => void;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  [init, starts, frames, contexts, dots, queue, face] = [undefined, true, 0, 0, [], [], 0];
  onFace.mockReset();
  onSpot.mockReset();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => queue.push(run));
  vi.stubGlobal('cancelAnimationFrame', () => { queue = []; });
  vi.stubGlobal('ResizeObserver', class {
    constructor(run: () => void) { queue.push(run); resized = run; }
    observe() {}
    disconnect() {}
  });
  vi.spyOn(console, 'error').mockImplementation(nothing);
  Object.assign(FakeElement.prototype, {
    onpointerdown: null, onpointermove: null, onpointerup: null, onpointercancel: null, setPointerCapture: nothing,
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 360, bottom: 300, width: 360, height: 300 }),
    cloneNode() { return new FakeElement('canvas', ''); },
    after(this: FakeElement, next: FakeElement) { this.parentNode!.appendChild(next); },
    getContext(kind: string) {
      if (kind === '2d') return pen;
      contexts++;
      return null;
    },
  });
});
afterEach(async () => {
  render(null, page.root as unknown as Element);
  await wait(200); // its clean-up is not for the next test
  vi.useRealTimers();
});

it('touches what the finger is on, and turns the thing without a touch when it slides', async () => {
  await show();
  expect(dots).toHaveLength(2);
  tap(dots[1]);
  expect(onSpot.mock.calls).toEqual([['right']]);
  finger('pointerdown', 1, 200, 100);
  finger('pointermove', 1, 60, 100);
  finger('pointerup', 1, 60, 100);
  expect(onFace.mock.calls).toEqual([[1]]);
  expect(onSpot).toHaveBeenCalledTimes(1);
});

it('leaves a second finger alone', async () => {
  await show();
  finger('pointerdown', 1, 300, 20);
  tap(dots[0], 2);
  finger('pointermove', 2, 10, 10);
  expect(onSpot).not.toHaveBeenCalled();
  expect(onFace).not.toHaveBeenCalled();
  finger('pointermove', 1, 160, 20);
  expect(onFace).toHaveBeenCalledTimes(1);
});

it('touches nothing while the eye goes to another face, then the places of that face', async () => {
  await show();
  const before = [...dots];
  face = 2;
  await show();
  for (const dot of before) tap(dot);
  expect(onSpot).not.toHaveBeenCalled();
  await wait(1000);
  expect(dots).toHaveLength(1);
  tap(dots[0]);
  expect(onSpot.mock.calls).toEqual([['back']]);
});

it('draws a still thing once', async () => {
  await show();
  await wait(1000);
  const before = frames;
  await show();
  expect(frames).toBe(before);
});

it('goes on with still pictures when 3D is lost and does not come back, and waits a little for it', async () => {
  await show();
  init!.onLost();
  await wait(1000);
  init!.onRestore();
  await wait(4000);
  expect(page.root.querySelectorAll('.g-bench-view')[0].childNodes).toHaveLength(2);
  init!.onLost();
  dots = [];
  await wait(4000);
  expect(dots).toHaveLength(2);
  tap(dots[0]);
  expect(onSpot.mock.calls).toEqual([['left']]);
});

it('plays without 3D, and asks the browser for none when it leaves', async () => {
  starts = false;
  await show();
  expect(dots).toHaveLength(2);
  tap(dots[1]);
  expect(onSpot.mock.calls).toEqual([['right']]);
  render(null, page.root as unknown as Element);
  await wait(200);
  expect(contexts).toBe(0);
});

// Preact cleans up after the next picture, and the browser tells the new size, none, before it.
it('leaves without an error when its size is told once more', async () => {
  await show();
  render(null, page.root as unknown as Element);
  expect(resized).not.toThrow();
});
