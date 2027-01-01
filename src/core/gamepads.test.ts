import { signal, type Signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameModule, LateView, Outcome, PadFrame, PadState, PadTarget } from './contract';
import { followSession } from './frames';
import { createGamepads, DEAD_ZONE, gamepadsCapability, MIN_PADS, normalizeAxis, TRIGGER_THRESHOLD } from './gamepads';
import { speak } from './i18n';
import { createSession, type RoundEvent } from './session';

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

function setup({ max = 4, target = 2, optIn = true, withGamepadsMethod = true, late }: {
  max?: PadTarget;
  target?: PadTarget;
  optIn?: boolean;
  withGamepadsMethod?: boolean;
  late?: Signal<LateView | null>;
} = {}) {
  const events = new EventTarget();
  let list: (FakePad | null | undefined)[] = [];
  const getGamepads = vi.fn(() => list as unknown as (Gamepad | null)[]);
  vi.stubGlobal('window', events);
  vi.stubGlobal('navigator', { getGamepads });

  const frames: PadFrame[] = [];
  const order: string[] = [];
  const roundEvents: RoundEvent[] = [];
  const outcome = signal<Outcome | null>(null);
  let updates = 0;

  const module: GameModule = {
    meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: '1-4', view: { width: 100, height: 100 } },
    ...(optIn && { gamepads: gamepadsCapability(max) }),
    create: () => {
      outcome.value = null;
      return {
        status: signal(''),
        score: signal(null),
        outcome,
      ...(late && {
        view: { shown: signal('2d' as const), moved: signal(false), turn() {}, show() {}, late },
      }),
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
      };
    },
  };

  const acted = vi.fn();
  const session = createSession(module, {
    policy: { refusal: () => null, record: (e) => roundEvents.push(e) },
    seed: () => 1,
    acted,
  });
  const channel = createGamepads({ session, max, target });

  return {
    events,
    getGamepads,
    setList(next: (FakePad | null | undefined)[]) { list = next; },
    session,
    channel,
    frames,
    order,
    roundEvents,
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

/** Joins and readies `pads` so a pad round can legally enter `playing`. */
function joinAndReady(channel: ReturnType<typeof createGamepads>, ...pads: FakePad[]) {
  joinPads(channel, ...pads);
  readyPads(channel, ...pads);
}

/** Extracts text from a Preact VNode returned by `channel.panel()[1]`. */
function noticeText(channel: ReturnType<typeof createGamepads>): string {
  const [, node] = channel.panel();
  if (!node || typeof node !== 'object' || !('props' in node)) return '';
  const children = (node as { props?: { children?: unknown } }).props?.children;
  return typeof children === 'string' ? children : '';
}

afterEach(() => {
  speak('fr');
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

describe('availability, target limits, phase guards, sparse arrays and mappings', () => {
  it('reports availability as unknown before the first poll, then unavailable or denied without throwing or logging', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('navigator', {});
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: '1-4', view: { width: 10, height: 10 } },
      create: () => ({ status: signal(''), score: signal(null), outcome: signal(null), input() {}, update() {}, render() {}, dispose() {} }),
    });
    const unavailable = createGamepads({ session, events: null });
    expect(unavailable.status.value.availability).toBe('unknown');
    unavailable.poll();
    expect(unavailable.status.value).toMatchObject({ availability: 'unavailable', connected: 0, unsupported: 0, joined: false });
    unavailable.dispose();

    vi.stubGlobal('navigator', { getGamepads: () => { throw new Error('Permissions policy denied'); } });
    const denied = createGamepads({ session, events: null });
    expect(denied.status.value.availability).toBe('unknown');
    denied.poll();
    expect(denied.status.value).toMatchObject({ availability: 'denied', connected: 0, unsupported: 0, joined: false });
    expect(warn).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    denied.dispose();
  });

  it('limits target to 2, 3 or 4 and guards setTarget and resetReady by session phase', () => {
    const { setList, channel, session } = setup({ max: 3, target: 1 as unknown as PadTarget });
    expect(MIN_PADS).toBe(2);
    expect(channel.status.value.target).toBe(2);

    channel.setTarget(1 as unknown as PadTarget);
    expect(channel.status.value.target).toBe(2);
    channel.setTarget(4);
    expect(channel.status.value.target).toBe(3); // clamped to max

    const [p0, p1, p2] = [makePad(0), makePad(1), makePad(2)];
    setList([p0, p1, p2]);
    joinAndReady(channel, p0, p1, p2);
    expect(channel.status.value.allReady).toBe(true);

    // In idle, resetReady resets readiness.
    channel.resetReady();
    expect(channel.status.value.allReady).toBe(false);
    readyPads(channel, p0, p1, p2);
    expect(channel.status.value.allReady).toBe(true);

    // During playing, setTarget and resetReady are ignored.
    session.start({});
    expect(session.state.value.phase).toBe('playing');
    channel.setTarget(2);
    channel.resetReady();
    expect(channel.status.value.target).toBe(3);
    expect(channel.status.value.allReady).toBe(true);

    // During pause with a missing slot (J3), setTarget cannot shrink the target and discard the reserved slot,
    // and resetReady is ignored mid-pause.
    setList([p0, p1, null]);
    channel.poll();
    expect(session.state.value.phase).toBe('paused');
    expect(channel.status.value.missing).toEqual([2]);
    channel.setTarget(2);
    expect(channel.status.value.target).toBe(3);
    expect(channel.status.value.missing).toEqual([2]);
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
    setList(sparse);
    channel.poll();
    expect(channel.status.value).toMatchObject({ availability: 'available', connected: 1, unsupported: 2 });

    setButton(nonStandard, 0, true);
    setButton(valid, 0, true);
    channel.poll();
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['assigned', 'empty', 'empty', 'empty']);
    channel.dispose();
  });
});

