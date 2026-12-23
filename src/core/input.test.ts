import { signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InputEvent, Outcome } from './contract';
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

  function setup({ fingers }: { fingers?: 2 } = {}) {
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    vi.stubGlobal('Element', class {});
    const canvas = Object.assign(new EventTarget(), {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }),
      setPointerCapture: vi.fn(),
    });
    const received: InputEvent[] = [];
    const outcome = signal<Outcome | null>(null);
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: 1, view: { width: 100, height: 100 } },
      create: () => ({
        status: signal(''), score: signal(null), outcome,
        input: (event) => received.push(event), update: () => {}, render: () => {}, dispose: () => {},
      }),
    });
    const source = attachInput({
      canvas: canvas as unknown as HTMLCanvasElement,
      view: { width: 100, height: 100 },
      fingers,
      isActive: () => session.state.peek().phase === 'playing',
      send: session.input,
    });
    session.onInterrupt(source.release);
    session.start({});
    const key = (type: 'keydown' | 'keyup', code: string, repeat = false) =>
      page.dispatchEvent(init(type, { code, repeat }));
    const pointer = (type: string, clientX: number, clientY: number, pointerId = 1) =>
      canvas.dispatchEvent(init(type, { clientX, clientY, pointerId, pointerType: 'touch', button: 0 }));
    return { session, source, canvas, outcome, received, key, pointer };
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

  describe('with a second finger that plays', () => {
    const seen = (events: InputEvent[]) => events.flatMap((event) => (event.type === 'pointer' ? [`${event.finger} ${event.phase} ${event.x}`] : []));

    it('gives two series of events, each with the number of its finger', () => {
      const { received, pointer } = setup({ fingers: 2 });
      pointer('pointerdown', 20, 40);
      pointer('pointerdown', 180, 160, 2);
      pointer('pointerdown', 100, 100, 3); // a third finger plays nothing
      pointer('pointermove', 40, 40);
      pointer('pointermove', 160, 160, 2);
      pointer('pointermove', 90, 90, 3);
      pointer('pointerup', 40, 40);
      pointer('pointermove', 150, 160, 2);
      pointer('pointerdown', 60, 40, 4); // the free number is taken again
      pointer('pointerup', 150, 160, 2);
      expect(seen(received)).toEqual([
        '0 down 10', '1 down 90', '0 move 20', '1 move 80', '0 up 20', '1 move 75', '0 down 30', '1 up 75',
      ]);
    });

    it('ends both of them before a pause, each at its own place', () => {
      const { session, received, pointer } = setup({ fingers: 2 });
      pointer('pointerdown', 20, 40);
      pointer('pointerdown', 180, 160, 2);
      received.length = 0;
      session.pause();
      expect(seen(received)).toEqual(['0 cancel 10', '1 cancel 90']);
    });

    it('changes nothing for a game that does not ask for it', () => {
      const { received, pointer } = setup();
      pointer('pointerdown', 20, 40);
      pointer('pointerdown', 180, 160, 2);
      pointer('pointerup', 180, 160, 2);
      expect(received).toEqual([{ type: 'pointer', phase: 'down', x: 10, y: 20 }]);
      expect(received[0]).not.toHaveProperty('finger');
    });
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

  it.each(['playing', 'paused', 'ended'] as const)('consumes a touch move while %s, so that no fling takes the next tap', (phase) => {
    const { session, canvas, outcome, key } = setup();
    if (phase === 'paused') session.pause();
    if (phase === 'ended') {
      outcome.value = { result: 'lost', message: '' };
      key('keydown', 'ArrowLeft'); // the session reads the outcome after an input
    }
    expect(session.state.peek().phase).toBe(phase);
    const move = init('touchmove', {});
    canvas.dispatchEvent(move);
    expect(move.defaultPrevented).toBe(true);
  });

  it('leaves alone the start of a touch, a move that cannot be cancelled and a detached canvas', () => {
    const { source, canvas } = setup();
    const start = init('touchstart', {});
    canvas.dispatchEvent(start);
    expect(start.defaultPrevented).toBe(false);
    // Chromium logs an error when a page tries to cancel such a move.
    const late = new Event('touchmove', { cancelable: false });
    const preventDefault = vi.spyOn(late, 'preventDefault');
    canvas.dispatchEvent(late);
    expect(preventDefault).not.toHaveBeenCalled();
    source.dispose();
    const move = init('touchmove', {});
    canvas.dispatchEvent(move);
    expect(move.defaultPrevented).toBe(false);
  });

  it('releases what is held when it is detached', () => {
    const { source, received, key } = setup();
    key('keydown', 'ArrowLeft');
    source.dispose();
    key('keydown', 'ArrowRight');
    expect(received).toEqual([left('down'), left('up')]);
  });
});
