import { signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameModule, Outcome, PadFrame, PadState } from './contract';
import { followSession } from './frames';
import { createGamepads, DEAD_ZONE, normalizeAxis, TRIGGER_THRESHOLD } from './gamepads';
import { createSession } from './session';

interface FakeButton {
  pressed: boolean;
  touched: boolean;
  value: number;
}

interface FakePad {
  id: string;
  index: number;
  connected: boolean;
  mapping: GamepadMappingType;
  axes: number[];
  buttons: FakeButton[];
  timestamp: number;
}

function makePad(index: number, overrides: Partial<FakePad> = {}): FakePad {
  return {
    id: `Fake Controller #${index} (Vendor: 1234 Product: 5678)`,
    index,
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 })),
    timestamp: 100,
    ...overrides,
  };
}

function padEvent(type: 'gamepadconnected' | 'gamepaddisconnected', gamepad: FakePad): Event {
  return Object.assign(new Event(type), { gamepad });
}

function setButton(pad: FakePad, index: number, pressed: boolean, value = pressed ? 1 : 0) {
  pad.buttons[index] = { pressed, touched: pressed || value > 0, value };
}

function setup({ max = 4, target, optIn = true, withGamepadsMethod = true }: { max?: 1 | 2 | 3 | 4; target?: 1 | 2 | 3 | 4; optIn?: boolean; withGamepadsMethod?: boolean } = {}) {
  const events = new EventTarget();
  let list: (FakePad | null | undefined)[] = [];
  const getGamepads = vi.fn(() => list as unknown as (Gamepad | null)[]);
  vi.stubGlobal('window', events);
  vi.stubGlobal('navigator', { getGamepads });

  const frames: PadFrame[] = [];
  const order: string[] = [];
  const outcome = signal<Outcome | null>(null);
  let updates = 0;

  const module: GameModule = {
    meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: '1-4', view: { width: 100, height: 100 } },
    ...(optIn && { gamepads: { max, create: createGamepads } }),
    create: () => ({
      status: signal(''),
      score: signal(null),
      outcome,
      input() {},
      ...(withGamepadsMethod && {
        gamepads(frame: PadFrame) {
          frames.push(frame);
          order.push('gamepads');
        },
      }),
      update() {
        updates++;
        order.push('update');
      },
      render() {},
      dispose() {},
    }),
  };

  const acted = vi.fn();
  const session = createSession(module, { seed: () => 1, acted });
  const channel = createGamepads({ session, max, target });
  session.onInterrupt(channel.release);

  return {
    events,
    getGamepads,
    setList(next: (FakePad | null | undefined)[]) { list = next; },
    session,
    channel,
    frames,
    order,
    outcome,
    acted,
    updates: () => updates,
  };
}

/** Joins `pads` (already present in the fake list) into the channel via fresh button-0 presses, then releases them. */
function joinPads(channel: ReturnType<typeof createGamepads>, ...pads: FakePad[]) {
  channel.poll(); // snapshot neutral state
  for (const pad of pads) setButton(pad, 0, true);
  channel.poll(); // fresh bottom-button press claims slots in ascending device index
  for (const pad of pads) setButton(pad, 0, false);
  channel.poll(); // release back to neutral
}