describe('chooser, join, binding, identical models, fifth pad and reused index', () => {
  it('claims slots in ascending device index order on simultaneous joins and requires a fresh press', () => {
    const { setList, channel, session, frames } = setup({ target: 2 });
    const pad0 = makePad(0);
    const pad2 = makePad(2);
    setButton(pad0, 0, true);
    setList([pad0, null, pad2]);
    channel.poll();
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['empty', 'empty', 'empty', 'empty']);

    setButton(pad0, 0, false);
    channel.poll();
    setButton(pad2, 0, true);
    setButton(pad0, 0, true);
    channel.poll();
    expect(channel.status.value.joined).toBe(true);
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['assigned', 'assigned', 'empty', 'empty']);

    readyPads(channel, pad0, pad2);
    session.start({});
    pad0.axes[0] = -1;
    pad2.axes[0] = 1;
    session.tick(1 / 60);
    expect(frames.at(-1)?.map((s) => s?.axis ?? null)).toEqual([-100, 100, null, null]);
    channel.dispose();
  });

  it('handles full chooser flow: disconnection frees the slot, resets survivor readiness, supports withdrawal and J1 menu', () => {
    const { events, setList, channel, session, frames } = setup({ max: 4, target: 2 });
    const pad0 = makePad(0);
    const pad1 = makePad(1);
    const pad2 = makePad(2);
    setList([pad0, pad1]);
    channel.poll();
    expect(channel.status.value.nextClaim).toBe(0);

    // Join pad0: join press must NOT emit 'confirm'.
    setButton(pad0, 0, true);
    channel.poll();
    expect(channel.takeMenu()).toEqual([]);
    expect(channel.status.value.nextClaim).toBe(1);

    // Release pad0 and test J1 menu navigation (D-pad + confirm + back).
    setButton(pad0, 0, false);
    channel.poll();
    setButton(pad0, 12, true);
    setButton(pad0, 14, true);
    setButton(pad0, 0, true);
    setButton(pad0, 1, true);
    channel.poll();
    expect(channel.takeMenu()).toEqual(['up', 'left', 'confirm', 'back']);
    expect(channel.takeMenu()).toEqual([]);
    setButton(pad0, 12, false);
    setButton(pad0, 14, false);
    setButton(pad0, 0, false);
    setButton(pad0, 1, false);
    channel.poll();

    // Join pad1 and ready both -> chooser can start.
    setButton(pad1, 0, true);
    channel.poll();
    readyPads(channel, pad0, pad1);
    expect(channel.status.value.allReady).toBe(true);
    expect(channel.canPlay.value).toBe(true);

    // Disconnection IN THE CHOOSER (idle) frees slot 1 to 'empty' (NOT 'missing') and resets J1 readiness.
    setList([pad0, null]);
    events.dispatchEvent(padEvent('gamepaddisconnected', pad1));
    expect(channel.status.value.slots[1].state).toBe('empty');
    expect(channel.status.value.missing).toEqual([]);
    expect(channel.status.value.nextClaim).toBe(1);
    expect(channel.status.value.slots[0].ready).toBe(false);
    expect(channel.status.value.allReady).toBe(false);
    expect(channel.canPlay.value).toBe(false);

    // Withdrawal before lock frees J1 too.
    channel.withdraw(0);
    expect(channel.status.value.slots[0].state).toBe('empty');
    expect(channel.status.value.nextClaim).toBe(0);

    // Rejoin with pad0 + pad2, ready both, and start preserving exact bindings.
    setList([pad0, null, pad2]);
    joinAndReady(channel, pad0, pad2);
    expect(channel.status.value.allReady).toBe(true);
    session.start({});
    expect(session.state.value.phase).toBe('playing');
    pad0.axes[0] = -1;
    pad2.axes[0] = 1;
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
    joinAndReady(channel, a, b);

    session.start({});
    a.axes[0] = -0.575;
    b.axes[0] = 0.575;
    session.tick(1 / 60);

    expect(frames.at(-1)?.map((s) => s?.axis ?? null)).toEqual([-50, 50, null, null]);
    expect(JSON.stringify(channel.status.value)).not.toContain(hardwareId);
    expect(JSON.stringify(frames)).not.toContain(hardwareId);
    expect([warn.mock.calls, log.mock.calls, err.mock.calls]).toEqual([[], [], []]);
    channel.dispose();
  });

  it('ignores a fifth pad when all four slots are occupied', () => {
    const { setList, channel, session, frames } = setup({ max: 4, target: 4 });
    const pads = [0, 1, 2, 3, 4].map((i) => makePad(i));
    setList(pads);
    joinAndReady(channel, pads[0], pads[1], pads[2], pads[3]);
    expect(channel.status.value.joined).toBe(true);

    setButton(pads[4], 0, true);
    channel.poll();
    expect(channel.status.value.slots.every((s) => s.state === 'assigned')).toBe(true);

    session.start({});
    pads[4].axes[0] = 1;
    setButton(pads[4], 9, true);
    session.tick(1 / 60);
    expect(session.state.value.phase).toBe('playing');
    expect(frames.at(-1)?.map((s) => s?.axis ?? null)).toEqual([0, 0, 0, 0]);

    setList(pads.slice(0, 4));
    channel.poll();
    expect(session.state.value.phase).toBe('playing');
    channel.dispose();
  });

  it('never auto-rejoins on a reused index after disconnection', () => {
    const { events, setList, channel, session } = setup({ target: 2 });
    const pad0 = makePad(0);
    const pad1 = makePad(1);
    setList([pad0, pad1]);
    joinAndReady(channel, pad0, pad1);
    session.start({});

    setList([pad0, null]);
    events.dispatchEvent(padEvent('gamepaddisconnected', pad1));
    expect(session.state.value.phase).toBe('paused');
    expect(channel.status.value.missing).toEqual([1]);

    const replacement = makePad(1, { id: 'Other Controller' });
    setList([pad0, replacement]);
    events.dispatchEvent(padEvent('gamepadconnected', replacement));
    channel.poll();
    expect(channel.status.value.missing).toEqual([1]);
    session.resume();
    expect(session.state.value.phase).toBe('paused');

    setButton(replacement, 0, true);
    channel.poll();
    expect(channel.status.value.missing).toEqual([]);
    expect(channel.status.value.slots.map((s) => s.state)).toEqual(['assigned', 'assigned', 'empty', 'empty']);
    channel.dispose();
  });
});

