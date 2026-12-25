/**
 * A body with weight: a person, not a toy. A movement that has begun goes to its end, and a jump is decided on the ground: its length is a whole number of
 * tiles, so that it can be judged before. It walks to an edge and stops there, holds edges, pulls itself up, crouches, rolls and swims.
 */
import { type Body, fallTo, isWall, moveX, riseTo } from './body';
import { type Level, tileAt, TILE } from './level';
import { clamp, DT, toward } from './maths';
import { BOX, type Boxes } from './movers';
import { FEEL, type Feel, type Hero, type Input, type State } from './state';

/** Tiles, seconds, and steps of 1/60 s. */
export interface Weight {
  readonly walk: number; readonly run: number; readonly crawl: number; readonly swim: number;
  /** Tiles in a second, each second: to the full speed, to a stop, and what a thumb can change in the air. */
  readonly start: number; readonly stop: number; readonly air: number;
  readonly gravity: number;
  /** Steps on bent legs before the feet leave the ground, then after they are back: from a standing jump, and from a run. */
  readonly bend: number; readonly land: number; readonly landRun: number;
  /** Speed forwards and height of a standing jump, and height of a running one; the height of one straight up. */
  readonly stand: readonly [speed: number, height: number]; readonly leap: number; readonly high: number;
  /** Steps after the edge when a jump is still accepted, with the one that leaves the floor; steps when one asked early is remembered, and tiles of run that wait for the edge. */
  readonly late: number; readonly early: number; readonly wait: number;
  /** A fall up to `safe` is nothing, up to `hard` it takes a roll or a knee on the ground; `knee` and `roll` in steps, `rolls` in tiles. */
  readonly safe: number; readonly hard: number; readonly knee: number; readonly roll: number; readonly rolls: number;
  /** Where the hands are over the feet, and by how much they may be too high when they catch an edge. */
  readonly reach: number; readonly grip: number;
  /** Steps to pull up, those during which one can still let go, to climb down to the hands, to get out of the water. */
  readonly pull: number; readonly doubt: number; readonly lower: number; readonly out: number;
  /** Heights: on its feet, and crouched. */
  readonly tall: number; readonly low: number;
  /** Steps before a slab that has been struck breaks. */
  readonly crack: number;
  /** Steps on the ground after a fall that is too high. */
  readonly hurt: number;
}
export const HEAVY: Weight = {
  walk: 1.6, run: 5.2, crawl: 1.2, swim: 2.2, start: 13, stop: 20.8, air: 3, gravity: 13, bend: 7, land: 7, landRun: 9, stand: [3.4, 0.55], leap: 0.9, high: 0.95,
  late: 7, early: 15, wait: 1.3, safe: 3.05, hard: 5.05, knee: 48, roll: 30, rolls: 2.5, reach: 2.1, grip: 0.35, pull: 48, doubt: 18, lower: 36, out: 30, tall: 1.75, low: 0.95, crack: 42, hurt: 50,
};
/** The same body, that answers sooner: its weight is all at the end of its movements. */
export const PROMPT: Weight = { ...HEAVY, bend: 3, start: 26, land: 8, landRun: 11 };

export type Act = 'stand' | 'bend' | 'air' | 'land' | 'knee' | 'roll' | 'low' | 'catch' | 'hang' | 'pull' | 'lower' | 'swim' | 'out' | 'step' | 'hurt';
export interface Weighted extends Hero {
  act: Act;
  /** Steps since it began, and the step of the run when the body was last moved. */
  since: number; seen: number;
  /** The highest point since it left the ground. */
  peak: number;
  /** Where a movement goes from and to. */
  fromX: number; fromY: number; toX: number; toY: number;
  /** The jump that is being prepared. */
  jump: 'stand' | 'leap' | 'high';
  /** The end of the floor that it ran over. */
  lip: number;
  /** The slab that will break, by its number, or -1; steps since it was struck; and those that are broken, one bit for each. */
  slab: number; load: number; broken: number;
  /** Where it stood last without danger. */
  safeX: number; safeY: number;
}
/** Gives weight to the hero of a run. Numbers and words only: a copy of the hero is a copy of all this. */
export function giveWeight({ hero, steps }: State): Weighted {
  return Object.assign(hero, { act: 'stand', since: 0, seen: steps, peak: hero.y, fromX: 0, fromY: 0, toX: 0, toY: 0, jump: 'stand', lip: hero.x, slab: -1, load: 0, broken: 0, safeX: hero.x, safeY: hero.y } as const);
}

