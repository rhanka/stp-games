/** The toy: its spring runs down, and what it does winds it up again. The more it is wound, the further it runs and jumps. */
import { createState, FEEL, type Feel, type Input, type Level, RATE, type State, step } from '../../platform';
import { clamp } from './chunks';

export const PACES = { calme: { run: 0.86, drain: 0.7 }, normal: { run: 1, drain: 1 }, vif: { run: 1.14, drain: 1.35 } } as const;
export type Pace = keyof typeof PACES;
export const feelOf = (pace: Pace): Feel => ({ ...FEEL, run: FEEL.run * PACES[pace].run });

/** Shares of a full spring: lost in a second, won in a second of full run, and won at once. */
export const WIND = { drain: 0.034, run: 0.05, spring: 0.4, hop: 0.3 } as const;
/** How fast it runs and how high it jumps, empty then full. */
const POWER = { speed: [0.76, 1.2], jump: [0.86, 1.18] } as const;

/** How much it is wound, from 0 to 1. */
export const woundOf = (state: State): number => state.own[0];

export function createToy(level: Level, pace: Pace, seed = 1, wound = 1): State {
  const state = createState(level, feelOf(pace), seed);
  state.own = [wound];
  tune(state);
  return state;
}

function tune({ hero, own }: State): void {
  hero.speed = POWER.speed[0] + (POWER.speed[1] - POWER.speed[0]) * own[0];
  hero.spring = POWER.jump[0] + (POWER.jump[1] - POWER.jump[0]) * own[0];
}

export function stepToy(level: Level, state: State, input: Input, pace: Pace, feel: Feel): void {
  tune(state);
  step(level, state, input, feel);
  const { hero, events, own } = state;
  let wound = own[0] - (WIND.drain * PACES[pace].drain) / RATE;
  if (hero.ground && Math.abs(hero.vx) > feel.run * hero.speed * 0.9) wound += WIND.run / RATE;
  for (const { type, name } of events) {
    if (type === 'spring') wound += WIND.spring;
    if (type === 'hop') wound += WIND.hop;
    // Back at a lamp, it has been wound for a new start.
    if ((type === 'mark' && name === 'key') || type === 'back') wound = 1;
  }
  own[0] = clamp(wound, 0, 1);
}
