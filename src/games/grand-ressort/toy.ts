/** The toy: its spring runs down, and what it does winds it up again. The more it is wound, the further it runs and jumps. */
import { createState, FEEL, type Feel, type Input, type Level, type LevelData, RATE, type State, step } from '../../platform';
import { clamp } from './chunks';

export const PACES = { calme: { run: 0.86, drain: 0.7 }, normal: { run: 1, drain: 1 }, vif: { run: 1.14, drain: 1.35 } } as const;
export type Pace = keyof typeof PACES;
export const feelOf = (pace: Pace): Feel => ({ ...FEEL, run: FEEL.run * PACES[pace].run });

/** Shares of a full spring: lost in a second, won in a second of full run, and won at once. */
export const WIND = { drain: 0.034, run: 0.05, spring: 0.4, blade: 0.14, hop: 0.3 } as const;
/** How fast it runs and how high it jumps, empty then full. */
const POWER = { speed: [0.76, 1.2], jump: [0.86, 1.18] } as const;

/** A great key in the floor: who stands on it gives it the spring that he has, and what it winds goes on that. `x`: its middle. */
export interface Winder { readonly x: number; readonly y: number; readonly w: number; readonly runs: number }
/** The silence: all that goes with the music stops at the end of each bar. Seconds of the bar, and of the music in it. `shown`: where a pendulum tells it. */
export interface Hush { readonly every: number; readonly music: number; readonly runs: number; readonly shown: readonly (readonly [x: number, y: number])[] }
/** Steps of music that have gone by: only the time of the round makes them, so a round taken up again hears the same song. */
export function songOf({ every, music }: Hush, steps: number): number {
  const [bar, on] = [Math.round(every * RATE), Math.round(music * RATE)];
  return Math.floor(steps / bar) * on + Math.min(steps % bar, on);
}
/** What starts to close once one is past `x`, and opens again for who goes back. */
export interface Closing { readonly x: number; readonly steps: number; readonly runs: number }
export type Look = 'plain' | 'lock' | 'drum' | 'comb' | 'dance' | 'works' | 'hush' | 'lid';
export interface ToyLevel extends LevelData { readonly winders?: readonly Winder[]; readonly hush?: Hush; readonly closing?: Closing; readonly places?: readonly { readonly x: number; readonly look: Look }[] }
const machinesOf = ({ hush, closing }: ToyLevel, winders: readonly Winder[]): number => Math.max(0, ...[...winders, hush, closing].map((one) => (one ? one.runs + 3 : 0)));
/** How far the bar of the silence is, from 0 to 1. */
export const barOf = ({ every }: Hush, steps: number): number => (steps / RATE / every) % 1;
/** Where the steps of a machine are among the numbers of a run: those that it has gone, 1 while it goes, and those that it can still go. */
export const runsOf = (machine: number): number => 1 + machine * 3;
export const windersOf = (level: LevelData): readonly Winder[] => (level as ToyLevel).winders ?? [];
/** Shares of the spring that it takes in a second, and steps that it goes on a whole one. */
export const GIFT = { rate: 0.6, steps: 720 } as const;
export const givesTo = ({ hero }: State, { x, y, w }: Winder): boolean => hero.ground && hero.rider < 0 && Math.abs(hero.x - x) < w / 2 && Math.abs(hero.y - y) < 0.1;

/** How much it is wound, from 0 to 1. */
export const woundOf = (state: State): number => state.own[0];

export function createToy(level: Level, pace: Pace, seed = 1, wound = 1): State {
  const state = createState(level, feelOf(pace), seed);
  state.own = [wound, ...Array<number>(Math.max(0, machinesOf(level, windersOf(level)) - 1)).fill(0)];
  tune(state);
  return state;
}

function tune({ hero, own }: State): void {
  hero.speed = POWER.speed[0] + (POWER.speed[1] - POWER.speed[0]) * own[0];
  hero.spring = POWER.jump[0] + (POWER.jump[1] - POWER.jump[0]) * own[0];
}

export function stepToy(level: Level, state: State, input: Input, pace: Pace, feel: Feel): void {
  tune(state);
  for (const winder of windersOf(level)) {
    const { own } = state;
    const given = state.down === 0 && givesTo(state, winder) ? Math.min(own[0], GIFT.rate / RATE) : 0;
    own[0] -= given;
    const left = Math.min(GIFT.steps, own[winder.runs + 2] + given * GIFT.steps);
    const goes = left >= 1 ? 1 : 0;
    [own[winder.runs], own[winder.runs + 1], own[winder.runs + 2]] = [own[winder.runs] + goes, goes, left - goes];
  }
  const { hush, closing } = level as ToyLevel;
  if (hush) { const now = songOf(hush, state.steps + 1); state.own[hush.runs + 1] = now - songOf(hush, state.steps); state.own[hush.runs] = now; }
  if (closing) { const [was, now] = [state.own[closing.runs], clamp(state.own[closing.runs] + (state.hero.x > closing.x ? 1 : -1), 0, closing.steps)]; state.own[closing.runs] = now; state.own[closing.runs + 1] = now - was; }
  step(level, state, input, feel);
  const { hero, events, own } = state;
  let wound = own[0] - (WIND.drain * PACES[pace].drain) / RATE;
  if (hero.ground && Math.abs(hero.vx) > feel.run * hero.speed * 0.9) wound += WIND.run / RATE;
  // Back at a lamp, the lid is open again.
  if (closing && events.some(({ type }) => type === 'back')) own[closing.runs] = 0;
  for (const { type, name } of events) {
    if (type === 'spring') wound += name === 'blade' ? WIND.blade : WIND.spring;
    if (type === 'hop') wound += WIND.hop;
    // Back at a lamp, it has been wound for a new start.
    if ((type === 'mark' && name === 'key') || type === 'back') wound = 1;
  }
  own[0] = clamp(wound, 0, 1);
}