/** What `step` needs to move this body. `surface`: how high the water stands where it is. */
export const feelOf = (weight: Weight, surface?: (state: State) => number): Feel => ({
  ...FEEL, w: 0.6, h: weight.tall,
  body: (level, boxes, state, input) => stepWeight(level, boxes, state, input, weight, surface?.(state)),
});

/** Up to here a pull of the thumb is a careful step, over it a run. */
export const CAREFUL = 0.62;
const EPS = 1e-6;
/** Tiles over the end of a floor where the feet leave it. */
const TOE = 0.1;
const act = (hero: Weighted, name: Act) => { hero.act = name; hero.since = 0; };
const tell = (state: State, type: 'jump' | 'land' | 'bump' | 'hold' | 'down' | 'back' | 'mark', name?: string, speed?: number) => void state.events.push({ type, x: state.hero.x, y: state.hero.y, name, speed });

/** A mover that stands still and is not solid is a slab: it breaks under a run. A solid one is a door, that the game opens with `broken`. */
const isSlab = (level: Level, i: number) => { const { path, turn, lean, solid } = level.movers![i]; return !path && !turn && !lean && !solid; };
/** Whether something holds a foot here. */
function holds({ level, now, count }: Boxes, x: number, y: number): boolean {
  if (tileAt(level, Math.floor(x), Math.floor(y - 0.01)) & (TILE.solid | TILE.ledge | TILE.spring)) return true;
  for (let i = 0; i < count * BOX; i += BOX) if (x > now[i] && x < now[i] + now[i + 2] && Math.abs(now[i + 1] + now[i + 3] - y) < 0.05) return true;
  return false;
}
/** Tiles from the middle of the feet to the end of the floor on this side (less than 0 when they are past it), or Infinity when there is none before `most` or before a wall. */
export function edgeAhead(boxes: Boxes, { x, y }: Body, side: 1 | -1, most: number): number {
  if (!holds(boxes, x, y)) for (let past = 0.05; past < 0.4; past += 0.05) if (holds(boxes, x - side * past, y)) return -Math.max(0, Math.abs(x - Math.round(x)) < 0.4 ? Math.abs(x - Math.round(x)) : past);
  for (let far = 0; far <= most + EPS; far += 0.05) {
    const at = x + side * far;
    if (isWall(tileAt(boxes.level, Math.floor(at), Math.floor(y + 0.5)))) return Infinity;
    if (holds(boxes, at, y)) continue;
    // A floor of tiles ends at a whole number.
    const whole = Math.round(at);
    return Math.max(0, Math.abs(at - whole) <= 0.05 ? (whole - x) * side : far);
  }
  return Infinity;
}
/** The top of the edge that the hands meet on this side, within `beside` tiles, or null. */
function edgeAt(level: Level, { x, y, w }: Body, side: 1 | -1, { reach, grip }: Weight, beside: number): number | null {
  const column = Math.floor(x + side * (w / 2 + beside));
  const hands = y + reach;
  const top = Math.floor(hands + 0.02);
  // Room for the legs too: an edge at 2 tiles from the floor is climbed from the floor.
  if (hands - top > grip || !isWall(tileAt(level, column, top - 1)) || isWall(tileAt(level, Math.floor(x), Math.floor(top - reach)))) return null;
  const free = (at: number, row: number) => !isWall(tileAt(level, at, row));
  return free(column, top) && free(column, top + 1) && free(Math.floor(x), top - 1) && free(Math.floor(x), top) ? top : null;
}
const beside = (x: number, w: number, side: 1 | -1) => (side > 0 ? Math.floor(x + w / 2 + 0.06) - w / 2 : Math.floor(x - w / 2 - 0.06) + 1 + w / 2);
const canRise = (level: Level, { x, y, w }: Body, tall: number) => ![x - w / 2 + EPS, x, x + w / 2 - EPS].some((at) => isWall(tileAt(level, Math.floor(at), Math.floor(y + tall - EPS))));

