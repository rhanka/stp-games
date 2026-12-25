/** The eight arms of a screen: which one moves, when it says so, and what it holds. Pure: the clock and the chance come from outside. */
import type { Arm, Screen } from './screens';

export type Pace = 'brise' | 'grand-vent' | 'tempete';
/** Seconds of the sign, then between two arms; how many at once. */
export const PACES: Readonly<Record<Pace, { sign: number; gap: number; most: number }>> = {
  brise: { sign: 1.4, gap: 5, most: 1 },
  'grand-vent': { sign: 1.2, gap: 3.6, most: 2 },
  tempete: { sign: 1.2, gap: 2.6, most: 2 },
};
/** Seconds from the start of a sign to the first moment when its arm can strike, at the least, whatever the night and the pace: somebody of ten sees it on a phone, and has the time to go. The paces differ by the rest. */
export const LEAST = 1.2;
/** Seconds that an arm holds a ladder or a gangway, that it takes to cross a ledge, and to go back. */
export const HOLD = 5;
export const SWEEP = 1.5;
export const BACK = 0.6;
/** Rows between the keeper and the arms that move: what is far is left alone. */
const NEAR = 6;
/** The very first arm of a round says it for longer. */
const FIRST = 1.7;

export interface ArmState {
  readonly arm: Arm;
  /** `away`: it rests out of sight. `gone`: it has let go for good. */
  phase: 'away' | 'sign' | 'act' | 'back' | 'gone';
  /** Seconds in this phase, and how long it lasts. */
  time: number;
  lasts: number;
}
export interface Arms {
  readonly states: readonly ArmState[];
  readonly pace: Pace;
  /** 1 on the first night, more on the next ones. */
  readonly speed: number;
  left: number;
  started: boolean;
  last: ArmState | null;
}

export const createArms = (screen: Screen, pace: Pace, speed = 1, taught = true): Arms => ({
  states: screen.arms.map((arm) => ({ arm, phase: 'away', time: 0, lasts: 0 })), pace, speed, left: PACES[pace].gap * 0.6, started: taught, last: null,
});

/** From 0 to 1 in its phase. */
export const shareOf = ({ time, lasts }: ArmState): number => (lasts > 0 ? Math.min(1, time / lasts) : 0);
/** What an arm keeps shut or tilted now. A sign holds nothing yet. */
export const holds = ({ arm, phase }: ArmState): boolean => arm.kind !== 'sweep' && phase === 'act';
const busy = ({ phase }: ArmState) => phase === 'sign' || phase === 'act' || phase === 'back';

/** The ways up from a ledge: its ladders, the stair that goes on, a rope that comes down to it. */
export function waysFrom({ rows, round }: Screen, row: number): number {
  const ladders = [...rows[row - 1]].filter((sign) => sign === 'H').length;
  const rope = rows.some((line, at) => at < row && at >= row - 4 && line.includes('r'));
  return ladders + Number(round === true) + Number(rope);
}

/** One way up stays open: an arm never winds round the last one. */
export function mayMove(screen: Screen, { states }: Arms, { arm, phase }: ArmState): boolean {
  if (phase !== 'away') return false;
  if (arm.kind !== 'wind') return !states.some((other) => busy(other) && other.arm.row === arm.row && other.arm.kind !== 'wind');
  const shut = states.filter((other) => busy(other) && other.arm.kind === 'wind' && other.arm.row === arm.row).length;
  return waysFrom(screen, arm.row) - shut > 1;
}

function enter(state: ArmState, phase: ArmState['phase'], lasts: number) {
  state.phase = phase;
  state.time = 0;
  state.lasts = lasts;
}

/** The light has touched it, or its storey burns: it goes, and does not come back on this screen. */
export function loosen(state: ArmState): boolean {
  if (state.phase === 'gone') return false;
  const seen = busy(state);
  enter(state, 'gone', BACK);
  return seen;
}

export interface Around {
  /** Row of the feet of the keeper. */
  readonly row: number;
  /** Lamps that burn, from the lowest. */
  readonly lit: readonly boolean[];
  random(): number;
}

/** One step. `tell` hears a sign as it starts, then the act. */
export function stepArms(screen: Screen, arms: Arms, around: Around, dt: number, tell?: (state: ArmState) => void): void {
  const { sign, gap, most } = PACES[arms.pace];
  for (const state of arms.states) {
    if (state.phase === 'away') continue;
    state.time += dt;
    if (state.time < state.lasts || state.phase === 'gone') continue;
    if (state.phase === 'sign') {
      enter(state, 'act', state.arm.kind === 'sweep' ? SWEEP / arms.speed : HOLD);
      tell?.(state);
    } else if (state.phase === 'act') enter(state, 'back', BACK);
    else enter(state, 'away', 0);
  }
  arms.left -= dt * arms.speed;
  if (arms.left > 0 || arms.states.filter(busy).length >= most) return;
  // Those that guard the next lamp, or the one after; never the same twice in a row when there is another.
  const next = around.lit.indexOf(false);
  const ready = next < 0 ? [] : arms.states.filter((state) => state.arm.lamp >= next && state.arm.lamp <= next + 1 && Math.abs(state.arm.row - around.row) <= NEAR && mayMove(screen, arms, state));
  const others = ready.filter((state) => state !== arms.last);
  const choice = others.length > 0 ? others : ready;
  if (choice.length === 0) return;
  const state = choice[Math.floor(around.random() * choice.length)];
  enter(state, 'sign', Math.max(LEAST, (sign * (arms.started ? 1 : FIRST)) / arms.speed));
  arms.started = true;
  arms.last = state;
  arms.left = gap;
  tell?.(state);
}