describe('trigger threshold, edges, catch-up, interaction counting, held view (M2) and blocked pause (M1)', () => {
  it('activates trigger 7 at >= 0.5, delivers press/release in order once across 0-step and catch-up ticks, and counts only active input', () => {
    const { setList, channel, session, frames, order, roundEvents, acted } = setup({ target: 2 });
    const pad0 = makePad(0);
    const pad1 = makePad(1);
    setList([pad0, pad1]);
    joinAndReady(channel, pad0, pad1);
    session.start({});
    frames.length = order.length = 0;

    // Neutral poll: never counts as interaction.
    expect(TRIGGER_THRESHOLD).toBe(0.5);
    setButton(pad0, 7, true, 0.49);
    session.tick(1 / 60);
    expect(frames.at(-1)?.[0]).toMatchObject({ held: { 0: false, 1: false, 7: false }, edges: [] });
    expect(acted).not.toHaveBeenCalled();

    // Exactly at 0.5 activates trigger 7 and counts as interaction.
    setButton(pad0, 7, false, 0.5);
    session.tick(1 / 60);
    expect(frames.at(-1)?.[0]).toMatchObject({ held: { 7: true }, edges: [{ button: 7, phase: 'down' }] });
    expect(acted).toHaveBeenCalledTimes(1);

    // Press and release button 0 across a 0-step tick, then 3 catch-up steps.
    setButton(pad0, 7, false, 0);
    session.tick(1);
    frames.length = order.length = 0;

    pad0.axes[0] = 0.575;
    setButton(pad0, 0, true);
    channel.poll();
    session.tick(0.005); // 0 steps
    expect(frames).toHaveLength(0);

    setButton(pad0, 0, false);
    channel.poll();
    session.tick(0.05); // 3 catch-up steps
    expect(frames).toHaveLength(3);
    expect(order).toEqual(['gamepads', 'update', 'gamepads', 'update', 'gamepads', 'update']);
    expect(frames[0][0]).toEqual({
      axis: 50,
      held: { 0: false, 1: false, 7: false },
      edges: [{ button: 0, phase: 'down' }, { button: 0, phase: 'up' }],
    });
    expect(frames[1][0]).toEqual({ axis: 50, held: { 0: false, 1: false, 7: false }, edges: [] });
    expect(frames[2][0]).toEqual({ axis: 50, held: { 0: false, 1: false, 7: false }, edges: [] });

    session.stop();
    // Reset frame on stop never adds an interaction.
    expect(roundEvents[1]).toMatchObject({ actedSeconds: 2 });
    channel.dispose();
  });

  it('pauses before the next tick when an assigned pad presses button 9 and mutes buttons held across resume', () => {
    let pending: FrameRequestCallback | null = null;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { pending = cb; return 1; });
    vi.stubGlobal('cancelAnimationFrame', () => { pending = null; });

    const { setList, channel, session, frames, updates } = setup({ target: 2 });
    const [pad0, pad1] = [makePad(0), makePad(1)];
    setList([pad0, pad1]);
    joinAndReady(channel, pad0, pad1);
    // Hold button 0 right before start: must be muted until released and pressed again.
    setButton(pad0, 0, true);
    session.start({});
    const stop = followSession(session, () => {});

    let now = 0;
    const stepFrame = () => { const cb = pending; pending = null; cb?.(now += 20); };
    stepFrame(); // elapsed 0
    stepFrame(); // elapsed 0.02 -> 1 step
    expect(frames.at(-1)?.[0]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [] });

    // Button 9 pauses before the next tick runs and delivers a reset frame.
    const updatesBefore = updates();
    setButton(pad0, 9, true);
    stepFrame();
    expect(session.state.value.phase).toBe('paused');
    expect(updates()).toBe(updatesBefore);
    expect(frames.at(-1)?.[0]).toMatchObject({ reset: true, edges: [] });
    stop();
    channel.dispose();
  });

  it('M1: delivers a reset frame even when the pause comes from session.block() (lost 3D context)', () => {
    const { setList, channel, session, frames } = setup({ target: 2 });
    const [pad0, pad1] = [makePad(0), makePad(1)];
    setList([pad0, pad1]);
    joinAndReady(channel, pad0, pad1);
    session.start({});

    // Hold slide (button 0) and trigger 7.
    setButton(pad0, 0, true);
    setButton(pad0, 7, true, 0.9);
    session.tick(1 / 60);
    expect(frames.at(-1)?.[0]).toMatchObject({ held: { 0: true, 7: true } });

    // Lost 3D context calls session.block(reason) -> sets blocked THEN pauses.
    frames.length = 0;
    session.block('Contexte 3D perdu');
    expect(session.blocked.value).toBe('Contexte 3D perdu');
    expect(session.state.value.phase).toBe('paused');
    expect(frames).toHaveLength(1);
    expect(frames[0][0]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [], reset: true });
    expect(frames[0][1]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [], reset: true });

    // After recovery and resume, buttons still held across the block stay muted until released.
    frames.length = 0;
    session.block(null);
    session.resume();
    session.tick(1 / 60);
    expect(frames.at(-1)?.[0]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [] });
    channel.dispose();
  });

  it('M2: preserves ordered presses and releases made while LateView.held is true', () => {
    const late = signal<LateView | null>({ phase: 'coming', held: true });
    const { setList, channel, session, frames } = setup({ target: 2, late });
    const [pad0, pad1] = [makePad(0), makePad(1)];
    setList([pad0, pad1]);
    joinAndReady(channel, pad0, pad1);
    session.start({});
    frames.length = 0;

    // While view is held: tap button 0 (down then up), then press and hold button 1.
    setButton(pad0, 0, true);
    session.tick(1 / 60);
    setButton(pad0, 0, false);
    session.tick(1 / 60);
    setButton(pad0, 1, true);
    session.tick(1 / 60);
    expect(frames).toHaveLength(0);

    // View arrives: first 60 Hz step receives every edge in exact order plus current held state.
    late.value = null;
    session.tick(1 / 60);
    expect(frames).toHaveLength(1);
    expect(frames[0][0]).toEqual({
      axis: 0,
      held: { 0: false, 1: true, 7: false },
      edges: [
        { button: 0, phase: 'down' },
        { button: 0, phase: 'up' },
        { button: 1, phase: 'down' },
      ],
    });
    channel.dispose();
  });
});