/** One step of a body with weight, in the place of `stepHero`. `surface`: how high the water stands where it is. */
export function stepWeight(level: Level, boxes: Boxes, state: State, input: Input, weight: Weight, surface = -Infinity): void {
  const hero = state.hero as Weighted;
  // It was put somewhere else: it stands there, and the slabs are whole again.
  if (state.steps - hero.seen > 1) { Object.assign(hero, { h: weight.tall, slab: -1, broken: 0, peak: hero.y, safeX: hero.x, safeY: hero.y }); act(hero, 'stand'); }
  hero.seen = state.steps;
  hero.since++;
  const pressed = !!input.jump && !hero.held;
  hero.held = !!input.jump;
  hero.wish = pressed ? weight.early : Math.max(0, hero.wish - 1);
  slabs(level, boxes, state, hero, weight);
  const way = Math.abs(input.x) < 0.1 ? 0 : input.x > 0 ? 1 : -1;
  if (surface - hero.y > 1.1 && !['swim', 'out', 'step', 'pull', 'hurt'].includes(hero.act)) dive(state, hero, weight);
  switch (hero.act) {
    case 'stand': return stand(level, boxes, state, hero, input, way, weight);
    case 'bend': return bend(boxes, state, hero, way, weight);
    case 'air': return air(level, boxes, state, hero, way, weight);
    case 'land': case 'knee': case 'roll': return land(level, boxes, state, hero, input, way, weight);
    case 'low': return low(level, boxes, hero, input, way, weight);
    case 'catch': case 'hang': return hang(level, state, hero, input, pressed, way, weight);
    case 'pull': case 'lower': case 'out': case 'step': return climb(boxes, state, hero, input, weight);
    case 'swim': return swim(level, boxes, hero, way, weight, surface);
    case 'hurt': if (hero.since >= weight.hurt) { Object.assign(hero, { x: hero.safeX, y: hero.safeY, vx: 0, vy: 0, h: weight.tall, peak: hero.safeY, slab: -1, broken: 0 }); act(hero, 'stand'); tell(state, 'back'); }
  }
}

/** The slab that was struck breaks after a moment, or as soon as another one is struck. What is broken holds nothing. */
function slabs(level: Level, { now, was }: Boxes, state: State, hero: Weighted, { crack }: Weight): void {
  const under = hero.ground && hero.rider >= 0 && isSlab(level, hero.rider) ? hero.rider : -1;
  if (under >= 0 && under !== hero.slab && (Math.abs(hero.vx) > 2.2 || (hero.act !== 'stand' && hero.act !== 'low' && hero.act !== 'bend'))) {
    if (hero.slab >= 0) hero.broken |= 1 << hero.slab;
    [hero.slab, hero.load] = [under, 0];
    tell(state, 'mark', 'crack');
  }
  if (hero.slab >= 0 && ++hero.load > crack) { hero.broken |= 1 << hero.slab; hero.slab = -1; tell(state, 'mark', 'break'); }
  // One bit for each: 31 of them at most in a level (rooms.test.ts of the citadel).
  for (let i = 0; i < (level.movers?.length ?? 0); i++) if ((hero.broken >> i) & 1) now[i * BOX + 1] = was[i * BOX + 1] = -1000;
}

