import { afterEach, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { GLRenderer } from './renderer';

afterEach(() => vi.unstubAllGlobals());

/** Accepts every call: only the context events matter here. */
const fakeContext = () => new Proxy({}, {
  get: (_, name) => (name === 'isContextLost' ? () => false : name === 'checkFramebufferStatus' ? () => 1 : /^[A-Z0-9_]+$/.test(String(name)) ? 1 : () => (name === 'getExtension' ? null : {})),
  set: () => true,
});

function setup(context: object | null) {
  vi.stubGlobal('document', { createElement: () => ({ getContext: fakeContext }) });
  const canvas = Object.assign(new EventTarget(), { width: 0, height: 0, getContext: () => context });
  const onLost = vi.fn();
  const onRestore = vi.fn();
  const create = (scene = false) => new GLRenderer(canvas as unknown as HTMLCanvasElement, {
    view: { width: 10, height: 10 }, theme: testTheme, reducedMotion: false, scene, onLost, onRestore,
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

/**
 * Refuses the programs whose numbers are in `refused`, and knows the objects that are left. From 1: the 2D one, the soft discs, the
 * lights, the backdrop, the two maps; the simple rendering comes after a refused one of the lights.
 */
function countingContext() {
  const live = new Set<object>();
  const context = { refused: [] as number[], programs: 0, live };
  const gl = new Proxy(fakeContext(), {
    get: (target, key) => {
      const name = String(key);
      if (name === 'getProgramParameter') return () => !context.refused.includes(context.programs);
      if (name.startsWith('create')) {
        return () => {
          if (name === 'createProgram') context.programs++;
          const object = { name };
          live.add(object);
          return object;
        };
      }
      if (name.startsWith('delete')) return (object: object) => { live.delete(object); };
      return Reflect.get(target, key);
    },
  });
  return { gl, context };
}

it.each([[[1]], [[2]], [[3, 4]], [[4, 5]], [[5, 6]], [[6, 7]]])('leaves nothing on the context when the programs %j fail, and can then open in 2D', (refused) => {
  const { gl, context } = countingContext();
  const { create } = setup(gl);
  context.refused = refused;
  expect(() => create(true)).toThrow('WebGL program');
  expect([...context.live]).toEqual([]);
  context.refused = [];
  expect(() => create(false)).not.toThrow();
});

it.each([
  ['restores the scene', [], true],
  ['keeps the scene without its lights when they fail', [3], true],
  ['goes on in 2D when the soft discs fail', [2], false],
  ['goes on in 2D when the simple rendering fails too', [3, 4], false],
])('after a lost context, %s', (_, refused, restored) => {
  const { gl, context } = countingContext();
  const { canvas, create, onRestore } = setup(gl);
  const renderer = create(true);
  canvas.dispatchEvent(new Event('webglcontextlost'));
  Object.assign(context, { programs: 0, refused });
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  expect(onRestore).toHaveBeenCalledOnce();
  expect(onRestore.mock.calls[0][0] === undefined).toBe(restored);
  const draw = vi.fn();
  const drawScene = vi.fn();
  expect(renderer.frame(draw, drawScene)).toBe(true);
  expect(draw).toHaveBeenCalledOnce();
  expect(drawScene).toHaveBeenCalledTimes(restored ? 1 : 0);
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