/** Completes neutral -> fresh ready press -> release for all given pads. */
function readyPads(channel: ReturnType<typeof createGamepads>, ...pads: FakePad[]) {
  for (const pad of pads) {
    pad.axes[0] = 0;
    setButton(pad, 0, false);
    setButton(pad, 1, false);
    setButton(pad, 7, false);
  }
  channel.poll(); // seenNeutral = true
  for (const pad of pads) setButton(pad, 0, true);
  channel.poll(); // pressedReady = true
  for (const pad of pads) setButton(pad, 0, false);
  channel.poll(); // ready = true
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('normalizeAxis', () => {
  it('applies the 0.15 dead zone and rescales the remainder to -100..100', () => {
    expect(DEAD_ZONE).toBe(0.15);
    expect(normalizeAxis(0)).toBe(0);
    expect(normalizeAxis(0.15)).toBe(0);
    expect(Object.is(normalizeAxis(-0.15), 0)).toBe(true);
    expect(normalizeAxis(0.575)).toBe(50);
    expect(normalizeAxis(-0.575)).toBe(-50);
    expect(normalizeAxis(1)).toBe(100);
    expect(normalizeAxis(-1)).toBe(-100);
    expect(normalizeAxis(1.8)).toBe(100);
    expect(normalizeAxis(-2.5)).toBe(-100);
    expect(normalizeAxis(Number.NaN)).toBe(0);
  });

  it('lets D-pad 14/15 override the stick, and outputs 0 when both are pressed', () => {
    expect(normalizeAxis(0.9, true, false)).toBe(-100);
    expect(normalizeAxis(-0.9, false, true)).toBe(100);
    expect(normalizeAxis(0.9, true, true)).toBe(0);
    expect(normalizeAxis(-0.9, true, true)).toBe(0);
  });
});

describe('API availability, errors, sparse arrays and mappings', () => {
  it('handles absent Gamepad API without throwing or logging', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('navigator', {});
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: '1-4', view: { width: 10, height: 10 } },
      create: () => ({ status: signal(''), score: signal(null), outcome: signal(null), input() {}, update() {}, render() {}, dispose() {} }),
    });
    const channel = createGamepads({ session, events: null });
    channel.poll();
    expect(channel.status.value).toMatchObject({ availability: 'unavailable', connected: 0, unsupported: 0, joined: false });
    expect(warn).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    channel.dispose();
  });

  it('handles refused access (SecurityError) without throwing or logging', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('navigator', { getGamepads: () => { throw new Error('Permissions policy denied'); } });
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: '1-4', view: { width: 10, height: 10 } },
      create: () => ({ status: signal(''), score: signal(null), outcome: signal(null), input() {}, update() {}, render() {}, dispose() {} }),
    });
    const channel = createGamepads({ session, events: null });
    channel.poll();
    expect(channel.status.value).toMatchObject({ availability: 'denied', connected: 0, unsupported: 0, joined: false });
    expect(err).not.toHaveBeenCalled();
    channel.dispose();
  });

  it('reads sparse arrays and rejects unsupported mappings or incomplete controls', () => {
    const { setList, channel } = setup({ target: 2 });
    const sparse: (FakePad | null | undefined)[] = new Array(5);
    const nonStandard = makePad(0, { mapping: '' as GamepadMappingType });
    const tooFewButtons = makePad(1, { buttons: Array.from({ length: 8 }, () => ({ pressed: false, touched: false, value: 0 })) });
    const valid = makePad(3);
    sparse[0] = nonStandard;
    sparse[1] = tooFewButtons;
    sparse[2] = null;
    sparse[3] = valid;
    // sparse[4] is an empty hole
    setList(sparse);
    channel.poll();
    expect(channel.status.value).toMatchObject({ availability: 'available', connected: 1, unsupported: 2 });

    // Non-standard pad pressing button 0 cannot join; valid pad at index 3 claims slot 0.
    setButton(nonStandard, 0, true);
    setButton(valid, 0, true);
    channel.poll();
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['assigned', 'empty', 'empty', 'empty']);
    channel.dispose();
  });
});