function stand(level: Level, boxes: Boxes, state: State, hero: Weighted, input: Input, way: -1 | 0 | 1, weight: Weight): void {
  const runs = Math.abs(input.x) > CAREFUL;
  if (way && hero.vx * way >= -0.5) hero.face = way;
  if (input.down && Math.abs(hero.vx) < 1) {
    // At an edge, down to the hands: the side where it looks comes first.
    for (const side of [hero.face, -hero.face] as (1 | -1)[]) {
      if (edgeAhead(boxes, hero, side, 0.7) === Infinity || hero.rider >= 0) continue;
      const lip = side > 0 ? Math.floor(hero.x + 0.7) : Math.ceil(hero.x - 0.7);
      const [toX, toY] = [lip + (side * hero.w) / 2, Math.round(hero.y) - weight.reach];
      if ([toY, toY + 1, toY + weight.tall].some((y) => isWall(tileAt(level, Math.floor(toX), Math.floor(y))))) continue;
      Object.assign(hero, { face: -side, vx: 0, ground: false, mode: 'hang', fromX: hero.x, fromY: hero.y, toX, toY });
      return act(hero, 'lower');
    }
    hero.h = weight.low;
    return act(hero, 'low');
  }
  if (input.up && way === 0 && hero.wish === 0) hero.wish = 1;
  if (hero.wish > 0 && prepare(level, boxes, hero, way, weight, !!input.up)) return;
  const goal = way * (runs ? weight.run : weight.walk);
  hero.vx = toward(hero.vx, goal, (goal === 0 || goal * hero.vx < 0 || Math.abs(goal) < Math.abs(hero.vx) ? weight.stop : weight.start) * DT);
  // A careful foot feels the end of the floor. Already past it, after a run, it stops there: it is not sent back at the speed that would undo its last step.
  if (!runs && Math.abs(hero.vx) <= weight.walk + 0.01 && hero.vx !== 0) {
    const side = hero.vx > 0 ? 1 : -1;
    const left = edgeAhead(boxes, hero, side, 0.1);
    if (left < Infinity) hero.vx = side * Math.min(Math.abs(hero.vx), Math.max(0, left) / DT);
  }
  onGround(boxes, state, hero, weight);
  if (hero.ground && Math.abs(hero.vx) < weight.walk + 0.1 && hero.rider < 0 && holds(boxes, hero.x, hero.y)) [hero.safeX, hero.safeY] = [hero.x, hero.y];
}
/** Moves along the floor; past its end, it falls. */
function onGround(boxes: Boxes, state: State, hero: Weighted, { tall, late }: Weight): void {
  // In a roll and just after a jump too: a late jump counts from here, and from an older edge it would go backwards.
  if (holds(boxes, hero.x, hero.y)) hero.lip = hero.x;
  if (moveX(boxes, hero, hero.vx * DT)) { if (Math.abs(hero.vx) > 3) tell(state, 'bump', undefined, Math.abs(hero.vx)); hero.vx = 0; }
  const y = hero.y;
  if (fallTo(boxes, hero, hero.y - 0.02, false, 0.1) === 0) {
    // The edge is under the body, however it came there: out of the water it can stand with its middle past an edge that it never ran over, and the last one that it knows is far away.
    const near = hero.w / 2 + 2 * Math.abs(hero.vx) * DT;
    Object.assign(hero, { y, peak: y, vy: 0, late, h: tall, lip: clamp(hero.lip, hero.x - near, hero.x + near) });
    return act(hero, 'air');
  }
  hero.vy = 0;
  hero.peak = hero.y;
}

/** A step of 1 or 2 tiles just before it is climbed from the floor, without a jump. */
function climbStep(level: Level, hero: Weighted, side: 1 | -1, weight: Weight): boolean {
  const column = Math.floor(hero.x + side * (hero.w / 2 + 0.3));
  const floor = Math.round(hero.y);
  const wall = (x: number, y: number) => isWall(tileAt(level, Math.floor(x), y));
  const rise = wall(column, floor + 1) ? 2 : 1;
  if (!wall(column, floor + rise - 1) || wall(column, floor + rise) || wall(hero.x, floor + rise)) return false;
  const [toX, toY] = [(side > 0 ? column : column + 1) + side * (hero.w / 2 + 0.05), floor + rise];
  const h = canRise(level, { ...hero, x: toX, y: toY }, weight.tall) ? weight.tall : weight.low;
  Object.assign(hero, { face: side, h, vx: 0, wish: 0, ground: false, rider: -1, mode: 'pull', fromX: hero.x, fromY: hero.y, toX, toY });
  act(hero, 'step');
  return true;
}