describe('M3 entry/restart/replay gating, disconnection at lights, several missing slots and rejoin', () => {
  it('M3: refuses entering playing when under-joined or not ready, and refuses restart while a pad is missing', () => {
    const { setList, channel, session, updates } = setup({ target: 2 });
    const [pad0, pad1] = [makePad(0), makePad(1)];
    setList([pad0, pad1]);

    // Only 1 pad joined -> start must pause immediately and name missing J2.
    joinPads(channel, pad0);
    session.start({});
    expect(session.state.value.phase).toBe('paused');
    expect(channel.status.value.missing).toEqual([1]);
    expect(channel.canPlay.value).toBe(false);
    expect(updates()).toBe(0);
    session.stop();

    // Both pads joined but NOT ready -> start must pause immediately without advancing.
    joinPads(channel, pad1);
    expect(channel.status.value.joined).toBe(true);
    expect(channel.status.value.allReady).toBe(false);
    session.start({});
    expect(session.state.value.phase).toBe('paused');
    expect(channel.canPlay.value).toBe(false);
    expect(updates()).toBe(0);

    // Once both complete neutral + ready while paused, resume succeeds.
    readyPads(channel, pad0, pad1);
    expect(channel.canPlay.value).toBe(true);
    session.resume();
    expect(session.state.value.phase).toBe('playing');

    // J2 disconnects -> restart while paused cannot sneak into playing.
    setList([pad0, null]);
    channel.poll();
    expect(session.state.value.phase).toBe('paused');
    session.restart();
    expect(session.state.value.phase).toBe('paused');
    expect(channel.status.value.missing).toEqual([1]);
    channel.dispose();
  });

  it('M3: handles disconnection after finish without pausing/sending frames, and blocks replay until replaced and ready', () => {
    const { events, setList, channel, session, frames, outcome } = setup({ target: 2 });
    const [pad0, pad1] = [makePad(0), makePad(1)];
    setList([pad0, pad1]);
    joinAndReady(channel, pad0, pad1);
    session.start({});
    outcome.value = { result: 'won', message: 'Fini' };
    session.tick(1 / 60);
    expect(session.state.value.phase).toBe('ended');
    // Rematch requires fresh readiness even before any disconnect.
    expect(channel.canPlay.value).toBe(false);
    frames.length = 0;

    // J2 unplugs on the end panel: stays ended, sends NO PadFrame, reserves slot 1 as missing.
    setList([pad0, null]);
    events.dispatchEvent(padEvent('gamepaddisconnected', pad1));
    channel.poll();
    expect(session.state.value.phase).toBe('ended');
    expect(frames).toEqual([]);
    expect(channel.status.value.missing).toEqual([1]);
    expect(channel.canPlay.value).toBe(false);

    // Attempting restart/replay while J2 is missing cannot enter playing.
    session.restart();
    expect(session.state.value.phase).toBe('paused');
    expect(channel.status.value.missing).toEqual([1]);

    // Replacement joins slot 1 and both ready up -> can now play!
    const replacement = makePad(3);
    setList([pad0, null, null, replacement]);
    channel.poll();
    setButton(replacement, 0, true);
    channel.poll();
    readyPads(channel, pad0, replacement);
    expect(channel.canPlay.value).toBe(true);
    session.resume();
    expect(session.state.value.phase).toBe('playing');
    channel.dispose();
  });

  it('pauses on disconnection at the starting lights while holding trigger 7 without emitting a release launch edge', () => {
    const { setList, channel, session, frames } = setup({ target: 2 });
    const [pad0, pad1] = [makePad(0), makePad(1)];
    setList([pad0, pad1]);
    joinAndReady(channel, pad0, pad1);
    session.start({});

    // During starting lights countdown (first seconds of playing): both players hold trigger 7 to charge launch.
    setButton(pad0, 7, true, 0.85);
    setButton(pad1, 7, true, 0.9);
    session.tick(1 / 60);
    expect(frames.at(-1)?.[0]).toMatchObject({ held: { 7: true }, edges: [{ button: 7, phase: 'down' }] });
    expect(frames.at(-1)?.[1]).toMatchObject({ held: { 7: true }, edges: [{ button: 7, phase: 'down' }] });

    // J2 disconnects at the lights: pauses before next tick, sends reset: true with NO 'up' edge (no premature launch).
    frames.length = 0;
    setList([pad0, null]);
    session.tick(1 / 60);
    expect(session.state.value.phase).toBe('paused');
    expect(channel.status.value.missing).toEqual([1]);
    expect(frames).toHaveLength(1);
    expect(frames[0][0]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [], reset: true });
    expect(frames[0][1]).toEqual({ axis: 0, held: { 0: false, 1: false, 7: false }, edges: [], reset: true });

    // Replacement claims J2 only, both neutral + ready, then resume keeps J1 in slot 0 and replacement in slot 1.
    const pad3 = makePad(3);
    setList([pad0, null, null, pad3]);
    channel.poll();
    setButton(pad3, 0, true);
    channel.poll();
    readyPads(channel, pad0, pad3);
    session.resume();
    expect(session.state.value.phase).toBe('playing');
    pad0.axes[0] = -1;
    pad3.axes[0] = 1;
    session.tick(1 / 60);
    expect(frames.at(-1)?.map((s: PadState | null) => s?.axis ?? null)).toEqual([-100, 100, null, null]);
    channel.dispose();
  });

  it('tracks disconnection while paused and clearly names which slot the next press takes when several slots are missing (FR & EN)', () => {
    const { events, setList, channel, session } = setup({ max: 4, target: 4 });
    const pads = [0, 1, 2, 3].map((i) => makePad(i));
    setList(pads);
    joinAndReady(channel, pads[0], pads[1], pads[2], pads[3]);
    session.start({});
    session.pause();
    expect(session.state.value.phase).toBe('paused');
    // Normal pause: no notice, can resume immediately.
    expect(channel.panel()).toEqual([false, null]);

    // J2 (slot 1) and J4 (slot 3) both disconnect while paused.
    setList([pads[0], null, pads[2], null]);
    events.dispatchEvent(padEvent('gamepaddisconnected', pads[1]));
    events.dispatchEvent(padEvent('gamepaddisconnected', pads[3]));
    expect(channel.status.value.missing).toEqual([1, 3]);
    expect(channel.status.value.nextClaim).toBe(1);

    speak('fr');
    const frMany = noticeText(channel);
    expect(frMany).toContain('J2, J4');
    expect(frMany).toContain('prend la place J2');

    speak('en');
    const enMany = noticeText(channel);
    expect(enMany).toContain('J2, J4');
    expect(enMany).toContain('takes slot J2');

    // First replacement takes J2 (slot 1); notice updates to J4 alone.
    const repA = makePad(4);
    const repB = makePad(5);
    setList([pads[0], null, pads[2], null, repA, repB]);
    channel.poll();
    setButton(repA, 0, true);
    channel.poll();
    expect(channel.status.value.missing).toEqual([3]);
    expect(channel.status.value.nextClaim).toBe(3);

    speak('fr');
    expect(noticeText(channel)).toContain('J4');
    speak('en');
    expect(noticeText(channel)).toContain('J4');

    // Second replacement takes J4 (slot 3); notice now asks for neutral + ready, then all ready.
    setButton(repB, 0, true);
    channel.poll();
    expect(channel.status.value.missing).toEqual([]);
    expect(noticeText(channel)).toContain('J1, J2, J3, J4');
    expect(channel.panel()[0]).toBe(true);

    readyPads(channel, pads[0], repA, pads[2], repB);
    expect(channel.panel()[0]).toBe(false);
    expect(noticeText(channel)).toContain('ready');
    speak('fr');
    expect(noticeText(channel)).toContain('prêtes');

    session.resume();
    expect(session.state.value.phase).toBe('playing');
    channel.dispose();
  });
});

