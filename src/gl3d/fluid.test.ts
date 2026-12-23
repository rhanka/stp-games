import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { BANDS, FADE, FluidRenderer, FluidScene, slide } from './fluid';
import { keyOf, STEPS } from './fluidMeter';
import { createStageCamera, type Pose } from './stage';
import { setup } from './testContext';
import type { Color } from '../gl/types';
import type { Lamp, Renderer3D, SceneLook } from './types';

const VIEW = { width: 100, height: 200 };
const POSE: Pose = { yaw: 0, pitch: 1, lens: 0.02, scale: 8, x: 50, y: 100 };
const RED: Color = [1, 0, 0, 1];

afterEach(() => vi.unstubAllGlobals());

/** A scene with a scenery, a sun and one thing that moves, on a device that is known to need the step `step`. */
function open(step: number, refused?: Parameters<typeof setup>[2]) {
  let now = 1000;
  vi.stubGlobal('performance', { now: () => now });
  const kept = new Map([[keyOf('game'), JSON.stringify({ step, wait: 99, next: 1, room: false })]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
  const page = setup(true, undefined, refused, VIEW, FluidRenderer);
  const lamp = { at: [0, 1, 0], color: [1, 0.5, 0.2], reach: 3 } as const;
  const lamps: (Lamp & { color: [number, number, number] })[] = [{ ...lamp, color: [...lamp.color] }];
  const look: SceneLook = { set: 'a', lamps, stage: { min: [-5, 0, -5], max: [5, 5, 5] }, whole: true };
  const state = { look, lamps, sun: 0, x: 0, pose: { ...POSE }, clouds: 0 };
  const camera = createStageCamera(VIEW, state.pose);
  const model = () => ({ vertices: new Float32Array(30), indices: new Uint32Array([0, 1, 2]) });
  const far = (r: Renderer3D) => {
    state.clouds++;
    r.halo(0, 3, -4, 9, [1, 1, 0, 0.5]);
  };
  const scene = (r: Renderer3D) => {
    camera.set(state.pose);
    r.begin(camera, state.look);
    r.still('ground', model, () => {});
    r.under(state.sun, far);
    r.sphere(state.x, 1, 0, 0.5, RED);
  };
  /** Draws one frame, and says what was sent to the graphics card. */
  const frame = (move = 0.1) => {
    now += 16;
    state.x += move;
    page.calls.length = 0;
    page.renderer.frame(() => {}, scene);
    let target: unknown = null;
    const shapes = { screen: 0, still: 0, maps: 0 };
    const store = new Set<unknown>();
    let band: unknown[] = [];
    for (const { name, args } of page.calls) {
      if (name === 'bindFramebuffer' && args[0] !== 'READ_FRAMEBUFFER') target = args[1];
      if (name === 'blitFramebuffer' && args[8] === 3) band = args.slice(0, 4);
      if (name === 'drawElementsInstanced') shapes[target === null ? 'screen' : band.length === 0 && target !== null ? 'still' : 'maps']++;
      store.add(name);
    }
    return { ...shapes, band, laid: page.calls.some(({ name, args }) => name === 'depthFunc' && args[0] === 'ALWAYS'), calls: page.calls.map(({ name }) => name) };
  };
  return { ...page, state, frame };
}

describe('a still picture under the best level', () => {
  it('is not used on the best device, which draws everything at each frame', () => {
    const { frame, state } = open(0);
    frame();
    const { screen, laid } = frame();
    expect(laid).toBe(false);
    expect(screen).toBe(3); // the ground, the sun, the ball
    expect(state.clouds).toBe(2);
  });

  it.each([1, 2, 3, 4, 5])('is drawn once at step %i, then only what moves is drawn', (step) => {
    const { frame, state } = open(step);
    expect(frame().still).toBeGreaterThan(1);
    for (let i = 0; i < 30; i++) {
      const later = frame();
      expect(later).toMatchObject({ screen: 1, still: 0, band: [], laid: true });
    }
    expect(state.clouds).toBe(1);
  });

  it('follows a table that is pushed or seen from further without any new picture', () => {
    const { frame, state } = open(3);
    frame();
    for (let i = 1; i < 10; i++) {
      state.pose = { ...POSE, x: 50 + (i % 3), y: 100 - i / 4, scale: 8 - 0.03 * i };
      expect(frame().still).toBe(0);
    }
    state.pose = { ...POSE, pitch: 1.1 }; // no flat move can show this
    expect(frame().still).toBeGreaterThan(0);
  });

  it('is drawn again in bands when the light changes, one for each frame, then it settles', () => {
    const { frame, state } = open(3);
    frame();
    const whole = frame();
    expect(whole.band).toEqual([]);
    state.sun = 1;
    const bands = Array.from({ length: BANDS }, () => frame().band as number[]);
    expect(bands[0][1]).toBe(0);
    for (let i = 1; i < BANDS; i++) expect(bands[i][1], 'each band starts where the last one ended').toBe(bands[i - 1][3]);
    expect(state.clouds, 'what it shows is taken once').toBe(2);
    for (let i = 0; i < FADE + 3; i++) expect(frame()).toMatchObject({ band: [], still: 0 });
  });

  it('arrives even when nothing moves any more', () => {
    const { frame, state } = open(3);
    frame();
    state.sun = 1;
    for (let i = 0; i < BANDS + FADE - 1; i++) expect(frame(0).laid, `frame ${i}`).toBe(true);
    expect(frame(0).laid).toBe(false); // the screen keeps the last one
  });

  it('does not follow a lamp that trembles, but one that is lit', () => {
    const { frame, state } = open(3);
    frame();
    state.lamps[0].color[0] = 1.05;
    expect(frame().band).toEqual([]);
    state.lamps[0].color[0] = 2;
    expect(frame().band).not.toEqual([]);
  });

  it('gives back the memory that only serves to draw it', () => {
    const { frame } = open(3);
    const names = Array.from({ length: 302 }, () => frame().calls).flat();
    expect(names.filter((name) => name === 'createRenderbuffer').length).toBe(names.filter((name) => name === 'deleteRenderbuffer').length);
  });

  it('is left out on a device that refuses it, and the scene is whole all the same', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { frame } = open(3, { call: 'renderbufferStorageMultisample' });
    frame();
    expect(frame()).toMatchObject({ screen: 3, laid: false });
  });

  it('is drawn again at once when the canvas changes its size', () => {
    const { frame, renderer } = open(4);
    frame();
    frame();
    renderer.resize(120, 240, 2);
    expect(frame().still).toBeGreaterThan(0);
  });
});

describe('the picture on the screen', () => {
  const matrix = (pose: Partial<Pose>) => createStageCamera(VIEW, { ...POSE, ...pose }).views[0].projection;
  it('is moved as the points of the scene are', () => {
    const [from, to] = [matrix({}), matrix({ scale: 8.4, x: 52, y: 96 })];
    const out = new Float32Array(4);
    expect(slide(out, from, to)).toBe(true);
    for (const point of [[1, 2, -3], [-4, 0, 5], [0, 0, 0]]) {
      const at = (m: ArrayLike<number>) => [0, 1].map((axis) => {
        const [value, w] = [axis, 3].map((row) => m[row] * point[0] + m[4 + row] * point[1] + m[8 + row] * point[2] + m[12 + row]);
        return (value / w + 1) / 2;
      });
      const [seen, drawn] = [at(to), at(from)];
      for (const axis of [0, 1]) expect(seen[axis] * out[axis] + out[axis + 2]).toBeCloseTo(drawn[axis], 5);
    }
    expect(slide(out, from, matrix({ lens: 0.03 }))).toBe(false);
  });
});

describe('the canvas', () => {
  beforeEach(() => vi.stubGlobal('localStorage', undefined));
  it('loses pixels before the scene loses its lights', () => {
    const area = STEPS.map((_, step) => {
      const { renderer, canvas, frame } = open(step);
      renderer.resize(1280, 800, 1);
      frame();
      return canvas.width * canvas.height;
    });
    expect(area[0]).toBe(1280 * 800);
    expect(area[1]).toBe(1280 * 800);
    for (let i = 2; i < area.length; i++) expect(area[i]).toBeLessThanOrEqual(area[i - 1]);
    expect(area[4]).toBeLessThan(0.42 * area[0]);
  });

  it('has all its pixels again when only the flat view is shown', () => {
    const { renderer, canvas, frame } = open(4);
    renderer.resize(1000, 600, 1);
    frame();
    expect(canvas.width).toBeLessThan(800);
    renderer.frame((r) => r.rect(0, 0, 10, 10, testTheme.accent));
    expect(canvas.width).toBe(1000);
    frame();
    expect(canvas.width).toBeLessThan(800);
  });
});

it('draws at once what stays when no picture can be kept', () => {
  const scene = new FluidScene({ view: VIEW, theme: testTheme, reducedMotion: false });
  scene.allowed = true;
  scene.begin(createStageCamera(VIEW, POSE), { whole: false });
  scene.under(0, (r) => r.halo(0, 0, 0, 1, RED));
  expect(scene.stats().instances).toBe(1);
});
