/** A WebGL context that only takes notes, and the renderer on it. For tests only. */
import { vi } from 'vitest';
import { testTheme } from '../core/testing';
import { GLRenderer } from '../gl/renderer';
import { SceneRenderer } from './renderer';

export const VIEW = { width: 100, height: 200 };

/** `silent`: the call throws nothing. `error`: what `getError` says once after it. `pixels`: what is read after it, or 200 everywhere.
 * `late`: the graphics card has not finished yet. `nothing`: the call does nothing at all. */
interface Refused { call: string; when?: (args: unknown[]) => boolean; silent?: boolean; nothing?: boolean; error?: string; pixels?: readonly number[]; late?: () => boolean }

/**
 * Logs the calls of a WebGL context. Constants are their own name, and every created object is unique.
 * A program whose source contains `broken` does not link.
 */
export function fakeContext(broken?: string, refused?: Refused) {
  /** `made`: what a call of `create…` gave. */
  const calls: { name: string; args: unknown[]; made?: unknown }[] = [];
  /** What makes the page wait for the graphics card. */
  const stalls: string[] = [];
  let created = 0;
  let error = 'NO_ERROR';
  let pixels: readonly number[] = [200, 200, 200, 255];
  /** What was read into a buffer, by its place, until somebody asks for it. */
  const packed: number[] = [];
  const sources = new Map<unknown, string>();
  const gl = new Proxy({}, {
    get: (_, key) => {
      const name = String(key);
      if (/^[A-Z0-9_]+$/.test(name)) return name === 'COLOR_BUFFER_BIT' ? 1 : name === 'DEPTH_BUFFER_BIT' ? 2 : name;
      return (...args: unknown[]) => {
        if (name === refused?.call && (refused.when?.(args) ?? true)) {
          if (!refused.silent) throw new RangeError('no memory left');
          error = refused.error ?? error;
          pixels = refused.pixels ?? pixels;
          if (refused.nothing) return void calls.push({ name, args });
        }
        const call: (typeof calls)[number] = { name, args };
        calls.push(call);
        if (name === 'bufferData' && args[0] === 'PIXEL_PACK_BUFFER') packed.fill(0);
        const waits = name === 'finish' || name === 'getError' || (name === 'readPixels' && typeof args[6] !== 'number')
          || (name === 'getBufferSubData' && refused?.late?.() === true) || (name === 'clientWaitSync' && args[2] !== 0);
        if (waits) stalls.push(name);
        if (name === 'isContextLost') return false;
        if (name === 'getError') {
          const said = error;
          error = 'NO_ERROR';
          return said;
        }
        if (name === 'readPixels' && typeof args[6] === 'number') return void pixels.forEach((value, i) => (packed[(args[6] as number) + i] = value));
        if (name === 'readPixels') return void (args[6] as Uint8Array).set(pixels);
        if (name === 'getBufferSubData') return void new Uint8Array((args[2] as Uint32Array).buffer).set(packed);
        if (name === 'clientWaitSync') return refused?.late?.() ? 'TIMEOUT_EXPIRED' : 'CONDITION_SATISFIED';
        if (name === 'getExtension') return null;
        if (name === 'checkFramebufferStatus') return broken === 'framebuffer' ? 'FRAMEBUFFER_UNSUPPORTED' : 'FRAMEBUFFER_COMPLETE';
        if (name === 'getUniformLocation') return { program: args[0], uniform: args[1] };
        if (name === 'shaderSource') sources.set(args[0], args[1] as string);
        if (name === 'attachShader') sources.set(args[0], (sources.get(args[0]) ?? '') + sources.get(args[1]));
        if (name === 'getProgramParameter') return broken === undefined || !sources.get(args[0])!.includes(broken);
        return name.startsWith('create') ? (call.made = { id: `${name}${created++}` }) : true;
      };
    },
  });
  return { gl, calls, sources, stalls };
}

/** The renderer of a page on such a context, in a box of the size of `view`, on a screen with two pixels per unit. */
export function setup(scene: boolean, broken?: string, refused?: Parameters<typeof fakeContext>[1], view = VIEW, Renderer = SceneRenderer) {
  const { gl, calls, sources, stalls } = fakeContext(broken, refused);
  const onSimple = vi.fn();
  const context2d = new Proxy({}, { get: () => () => ({}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context2d }) });
  const getContext = vi.fn(() => gl);
  const canvas = Object.assign(new EventTarget(), { width: 0, height: 0, getContext });
  const renderer = new GLRenderer(canvas as unknown as HTMLCanvasElement, {
    view, theme: testTheme, reducedMotion: false, scene: scene ? Renderer : undefined, onLost: () => {}, onRestore: () => {}, onSimple,
  });
  renderer.resize(view.width, view.height, 2);
  const named = (...names: string[]) => calls.filter(({ name }) => names.includes(name));
  return { calls, canvas, getContext, named, onSimple, renderer, sources, stalls };
}
