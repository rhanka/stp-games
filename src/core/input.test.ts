import { signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InputEvent } from './contract';
import { attachInput, detectSwipe } from './input';
import { createSession } from './session';

it('detects the four directions', () => {
  expect(detectSwipe(50, 5, 0.2)).toBe('right');
  expect(detectSwipe(-50, 5, 0.2)).toBe('left');
  expect(detectSwipe(5, 50, 0.2)).toBe('down');
  expect(detectSwipe(5, -50, 0.2)).toBe('up');
});

it('ignores taps, slow drags and diagonals', () => {
  expect(detectSwipe(10, 0, 0.1)).toBeNull();
  expect(detectSwipe(80, 0, 1)).toBeNull();
  expect(detectSwipe(50, 45, 0.2)).toBeNull();
});

describe('attached to a round', () => {
  const init = (type: string, fields: object) => Object.assign(new Event(type, { cancelable: true }), fields);

  function setup() {
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    vi.stubGlobal('Element', class {});
    const canvas = Object.assign(new EventTarget(), {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }),
      setPointerCapture: vi.fn(),
    });
    const received: InputEvent[] = [];
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: 1, view: { width: 100, height: 100 } },
      create: () => ({
        status: signal(''), score: signal(null), outcome: signal(null),
        input: (event) => received.push(event), update: () => {}, render: () => {}, dispose: () => {},
      }),
    });
    const source = attachInput({
      canvas: canvas as unknown as HTMLCanvasElement,
      view: { width: 100, height: 100 },
      isActive: () => session.state.peek().phase === 'playing',
      send: session.input,
    });
    session.onInterrupt(source.release);
    session.start({});
    const key = (type: 'keydown' | 'keyup', code: string, repeat = false) =>
      page.dispatchEvent(init(type, { code, repeat }));
    const pointer = (type: string, clientX: number, clientY: number, pointerId = 1) =>
      canvas.dispatchEvent(init(type, { clientX, clientY, pointerId, pointerType: 'touch', button: 0 }));
    return { session, source, canvas, received, key, pointer };
  }

  afterEach(() => vi.unstubAllGlobals());

  const left = (phase: 'down' | 'up') => ({ type: 'action', action: 'left', phase });

  it.each(['pause', 'stop', 'restart'] as const)('releases the held key and the pointer to the game before %s', (method) => {
    const { session, received, key, pointer } = setup();
    key('keydown', 'ArrowLeft');
    pointer('pointerdown', 20, 40);
    pointer('pointermove', 60, 80);
    received.length = 0;
    session[method]();
    expect(received).toEqual([left('up'), { type: 'pointer', phase: 'cancel', x: 30, y: 40 }]);
  });

  it('starts afresh after a pause', () => {
    const { session, received, key, pointer } = setup();
    key('keydown', 'ArrowLeft');
    pointer('pointerdown', 20, 40);
    session.pause();
    received.length = 0;
    key('keyup', 'ArrowLeft');
    session.resume();
    pointer('pointerup', 20, 40);
    expect(received).toEqual([]);
    key('keydown', 'ArrowLeft');
    key('keyup', 'ArrowLeft');
    pointer('pointerdown', 20, 40, 2);
    expect(received).toEqual([left('down'), left('up'), { type: 'pointer', phase: 'down', x: 10, y: 20 }]);
  });

  it('keeps the gesture when the pointer cannot be captured', () => {
    const { canvas, received, pointer } = setup();
    canvas.setPointerCapture.mockImplementation(() => { throw new Error('NotFoundError'); });
    pointer('pointerdown', 20, 40);
    pointer('pointerup', 20, 40);
    expect(received.map((event) => 'phase' in event && event.phase)).toEqual(['down', 'up']);
  });

  it('cancels a gesture whose release was lost when the same pointer is pressed again', () => {
    const { received, pointer } = setup();
    pointer('pointerdown', 20, 40);
    pointer('pointerdown', 60, 80);
    expect(received.map((event) => 'phase' in event && event.phase)).toEqual(['down', 'cancel', 'down']);
  });

  it('releases what is held when it is detached', () => {
    const { source, received, key } = setup();
    key('keydown', 'ArrowLeft');
    source.dispose();
    key('keydown', 'ArrowRight');
    expect(received).toEqual([left('down'), left('up')]);
  });
});
