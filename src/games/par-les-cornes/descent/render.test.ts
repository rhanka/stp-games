import { signal } from '@preact/signals';
import { afterEach, expect, it, vi } from 'vitest';
import { followSession } from '../../../core/frames';
import type { SessionState } from '../../../core/session';
import { testTheme } from '../../../core/testing';
import { createPerspectiveCamera } from '../../../gl3d/camera';
import { fakeContext, setup, VIEW } from '../../../gl3d/testContext';
import { RaceRenderer, RunRenderer } from './render';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([true, false])('retries a refused lit program only once, at the next race (recovered %s)', recovered => {
  let tries = 0;
  const { gl, sources } = fakeContext(undefined, { call: 'getProgramParameter',
    when: ([program]) => !!sources.get(program)?.includes('vCrust') && (++tries === 1 || !recovered),
  });
  const race = new RaceRenderer(gl as unknown as WebGL2RenderingContext, { view: VIEW, theme: testTheme, reducedMotion: false });
  expect(race.failure).toBeDefined();
  race.newRound(); // the first call precedes even the first picture
  race.finish();
  race.setImage('fluide');
  expect(tries).toBe(1);
  race.newRound();
  expect(race.failure === undefined).toBe(recovered);
  race.finish();
  race.newRound();
  expect(tries).toBe(2);
  race.dispose();
});

it('keeps canvas antialiasing available on touch, even at reduced medium resolution', () => {
  expect(RaceRenderer.beside).toBe(false);
});

it('keeps the low shader small and blends distant snow and objects into the mist', () => {
  const { gl, sources } = fakeContext();
  const race = new RaceRenderer(gl as unknown as WebGL2RenderingContext, { view: VIEW, theme: testTheme, reducedMotion: false, level: 'low' });
  const vertex = [...sources.values()].find(s => s.includes('out float vCrust;'))!;
  const fragment = [...sources.values()].find(s => s.includes('in float vCrust;') && !s.includes('gl_Position'))!;
  expect(vertex).toContain('smoothstep');
  expect(fragment).toContain('vFog');
  expect(fragment).not.toMatch(/vWorld|vLocal|vGrain|vSurface/);
  expect(vertex).not.toMatch(/out vec[34] v(World|Local|Grain|Surface)/);
  race.dispose();
});

function atFloor(Renderer: typeof RunRenderer = RaceRenderer) {
  let now = 100;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => key.endsWith('.par-les-cornes') ? JSON.stringify({ step: 4, wait: 9 }) : null,
    setItem: () => {},
  });
  const canvas = setup(true, undefined, undefined, VIEW, Renderer);
  const camera = createPerspectiveCamera(VIEW, { distance: 10, area: { x: 0, y: 0, ...VIEW } });
  let x = 0;
  const draw = () => canvas.renderer.frame(() => {}, r3 => {
    r3.begin(camera);
    r3.box(x++, 0, 0, 1, 1, 1, testTheme.accent);
  });
  return { ...canvas, draw, advance(ms: number) { now += ms; } };
}

it('uses the full pixel budget of an isolated rider even with a saved race floor', () => {
  const { renderer, canvas } = atFloor(RunRenderer);
  try {
    renderer.resize(480, 360, .95);
    expect([canvas.width, canvas.height]).toEqual([456, 342]);
  } finally {
    renderer.dispose();
  }
});

it.each(['pause', 'new round', 'context restore', 'hidden tab', 'a backward clock jump'] as const)('draws again at the floor after %s', moment => {
  const { renderer, canvas, draw, named, advance } = atFloor();
  try {
    draw();
    expect(canvas.width).toBe(480);
    expect(renderer.ready()).toBe(false);
    switch (moment) {
      case 'pause': renderer.interruptTiming(); break;
      case 'new round': renderer.newRound(); break;
      case 'context restore': {
        const lost = new Event('webglcontextlost', { cancelable: true });
        canvas.dispatchEvent(lost);
        expect(lost.defaultPrevented).toBe(true);
        canvas.dispatchEvent(new Event('webglcontextrestored'));
        break;
      }
      case 'hidden tab': advance(60_000); break; // no animation callbacks while hidden
      case 'a backward clock jump': advance(-10); break;
    }
    expect(renderer.ready()).toBe(true);
    draw();
    expect(named('drawElementsInstanced')).toHaveLength(2);
    expect(canvas.width).toBe(480);
  } finally {
    renderer.dispose();
  }
});

it('keeps drawing at the floor after a NaN work measurement', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { renderer, draw, named, advance } = atFloor();
  try {
    draw();
    vi.mocked(performance.now).mockReturnValueOnce(NaN);
    vi.advanceTimersByTime(3);
    advance(33);
    draw();
    expect(renderer.ready()).toBe(false);
    advance(33);
    expect(renderer.ready()).toBe(true);
    draw();
    expect(named('drawElementsInstanced')).toHaveLength(3);
  } finally {
    renderer.dispose();
  }
});

it('gives slow drawing a bounded interval and draws the final frame even inside it', () => {
  const { renderer, draw, named, advance } = atFloor();
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const game = {} as Extract<SessionState, { phase: 'ended' }>['game'];
  const state = signal<SessionState>({ phase: 'playing', game });
  const stop = followSession({ state, tick: () => {} }, draw, () => renderer.ready());
  try {
    draw();
    advance(300);
    draw();
    advance(249);
    expect(renderer.ready()).toBe(false);
    advance(1);
    expect(renderer.ready()).toBe(true);
    draw();
    expect(renderer.ready()).toBe(false);
    state.value = { phase: 'ended', game, outcome: { result: 'finished', message: 'Fini' } };
    expect(named('drawElementsInstanced')).toHaveLength(4);
    expect(named('isSync')).toHaveLength(0);
  } finally {
    stop();
    renderer.dispose();
  }
});
