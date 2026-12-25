import { signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InputEvent, Outcome, ViewEvent } from './contract';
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

  interface Setup { box?: { left: number; top: number; width: number; height: number }; turns?: { active: boolean; keepTouch?(): boolean }; fingers?: 2 }

  function setup({ box, turns, fingers }: Setup = {}) {
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    vi.stubGlobal('Element', class {});
    const canvas = Object.assign(new EventTarget(), {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }),
      setPointerCapture: vi.fn(),
    });
    const received: InputEvent[] = [];
    const turned: ViewEvent[] = [];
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
      box: box && { getBoundingClientRect: () => box } as unknown as Element,
      view: { width: 100, height: 100 },
      fingers,
      isActive: () => session.state.peek().phase === 'playing',
      send: session.input,
      view3d: turns && { isActive: () => turns.active, keepTouch: turns.keepTouch, send: (event) => turned.push(event) },
    });
    session.onInterrupt(source.release);
    session.start({});
    const key = (type: 'keydown' | 'keyup', code: string, repeat = false, shiftKey = false) =>
      page.dispatchEvent(init(type, { code, repeat, shiftKey }));
    const pointer = (type: string, clientX: number, clientY: number, pointerId = 1) =>
      canvas.dispatchEvent(init(type, { clientX, clientY, pointerId, pointerType: 'touch', button: 0 }));
    return { session, source, canvas, outcome, received, turned, key, pointer };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('gives positions in the box of the game when the canvas is larger, also around it', () => {
    const { received, pointer } = setup({ box: { left: 50, top: 100, width: 100, height: 100 } });
    pointer('pointerdown', 100, 125);
    pointer('pointermove', 25, 200);
    expect(received).toMatchObject([{ phase: 'down', x: 50, y: 25 }, { phase: 'move', x: -25, y: 100 }]);
  });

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

  describe('to a view that turns', () => {
    const phases = (events: { phase?: string }[]) => events.map(({ phase }) => phase);

    it('can keep the first tap when another finger lands', () => {
      const { received, turned, pointer } = setup({ turns: { active: true, keepTouch: () => true } });
      pointer('pointerdown', 20, 40);
      pointer('pointerdown', 130, 60, 2);
      pointer('pointerup', 130, 60, 2);
      pointer('pointerup', 20, 40);
      expect(received).toMatchObject([{ phase: 'down', x: 10 }, { phase: 'up', x: 10 }]);
      expect(turned).toEqual([]);
    });

    it('gives two fingers to the view, by their middle, and none of them to the game', () => {
      const { received, turned, pointer } = setup({ turns: { active: true } });
      pointer('pointerdown', 20, 40);
      pointer('pointermove', 30, 40);
      pointer('pointerdown', 130, 60, 2);
      expect(phases(received as { phase?: string }[])).toEqual(['down', 'move', 'cancel']); // what the first one held goes home
      pointer('pointermove', 50, 40);
      pointer('pointermove', 150, 60, 2);
      pointer('pointermove', 90, 90, 3); // a third finger changes nothing
      pointer('pointerdown', 90, 90, 3);
      pointer('pointerup', 50, 40);
      expect(turned).toEqual([
        { phase: 'down', x: 40, y: 25 }, { phase: 'move', x: 45, y: 25 }, { phase: 'move', x: 50, y: 25 }, { phase: 'up', x: 50, y: 25 },
      ]);
      // The finger that is left plays nothing, until it is put down again.
      pointer('pointermove', 100, 100, 2);
      pointer('pointerup', 100, 100, 2);
      expect(received).toHaveLength(3);
      pointer('pointerdown', 100, 100, 2);
      expect(received).toHaveLength(4);
      expect(turned).toHaveLength(4);
    });

    it('ends the turn of two fingers when the round is paused or one of them is lost', () => {
      for (const end of ['pause', 'cancel'] as const) {
        const { session, turned, pointer } = setup({ turns: { active: true } });
        pointer('pointerdown', 20, 40);
        pointer('pointerdown', 130, 60, 2);
        if (end === 'pause') session.pause();
        else pointer('pointercancel', 0, 0, 2);
        expect(phases(turned)).toEqual(['down', 'cancel']);
      }
    });

    it('gives it Shift with a direction, Home and V, and leaves the plain directions to the game', () => {
      const { source, received, turned, key } = setup({ turns: { active: true } });
      key('keydown', 'ArrowLeft', false, true);
      key('keydown', 'ArrowLeft', true, true);
      key('keyup', 'ArrowLeft'); // Shift was lifted first
      key('keydown', 'KeyW', false, true);
      source.release();
      for (const code of ['Home', 'KeyV']) for (const type of ['keydown', 'keyup'] as const) key(type, code);
      expect(turned).toEqual([
        { key: 'left', phase: 'down' }, { key: 'left', phase: 'up' }, { key: 'up', phase: 'down' }, { key: 'up', phase: 'up' },
        { key: 'base', phase: 'down' }, { key: 'base', phase: 'up' }, { key: 'switch', phase: 'down' }, { key: 'switch', phase: 'up' },
      ]);
      expect(received).toEqual([]);
      key('keydown', 'ArrowLeft');
      key('keydown', 'Enter', false, true);
      expect(received).toEqual([left('down'), { type: 'action', action: 'primary', phase: 'down' }]);
    });

    it('leaves Shift out of a game played with two fingers', () => {
      const { received, turned, key } = setup({ turns: { active: true }, fingers: 2 });
      key('keydown', 'ArrowLeft', false, true);
      key('keydown', 'KeyV');
      expect(received).toMatchObject([left('down')]);
      expect(turned).toEqual([{ key: 'switch', phase: 'down' }]);
    });

    it('changes nothing for a game without one', () => {
      for (const turns of [undefined, { active: false }]) {
        const { received, turned, key, pointer } = setup({ turns });
        key('keydown', 'ArrowLeft', false, true);
        key('keydown', 'KeyV');
        pointer('pointerdown', 20, 40);
        pointer('pointerdown', 130, 60, 2);
        pointer('pointerup', 20, 40);
        expect(received).toEqual([left('down'), { type: 'pointer', phase: 'down', x: 10, y: 20 }, { type: 'pointer', phase: 'up', x: 10, y: 20 }]);
        expect(turned).toEqual([]);
      }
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

  describe('when a finger could not be captured', () => {
    const lost = () => {
      const round = setup({ fingers: 2 });
      round.canvas.setPointerCapture.mockImplementation(() => { throw new Error('NotFoundError'); });
      round.pointer('pointerdown', 20, 40, 1);
      round.pointer('pointerdown', 180, 40, 2);
      return { ...round, heard: () => round.received.map((event) => event.type === 'pointer' && [event.phase, event.finger]) };
    };

    it('frees its place when it leaves the canvas', () => {
      const { pointer, heard } = lost();
      pointer('pointerleave', 0, 40, 1);
      pointer('pointerdown', 30, 40, 3);
      expect(heard()).toEqual([['down', 0], ['down', 1], ['cancel', 0], ['down', 0]]);
    });

    it('frees every place at the first finger of the next touch', () => {
      const { canvas, heard } = lost();
      canvas.dispatchEvent(init('pointerdown', { clientX: 30, clientY: 40, pointerId: 3, pointerType: 'touch', button: 0, isPrimary: true }));
      expect(heard()).toEqual([['down', 0], ['down', 1], ['cancel', 0], ['cancel', 1], ['down', 0]]);
    });
  });

  it('says nothing more when a finger leaves after its release', () => {
    const { received, pointer } = setup();
    pointer('pointerdown', 20, 40);
    pointer('pointerup', 20, 40);
    pointer('pointerleave', 20, 40);
    expect(received).toHaveLength(2);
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