/** Bends the legs. Returns false while a run waits for the edge. */
function prepare(level: Level, boxes: Boxes, hero: Weighted, way: -1 | 0 | 1, weight: Weight, up: boolean): boolean {
  if ((up || way) && climbStep(level, hero, way || hero.face, weight)) return true;
  const fast = Math.abs(hero.vx) > weight.run * 0.8;
  const side = fast ? (hero.vx > 0 ? 1 : -1) : hero.face;
  if (fast) {
    const left = edgeAhead(boxes, hero, side, weight.wait);
    if (left < Infinity && left + TOE > (weight.bend + 1) * weight.run * DT) { hero.wish = Math.max(hero.wish, 2); return false; }
    Object.assign(hero, { jump: 'leap', toX: left < Infinity ? hero.x + side * (left + TOE) : NaN });
  } else if (way && !up) {
    const left = edgeAhead(boxes, hero, side, 0.6);
    // The feet go to the edge first.
    Object.assign(hero, { jump: 'stand', toX: left < Infinity ? hero.x + side * (left + TOE) : hero.x });
  } else {
    // Straight up, against the wall that it faces when there is one near.
    const near = [0.3, 0.6].map((far) => hero.x + side * (hero.w / 2 + far)).some((at) => [1, 2].some((row) => isWall(tileAt(level, Math.floor(at), Math.floor(hero.y + row + 0.5)))));
    const wall = side > 0 ? Math.floor(hero.x + hero.w / 2 + 0.6) - hero.w / 2 : Math.floor(hero.x - hero.w / 2 - 0.6) + 1 + hero.w / 2;
    if (up && !near) { hero.wish = 0; return false; }
    Object.assign(hero, { jump: 'high', toX: near ? wall : hero.x });
  }
  hero.wish = 0;
  hero.fromX = hero.x;
  act(hero, 'bend');
  return true;
}
function bend(boxes: Boxes, state: State, hero: Weighted, way: -1 | 0 | 1, weight: Weight): void {
  const { jump, face } = hero;
  const over = hero.since >= weight.bend;
  if (jump === 'leap') {
    const left = (hero.toX - hero.x) * face;
    hero.vx = face * weight.run;
    // With an edge ahead the feet leave the floor there, neither before nor after.
    if (Number.isNaN(left) ? over : left <= weight.run * DT) { moveX(boxes, hero, left > 0 ? left * face : 0); return leap(state, hero, weight, left < 0 ? -left : 0); }
    moveX(boxes, hero, hero.vx * DT);
    if (fallTo(boxes, hero, hero.y - 0.02, false, 0.1) === 0) leap(state, hero, weight, 0);
    return;
  }
  hero.vx = 0;
  moveX(boxes, hero, hero.fromX + (hero.toX - hero.fromX) * Math.min(1, hero.since / weight.bend) - hero.x);
  if (!over) return;
  if (jump === 'high' && way && way !== face) hero.face = way;
  leave(state, hero, jump === 'stand' ? face * weight.stand[0] : 0, jump === 'stand' ? weight.stand[1] : weight.high, weight);
}
/** From a run. Past the edge it goes a little less far, so that it ends where it would have ended from there. */
function leap(state: State, hero: Weighted, weight: Weight, past: number): void {
  leave(state, hero, hero.face * (weight.run - past / (2 * Math.sqrt((2 * weight.leap) / weight.gravity))), weight.leap, weight);
}
function leave(state: State, hero: Weighted, vx: number, height: number, { gravity }: Weight): void {
  Object.assign(hero, { vx, vy: Math.sqrt(2 * gravity * height), ground: false, rider: -1, late: 0, wish: 0, peak: hero.y });
  act(hero, 'air');
  tell(state, 'jump');
}

function air(level: Level, boxes: Boxes, state: State, hero: Weighted, way: -1 | 0 | 1, weight: Weight): void {
  hero.late = Math.max(0, hero.late - 1);
  if (hero.late > 0 && hero.wish > 0 && Math.abs(hero.vx) > weight.run * 0.8) {
    // Just after the edge: the jump ends where it would have ended from there.
    return leap(state, hero, weight, Math.max(0, (hero.x - hero.lip) * hero.face - TOE));
  }
  if (way && way * hero.vx <= 0 && hero.vx !== 0) hero.vx = toward(hero.vx, 0, weight.air * DT);
  if (hero.jump === 'high' && way && Math.abs(hero.vx) < 1) hero.vx = way;
  const wall = moveX(boxes, hero, hero.vx * DT);
  if (wall) hero.vx = 0;
  const before = hero.vy;
  hero.vy = Math.max(-19, hero.vy - weight.gravity * DT);
  const to = hero.y + ((before + hero.vy) / 2) * DT;
  if (to > hero.y) {
    if (riseTo(boxes, hero, to, 0.2)) { hero.vy = 0; tell(state, 'bump', undefined, before); }
    hero.peak = Math.max(hero.peak, hero.y);
    return grasp(level, state, hero, way, weight);
  }
  if (fallTo(boxes, hero, to) === 0) return grasp(level, state, hero, way, weight);
  const fell = hero.peak - hero.y;
  const speed = -hero.vy;
  // It can land with its middle already over an edge: a late jump counts from here, not from the floor before.
  hero.lip = hero.x;
  [hero.vy, hero.peak] = [0, hero.y];
  tell(state, 'land', undefined, speed);
  if (fell > weight.hard) { hero.fromY = hero.y + fell; return hurt(state, hero); }
  if (fell > weight.safe) {
    hero.h = weight.low;
    if (way) { hero.face = way; hero.fromX = hero.x; return act(hero, 'roll'); }
    hero.vx = 0;
    return act(hero, 'knee');
  }
  hero.fromX = Math.abs(hero.vx);
  act(hero, 'land');
}
/** The hands take an edge that they meet by themselves, on the side where it looks, unless the thumb pulls away. */
function grasp(level: Level, state: State, hero: Weighted, way: -1 | 0 | 1, weight: Weight): void {
  if (hero.rest > 0) { hero.rest--; return; }
  if (hero.vy >= 2.5 || (way && way !== hero.face)) return;
  const top = edgeAt(level, hero, hero.face, weight, 0.06);
  if (top === null) return;
  Object.assign(hero, { mode: 'hang', vx: 0, vy: 0, wish: 0, fromX: hero.x, fromY: hero.y, toX: beside(hero.x, hero.w, hero.face), toY: top - weight.reach });
  act(hero, 'catch');
  tell(state, 'hold');
}
/** Too high (`fromY` says from where), or a blow: a moment on the ground, then back where it stood. `cause` is the name of the event. */
export function hurt(state: State, hero: Weighted, cause = 'fall'): void {
  hero.vx = 0;
  hero.mode = 'free';
  act(hero, 'hurt');
  tell(state, 'down', cause);
}

