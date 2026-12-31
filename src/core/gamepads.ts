/**
 * Opt-in local controller channel for up to four standard gamepads (J1..J4).
 * A game that uses controllers imports `createGamepads` and exposes it on `GameModule.gamepads`:
 * this keeps controller code out of the first page and the rest of the shell.
 * Hardware identifiers (`Gamepad.id`) are never read, stored or logged.
 */
import { effect, signal, untracked } from '@preact/signals';
import type {
  GamepadAvailability, GamepadChannel, GamepadStatus, PadButton, PadEdge,
  PadFrame, PadMenuAction, PadSlot, PadSlotStatus, PadState,
} from './contract';
import type { Session } from './session';

export const MAX_PADS = 4;
export const DEAD_ZONE = 0.15;
export const TRIGGER_THRESHOLD = 0.5;

const SLOTS: readonly PadSlot[] = [0, 1, 2, 3];
const GAME_BUTTONS: readonly PadButton[] = [0, 1, 7];
const REQUIRED_BUTTONS = [0, 1, 7, 9, 12, 13, 14, 15] as const;
const MENU_BUTTONS: readonly (readonly [number, PadMenuAction])[] = [
  [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right'], [0, 'confirm'], [1, 'back'],
];

/** Normalises axis 0 with a 0.15 dead zone to an integer in -100..100. D-pad 14/15 override; both pressed give 0. */
export function normalizeAxis(raw: number, left = false, right = false): number {
  if (left && right) return 0;
  if (left) return -100;
  if (right) return 100;
  if (!Number.isFinite(raw)) return 0;
  const clamped = Math.max(-1, Math.min(1, raw));
  const mag = Math.abs(clamped);
  if (mag <= DEAD_ZONE) return 0;
  const scaled = Math.round(((mag - DEAD_ZONE) / (1 - DEAD_ZONE)) * 100);
  return scaled === 0 ? 0 : clamped < 0 ? -scaled : scaled;
}

function isStandardPad(pad: unknown): pad is Gamepad {
  if (!pad || typeof pad !== 'object') return false;
  const candidate = pad as Partial<Gamepad>;
  if (candidate.connected !== true || candidate.mapping !== 'standard') return false;
  if (!candidate.axes || typeof candidate.axes.length !== 'number' || candidate.axes.length < 1) return false;
  if (!candidate.buttons || typeof candidate.buttons.length !== 'number' || candidate.buttons.length < 16) return false;
  for (const index of REQUIRED_BUTTONS) {
    const button = candidate.buttons[index];
    if (!button || typeof button !== 'object') return false;
  }
  return true;
}

function readButton(pad: Gamepad, index: number): boolean {
  const button = pad.buttons[index];
  if (!button) return false;
  if (index === 7) return Number.isFinite(button.value) ? button.value >= TRIGGER_THRESHOLD : Boolean(button.pressed);
  return Boolean(button.pressed);
}

function deviceIndex(pad: Gamepad, fallback: number): number {
  return typeof pad.index === 'number' && Number.isInteger(pad.index) && pad.index >= 0 ? pad.index : fallback;
}

interface Token {
  readonly index: number;
  readonly generation: number;
}

interface LivePad {
  readonly index: number;
  readonly generation: number;
  prevJoin: boolean;
}

interface SlotRecord {
  readonly slot: PadSlot;
  state: 'empty' | 'assigned' | 'missing';
  token: Token | null;
  neutral: boolean;
  seenNeutral: boolean;
  pressedReady: boolean;
  ready: boolean;
  prev: Record<PadButton, boolean>;
  muted: Record<PadButton, boolean>;
  prevPause: boolean;
  prevMenu: Record<number, boolean>;
}

function createSlot(slot: PadSlot): SlotRecord {
  return {
    slot,
    state: 'empty',
    token: null,
    neutral: true,
    seenNeutral: false,
    pressedReady: false,
    ready: false,
    prev: { 0: false, 1: false, 7: false },
    muted: { 0: false, 1: false, 7: false },
    prevPause: false,
    prevMenu: {},
  };
}

const RESET_STATE: PadState = Object.freeze({
  axis: 0,
  held: Object.freeze({ 0: false, 1: false, 7: false }),
  edges: Object.freeze([]),
  reset: true as const,
});

export interface GamepadsInit {
  session: Pick<Session, 'state' | 'blocked' | 'pause' | 'sampleGamepads'>;
  max?: 1 | 2 | 3 | 4;
  target?: 1 | 2 | 3 | 4;
  /** Event target for `gamepadconnected` and `gamepaddisconnected`. Defaults to `window` when present. */
  events?: Pick<Window, 'addEventListener'> | null;
  /** Reader for `navigator.getGamepads()`. Defaults to `globalThis.navigator?.getGamepads`. */
  getGamepads?: (() => ArrayLike<Gamepad | null | undefined>) | null;
}

export function createGamepads({ session, max = MAX_PADS, target: initialTarget, events, getGamepads }: GamepadsInit): GamepadChannel {
  const limit = Math.max(1, Math.min(MAX_PADS, max)) as 1 | 2 | 3 | 4;
  let target = Math.max(1, Math.min(limit, initialTarget ?? limit)) as 1 | 2 | 3 | 4;
  let availability: GamepadAvailability = 'available';
  let connected = 0;
  let unsupported = 0;
  let nextGeneration = 0;
  let needsReady = false;
  let releasing = false;
  let disposed = false;

  const live = new Map<number, LivePad>();
  const slots: readonly [SlotRecord, SlotRecord, SlotRecord, SlotRecord] = [
    createSlot(0), createSlot(1), createSlot(2), createSlot(3),
  ];
  const menuQueue: PadMenuAction[] = [];

  const snapshot = (): GamepadStatus => {
    const entries = slots.map(({ slot, state, neutral, ready }): PadSlotStatus => ({ slot, state, neutral, ready })) as unknown as GamepadStatus['slots'];
    const missing = slots.filter((s) => s.state === 'missing').map((s) => s.slot);
    let joined = true;
    let allReady = true;
    for (let i = 0; i < target; i++) {
      if (slots[i].state !== 'assigned') {
        joined = false;
        allReady = false;
        break;
      }
      if (!slots[i].ready) allReady = false;
    }
    return {
      availability,
      connected,
      unsupported,
      target,
      slots: entries,
      missing,
      joined: joined && missing.length === 0,
      allReady: joined && missing.length === 0 && allReady,
    };
  };

  const status = signal<GamepadStatus>(snapshot());
  const publish = () => {
    const next = snapshot();
    const prev = status.peek();
    if (
      prev.availability === next.availability
      && prev.connected === next.connected
      && prev.unsupported === next.unsupported
      && prev.target === next.target
      && prev.joined === next.joined
      && prev.allReady === next.allReady
      && prev.missing.length === next.missing.length
      && prev.missing.every((slot, i) => slot === next.missing[i])
      && prev.slots.every((entry, i) => {
        const other = next.slots[i];
        return entry.state === other.state && entry.neutral === other.neutral && entry.ready === other.ready;
      })
    ) return;
    status.value = next;
  };

  const isRoundActive = () => {
    const current = session.state.peek();
    return (current.phase === 'playing' || current.phase === 'paused') && current.game.gamepads !== undefined;
  };

  const resetAllReadiness = () => {
    for (const s of slots) {
      s.seenNeutral = false;
      s.pressedReady = false;
      s.ready = false;
    }
  };

  const clearSlot = (s: SlotRecord, nextState: 'empty' | 'missing') => {
    s.state = nextState;
    s.token = null;
    s.neutral = true;
    s.seenNeutral = false;
    s.pressedReady = false;
    s.ready = false;
    s.prev = { 0: false, 1: false, 7: false };
    s.muted = { 0: false, 1: false, 7: false };
    s.prevPause = false;
    s.prevMenu = {};
  };

  const markLost = (index: number, generation?: number, reserveIfRound = isRoundActive()): boolean => {
    let lostAssigned = false;
    for (const s of slots) {
      if (s.state !== 'assigned' || !s.token || s.token.index !== index) continue;
      if (generation !== undefined && s.token.generation !== generation) continue;
      lostAssigned = true;
      clearSlot(s, reserveIfRound ? 'missing' : 'empty');
    }
    if (lostAssigned) {
      if (reserveIfRound) needsReady = true;
      resetAllReadiness();
    }
    return lostAssigned;
  };

  const readGamepadList = (): ArrayLike<Gamepad | null | undefined> | null => {
    const reader = getGamepads !== undefined
      ? getGamepads
      : (typeof globalThis.navigator?.getGamepads === 'function' ? () => globalThis.navigator.getGamepads() : null);
    if (!reader) {
      availability = 'unavailable';
      return null;
    }
    try {
      const list = reader();
      availability = 'available';
      return list ?? [];
    } catch {
      availability = 'denied';
      return null;
    }
  };

  const syncHardware = (reserveIfRound: boolean): { seen: Map<number, Gamepad>; sortedIndices: number[]; disconnected: boolean } => {
    const list = readGamepadList();
    const seen = new Map<number, Gamepad>();
    let rejected = 0;

    if (list) {
      for (let i = 0; i < list.length; i++) {
        const pad = list[i];
        if (!pad || pad.connected !== true) continue;
        if (!isStandardPad(pad)) {
          rejected++;
          continue;
        }
        const idx = deviceIndex(pad, i);
        if (!seen.has(idx)) seen.set(idx, pad);
      }
    }

    connected = seen.size;
    unsupported = rejected;

    let disconnected = false;
    for (const [idx, entry] of [...live]) {
      if (!seen.has(idx)) {
        live.delete(idx);
        if (markLost(idx, entry.generation, reserveIfRound)) disconnected = true;
      }
    }

    const sortedIndices = [...seen.keys()].sort((a, b) => a - b);
    for (const idx of sortedIndices) {
      if (!live.has(idx)) {
        const pad = seen.get(idx)!;
        live.set(idx, { index: idx, generation: ++nextGeneration, prevJoin: readButton(pad, 0) });
      }
    }

    for (const s of slots) {
      if (s.state !== 'assigned' || !s.token) continue;
      const entry = live.get(s.token.index);
      if (!entry || entry.generation !== s.token.generation) {
        clearSlot(s, reserveIfRound ? 'missing' : 'empty');
        disconnected = true;
        if (reserveIfRound) needsReady = true;
        resetAllReadiness();
      }
    }

    return { seen, sortedIndices, disconnected };
  };

  const isTokenAssigned = (index: number, generation: number) =>
    slots.some((s) => s.state === 'assigned' && s.token?.index === index && s.token.generation === generation);

  const hasMissing = () => slots.some((s) => s.state === 'missing');
  const isAllReady = () => {
    for (let i = 0; i < target; i++) {
      if (slots[i].state !== 'assigned' || !slots[i].ready) return false;
    }
    return !hasMissing();
  };

  const assignSlot = (s: SlotRecord, index: number, generation: number, pad: Gamepad) => {
    s.state = 'assigned';
    s.token = { index, generation };
    s.neutral = false;
    s.seenNeutral = false;
    s.pressedReady = false;
    s.ready = false;
    s.prev = { 0: false, 1: false, 7: false };
    s.muted = { 0: readButton(pad, 0), 1: readButton(pad, 1), 7: readButton(pad, 7) };
    s.prevPause = readButton(pad, 9);
    s.prevMenu = {};
    for (const [button] of MENU_BUTTONS) s.prevMenu[button] = readButton(pad, button);
  };

  const updateReadiness = (s: SlotRecord, pad: Gamepad) => {
    const axis = normalizeAxis(pad.axes[0] ?? 0, readButton(pad, 14), readButton(pad, 15));
    const b0 = readButton(pad, 0);
    const b1 = readButton(pad, 1);
    const b7 = readButton(pad, 7);
    const isNeutral = axis === 0 && !b0 && !b1 && !b7;
    s.neutral = isNeutral;
    if (!s.ready) {
      if (!s.seenNeutral) {
        if (isNeutral) s.seenNeutral = true;
      } else if (!s.pressedReady) {
        if (b0) s.pressedReady = true;
      } else if (isNeutral) {
        s.ready = true;
      }
    }
  };

  const snapshotPlayButtons = (seen: Map<number, Gamepad>) => {
    for (const s of slots) {
      if (s.state !== 'assigned' || !s.token) continue;
      const pad = seen.get(s.token.index);
      s.prev = { 0: false, 1: false, 7: false };
      s.muted = pad
        ? { 0: readButton(pad, 0), 1: readButton(pad, 1), 7: readButton(pad, 7) }
        : { 0: false, 1: false, 7: false };
      s.prevPause = pad ? readButton(pad, 9) : false;
    }
  };

  const release = () => {
    if (releasing) return;
    releasing = true;
    try {
      menuQueue.length = 0;
      let anyActive = false;
      const frame = SLOTS.map((i) => {
        const s = slots[i];
        s.prev = { 0: false, 1: false, 7: false };
        s.muted = { 0: false, 1: false, 7: false };
        if (s.state !== 'empty') {
          anyActive = true;
          return RESET_STATE;
        }
        return null;
      }) as unknown as PadFrame;
      if (anyActive) session.sampleGamepads(frame);
    } finally {
      releasing = false;
    }
  };

  const poll = () => {
    if (disposed) return;
    const current = session.state.peek();

    if (current.phase === 'playing') {
      if (!current.game.gamepads || session.blocked.peek() !== null) return;
      const { seen, disconnected } = syncHardware(true);
      if (disconnected || hasMissing() || (needsReady && !isAllReady())) {
        publish();
        session.pause();
        return;
      }
      let pauseRequested = false;
      for (const s of slots) {
        if (s.state !== 'assigned' || !s.token) continue;
        const pad = seen.get(s.token.index)!;
        const p9 = readButton(pad, 9);
        if (p9 && !s.prevPause) pauseRequested = true;
        s.prevPause = p9;
      }
      if (pauseRequested) {
        publish();
        session.pause();
        return;
      }
      const frame = SLOTS.map((i): PadState | null => {
        const s = slots[i];
        if (s.state !== 'assigned' || !s.token) return null;
        const pad = seen.get(s.token.index)!;
        const axis = normalizeAxis(pad.axes[0] ?? 0, readButton(pad, 14), readButton(pad, 15));
        const edges: PadEdge[] = [];
        const held: Record<PadButton, boolean> = { 0: false, 1: false, 7: false };
        for (const button of GAME_BUTTONS) {
          const raw = readButton(pad, button);
          if (s.muted[button]) {
            if (!raw) s.muted[button] = false;
            held[button] = false;
          } else {
            held[button] = raw;
            if (raw !== s.prev[button]) {
              edges.push({ button, phase: raw ? 'down' : 'up' });
              s.prev[button] = raw;
            }
          }
        }
        s.neutral = axis === 0 && !held[0] && !held[1] && !held[7];
        return { axis, held, edges };
      }) as unknown as PadFrame;
      publish();
      session.sampleGamepads(frame);
      return;
    }

    if (current.phase === 'paused') {
      if (!current.game.gamepads) return;
      const { seen, sortedIndices } = syncHardware(true);
      const justJoined = new Set<PadSlot>();
      for (const idx of sortedIndices) {
        const pad = seen.get(idx)!;
        const entry = live.get(idx)!;
        const pressed0 = readButton(pad, 0);
        const fresh = pressed0 && !entry.prevJoin;
        entry.prevJoin = pressed0;
        if (!fresh || isTokenAssigned(idx, entry.generation)) continue;
        const missing = slots.find((s) => s.slot < target && s.state === 'missing');
        if (!missing) continue;
        assignSlot(missing, idx, entry.generation, pad);
        justJoined.add(missing.slot);
      }
      if (!hasMissing()) {
        for (let i = 0; i < target; i++) {
          const s = slots[i];
          if (s.state !== 'assigned' || !s.token || justJoined.has(s.slot)) continue;
          const pad = seen.get(s.token.index);
          if (pad) updateReadiness(s, pad);
        }
      }
      publish();
      return;
    }

    if (current.phase === 'idle') {
      const { seen, sortedIndices } = syncHardware(false);
      const justJoined = new Set<PadSlot>();
      for (const idx of sortedIndices) {
        const pad = seen.get(idx)!;
        const entry = live.get(idx)!;
        const pressed0 = readButton(pad, 0);
        const fresh = pressed0 && !entry.prevJoin;
        entry.prevJoin = pressed0;
        if (!fresh || isTokenAssigned(idx, entry.generation)) continue;
        const free = slots.find((s) => s.slot < target && s.state === 'empty');
        if (!free) continue;
        assignSlot(free, idx, entry.generation, pad);
        justJoined.add(free.slot);
      }
      for (let i = 0; i < target; i++) {
        const s = slots[i];
        if (s.state !== 'assigned' || !s.token || justJoined.has(s.slot)) continue;
        const pad = seen.get(s.token.index);
        if (pad) updateReadiness(s, pad);
      }
      const j1 = slots[0];
      if (j1.state === 'assigned' && j1.token && !justJoined.has(0)) {
        const pad = seen.get(j1.token.index);
        if (pad) {
          for (const [button, action] of MENU_BUTTONS) {
            const now = readButton(pad, button);
            if (now && !j1.prevMenu[button]) menuQueue.push(action);
            j1.prevMenu[button] = now;
          }
        }
      }
      publish();
      return;
    }

    // Ended, stopped, refused or failed: keep availability up to date without pausing or sampling.
    syncHardware(false);
    publish();
  };

  const listeners = new AbortController();
  const targetEvents = events !== undefined ? events : (typeof window !== 'undefined' ? window : null);

  if (targetEvents) {
    const onConnect = (event: Event) => {
      if (disposed) return;
      const pad = (event as GamepadEvent).gamepad;
      if (!pad || typeof pad !== 'object') return;
      const idx = deviceIndex(pad, -1);
      if (idx < 0) return;
      const prev = live.get(idx);
      const reserve = isRoundActive();
      let lost = false;
      if (prev) {
        live.delete(idx);
        lost = markLost(idx, prev.generation, reserve);
      }
      if (isStandardPad(pad)) {
        live.set(idx, { index: idx, generation: ++nextGeneration, prevJoin: readButton(pad, 0) });
      }
      connected = live.size;
      publish();
      if (lost && reserve && session.state.peek().phase === 'playing') session.pause();
    };

    const onDisconnect = (event: Event) => {
      if (disposed) return;
      const pad = (event as GamepadEvent).gamepad;
      if (!pad || typeof pad !== 'object') return;
      const idx = deviceIndex(pad, -1);
      if (idx < 0) return;
      const prev = live.get(idx);
      live.delete(idx);
      connected = live.size;
      const reserve = isRoundActive();
      const lost = markLost(idx, prev?.generation, reserve);
      publish();
      if (lost && reserve && session.state.peek().phase === 'playing') session.pause();
    };

    targetEvents.addEventListener('gamepadconnected', onConnect, { signal: listeners.signal });
    targetEvents.addEventListener('gamepaddisconnected', onDisconnect, { signal: listeners.signal });
  }

  const stopState = effect(() => {
    const current = session.state.value;
    untracked(() => {
      if (disposed) return;
      if (current.phase === 'playing') {
        if (!current.game.gamepads) return;
        const { seen, disconnected } = syncHardware(true);
        if (disconnected || hasMissing() || (needsReady && !isAllReady())) {
          publish();
          session.pause();
          return;
        }
        needsReady = false;
        menuQueue.length = 0;
        snapshotPlayButtons(seen);
        publish();
      } else if (current.phase === 'idle' || current.phase === 'stopped' || current.phase === 'failed') {
        needsReady = false;
        menuQueue.length = 0;
        for (const s of slots) {
          if (s.state === 'missing') clearSlot(s, 'empty');
        }
        publish();
      }
    });
  });

  return {
    status,
    setTarget(count) {
      if (disposed) return;
      const next = Math.max(1, Math.min(limit, count)) as 1 | 2 | 3 | 4;
      if (next === target) return;
      target = next;
      for (const s of slots) if (s.slot >= target) clearSlot(s, 'empty');
      publish();
    },
    withdraw(slot) {
      if (disposed || session.state.peek().phase !== 'idle') return;
      if (slots[slot].state === 'empty') return;
      clearSlot(slots[slot], 'empty');
      publish();
    },
    resetReady() {
      if (disposed) return;
      resetAllReadiness();
      publish();
    },
    poll,
    takeMenu() {
      if (menuQueue.length === 0) return [];
      return menuQueue.splice(0, menuQueue.length);
    },
    release,
    dispose() {
      if (disposed) return;
      release();
      disposed = true;
      stopState();
      listeners.abort();
      live.clear();
      menuQueue.length = 0;
      for (const s of slots) clearSlot(s, 'empty');
      connected = 0;
      unsupported = 0;
      needsReady = false;
      publish();
    },
  };
}
