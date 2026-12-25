/** The rules of the citadel: a body with weight, the water of the room, its wheels and its urchins. */
import { copyState, createState, type Feel, type Input, type Level, readLevel, type State, step } from '../../platform';
import { createPools, stepPools, surfaceAt, type Tide, tideAt, turnWheel } from '../../platform/pools';
import { edgeAhead, feelOf, giveWeight, HEAVY, hurt, PROMPT, type Weight, type Weighted } from '../../platform/weight';
import { RATE } from '../../platform/maths';
import { boxesOf } from '../../platform/movers';
import type { Room } from './rooms';
import { breath, CYCLE, touches } from './breath';

/** Two bodies to compare: the same jumps, but the second one starts them sooner. */
export const BODIES = { lourd: HEAVY, vif: PROMPT } as const;
export type BodyName = keyof typeof BODIES;

/** The clock of the game, in seconds. In each room but the first the sea is just under her feet when she comes in: it goes out, stays low, and comes back for good. */
export const PACES = { calme: { ebb: 30, slack: 160, flood: 45 }, normal: { ebb: 30, slack: 85, flood: 32 }, vif: { ebb: 24, slack: 45, flood: 24 } } as const satisfies Record<string, Tide>;
export type Pace = keyof typeof PACES;
/** In a room where the sea carries her up, it comes and goes for ever. */
export const LIFTS: Readonly<Record<Pace, Tide>> = { calme: { ebb: 45, slack: 24, flood: 75, round: true }, normal: { ebb: 36, slack: 14, flood: 55, round: true }, vif: { ebb: 26, slack: 8, flood: 38, round: true } };

/** For the tests alone: the sea stays out, comes back after a minute, or is there when she arrives and goes out. */
export const TIDES = { basse: null, monte: { ebb: 0, slack: 60, flood: 30 }, baisse: { ebb: 30, slack: 60, flood: 30 } } as const satisfies Record<string, Tide | null>;
export type TideName = keyof typeof TIDES;

export interface Dive { readonly room: Room; readonly tide: Tide | null; /** Steps of the tide that are over when she comes in. */ readonly early: number; readonly level: Level; /** The same where the door is stone: as long as it is shut, for the hands look for edges in the stone alone. */ readonly shut: Level; readonly weight: Weight; readonly feel: Feel; state: State }
export const diverOf = (state: State): Weighted => state.hero as Weighted;

/** What the game plays: one body, and the sea at one of its three paces. */
export const enterRoom = (room: Room, pace: Pace): Dive => (room.dry ? createDive(room, 'vif') : room.lift ? createDive(room, 'vif', LIFTS[pace], 'low') : createDive(room, 'vif', PACES[pace], 'feet'));

/** `from`: where the sea is at the first step: at its highest, under her feet, or out. */
export function createDive(room: Room, body: BodyName, sea: TideName | Tide = 'basse', from: 'high' | 'feet' | 'low' = 'high'): Dive {
  const level = readLevel(room);
  const shut = room.door ? readLevel({ ...room, signs: { ...room.signs, D: { tile: 'solid' } } }) : level;
  const weight = BODIES[body];
  const tide = typeof sea === 'string' ? TIDES[sea] : sea;
  let early = tide && from === 'low' ? tide.ebb * RATE : 0;
  if (from === 'feet' && tide) while (early < tide.ebb * RATE && seaOf({ tide, level, early }, 0) > level.start.y - 0.35) early++;
  const feel = feelOf(weight, (now) => surfaceOf({ room, tide, early, level }, now, now.hero.x, now.hero.y));
  const state = createState(level, feel);
  giveWeight(state);
  state.own = createPools(room.waters);
  return { room, tide, early, level, shut, weight, feel, state };
}

