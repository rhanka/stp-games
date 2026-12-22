// The observer runs in a browser. Here its logic meets a small stand-in for the page: a canvas whose picture the test chooses.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { installObserver, type Observer } from './observer';

let callbacks: ((now: number) => void)[] = [];
let listeners: Record<string, (event: { timeStamp: number }) => void> = {};
let mutated = () => {};
let time = 0;
let shade = 0; // number of changed pixels in the picture of the game
let status = '';
let canvas: object;
let observer: Observer;

beforeEach(() => {
  callbacks = [];
  listeners = {};
  time = 0;
  shade = 0;
  status = 'À vous.';
  canvas = { width: 160, height: 10 };
  class Context {
    canvas = canvas;
    drawArrays() {}
    drawElements() {}
    drawArraysInstanced() {}
    drawElementsInstanced() {}
  }
  const page = {
    requestAnimationFrame: (callback: (now: number) => void) => callbacks.push(callback),
    addEventListener: (type: string, listener: (event: { timeStamp: number }) => void) => { listeners[type] = listener; },
  } as unknown as Window;
  vi.stubGlobal('window', page);
  vi.stubGlobal('performance', { now: () => time });
  vi.stubGlobal('WebGL2RenderingContext', Context);
  vi.stubGlobal('MutationObserver', class {
    constructor(callback: () => void) { mutated = callback; }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal('document', {
    body: {},
    querySelector: () => canvas,
    querySelectorAll: () => [{ textContent: status }],
    createElement: () => ({
      getContext: () => ({
        canvas: { width: 0, height: 0 },
        drawImage() {},
        getImageData: (_x: number, _y: number, width: number, height: number) => ({
          data: Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => (i / 4 < shade ? 255 : 0)),
        }),
      }),
    }),
  });
  installObserver();
  observer = page.visualQa;
  const context = new Context();
  loop = () => {
    context.drawArrays();
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
});
afterEach(() => vi.unstubAllGlobals());

let loop = () => {};

function frame(at: number) {
  time = at;
  const due = callbacks;
  callbacks = [];
  for (const callback of due) callback(at);
}

test('times the first frame that shows a change', () => {
  observer.rest();
  frame(16);
  frame(32);
  observer.arm();
  listeners.pointerdown({ timeStamp: 40 });
  frame(48);
  expect(observer.reaction()).toEqual({ ms: null, moving: false });
  shade = 100;
  frame(64);
  frame(80);
  expect(observer.reaction()).toEqual({ ms: 24, moving: false });
});

test('a small flicker is not a reaction', () => {
  observer.rest();
  frame(16);
  observer.arm();
  listeners.keydown({ timeStamp: 20 });
  shade = 5;
  frame(32);
  expect(observer.reaction().ms).toBeNull();
});

test('a game that moves by itself needs a clearly larger change', () => {
  observer.rest();
  frame(16);
  shade = 100;
  frame(32);
  observer.arm();
  listeners.keydown({ timeStamp: 40 });
  shade = 250; // 150 more: within twice what it did alone
  frame(48);
  expect(observer.reaction()).toEqual({ ms: null, moving: true });
  shade = 500;
  frame(64);
  expect(observer.reaction().ms).toBe(24);
});

test('a change of the status counts, unless it was changing before', () => {
  observer.rest();
  observer.arm();
  listeners.keydown({ timeStamp: 10 });
  status = 'Case occupée.';
  time = 18;
  mutated();
  expect(observer.reaction().ms).toBe(8);

  observer.rest();
  status = 'Temps : 2 s';
  mutated();
  observer.arm();
  listeners.keydown({ timeStamp: 30 });
  status = 'Temps : 3 s';
  mutated();
  expect(observer.reaction()).toEqual({ ms: null, moving: true });
});

test('counts frames and keeps the longest', () => {
  observer.startFrames();
  for (const at of [0, 50, 100, 300]) frame(at);
  expect(observer.stopFrames()).toEqual({ perSecond: 10, longest: 200 });
});
