import { afterEach, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { GLRenderer } from './renderer';

afterEach(() => vi.unstubAllGlobals());

/** Accepts every call: only the context events matter here. */
const fakeContext = () => new Proxy({}, {
  get: (_, name) => (name === 'isContextLost' ? () => false : /^[A-Z0-9_]+$/.test(String(name)) ? 1 : () => (name === 'getExtension' ? null : {})),
  set: () => true,
});

function setup(context: object | null) {
  vi.stubGlobal('document', { createElement: () => ({ getContext: fakeContext }) });
  const canvas = Object.assign(new EventTarget(), { width: 0, height: 0, getContext: () => context });
  const onLost = vi.fn();
  const onRestore = vi.fn();
  const create = () => new GLRenderer(canvas as unknown as HTMLCanvasElement, {
    view: { width: 10, height: 10 }, theme: testTheme, reducedMotion: false, onLost, onRestore,
  });
  return { canvas, create, onLost, onRestore };
}

it('reports a lost context, asks for its return, then reports the return', () => {
  const { canvas, create, onLost, onRestore } = setup(fakeContext());
  const renderer = create();
  const lost = new Event('webglcontextlost', { cancelable: true });
  canvas.dispatchEvent(lost);
  expect(lost.defaultPrevented).toBe(true);
  expect(onLost).toHaveBeenCalledOnce();
  expect(onRestore).not.toHaveBeenCalled();
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  expect(onRestore).toHaveBeenCalledOnce();
  renderer.dispose();
  canvas.dispatchEvent(new Event('webglcontextlost'));
  expect(onLost).toHaveBeenCalledOnce();
});

it('draws another view with the same context, and says when it could not draw', () => {
  let lost = false;
  const context = new Proxy(fakeContext(), {
    get: (target, name) => (name === 'isContextLost' ? () => lost : Reflect.get(target, name)),
  });
  const { canvas, create } = setup(context);
  const renderer = create();
  renderer.setView({ width: 20, height: 40 });
  renderer.resize(60, 120, 1);
  const draw = vi.fn();
  expect(renderer.frame(draw)).toBe(true);
  expect([renderer.width, renderer.height, canvas.width, canvas.height]).toEqual([20, 40, 60, 120]);
  lost = true;
  expect(renderer.frame(draw)).toBe(false);
  expect(draw).toHaveBeenCalledOnce();
});

it('throws when WebGL2 is not available', () => {
  expect(setup(null).create).toThrow('WebGL2 is not available');
});