describe('join, binding, identical models, fifth pad and reused index', () => {
  it('claims slots in ascending device index order on simultaneous joins and requires a fresh press', () => {
    const { setList, channel, session, frames } = setup({ target: 2 });
    const pad0 = makePad(0);
    const pad2 = makePad(2);
    // pad0 is already holding button 0 when first observed: must NOT join until released and pressed anew.
    setButton(pad0, 0, true);
    setList([pad0, null, pad2]);
    channel.poll();
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['empty', 'empty', 'empty', 'empty']);

    // Release pad0, then both pad2 and pad0 press simultaneously -> pad0 gets J1 (slot 0), pad2 gets J2 (slot 1).
    setButton(pad0, 0, false);
    channel.poll();
    setButton(pad2, 0, true);
    setButton(pad0, 0, true);
    channel.poll();
    expect(channel.status.value.joined).toBe(true);
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['assigned', 'assigned', 'empty', 'empty']);

    // Verify pad0 is truly slot 0 and pad2 is truly slot 1 by starting and steering differently.
    setButton(pad0, 0, false);
    setButton(pad2, 0, false);
    session.start({});
    pad0.axes[0] = -1;
    pad2.axes[0] = 1;
    channel.poll();
    session.tick(1 / 60);
    expect(frames.at(-1)?.map((s) => s?.axis ?? null)).toEqual([-100, 100, null, null]);
    channel.dispose();
  });

  it('distinguishes two identical models and never stores or logs hardware identifiers', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { setList, channel, session, frames } = setup({ target: 2 });
    const hardwareId = 'USB Gamepad IDENTICAL-SERIAL-XYZ-999';
    const a = makePad(0, { id: hardwareId });
    const b = makePad(1, { id: hardwareId });
    setList([a, b]);
    joinPads(channel, a, b);

    session.start({});
    a.axes[0] = -0.575;
    b.axes[0] = 0.575;
    channel.poll();
    session.tick(1 / 60);

    expect(frames.at(-1)?.map((s) => s?.axis ?? null)).toEqual([-50, 50, null, null]);
    // Serialise every public value: the hardware identifier must never appear anywhere.
    expect(JSON.stringify(channel.status.value)).not.toContain(hardwareId);
    expect(JSON.stringify(frames)).not.toContain(hardwareId);
    expect([warn.mock.calls, log.mock.calls, err.mock.calls]).toEqual([[], [], []]);
    channel.dispose();
  });

  it('ignores a fifth pad when all four slots are occupied', () => {
    const { setList, channel, session, frames } = setup({ max: 4, target: 4 });
    const pads = [0, 1, 2, 3, 4].map((i) => makePad(i));
    setList(pads);
    joinPads(channel, pads[0], pads[1], pads[2], pads[3]);
    expect(channel.status.value.joined).toBe(true);

    // Fifth pad presses button 0 in chooser: ignored.
    setButton(pads[4], 0, true);
    channel.poll();
    expect(channel.status.value.slots.every((s) => s.state === 'assigned')).toBe(true);

    // During play, fifth pad presses pause (button 9) and steers: ignored, does not pause or alter frame.
    session.start({});
    pads[4].axes[0] = 1;
    setButton(pads[4], 9, true);
    channel.poll();
    session.tick(1 / 60);
    expect(session.state.value.phase).toBe('playing');
    expect(frames.at(-1)?.map((s) => s?.axis ?? null)).toEqual([0, 0, 0, 0]);

    // Disconnecting the unassigned fifth pad does not pause the round.
    setList(pads.slice(0, 4));
    channel.poll();
    expect(session.state.value.phase).toBe('playing');
    channel.dispose();
  });

  it('allows withdrawal before lock and supports J1 menu navigation without join doubling as confirm', () => {
    const { setList, channel } = setup({ target: 2 });
    const pad0 = makePad(0);
    const pad1 = makePad(1);
    setList([pad0, pad1]);
    channel.poll();
    setButton(pad0, 0, true);
    channel.poll();
    // Join press must not emit 'confirm'.
    expect(channel.takeMenu()).toEqual([]);

    setButton(pad0, 0, false);
    channel.poll();
    setButton(pad0, 14, true);
    setButton(pad0, 0, true);
    channel.poll();
    expect(channel.takeMenu()).toEqual(['left', 'confirm']);
    expect(channel.takeMenu()).toEqual([]);

    channel.withdraw(0);
    expect(channel.status.value.slots[0].state).toBe('empty');
    channel.dispose();
  });

  it('never auto-rejoins on a reused index after disconnection', () => {
    const { events, setList, channel, session } = setup({ target: 2 });
    const pad0 = makePad(0);
    const pad1 = makePad(1);
    setList([pad0, pad1]);
    joinPads(channel, pad0, pad1);
    session.start({});

    // Pad 1 disconnects while playing -> pauses and reserves slot 1.
    setList([pad0, null]);
    events.dispatchEvent(padEvent('gamepaddisconnected', pad1));
    expect(session.state.value.phase).toBe('paused');
    expect(channel.status.value.missing).toEqual([1]);

    // Another pad plugs into the exact same index 1 -> new generation token, must NOT auto-rejoin.
    const replacement = makePad(1, { id: 'Other Controller' });
    setList([pad0, replacement]);
    events.dispatchEvent(padEvent('gamepadconnected', replacement));
    channel.poll();
    expect(channel.status.value.missing).toEqual([1]);
    session.resume();
    expect(session.state.value.phase).toBe('paused');

    // Explicit fresh bottom-button press claims reserved slot 1 only.
    setButton(replacement, 0, true);
    channel.poll();
    expect(channel.status.value.missing).toEqual([]);
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['assigned', 'assigned', 'empty', 'empty']);
    channel.dispose();
  });
});

