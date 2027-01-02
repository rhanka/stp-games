import { afterEach, describe, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { createPerspectiveCamera } from './camera';
import { FluidMeter, keyOf } from './fluidMeter';
import { MOST_PIXELS } from './quality';
import { SCALED_STEPS, ScaledRenderer } from './scaled';
import { setup } from './testContext';
import type { Renderer3D } from './types';

const VIEW = { width: 872, height: 540 };
/** In CSS pixels: a tablet held flat, a phone. */
const [TABLET, PHONE] = [[1280, 800], [412, 915]] as const;
const LOW = SCALED_STEPS.findIndex(({ level }) => level === 'low');

afterEach(() => vi.unstubAllGlobals());

/** A device that is known to need the step `step`. */
function open(step: number, refused?: Parameters<typeof setup>[2]) {
  const clock = { now: 1000 };
  vi.stubGlobal('performance', { now: () => clock.now });
  const kept = new Map([[keyOf('game'), JSON.stringify({ step, wait: 99, next: 1, room: false })]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
  const page = setup(true, undefined, refused, VIEW, ScaledRenderer);
  const camera = createPerspectiveCamera(VIEW, { target: [0, 0, 0], distance: 10, pitch: 0.8, fov: 0.6 });
  let x = 0;
  const scene = (r: Renderer3D) => {
    r.begin(camera, { whole: true });
    r.box((x += 0.1), 0, 0, 1, 1, 1, testTheme.accent);
  };
  /** Draws one frame. Says where the scene and the 2D shapes went, with the size of the viewport they had. */
  const frame = (milliseconds = 16) => {
    clock.now += milliseconds;
    page.calls.length = 0;
    page.renderer.frame((r) => r.rect(10, 10, 20, 20, testTheme.text), scene);
    let [target, size]: [unknown, unknown[]] = [null, []];
    const drawn: { what: string; beside: boolean; size: unknown[] }[] = [];
    for (const { name, args } of page.calls) {
      if (name === 'bindFramebuffer' && args[0] !== 'READ_FRAMEBUFFER') target = args[1];
      if (name === 'viewport') size = args.slice(2);
      if (name === 'drawElementsInstanced' || name === 'drawArrays') drawn.push({ what: name === 'drawArrays' ? `flat ${args[2]}` : 'solid', beside: target !== null, size });
    }
    return drawn;
  };
  return { ...page, frame };
}
/** Pixels of the scene, and of the canvas, for one CSS pixel. */
function pixels(step: number, [width, height]: readonly [number, number], device: number) {
  const { canvas, frame, renderer } = open(step);
  renderer.resize(width, height, device);
  const solid = frame().filter(({ what }) => what === 'solid').at(-1)!;
  return { scene: (solid.size[0] as number) / width, canvas: canvas.width / width, area: (solid.size[0] as number) * (solid.size[1] as number) };
}

describe('a scene on a slow device', () => {
  it('tells the game which of the two low resolution steps actually drew the scene', () => {
    for (const step of [LOW, LOW + 1]) {
      const { renderer } = open(step);
      renderer.resize(...TABLET, 1);
      let share: number | undefined;
      renderer.frame(() => {}, r => {
        share = r.resolution;
        r.begin(createPerspectiveCamera(VIEW, { distance: 10 }));
      });
      expect(share).toBe(SCALED_STEPS[step].ratio);
    }
  });

  it('has fewer pixels, and what is written over it always has them all', () => {
    for (const [size, device] of [[TABLET, 1.5], [TABLET, 1], [PHONE, 2.6]] as const) {
      const seen = SCALED_STEPS.map((_, step) => pixels(step, size, device));
      expect(seen[0].scene).toBeCloseTo(seen[0].canvas, 3);
      for (const [step, { canvas, scene }] of seen.entries()) {
        expect(canvas, `${size}, step ${step}`).toBe(seen[0].canvas);
        if (step > 0) expect(scene).toBeLessThanOrEqual(seen[step - 1].scene);
      }
      expect(seen[1].area).toBeLessThan(0.7 * MOST_PIXELS);
      expect(seen.at(-1)!.area).toBeLessThan(0.45 * MOST_PIXELS);
    }
    // A small screen has few pixels already: at low, a phone has nearly those that it always had, 1.25.
    expect(pixels(LOW, PHONE, 2.6).scene).toBeGreaterThan(1.2);
  });

  it('is drawn beside the canvas, then laid on it under the 2D shapes', () => {
    const { calls, canvas, frame, renderer } = open(LOW);
    renderer.resize(...TABLET, 1.5);
    const drawn = frame();
    const all = [canvas.width, canvas.height];
    const [lay, flat] = drawn.slice(-2);
    expect(drawn.slice(0, -2).every(({ beside, size }) => beside && (size[0] as number) < all[0])).toBe(true);
    expect(lay).toEqual({ what: 'flat 3', beside: false, size: all });
    expect(flat).toEqual({ what: 'flat 6', beside: false, size: all });
    // The context is as the 2D renderer counts on it.
    const names = calls.map(({ name, args }) => `${name} ${args[0]}`);
    expect(names.lastIndexOf('enable BLEND')).toBeGreaterThan(names.lastIndexOf('disable BLEND'));
    expect(names.lastIndexOf('activeTexture TEXTURE0')).toBeGreaterThan(calls.findLastIndex(({ name, args }) => name === 'activeTexture' && args[0] !== 'TEXTURE0'));
  });

  it('has its smooth edges once: beside the canvas, for all the pixels of the best device too', () => {
    const { calls, canvas, frame, getContext, renderer } = open(0);
    expect(getContext.mock.lastCall).toEqual(['webgl2', { alpha: false, antialias: false, depth: true }]);
    renderer.resize(...TABLET, 1.5);
    expect(frame().filter(({ what }) => what === 'solid').at(-1)).toEqual({ what: 'solid', beside: true, size: [canvas.width, canvas.height] });
    expect(calls.filter(({ name }) => name === 'renderbufferStorageMultisample').map(({ args }) => args[1])).toEqual([4, 4]);
    // A polygon is the only 2D shape that has no smooth edge of its own: it gets a hair around it.
    const corners = (scene: boolean) => {
      const page = scene ? { calls, renderer } : setup(false);
      page.calls.length = 0;
      page.renderer.frame((r) => r.poly([10, 10, 30, 10, 20, 30], testTheme.text), scene ? (r) => r.begin(createPerspectiveCamera(VIEW, { target: [0, 0, 0], distance: 10, pitch: 0.8, fov: 0.6 })) : undefined);
      return page.calls.filter(({ name }) => name === 'drawArrays').at(-1)!.args[2];
    };
    expect([corners(true), corners(false)]).toEqual([3 + 3 * 6, 3]);
  });

  it('makes its picture once, and frees it with the round', () => {
    const { frame, named, renderer, calls } = open(LOW);
    renderer.resize(...TABLET, 1.5);
    frame();
    for (let i = 0; i < 5; i++) {
      frame();
      expect(named('createFramebuffer', 'createRenderbuffer', 'createTexture')).toEqual([]);
    }
    calls.length = 0;
    renderer.dispose();
    expect(named('deleteFramebuffer')).toHaveLength(2);
    expect(named('deleteRenderbuffer')).toHaveLength(2);
  });

  it('keeps all its pixels on a device that refuses the picture, without a word to the player', () => {
    const told = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { canvas, frame, onSimple, renderer } = open(LOW, { call: 'renderbufferStorageMultisample' });
    renderer.resize(...TABLET, 1.5);
    for (let i = 0; i < 3; i++) expect(frame().find(({ what }) => what === 'solid')).toEqual({ what: 'solid', beside: false, size: [canvas.width, canvas.height] });
    expect(told).toHaveBeenCalledTimes(1);
    expect(onSimple).not.toHaveBeenCalled();
    told.mockRestore();
  });

  it('never changes the canvas during a round, and first gives pixels, with the same lights', () => {
    const { canvas, frame, named, renderer } = open(0);
    renderer.resize(...TABLET, 1.5);
    renderer.newRound();
    frame();
    const [width, height] = [canvas.width, canvas.height];
    let small = 0;
    // A little too slow for the best step.
    for (let i = 0; i < 40 && !small; i++) {
      const solid = frame(22).filter(({ what }) => what === 'solid').at(-1)!;
      if ((solid.size[0] as number) < width) small = solid.size[0] as number;
      expect(named('linkProgram').length, 'only the one that lays the picture').toBeLessThanOrEqual(1);
    }
    expect(small / width).toBeCloseTo(0.72, 2);
    expect(renderer.level).toBe('high');
    expect([canvas.width, canvas.height]).toEqual([width, height]);
  });

  it('follows what the player asks for', () => {
    const { frame, renderer, canvas } = open(0);
    renderer.resize(...TABLET, 1.5);
    const share = () => (frame().filter(({ what }) => what === 'solid').at(-1)!.size[0] as number) / canvas.width;
    renderer.setImage('fluide');
    expect([renderer.level, +share().toFixed(2)]).toEqual(['low', 0.72]);
    renderer.setImage('belle');
    expect([renderer.level, share()]).toEqual(['high', 1]);
  });
});

it('keeps the last level with lights on a device that shows 25 pictures per second there, and no less', () => {
  const store = { getItem: () => null, setItem: () => {} };
  const stepOn = (slowest: number) => {
    const meter = new FluidMeter('a', undefined, store, SCALED_STEPS);
    meter.begin();
    for (let i = 0; i < 400; i++) meter.add(Math.max(16.7, slowest * SCALED_STEPS[meter.step].cost));
    return meter.step;
  };
  const LIT = SCALED_STEPS.length - 2;
  expect(stepOn(12)).toBe(0);
  expect(stepOn(38 / SCALED_STEPS[LIT].cost)).toBe(LIT);
  expect(stepOn(44 / SCALED_STEPS[LIT].cost)).toBe(LIT + 1);
});
