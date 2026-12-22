import { afterEach, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { GLRenderer } from '../gl/renderer';
import type { Renderer } from '../gl/types';
import { createPerspectiveCamera } from './camera';
import type { Renderer3D } from './types';

afterEach(() => vi.unstubAllGlobals());

/** Logs the calls of a WebGL context. Constants are their own name, and every created object is unique. */
function fakeContext() {
  const calls: { name: string; args: unknown[] }[] = [];
  let created = 0;
  const gl = new Proxy({}, {
    get: (_, key) => {
      const name = String(key);
      if (/^[A-Z0-9_]+$/.test(name)) return name === 'COLOR_BUFFER_BIT' ? 1 : name === 'DEPTH_BUFFER_BIT' ? 2 : name;
      return (...args: unknown[]) => {
        calls.push({ name, args });
        if (name === 'isContextLost') return false;
        if (name === 'getExtension') return null;
        return name.startsWith('create') || name === 'getUniformLocation' ? { id: `${name}${created++}` } : true;
      };
    },
  });
  return { gl, calls };
}

const VIEW = { width: 100, height: 200 };
const camera = createPerspectiveCamera(VIEW, { distance: 10, area: { x: 0, y: 0, width: 100, height: 150 } });

function setup(scene: boolean) {
  const { gl, calls } = fakeContext();
  const context2d = new Proxy({}, { get: () => () => ({}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context2d }) });
  const getContext = vi.fn(() => gl);
  const canvas = Object.assign(new EventTarget(), { width: 0, height: 0, getContext });
  const renderer = new GLRenderer(canvas as unknown as HTMLCanvasElement, {
    view: VIEW, theme: testTheme, reducedMotion: false, scene, onLost: () => {}, onRestore: () => {},
  });
  renderer.resize(100, 200, 2);
  const named = (...names: string[]) => calls.filter(({ name }) => names.includes(name));
  return { calls, canvas, getContext, named, renderer };
}

const flat = (r: Renderer) => r.rect(0, 0, 10, 10, testTheme.accent);
const solid = (r3: Renderer3D) => {
  r3.begin(camera);
  r3.shadow(0, 0, 0, 1, 1);
  r3.box(0, 0, 0, 1, 1, 1, testTheme.accent);
  r3.box(2, 0, 0, 1, 1, 1, testTheme.accent);
  r3.sphere(0, 1, 0, 1, [1, 1, 1, 0.5]);
};

it('asks for a depth buffer only for a scene', () => {
  expect(setup(false).getContext).toHaveBeenCalledWith('webgl2', expect.objectContaining({ depth: false }));
  expect(setup(true).getContext).toHaveBeenCalledWith('webgl2', expect.objectContaining({ depth: true }));
});

it('draws the scene in its area, then the 2D shapes over the whole canvas', () => {
  const { calls, named, renderer } = setup(true);
  calls.length = 0;
  renderer.frame(flat, solid);
  expect(named('drawElementsInstanced', 'drawArrays').map(({ name, args }) => [name, args.at(-1)])).toEqual([
    ['drawElementsInstanced', 2], ['drawElementsInstanced', 1], ['drawElementsInstanced', 1], ['drawArrays', 6],
  ]);
  // One clear, before the scene: the 2D renderer must not erase it.
  expect(named('clear').map(({ args }) => args)).toEqual([[3]]);
  expect(named('viewport').map(({ args }) => args)).toEqual([[0, 100, 200, 300], [0, 0, 200, 400]]);
});

it('follows a new logical size', () => {
  const { calls, named, renderer } = setup(true);
  renderer.setView({ width: 200, height: 200 });
  renderer.resize(200, 200, 1);
  calls.length = 0;
  renderer.frame(flat, solid);
  expect(named('viewport').map(({ args }) => args)).toEqual([[0, 50, 100, 150], [0, 0, 200, 200]]);
});

it('gives the 2D renderer its state back', () => {
  const { calls, renderer } = setup(true);
  /** Value of the last call with this name before the 2D shapes are drawn. */
  const stateAt2D = () => {
    const before = calls.slice(0, calls.findLastIndex(({ name }) => name === 'drawArrays'));
    const last = (name: string) => before.findLast((call) => call.name === name)?.args;
    const enabled = (capability: string) =>
      before.findLast(({ name, args }) => (name === 'enable' || name === 'disable') && args[0] === capability)?.name;
    return {
      program: last('useProgram'), vertexArray: last('bindVertexArray'), buffer: last('bindBuffer'), depthMask: last('depthMask'),
      capabilities: ['BLEND', 'DEPTH_TEST', 'CULL_FACE', 'POLYGON_OFFSET_FILL'].map(enabled),
    };
  };
  renderer.frame(flat);
  const alone = stateAt2D();
  renderer.frame(flat, solid);
  const after = stateAt2D();
  expect([after.program, after.vertexArray, after.buffer]).toEqual([alone.program, alone.vertexArray, alone.buffer]);
  expect(after.depthMask).toEqual([true]);
  expect(after.capabilities).toEqual(['enable', 'disable', 'disable', 'disable']);
});

it('uploads only the instances of the frame', () => {
  const { calls, named, renderer } = setup(true);
  calls.length = 0;
  renderer.frame(flat, solid);
  expect(named('bufferData').map(({ args }) => args.at(-1))).toEqual([40, 20, 20]);
});

it('clears the canvas even when the scene has no camera', () => {
  const { calls, named, renderer } = setup(true);
  calls.length = 0;
  renderer.frame(flat, () => {});
  expect(named('clear')).toHaveLength(1);
  expect(named('drawElementsInstanced')).toHaveLength(0);
});

it('builds its programs and buffers again after a lost context', () => {
  const { calls, canvas, named, renderer } = setup(true);
  const created = () => named('createProgram', 'createBuffer', 'createVertexArray').length;
  const first = created();
  calls.length = 0;
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  expect(created()).toBe(first);
  renderer.frame(flat, solid);
  expect(named('drawElementsInstanced')).toHaveLength(3);
});