describe('trigger threshold, edges, catch-up and pause button', () => {
  it('activates trigger 7 at >= 0.5 and delivers press/release in order once across 0-step and catch-up ticks', () => {
    const { setList, channel, session, frames, order } = setup({ target: 1 });
    const pad0 = makePad(0);
    setList([pad0]);
    joinPads(channel, pad0);
    session.start({});
    frames.length = order.length = 0;

    // Below threshold (0.49, even with pressed: true) stays off.
    expect(TRIGGER_THRESHOLD).toBe(0.5);
    setButton(pad0, 7, true, 0.49);
    channel.poll();
    session.tick(1 / 60);
    expect(frames.at(-1)?.[0]).toMatchObject({ held: { 0: false, 1: false, 7: false }, edges: [] });

    // Exactly at 0.5 (even with pressed: false) activates trigger 7.
    setButton(pad0, 7, false, 0.5);
    channel.poll();
    session.tick(1 / 60);
    expect(frames.at(-1)?.[0]).toMatchObject({
      held: { 7: true },
      edges: [{ button: 7, phase: 'down' }],
    });

    // Press and release button 0 between two ticks (0 steps on first frame, then 3 catch-up steps on next frame).
    frames.length = order.length = 0;
    setButton(pad0, 7, false, 0);
    channel.poll();
    session.tick(1 / 60);
    frames.length = order.length = 0;

    pad0.axes[0] = 0.575;
    setButton(pad0, 0, true);
    channel.poll();
    session.tick(0.005); // 0 steps (< 1/60)
    expect(frames).toHaveLength(0);

    setButton(pad0, 0, false);
    channel.poll();
    session.tick(0.05); // 3 catch-up steps (0.055s -> 3 * 1/60)

    expect(frames).toHaveLength(3);
    // Dispatched just before each update.
    expect(order).toEqual(['gamepads', 'update', 'gamepads', 'update', 'gamepads', 'update']);
    // Step 1 receives both edges in exact order; steps 2 and 3 repeat axis/held with empty edges.
    expect(frames[0][0]).toEqual({
      axis: 50,
      held: { 0: false, 1: false, 7: false },
      edges: [{ button: 0, phase: 'down' }, { button: 0, phase: 'up' }],
    });
    expect(frames[1][0]).toEqual({ axis: 50, held: { 0: false, 1: false, 7: false }, edges: [] });
    expect(frames[2][0]).toEqual({ axis: 50, held: { 0: false, 1: false, 7: false }, edges: [] });
    channel.dispose();
  });

  it('pauses before the next tick when an assigned pad presses button 9 and does not double join press as a trick', () => {
    let pending: FrameRequestCallback | null = null;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { pending = cb; return 1; });
    vi.stubGlobal('cancelAnimationFrame', () => { pending = null; });

    const { setList, channel, session, frames, updates } = setup({ target: 1 });
    const pad0 = makePad(0);
    setList([pad0]);
    // Join and keep button 0 held across start: must NOT fire a trick/slide until released and pressed again.
    channel.poll();
    setButton(pad0, 0, true);
    channel.poll();
    session.start({});
    const stop = followSession(session, () => {}, () => true, channel.poll);

    let now = 0;
    const stepFrame = () => { const cb = pending; pending = null; cb?.(now += 20); };
    stepFrame(); // elapsed 0
    stepFrame(); // elapsed 0.02 -> 1 step
    expect(frames.at(-1)?.[0]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [] });

    // Button 9 requests shell pause before the next tick runs.
    const updatesBefore = updates();
    setButton(pad0, 9, true);
    stepFrame();
    expect(session.state.value.phase).toBe('paused');
    expect(updates()).toBe(updatesBefore);
    expect(frames.at(-1)?.[0]).toMatchObject({ reset: true, edges: [] });
    stop();
    channel.dispose();
  });
});

