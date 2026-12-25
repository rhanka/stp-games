/** The rules of the citadel: a body with weight, the water of the room, its wheels and its urchins. */
import { copyState, createState, type Feel, type Input, type Level, readLevel, type State, step } from '../../platform';
import { createPools, stepPools, surfaceAt, turnWheel } from '../../platform/pools';
import { edgeAhead, feelOf, giveWeight, HEAVY, hurt, PROMPT, type Weight, type Weighted } from '../../platform/weight';
import { boxesOf } from '../../platform/movers';
import type { Room } from './rooms';

/** Two bodies to compare: the same jumps, but the second one starts them sooner. */
export const BODIES = { lourd: HEAVY, vif: PROMPT } as const;
export type BodyName = keyof typeof BODIES;

export interface Dive { readonly room: Room; readonly level: Level; readonly weight: Weight; readonly feel: Feel; state: State }
export const diverOf = (state: State): Weighted => state.hero as Weighted;

export function createDive(room: Room, body: BodyName): Dive {
  const level = readLevel(room);
  const weight = BODIES[body];
  const feel = feelOf(weight, room.waters);
  const state = createState(level, feel);
  giveWeight(state);
  state.own = createPools(room.waters);
  return { room, level, weight, feel, state };
}

export const surfaceOf = ({ room }: Dive, { own }: State, x: number, y: number): number => surfaceAt(room.waters, own, x, y);

/** The wheel that she can turn from where she stands, or -1. */
export function wheelNear({ level }: Dive, state: State): number {
  const diver = diverOf(state);
  if (diver.act !== 'stand') return -1;
  return level.marks.filter(({ name }) => name === 'wheel').findIndex(({ x, y }) => Math.abs(x - diver.x) < 0.9 && Math.abs(y - diver.y) < 0.5);
}

export function stepDive(dive: Dive, state: State, input: Input, use = false): void {
  const { level, room, feel } = dive;
  step(level, state, input, feel);
  if (state.won) return;
  stepPools(room.waters, state.own);
  const diver = diverOf(state);
  const wheel = use ? wheelNear(dive, state) : -1;
  if (wheel >= 0) { turnWheel(room.waters, state.own, wheel); state.events.push({ type: 'mark', x: diver.x, y: diver.y, name: 'turned' }); }
  // Under water the urchins are nothing: she swims over them.
  if (diver.act === 'swim' || diver.act === 'out' || diver.act === 'step' || diver.act === 'hurt') return;
  if (level.marks.some(({ name, x, y }) => name === 'urchin' && Math.abs(x - diver.x) < 0.7 && diver.y < y + 0.6 && diver.y > y - 0.5)) hurt(state, diver);
}

export type End = 'lands' | 'hands' | 'water' | 'falls';
export interface Landing { readonly x: number; readonly y: number; readonly end: End }
/** Where the jump would end if it were asked now, by the rules themselves; null when there is nothing to jump over. */
export function landingOf(dive: Dive, now: State): Landing | null {
  const { hero } = now;
  const diver = diverOf(now);
  const fast = Math.abs(hero.vx) > dive.weight.run * 0.8;
  if (diver.act !== 'stand' || edgeAhead(boxesOf(dive.level, now.steps), hero, hero.face, fast ? 3 : 0.6) === Infinity) return null;
  const state = copyState(now);
  const body = diverOf(state);
  const x = fast ? hero.face : hero.face * 0.5;
  body.held = false;
  // A run asks for its jump at the edge.
  for (let i = 0, jumped = false; i < 240; i++) {
    stepDive(dive, state, { x, jump: !jumped && (!fast || edgeAhead(boxesOf(dive.level, state.steps), body, body.face, dive.weight.wait) < Infinity) });
    if (state.won) return { x: body.x, y: body.y, end: 'lands' };
    if (state.events.some(({ type }) => type === 'jump')) jumped = true;
    else if (!jumped || body.act === 'air') continue;
    if (body.act === 'air') continue;
    const end: End = body.act === 'hang' || body.act === 'catch' ? 'hands' : body.act === 'swim' ? 'water' : body.act === 'hurt' || body.act === 'knee' || body.act === 'roll' ? 'falls' : 'lands';
    return { x: body.act === 'catch' ? body.toX : body.x, y: end === 'hands' ? Math.round(body.toY + dive.weight.reach) : body.y, end };
  }
  return null;
}
