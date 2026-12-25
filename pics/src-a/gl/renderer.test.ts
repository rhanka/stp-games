import { afterEach, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { SceneRenderer } from '../gl3d/renderer';
import { GLRenderer } from './renderer';

/** Position, place in the box, box, colour, kind. */
const FLOATS_PER_VERTEX = 13;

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
    view: { width: 10, height: 10 }, theme: testTheme, reducedMotion: false, scene: scene ? SceneRenderer : undefined, onLost, onRestore,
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

it('forgets the frames of a lost context: they never end, and would hold the picture back for ever', () => {
  const EXPIRED = 1; // every constant of the fake context
  const context = new Proxy(fakeContext(), {
    get: (target, name) => (name === 'clientWaitSync' ? () => EXPIRED : Reflect.get(target, name)),
  });
  const { canvas, create } = setup(context);
  const renderer = create(true);
  let width = 0;
  const send = () => renderer.frame((r) => r.rect(0, 0, ++width, 1, [1, 1, 1, 1]), () => {});
  for (let i = 0; i < 3; i++) {
    expect(renderer.ready()).toBe(true);
    send();
  }
  expect(renderer.ready()).toBe(false);
  canvas.dispatchEvent(new Event('webglcontextlost'));
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  expect(renderer.ready()).toBe(true);
  // Those of the new context count again.
  for (let i = 0; i < 3; i++) send();
  expect(renderer.ready()).toBe(false);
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

it('covers the whole canvas with a clear that fades, around the box of the game too', () => {
  const sheets: number[][] = [];
  const context = new Proxy(fakeContext(), {
    get: (target, name) => (name === 'bufferSubData'
      ? (_: number, __: number, data: Float32Array, from: number) => {
        const corners = Array.from({ length: 6 }, (_, i) => [data[from + i * FLOATS_PER_VERTEX], data[from + i * FLOATS_PER_VERTEX + 1]]);
        for (const pick of [0, 1]) sheets.push([Math.min(...corners.map((at) => at[pick])), Math.max(...corners.map((at) => at[pick]))]);
      }
      : Reflect.get(target, name)),
  });
  const renderer = setup(context).create();
  // One CSS px for a unit: the box starts 20 px from the left and 30 from the top.
  renderer.resize(100, 200, 1, { x: 20, y: 30, width: 10 });
  renderer.frame((r) => {
    r.opacity(0.5);
    r.clear();
  });
  expect(sheets[0][0]).toBeLessThanOrEqual(-20);
  expect(sheets[0][1]).toBeGreaterThanOrEqual(80);
  expect(sheets[1][0]).toBeLessThanOrEqual(-30);
  expect(sheets[1][1]).toBeGreaterThanOrEqual(170);
});

it('throws when WebGL2 is not available', () => {
  expect(setup(null).create).toThrow('WebGL2 is not available');
});

it('fades what follows an opacity, lets the scene show through a clear, and starts each frame afresh', () => {
  const frames: { alphas: number[]; clears: number }[] = [];
  const now = { alphas: [] as number[], clears: 0 };
  const context = new Proxy(fakeContext(), {
    get: (target, name) => {
      if (name === 'clear') return () => void now.clears++;
      if (name === 'bufferSubData') {
        return (_: number, __: number, data: Float32Array, from: number, length: number) => {
          const used = data.subarray(from, from + length);
          for (let i = FLOATS_PER_VERTEX - 2; i < used.length; i += FLOATS_PER_VERTEX * 6) now.alphas.push(used[i]);
        };
      }
      return Reflect.get(target, name);
    },
  });
  const renderer = setup(context).create();
  renderer.resize(10, 10, 1);
  for (let i = 0; i < 2; i++) {
    Object.assign(now, { alphas: [], clears: 0 });
    renderer.frame((r) => {
      r.rect(0, 0, 4, 4, [1, 1, 1, 1]);
      r.opacity(0.5);
      r.clear();
      r.rect(0, 0, 4, 4, [1, 1, 1, 0.5]);
      r.opacity(1);
      r.rect(0, 0, 4, 4, [1, 1, 1, 1]);
      if (i === 0) r.opacity(0.25);
    });
    frames.push({ ...now });
  }
  // The clear of the frame itself, then the one that fades: a sheet over what is there.
  expect(frames[0]).toEqual({ alphas: [1, 0.5, 0.25, 1], clears: 1 });
  expect(frames[1]).toEqual(frames[0]);
});

it('draws a halo as one shape, whose edge has nothing left', () => {
  const drawn: number[][] = [];
  const context = new Proxy(fakeContext(), {
    get: (target, name) => (name === 'bufferSubData'
      ? (_: number, __: number, data: Float32Array, from: number, length: number) => { drawn.push([...data.subarray(from, from + length)]); }
      : Reflect.get(target, name)),
  });
  const renderer = setup(context).create();
  renderer.resize(10, 10, 1);
  renderer.frame((r) => r.circle(5, 5, 3, [1, 0.5, 0, 1.4], { halo: true }));
  const [vertices] = drawn;
  expect(vertices).toHaveLength(6 * FLOATS_PER_VERTEX);
  // Half width, then alpha, which can go past 1, and the kind.
  expect([vertices[4], vertices[11], vertices[12]].map((value) => Math.round(value * 10) / 10)).toEqual([3, 1.4, 3]);
  renderer.frame((r) => r.circle(5, 5, 3, [1, 0.5, 0, 1]));
  expect(drawn[1][12], 'a plain circle').toBe(1);
});