describe('disconnection while playing, while paused, after finish, and rejoin', () => {
  it('pauses on disconnection while playing without a release-triggered boost and rejoins in the same slot only', () => {
    const { setList, channel, session, frames } = setup({ target: 2 });
    const pad0 = makePad(0);
    const pad1 = makePad(1);
    setList([pad0, pad1]);
    joinPads(channel, pad0, pad1);
    session.start({});

    // Both players holding slide (button 0) and steering.
    pad0.axes[0] = -1;
    pad1.axes[0] = 1;
    setButton(pad0, 0, true);
    setButton(pad1, 0, true);
    channel.poll();
    session.tick(1 / 60);
    expect(frames.at(-1)?.[0]?.held[0]).toBe(true);
    expect(frames.at(-1)?.[1]?.held[0]).toBe(true);

    // Pad 1 disappears before the next tick.
    frames.length = 0;
    setList([pad0, null]);
    channel.poll();

    expect(session.state.value.phase).toBe('paused');
    expect(channel.status.value.missing).toEqual([1]);
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['assigned', 'missing', 'empty', 'empty']);
    // Reset frame cleared both slots with reset: true and NO 'up' edge (no release-triggered boost).
    expect(frames).toHaveLength(1);
    expect(frames[0][0]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [], reset: true });
    expect(frames[0][1]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [], reset: true });

    // Cannot resume while slot 1 is missing.
    session.resume();
    expect(session.state.value.phase).toBe('paused');

    // Already-assigned pad0 pressing button 0 cannot take slot 1.
    setButton(pad0, 0, false);
    channel.poll();
    setButton(pad0, 0, true);
    channel.poll();
    expect(channel.status.value.missing).toEqual([1]);

    // A replacement pad at index 3 claims reserved slot 1 ONLY; slot 0 stays with pad0.
    const pad3 = makePad(3);
    setList([pad0, null, null, pad3]);
    channel.poll();
    setButton(pad3, 0, true);
    channel.poll();
    expect(channel.status.value.missing).toEqual([]);
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['assigned', 'assigned', 'empty', 'empty']);

    // Resume still requires neutral + fresh ready press + release from all assigned pads.
    session.resume();
    expect(session.state.value.phase).toBe('paused');

    readyPads(channel, pad0, pad3);
    expect(channel.status.value.allReady).toBe(true);

    session.resume();
    expect(session.state.value.phase).toBe('playing');

    // Verify pad0 still drives slot 0 and pad3 drives slot 1.
    pad0.axes[0] = -1;
    pad3.axes[0] = 1;
    channel.poll();
    session.tick(1 / 60);
    expect(frames.at(-1)?.map((s: PadState | null) => s?.axis ?? null)).toEqual([-100, 100, null, null]);
    channel.dispose();
  });

  it('tracks disconnection while paused and requires rejoin in that same slot plus readiness before resume', () => {
    const { events, setList, channel, session, frames } = setup({ target: 2 });
    const pad0 = makePad(0);
    const pad1 = makePad(1);
    setList([pad0, pad1]);
    joinPads(channel, pad0, pad1);
    session.start({});
    session.pause();
    expect(session.state.value.phase).toBe('paused');

    // Pad 0 disconnects while paused -> slot 0 reserved, slot 1 stays assigned.
    setList([null, pad1]);
    events.dispatchEvent(padEvent('gamepaddisconnected', pad0));
    expect(channel.status.value.missing).toEqual([0]);
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['missing', 'assigned', 'empty', 'empty']);

    // Resume is refused while slot 0 is missing.
    session.resume();
    expect(session.state.value.phase).toBe('paused');

    // New pad joins slot 0 only; slot 1 stays with pad1.
    const replacement = makePad(2);
    setList([null, pad1, replacement]);
    channel.poll();
    setButton(replacement, 0, true);
    channel.poll();
    expect(channel.status.value.missing).toEqual([]);
    readyPads(channel, replacement, pad1);

    session.resume();
    expect(session.state.value.phase).toBe('playing');
    replacement.axes[0] = 1;
    pad1.axes[0] = -1;
    channel.poll();
    session.tick(1 / 60);
    expect(frames.at(-1)?.map((s) => s?.axis ?? null)).toEqual([100, -100, null, null]);
    channel.dispose();
  });

  it('handles disconnection after a finish without pausing or sending frames', () => {
    const { events, setList, channel, session, frames, outcome } = setup({ target: 2 });
    const pad0 = makePad(0);
    const pad1 = makePad(1);
    setList([pad0, pad1]);
    joinPads(channel, pad0, pad1);
    session.start({});
    outcome.value = { result: 'won', message: 'Fini' };
    session.tick(1 / 60);
    expect(session.state.value.phase).toBe('ended');
    frames.length = 0;

    setList([pad0, null]);
    events.dispatchEvent(padEvent('gamepaddisconnected', pad1));
    channel.poll();
    expect(session.state.value.phase).toBe('ended');
    expect(frames).toEqual([]);
    channel.dispose();
  });
});