function land(level: Level, boxes: Boxes, state: State, hero: Weighted, input: Input, way: -1 | 0 | 1, weight: Weight): void {
  const { act: name, since, face } = hero;
  if (name === 'roll') hero.vx = (face * weight.rolls) / (weight.roll * DT);
  else if (name === 'land') {
    // A run goes on with less speed; without the thumb it stops.
    const on = way === face && Math.abs(input.x) > CAREFUL && hero.fromX > weight.run * 0.8;
    hero.vx = on ? face * weight.run * 0.6 : toward(hero.vx, 0, weight.stop * DT);
  }
  onGround(boxes, state, hero, weight);
  if (hero.act !== name) return;
  const lasts = name === 'roll' ? weight.roll : name === 'knee' ? weight.knee : hero.fromX > weight.run * 0.8 ? weight.landRun : weight.land;
  if (since < lasts) return;
  if (name !== 'land' && !canRise(level, hero, weight.tall)) return act(hero, 'low');
  hero.h = weight.tall;
  if (name === 'roll') hero.vx = way === face ? face * weight.run * 0.8 : face * weight.walk;
  act(hero, 'stand');
}

function low(level: Level, boxes: Boxes, hero: Weighted, input: Input, way: -1 | 0 | 1, weight: Weight): void {
  if (way) hero.face = way;
  hero.vx = way * weight.crawl;
  if (way && edgeAhead(boxes, hero, way, 0.05) < Infinity) hero.vx = 0;
  moveX(boxes, hero, hero.vx * DT);
  if (fallTo(boxes, hero, hero.y - 0.02, false, 0.1) === 0) { hero.h = weight.tall; hero.peak = hero.y; return act(hero, 'air'); }
  if (input.down || !canRise(level, hero, weight.tall)) return;
  hero.h = weight.tall;
  act(hero, 'stand');
}

function hang(level: Level, state: State, hero: Weighted, input: Input, pressed: boolean, way: -1 | 0 | 1, weight: Weight): void {
  if (hero.act === 'catch') {
    const part = Math.min(1, hero.since / 8);
    hero.x = hero.fromX + (hero.toX - hero.fromX) * part;
    hero.y = hero.fromY + (hero.toY - hero.fromY) * part;
    if (part === 1) act(hero, 'hang');
    // A pull upwards is remembered.
    return;
  }
  if (input.down && hero.since > 6) { Object.assign(hero, { mode: 'free', rest: 20, peak: hero.y, jump: 'stand', vy: 0 }); return act(hero, 'air'); }
  if (pressed && way && way !== hero.face) {
    hero.face = way;
    Object.assign(hero, { mode: 'free', rest: 10, jump: 'stand' });
    return leave(state, hero, way * weight.stand[0], weight.stand[1], weight);
  }
  // Held towards the wall for a while, the thumb means up too.
  if (!input.up && hero.wish === 0 && !(way === hero.face && hero.since > 24)) return;
  const [toX, toY] = [hero.x + hero.face * (hero.w + 0.05), Math.round(hero.y + weight.reach)];
  // Over a low place it comes up crouched.
  hero.h = canRise(level, { ...hero, x: toX, y: toY }, weight.tall) ? weight.tall : weight.low;
  Object.assign(hero, { mode: 'pull', wish: 0, fromX: hero.x, fromY: hero.y, toX, toY });
  act(hero, 'pull');
}

