import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { BANDS, FADE, FluidRenderer, FluidScene, slide } from './fluid';
import { keyOf, STEPS } from './fluidMeter';
import { createStageCamera, type Pose } from './stage';
import { setup } from './testContext';
import type { Color } from '../gl/types';
import type { Lamp, Renderer3D, SceneLook } from './types';
import { sceneStats } from './testing';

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
      if (name === 'scissor' && args[0] === 0) band = [0, args[1], args[2], (args[1] as number) + (args[3] as number)];
      if (name === 'drawElementsInstanced') shapes[target === null ? 'screen' : band.length > 0 ? 'still' : 'maps']++;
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
    for (let i = 0; i < BANDS + FADE; i++) expect(frame(0).laid, `frame ${i}`).toBe(true);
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

  it.each([
    ['copies nothing, without a word', { pixels: [0, 0, 0, 0] }], ['copies nothing and says an error', { error: 'INVALID_OPERATION', pixels: [0, 0, 0, 0] }],
    ['copies no depth', { pixels: [255, 0, 255, 255] }],
  ])('is left out on a device that %s, as soon as the graphics card has answered', (_, answer) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { frame } = open(3, { call: 'blitFramebuffer', when: (args) => args[8] === 3, silent: true, ...answer });
    frame();
    // Nothing moves, and yet the answer is heard, and the whole scene is drawn in this very frame.
    expect(frame(0).screen).toBeGreaterThan(1);
    for (let i = 0; i < 3; i++) expect(frame()).toMatchObject({ screen: 3, still: 0, laid: false });
  });

  it('is left out on a device that refuses only the bands, before they are shown', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let copies = 0;
    const { frame, state } = open(3, { call: 'blitFramebuffer', when: (args) => args[8] === 3 && ++copies === 2, silent: true, pixels: [0, 0, 0, 0] });
    expect(frame().laid).toBe(true);
    state.sun = 1;
    for (let i = 0; i < BANDS; i++) expect(frame().laid).toBe(true);
    frame();
    expect(frame()).toMatchObject({ screen: 3, laid: false });
  });

  it('never makes the page wait for the graphics card, and always shows the scenery meanwhile', () => {
    let late = true;
    const { frame, state, stalls } = open(3, { call: '', late: () => late });
    const some = (frames: number) => Array.from({ length: frames }, () => frame());
    frame();
    stalls.length = 0; // those of the start
    state.sun = 1;
    expect(some(20).every(({ still, laid }) => laid && still === 0), 'the first picture stays until it is known').toBe(true);
    late = false;
    const drawn = some(BANDS);
    expect(drawn.every(({ laid }) => laid)).toBe(true);
    expect(drawn.some(({ still }) => still > 0), 'then the new one is drawn').toBe(true);
    late = true;
    expect(some(FADE + 5).every(({ laid }) => laid)).toBe(true);
    late = false;
    expect(some(FADE + 5).every(({ laid }) => laid)).toBe(true);
    expect(stalls).toEqual([]);
  });

  it('is proved once for each way of drawing it', () => {
    const { frame, state } = open(3);
    const asked = (frames: number) => Array.from({ length: frames }, () => frame().calls).flat().filter((name) => name === 'readPixels').length;
    expect(asked(1)).toBeGreaterThan(0);
    expect(asked(30)).toBe(0);
    state.sun = 1;
    expect(asked(BANDS)).toBeGreaterThan(0);
    asked(FADE + 2);
    state.sun = 2;
    expect(asked(BANDS + FADE)).toBe(0);
  });

  it('is cut in bands, and the maps of its shadows are not', () => {
    const { frame, state, calls } = open(3);
    const cutAt = () => {
      let [cut, target, box]: [boolean, unknown, unknown[]] = [false, null, []];
      const drawn: { name: string; target: unknown; cut: boolean; box: unknown[] }[] = [];
      for (const { name, args } of calls) {
        if (name === 'bindFramebuffer') target = args[1];
        else if (name === 'scissor') box = args;
        else if ((name === 'enable' || name === 'disable') && args[0] === 'SCISSOR_TEST') cut = name === 'enable';
        else if (name === 'clear' || name === 'drawElementsInstanced') drawn.push({ name, target, cut, box });
      }
      expect(cut, 'nothing stays cut after a frame').toBe(false);
      return drawn;
    };
    frame();
    const [shadow, height] = cutAt().filter(({ name }) => name === 'clear');
    expect(shadow.cut, 'the whole map is emptied').toBe(false);
    expect(height.cut).toBe(false);
    state.sun = 1;
    for (let band = 0; band < BANDS; band++) {
      frame();
      const drawn = cutAt();
      const bands = drawn.filter(({ cut, box }) => cut && box[0] === 0);
      expect(bands.filter(({ name }) => name === 'clear'), `band ${band}`).toHaveLength(1);
      expect(bands.length).toBeGreaterThan(1);
      const still = bands[0].target;
      expect(still).not.toBe(null);
      for (const one of drawn) {
        if (one.target === still) expect(one.cut, 'a band draws no more than itself').toBe(true);
        else if (one.name === 'clear') expect(one.cut).toBe(false);
      }
      // Both maps, and the new sheet, which is marked as empty.
      expect(drawn.filter(({ name, target }) => name === 'clear' && target !== still && target !== null)).toHaveLength(band ? 0 : 3);
    }
  });

  it('shows the scenery in every frame while the window is pulled, without any wait', () => {
    const { frame, renderer, stalls } = open(3);
    frame();
    stalls.length = 0; // those of the start
    for (let i = 1; i < 40; i++) {
      renderer.resize(100 + i, 200 + i, 2);
      for (let n = 0; n <= i % 3; n++) expect(frame()).toMatchObject({ laid: true });
    }
    expect(stalls).toEqual([]);
  });

  it('is left out when only a new size is refused', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let copies = 0;
    const { frame, renderer } = open(3, { call: 'blitFramebuffer', when: (args) => args[8] === 3 && ++copies === 2, silent: true, pixels: [0, 0, 0, 0] });
    frame();
    renderer.resize(120, 240, 2);
    for (let i = 0; i < 21; i++) frame(0);
    expect(frame()).toMatchObject({ screen: 3, laid: false });
  });

  it.each([['the first picture', 1], ['the one in bands', 3], ['the first one of a new size', 5]])('is left out when nothing at all can be read of %s, whatever was read before', (_, from) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let reads = 0;
    const { frame, state, renderer } = open(3, { call: 'readPixels', when: () => ++reads >= from, silent: true, nothing: true, error: 'INVALID_OPERATION' });
    frame();
    frame();
    state.sun = 1;
    for (let i = 0; i < BANDS + FADE + 3; i++) frame();
    renderer.resize(120, 240, 2);
    for (let i = 0; i < 3; i++) frame();
    expect(frame()).toMatchObject({ screen: 3, still: 0, laid: false });
  });

  it.each([['is heard', false], ['never comes', true]])('leaves nothing behind when the answer %s', (_, never) => {
    let late = never;
    const { frame, state, renderer, calls } = open(3, { call: '', late: () => late });
    const all: string[] = [];
    const some = (frames: number) => { for (let i = 0; i < frames; i++) all.push(...frame().calls); };
    some(4);
    state.sun = 1;
    some(BANDS + 2);
    state.look = { ...state.look, set: 'b' };
    some(4);
    renderer.resize(120, 240, 2);
    some(4);
    calls.length = 0;
    renderer.dispose();
    all.push(...calls.map(({ name }) => name));
    const count = (name: string) => all.filter((one) => one === name).length;
    expect(count('fenceSync')).toBeGreaterThan(2);
    expect(count('deleteSync')).toBe(count('fenceSync'));
    expect(count('deleteBuffer')).toBeGreaterThanOrEqual(count('createBuffer'));
  });

  it('keeps no question that has no answer, when the context is lost at that very moment', () => {
    const { frame } = open(3, { call: 'fenceSync', silent: true, nothing: true });
    const { calls, laid } = frame();
    expect(laid).toBe(true);
    expect(calls).toContain('deleteBuffer');
    expect(frame()).toMatchObject({ laid: true });
    expect(frame().calls).not.toContain('getBufferSubData');
  });

  it('never leaves the canvas cut when a band cannot be drawn', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let cut = false;
    const { frame, calls } = open(3, { call: 'drawElementsInstanced', when: () => {
      const last = calls.findLast(({ name, args }) => (name === 'enable' || name === 'disable') && args[0] === 'SCISSOR_TEST');
      const fails = !cut && last?.name === 'enable' && calls.findLast(({ name }) => name === 'scissor')!.args[0] === 0;
      cut ||= fails;
      return fails;
    } });
    const { screen } = frame();
    expect(cut).toBe(true);
    expect(screen).toBeGreaterThan(0);
    expect(calls.findLast(({ args }) => args[0] === 'SCISSOR_TEST')!.name).toBe('disable');
  });

  it('is copied whole after its last band, and its samples are kept until then', () => {
    const { frame, state, calls, canvas } = open(3);
    frame();
    state.sun = 1;
    for (let band = 1; band <= BANDS; band++) {
      const { calls: names } = frame();
      const copies = calls.filter(({ name, args }) => name === 'blitFramebuffer' && args[8] === 3).map(({ args }) => args.slice(0, 8));
      expect(names.includes('invalidateFramebuffer')).toBe(band === BANDS);
      expect(copies).toHaveLength(band === BANDS ? 1 : 0);
      for (const [x, y, right, top, ...to] of copies as number[][]) {
        expect([x, y]).toEqual([0, 0]);
        expect(right).toBeGreaterThan(canvas.width);
        expect(top).toBeGreaterThan(canvas.height);
        expect(to).toEqual([x, y, right, top]);
      }
    }
  });

  it('changes at once, without a fade, for a player who asks for less motion', () => {
    const { frame, state, renderer } = open(3);
    renderer.reducedMotion = true;
    frame();
    state.sun = 1;
    for (let i = 0; i < BANDS + 1; i++) expect(frame(0).laid).toBe(true); // the last one hears that the picture is good
    expect(frame(0).laid).toBe(false);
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

  const ordinary = [1.5, 0, 0, 0, 0, 2, 0, 0, 0, 0, -1.02, -1, 0, 0, -0.2, 0];
  const good = matrix({});
  /** The same matrix with other numbers at some places. */
  const but = (...changes: [place: number, value: number][]) => {
    const one = new Float32Array(good);
    for (const [place, value] of changes) one[place] = value;
    return one;
  };
  it.each<[string, ArrayLike<number>, ArrayLike<number>]>([
    ['0 in [15], even when nothing has moved', ordinary, ordinary], ['0 in [15] of the new one', good, ordinary],
    ['no width in the new one', good, but([0, 0], [12, 0])], ['no height in the new one', good, but([5, 0], [9, 0], [13, 0])],
    ['no width in the last one', but([0, 0], [12, 0]), good], ['no height in the last one', but([5, 0], [9, 0], [13, 0]), good],
    ['no width in both', but([0, 0], [12, 0]), but([0, 0], [12, 0])],
    ...[0, 5, 10, 15].flatMap((at): [string, ArrayLike<number>, ArrayLike<number>][] => [NaN, Infinity].flatMap((value) => [
      [`${value} in [${at}] of the new one`, good, but([at, value])], [`${value} in [${at}] of the last one`, but([at, value]), good],
    ])),
  ])('is refused, and its place stays what it was, with %s', (_, from, to) => {
    const out = new Float32Array([0.9, 0.8, 0.1, 0.2]);
    const before = [...out];
    expect(slide(out, new Float32Array(from), new Float32Array(to))).toBe(false);
    expect([...out]).toEqual(before);
  });
});

it('makes the still picture again when the sky of the simple rendering changes, and only then', () => {
  const { frame, state } = open(5);
  const middle: [number, number, number] = [0.03, 0.05, 0.06];
  const backdrop = { top: middle, middle, bottom: middle, horizon: 0.5 };
  state.look = { ...state.look, backdrop };
  expect(frame().still).toBeGreaterThan(0);
  for (let i = 0; i < 5; i++) expect(frame().still).toBe(0);
  // The same mood and the same background: another horizon.
  state.look = { ...state.look, backdrop: { ...backdrop, middle: [0.4, 0.6, 0.9] } };
  /** Frames until a new picture is begun. */
  const again = () => { for (let i = 0; i < 40; i++) if (frame().still > 0) return true; return false; };
  expect(again()).toBe(true);
  for (let i = 0; i < 40; i++) frame();
  for (let i = 0; i < 5; i++) expect(frame().still).toBe(0);
  // Then other numbers in the same look.
  (state.look.backdrop as unknown as { middle: number[] }).middle[2] = 0.2;
  expect(again()).toBe(true);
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
  expect(sceneStats(scene).instances).toBe(1);
});