describe('non-opt-in games and disposal', () => {
  it('polls nothing when the active game instance has no gamepads handler', () => {
    const { getGamepads, channel, session } = setup({ withGamepadsMethod: false });
    session.start({});
    channel.poll();
    session.tick(1 / 60);
    expect(getGamepads).not.toHaveBeenCalled();
    channel.dispose();
  });

  it('removes every window listener and stops polling on disposal', () => {
    const addSpy = vi.fn();
    const removeSpy = vi.fn();
    const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
    const events = {
      addEventListener(type: string, fn: EventListenerOrEventListenerObject, opts?: AddEventListenerOptions) {
        addSpy(type);
        let set = listeners.get(type);
        if (!set) listeners.set(type, set = new Set());
        set.add(fn);
        opts?.signal?.addEventListener('abort', () => {
          set!.delete(fn);
          removeSpy(type);
        });
      },
    };
    const getGamepads = vi.fn(() => [makePad(0)] as unknown as (Gamepad | null)[]);
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: '1-4', view: { width: 10, height: 10 } },
      create: () => ({ status: signal(''), score: signal(null), outcome: signal(null), input() {}, gamepads() {}, update() {}, render() {}, dispose() {} }),
    });
    const channel = createGamepads({ session, events, getGamepads });
    expect(addSpy.mock.calls.map(([t]) => t).sort()).toEqual(['gamepadconnected', 'gamepaddisconnected']);

    channel.dispose();
    expect(removeSpy.mock.calls.map(([t]) => t).sort()).toEqual(['gamepadconnected', 'gamepaddisconnected']);
    expect([...listeners.values()].every((set) => set.size === 0)).toBe(true);

    getGamepads.mockClear();
    channel.poll();
    expect(getGamepads).not.toHaveBeenCalled();
  });
});