/** Along a path that is known from its beginning: up and then over, or the other way round. */
function climb(boxes: Boxes, state: State, hero: Weighted, input: Input, weight: Weight): void {
  const { act: name, since, fromX, fromY, toX, toY } = hero;
  if (name === 'pull' && input.down && since < weight.doubt) { [hero.x, hero.y, hero.mode, hero.h] = [fromX, fromY, 'hang', weight.tall]; return act(hero, 'hang'); }
  const part = Math.min(1, since / (name === 'pull' ? weight.pull : name === 'lower' ? weight.lower : name === 'step' ? weight.out * 0.8 * (toY - fromY) : weight.out));
  const [first, then] = [Math.min(1, part / 0.7), Math.max(0, (part - 0.7) / 0.3)];
  const [across, along] = name === 'lower' ? [Math.min(1, part / 0.35), Math.max(0, (part - 0.35) / 0.65)] : [then, first];
  hero.x = fromX + (toX - fromX) * across;
  hero.y = fromY + (toY - fromY) * along;
  if (part < 1) return;
  if (name === 'lower') { hero.vy = 0; tell(state, 'hold'); return act(hero, 'hang'); }
  Object.assign(hero, { mode: 'free', vx: 0, vy: 0, peak: hero.y });
  fallTo(boxes, hero, hero.y - 0.02, false, 0.1);
  act(hero, hero.h < weight.tall ? 'low' : 'stand');
}

/** The water stops a fall, from any height. */
function dive(state: State, hero: Weighted, { tall }: Weight): void {
  tell(state, 'mark', 'splash', -hero.vy);
  Object.assign(hero, { mode: 'free', h: tall, ground: false, rider: -1, vx: hero.vx * 0.4, vy: hero.vy * 0.45, wish: 0 });
  act(hero, 'swim');
}
/** Tiles of the body under the surface when it floats. */
const DEEP = 1.3;
function swim(level: Level, boxes: Boxes, hero: Weighted, way: -1 | 0 | 1, weight: Weight, surface: number): void {
  // No water at all where it is: nothing to float in, and no edge to look for from a surface that is nowhere.
  if (surface === -Infinity) { hero.peak = hero.y; return act(hero, 'air'); }
  if (way) hero.face = way;
  hero.vx = toward(hero.vx, way * weight.swim, 8 * DT);
  const wall = moveX(boxes, hero, hero.vx * DT);
  // Out over an edge that is near the surface: the thumb held towards it is enough. It has to be within reach of the arms, with nothing over the head on the way up: from deep in the water, or under a vault, it would lift through the stone.
  if (wall && way) {
    const column = Math.floor(hero.x + way * (hero.w / 2 + 0.05));
    for (let top = Math.ceil(surface - 0.3); top <= surface + 1.02 && top - hero.y <= weight.reach + weight.grip; top++) {
      if (!isWall(tileAt(level, column, top - 1)) || isWall(tileAt(level, column, top)) || isWall(tileAt(level, column, top + 1))) continue;
      if (Array.from({ length: top + 2 - Math.floor(hero.y) }, (_, i) => Math.floor(hero.y) + i).some((row) => isWall(tileAt(level, Math.floor(hero.x), row)))) continue;
      Object.assign(hero, { mode: 'pull', vx: 0, vy: 0, fromX: hero.x, fromY: hero.y, toX: hero.x + way * (hero.w + 0.05), toY: top });
      return act(hero, 'out');
    }
    hero.vx = 0;
  }
  const goal = surface - DEEP;
  // It sinks with what is left of its fall, then comes up.
  hero.vy = toward(hero.vy, clamp((goal - hero.y) * 4, -2, 3), 16 * DT);
  const to = hero.y + hero.vy * DT;
  if (to > hero.y) riseTo(boxes, hero, to);
  else if (fallTo(boxes, hero, to) !== 0) {
    hero.vy = 0;
    if (surface - hero.y < 1.1) { hero.peak = hero.y; return act(hero, 'stand'); }
    hero.ground = false;
  }
  hero.peak = hero.y;
  if (surface - hero.y < 0.8) act(hero, 'air');
}
