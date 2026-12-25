/** The rules of the citadel: a body with weight, the water of the room, its wheels and its urchins. */
import { copyState, createState, type Feel, type Input, type Level, readLevel, type State, step } from '../../platform';
import { createPools, stepPools, surfaceAt, type Tide, tideAt, turnWheel } from '../../platform/pools';
import { edgeAhead, feelOf, giveWeight, HEAVY, hurt, PROMPT, type Weight, type Weighted } from '../../platform/weight';
import { boxesOf } from '../../platform/movers';
import type { Room } from './rooms';

/** Two bodies to compare: the same jumps, but the second one starts them sooner. */
export const BODIES = { lourd: HEAVY, vif: PROMPT } as const;
export type BodyName = keyof typeof BODIES;

/** For the trial of one room: the sea stays out, comes back after a minute, or is there when she arrives and goes out. In a whole descent there will be one tide for all the rooms. */
export const TIDES = { basse: null, monte: { ebb: 0, slack: 60, flood: 30 }, baisse: { ebb: 30, slack: 60, flood: 30 } } as const satisfies Record<string, Tide | null>;
export type TideName = keyof typeof TIDES;

export interface Dive { readonly room: Room; readonly tide: Tide | null; readonly level: Level; readonly weight: Weight; readonly feel: Feel; state: State }
export const diverOf = (state: State): Weighted => state.hero as Weighted;

export function createDive(room: Room, body: BodyName, sea: TideName | Tide = 'basse'): Dive {
  const level = readLevel(room);
  const weight = BODIES[body];
  const tide = typeof sea === 'string' ? TIDES[sea] : sea;
  const feel = feelOf(weight, (now) => surfaceOf({ room, tide, level }, now, now.hero.x, now.hero.y));
  const state = createState(level, feel);
  giveWeight(state);
  state.own = createPools(room.waters);
  return { room, tide, level, weight, feel, state };
}

/** How high the sea stands in the room, from its floor to the rows under its vault; -Infinity when it is out. */
export function seaOf({ tide, level }: Pick<Dive, 'tide' | 'level'>, steps: number): number {
  const high = tide ? tideAt(tide, steps) : 0;
  return high > 0 ? 1 + high * (level.height - 2.2) : -Infinity;
}
export const surfaceOf = (dive: Pick<Dive, 'room' | 'tide' | 'level'>, { own, steps }: State, x: number, y: number): number => Math.max(surfaceAt(dive.room.waters, own, x, y), seaOf(dive, steps));
/** The sea has taken the room back: she waits for the next low tide. */
export const isDrowned = ({ tide }: Dive, { steps }: State): boolean => !!tide && steps > 60 * (tide.ebb + tide.slack + tide.flood);

/** The wheel that she can turn from where she stands, or -1. */
export function wheelNear({ level }: Dive, state: State): number {
  const diver = diverOf(state);
  if (diver.act !== 'stand') return -1;
  return level.marks.filter(({ name }) => name === 'wheel').findIndex(({ x, y }) => Math.abs(x - diver.x) < 0.9 && Math.abs(y - diver.y) < 0.5);
}

export const isLifted = ({ room: { door, waters } }: Dive, { own }: State): boolean => !!door && own[door.pool] / waters.pools[door.pool].w >= door.deep;

export function stepDive(dive: Dive, state: State, input: Input, use = false): void {
  const { level, room, feel } = dive;
  step(level, state, input, feel);
  if (state.won) return;
  stepPools(room.waters, state.own);
  const diver = diverOf(state);
  const wheel = use ? wheelNear(dive, state) : -1;
  if (wheel >= 0) { turnWheel(room.waters, state.own, wheel); state.events.push({ type: 'mark', x: diver.x, y: diver.y, name: 'turned' }); }
  const { door } = room;
  if (door) {
    const [bit, lifted] = [1 << door.mover, isLifted(dive, state)];
    const { x, y } = room.movers![door.mover];
    // It never comes down on her.
    if (lifted) diver.broken |= bit;
    else if (Math.abs(diver.x - x - 0.5) > 1.2 || diver.y > y + 2) diver.broken &= ~bit;
  }
  // Under water the urchins are nothing: she swims over them.
  if (diver.act === 'swim' || diver.act === 'out' || diver.act === 'step' || diver.act === 'hurt') return;
  if (level.marks.some(({ name, x, y }) => name === 'urchin' && Math.abs(x - diver.x) < 0.7 && diver.y < y + 0.6 && diver.y > y - 0.5) && surfaceOf(dive, state, diver.x, diver.y) < diver.y + 1) hurt(state, diver, 'urchin');
}

/** `bends`: she lands on a knee or rolls. `falls`: it is too high. */
export type End = 'lands' | 'bends' | 'hands' | 'water' | 'falls';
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
    const end: End = body.act === 'hang' || body.act === 'catch' ? 'hands' : body.act === 'swim' ? 'water' : body.act === 'hurt' ? 'falls' : body.act === 'knee' || body.act === 'roll' ? 'bends' : 'lands';
    return { x: body.act === 'catch' ? body.toX : body.x, y: end === 'hands' ? Math.round(body.toY + dive.weight.reach) : body.y, end };
  }
  return null;
}