/** Seconds since the sea was at its highest. */
const since = ({ ebb, slack, flood, round }: Tide, steps: number) => (round ? (steps / RATE) % (ebb + slack + flood) : steps / RATE);
/** How high the sea stands in the room, from its floor to the rows under its vault; -Infinity when it is out. */
export function seaOf({ tide, early, level }: Pick<Dive, 'tide' | 'early' | 'level'>, steps: number): number {
  const high = tide ? tideAt(tide, since(tide, steps + early) * RATE) : 0;
  return high > 0 ? 1 + high * (level.height - 2.2) : -Infinity;
}
/** A newly uncovered mouth waits for a full warning. On the flood it stops the instant the sea reaches it. */
export const jetWater = (dive: Dive, steps: number) => Math.max(seaOf(dive, steps), seaOf(dive, steps - steps % CYCLE));

export const surfaceOf = (dive: Pick<Dive, 'room' | 'tide' | 'early' | 'level'>, { own, steps }: State, x: number, y: number): number => Math.max(surfaceAt(dive.room.waters, own, x, y), seaOf(dive, steps));
/** The sea has taken the room back: she waits for the next low tide. */
export const isDrowned = ({ tide, early }: Dive, { steps }: State): boolean => !!tide && !tide.round && steps + early > RATE * (tide.ebb + tide.slack + tide.flood);

export type Moment = 'ebb' | 'slack' | 'flood';
/** What the sea does now, and from 0 to 1 how much of it is heard: a current while it goes out, nearly nothing while it is low, then more and more. Null in a room where it never comes. */
export function momentOf({ tide, early }: Dive, { steps }: State): { readonly name: Moment; readonly near: number } | null {
  if (!tide) return null;
  const time = since(tide, steps + early) - tide.ebb;
  return time < 0 ? { name: 'ebb', near: Math.min(0.4, (-0.6 * time) / tide.ebb) } : time < tide.slack ? { name: 'slack', near: (0.15 * time) / tide.slack } : { name: 'flood', near: Math.min(1, 0.4 + (0.6 * (time - tide.slack)) / tide.flood) };
}

/** The wheel that she can turn from where she stands, or -1. */
export function wheelNear({ level }: Dive, state: State): number {
  const diver = diverOf(state);
  if (diver.act !== 'stand') return -1;
  return level.marks.filter(({ name }) => name === 'wheel').findIndex(({ x, y }) => Math.abs(x - diver.x) < 0.9 && Math.abs(y - diver.y) < 0.5);
}

export const isLifted = ({ room: { door, waters } }: Dive, { own }: State): boolean => !!door && own[door.pool] / waters.pools[door.pool].w >= door.deep;

/** Whether feet that are here touch urchins. */
const stings = ({ marks }: Level, atX: number, atY: number) => marks.some(({ name, x, y }) => name === 'urchin' && Math.abs(x - atX) < 0.7 && atY < y + 0.6 && atY > y - 0.5);

export function stepDive(dive: Dive, state: State, input: Input, use = false): void {
  const { level, room, feel } = dive;
  const diver = diverOf(state);
  const { safeX, safeY } = diver;
  step(room.door && !((diver.broken >> room.door.mover) & 1) ? dive.shut : level, state, input, feel);
  if (state.won) return;
  // A blow brings her back to the last place where she can stay without doing anything, or to the way in: never on a slab, which the engine sees to, nor where the sea that goes out has laid
  // her down on urchins, for she would be stung there again for ever.
  if (stings(level, diver.safeX, diver.safeY)) Object.assign(diver, { safeX, safeY });
  if (room.jets) {
    const sea = jetWater(dive, state.steps);
    for (const jet of room.jets) {
      // Even in the calm or under water, never return her where a later blow reaches her standing up.
      if (touches(jet, diver.safeX, diver.safeY, diver.w, dive.weight.tall)) Object.assign(diver, { safeX, safeY });
      if (diver.act !== 'hurt' && breath(state.steps, sea, jet) === 'blow' && touches(jet, diver.x, diver.y, diver.w, diver.h)) hurt(state, diver, 'jet');
    }
  }
  stepPools(room.waters, state.own);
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
  if (stings(level, diver.x, diver.y) && surfaceOf(dive, state, diver.x, diver.y) < diver.y + 1) hurt(state, diver, 'urchin');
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