describe('non-opt-in games and disposal', () => {
  it('polls nothing and never blocks when the active game instance has no gamepads handler', () => {
    const { getGamepads, channel, session } = setup({ withGamepadsMethod: false });
    session.start({});
    expect(session.state.value.phase).toBe('playing');
    session.tick(1 / 60);
    expect(getGamepads).not.toHaveBeenCalled();
    session.pause();
    expect(channel.canPlay.value).toBe(true);
    expect(channel.panel()).toEqual([false, null]);
    channel.dispose();
  });

  it('removes every window listener and stops pause polling on disposal', () => {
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
    const waiting = new Map<number, FrameRequestCallback>();
    let rafId = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { waiting.set(++rafId, cb); return rafId; });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => { waiting.delete(id); });

    const getGamepads = vi.fn(() => [makePad(0), makePad(1)] as unknown as (Gamepad | null)[]);
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: '1-4', view: { width: 10, height: 10 } },
      create: () => ({ status: signal(''), score: signal(null), outcome: signal(null), input() {}, gamepads() {}, update() {}, render() {}, dispose() {} }),
    });
    const channel = createGamepads({ session, events, getGamepads });
    expect(addSpy.mock.calls.map(([t]) => t).sort()).toEqual(['gamepadconnected', 'gamepaddisconnected']);

    // Starting without ready pads enters pause and schedules the pause RAF loop.
    session.start({});
    expect(session.state.value.phase).toBe('paused');
    expect(waiting.size).toBe(1);

    channel.dispose();
    expect(waiting.size).toBe(0);
    expect(removeSpy.mock.calls.map(([t]) => t).sort()).toEqual(['gamepadconnected', 'gamepaddisconnected']);
    expect([...listeners.values()].every((set) => set.size === 0)).toBe(true);

    getGamepads.mockClear();
    channel.poll();
    expect(getGamepads).not.toHaveBeenCalled();
  });

  it('keeps at most one waiting animation frame across resume -> pause again, ended -> replay, and stop', () => {
    const waiting = new Map<number, FrameRequestCallback>();
    let rafId = 0;
    let now = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { waiting.set(++rafId, cb); return rafId; });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => { waiting.delete(id); });
    const runWaiting = () => {
      now += 16;
      for (const [id, cb] of [...waiting]) {
        if (waiting.delete(id)) cb(now);
      }
    };

    const p0 = makePad(0);
    const p1 = makePad(1);
    let pads: (FakePad | null)[] = [p0, p1];
    const getGamepads = vi.fn(() => pads as unknown as (Gamepad | null)[]);
    const outcome = signal<Outcome | null>(null);
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: '1-4', view: { width: 10, height: 10 } },
      create: () => {
        outcome.value = null;
        return { status: signal(''), score: signal(null), outcome, input() {}, gamepads() {}, update() {}, render() {}, dispose() {} };
      },
    });
    const channel = createGamepads({ session, max: 4, target: 2, getGamepads });
    joinPads(channel, p0, p1);
    readyPads(channel, p0, p1);

    // Playing: no pause loop.
    session.start({});
    expect(session.state.value.phase).toBe('playing');
    expect(waiting.size).toBe(0);

    // Pause -> exactly 1 waiting frame; running it reschedules exactly 1.
    session.pause();
    expect(waiting.size).toBe(1);
    runWaiting();
    expect(waiting.size).toBe(1);

    // Resume -> 0 waiting frames; pause again -> still exactly 1 waiting frame.
    session.resume();
    expect(session.state.value.phase).toBe('playing');
    expect(waiting.size).toBe(0);
    session.pause();
    expect(waiting.size).toBe(1);
    runWaiting();
    expect(waiting.size).toBe(1);

    // Failed resume while a pad is missing stays paused with exactly 1 waiting frame (never 2).
    pads = [p0, null];
    runWaiting();
    expect(waiting.size).toBe(1);
    session.resume();
    expect(session.state.value.phase).toBe('paused');
    expect(waiting.size).toBe(1);

    // Rejoin & ready via waiting frames, then resume -> 0 waiting frames.
    const rep = makePad(2);
    pads = [p0, null, rep];
    runWaiting();
    setButton(rep, 0, true);
    runWaiting();
    setButton(rep, 0, false);
    runWaiting();
    setButton(p0, 0, true);
    setButton(rep, 0, true);
    runWaiting();
    setButton(p0, 0, false);
    setButton(rep, 0, false);
    runWaiting();
    expect(waiting.size).toBe(1);
    session.resume();
    expect(session.state.value.phase).toBe('playing');
    expect(waiting.size).toBe(0);

    // Ended -> 1 waiting frame; failed replay while unready keeps 1; ready + replay -> 0.
    outcome.value = { result: 'won', message: 'Arrivée' };
    session.tick(1 / 60);
    expect(session.state.value.phase).toBe('ended');
    expect(waiting.size).toBe(1);
    session.restart();
    expect(session.state.value.phase).toBe('paused');
    expect(waiting.size).toBe(1);
    runWaiting();
    setButton(p0, 0, true);
    setButton(rep, 0, true);
    runWaiting();
    setButton(p0, 0, false);
    setButton(rep, 0, false);
    runWaiting();
    session.restart();
    expect(session.state.value.phase).toBe('playing');
    expect(waiting.size).toBe(0);

    // Stop while paused cancels the waiting frame immediately.
    session.pause();
    expect(waiting.size).toBe(1);
    session.stop();
    expect(session.state.value.phase).toBe('idle');
    expect(waiting.size).toBe(0);

    channel.dispose();
  });
});
