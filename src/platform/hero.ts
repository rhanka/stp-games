import { type Body, fallTo, isWall, moveX, overlaps, riseTo } from './body';
import { type Level, TILE, tileAt } from './level';
import { clamp, DT, RATE, toward } from './maths';
import { type Boxes, isOn, wayOf } from './movers';
import type { Feel, Hero, Input, State } from './state';

const gravityOf = ({ jump, rise }: Feel) => (2 * jump) / (rise * rise);
/** The speed that goes up to this height. */
export const speedTo = (feel: Feel, height: number): number => Math.sqrt(2 * gravityOf(feel) * Math.max(0, height));

/** Whether there is an open ladder at this place. */
export function ladderAt(level: Level, state: State, x: number, y: number): boolean {
  if (!(tileAt(level, Math.floor(x), Math.floor(y)) & TILE.ladder)) return false;
  return !(level.gates ?? []).some((gate, i) => x >= gate.x && x < gate.x + gate.w && y >= gate.y && y < gate.y + gate.h && (state.shut[i] || (gate.every !== undefined && isOn(gate, state.steps))));
}

/** Where a hand is, over the feet. */
const HAND = 0.75;
const tell = (state: State, type: 'jump' | 'land' | 'spring' | 'bump' | 'hold', speed?: number) => void state.events.push({ type, x: state.hero.x, y: state.hero.y, speed });

/** One step of the hero. `given`: the speed of what carries it. */
export function stepHero(level: Level, boxes: Boxes, state: State, input: Input, feel: Feel, given: { readonly vx: number; readonly vy: number }): void {
  const { hero } = state;
  const pressed = !!input.jump && !hero.held;
  hero.held = !!input.jump;
  hero.wish = pressed ? feel.early : Math.max(0, hero.wish - 1);
  hero.rest = Math.max(0, hero.rest - 1);
  hero.through = Math.max(0, hero.through - 1);
  if (input.x !== 0 && (hero.mode === 'free' || hero.mode === 'rope')) hero.face = input.x > 0 ? 1 : -1;
  if (hero.mode === 'pull') return pull(hero);
  if (hero.mode === 'hang') return hang(state, input, feel);
  if (hero.mode === 'rope') return rope(level, state, input, feel);
  if (hero.mode === 'ladder' || takesLadder(level, state, input)) { if (ladder(level, boxes, state, input, feel)) return; }
  if (!hero.ground && hero.rest === 0 && takesRope(level, state)) return;
  walk(level, boxes, state, input, feel, given);
}

function leap(state: State, feel: Feel, vx: number, vy = 0): void {
  const { hero } = state;
  Object.assign(hero, { mode: 'free', ground: false, rider: -1, wish: 0, late: 0, jumping: true, peak: hero.y, vx });
  hero.vy = speedTo(feel, feel.jump * hero.spring) + Math.max(0, vy);
  tell(state, 'jump');
}

function walk(level: Level, boxes: Boxes, state: State, input: Input, feel: Feel, given: { readonly vx: number; readonly vy: number }): void {
  const { hero } = state;
  const goal = clamp(input.x, -1, 1) * feel.run * hero.speed;
  const rate = !hero.ground ? feel.air : goal === 0 || goal * hero.vx < 0 ? feel.stop : feel.start;
  // In the air without a thumb, what a push has given is kept longer.
  hero.vx = toward(hero.vx, goal, (hero.ground || input.x !== 0 ? rate : rate / 4) * DT);
  const thrown = hero.ground && hero.rider >= 0 && !!level.movers![hero.rider].throws && hero.lifted > 6 && given.vy < hero.lifted / 2;
  hero.lifted = given.vy;
  if (thrown) return throwUp(state, feel);
  hero.late = hero.ground ? feel.late + 1 : Math.max(0, hero.late - 1);
  const stood = hero.ground;
  if (hero.wish > 0 && input.down && stood && onLedge(level, hero)) [hero.through, hero.wish, hero.late] = [9, 0, 0];
  else if (hero.wish > 0 && (stood || hero.late > 0)) leap(state, feel, hero.vx + given.vx, given.vy);
  else if (stood && hero.rider < 0 && given.vx === 0) hero.peak = hero.y;

  let [drift, lift] = [input.push ?? 0, input.lift ?? 0];
  for (const wind of level.winds ?? []) if (isOn(wind, state.steps) && overlaps(hero, wind.x, wind.y, wind.w, wind.h)) [drift, lift] = [drift + (wind.push ?? 0), lift + (wind.lift ?? 0)];
  // A foot on the ground holds against half of a wind.
  const by = (hero.vx + drift * (hero.ground ? 0.5 : 1)) * DT;
  const high = hero.y;
  if (moveX(boxes, hero, by)) {
    if (Math.abs(hero.vx) > 0.6 * feel.run) tell(state, 'bump', Math.abs(hero.vx));
    const side = by > 0 ? 1 : -1;
    if (hero.vx * side > 0) hero.vx = 0;
    if (feel.hangs && !hero.ground && hero.vy <= 0 && hero.rest === 0 && input.x * side > 0 && takesEdge(level, state, side)) return;
  }

  if (hero.vy <= 0) hero.jumping = false;
  const pace = hero.vy > 0 ? (hero.jumping && !hero.held ? feel.cut : 1) : feel.fall;
  const before = hero.vy;
  hero.vy = Math.max(-feel.fastest, hero.vy + (lift - gravityOf(feel) * pace) * DT);
  const to = hero.y + ((before + hero.vy) / 2) * DT;
  if (to > hero.y) {
    if (riseTo(boxes, hero, to, feel.corner)) { hero.vy = 0; tell(state, 'bump', before); }
    hero.peak = Math.max(hero.peak, hero.y);
    return;
  }
  const tile = fallTo(boxes, hero, to, hero.through > 0, stood && hero.through === 0 ? Math.abs(by) + 0.12 : 0);
  if (tile === 0) { hero.peak = Math.max(hero.peak, high); return; }
  const speed = -hero.vy;
  hero.vy = 0;
  if (tile > 0 && tile & TILE.spring) {
    return throwUp(state, feel);
  }
  if (!stood) tell(state, 'land', speed);
  hero.peak = hero.y;
}

function throwUp(state: State, feel: Feel): void {
  Object.assign(state.hero, { ground: false, rider: -1, late: 0, lifted: 0, jumping: false, peak: state.hero.y, vy: speedTo(feel, feel.spring * state.hero.spring) });
  tell(state, 'spring', state.hero.vy);
}

/** Whether only ledges are under the feet. */
function onLedge(level: Level, { x, y, w, rider }: Body): boolean {
  if (rider >= 0) return !level.movers![rider].solid;
  const row = Math.floor(y - 0.01);
  const tiles = [tileAt(level, Math.floor(x - w / 2 + 0.01), row), tileAt(level, Math.floor(x + w / 2 - 0.01), row)];
  return tiles.some((tile) => tile & TILE.ledge) && !tiles.some(isWall);
}

function takesLadder(level: Level, state: State, input: Input): boolean {
  const { hero } = state;
  if (hero.rest > 0 || !!input.up === !!input.down) return false;
  const at = input.up ? hero.y + 0.3 : hero.y - 0.1;
  // Down: only from a floor, over it.
  if (!ladderAt(level, state, hero.x, at) || (input.down && !hero.ground)) return false;
  // Up: not from its very top.
  Object.assign(hero, { mode: 'ladder', vx: 0, vy: 0, ground: false, rider: -1, jumping: false });
  tell(state, 'hold');
  return true;
}

/** Returns false once it has left the ladder, in the same step. */
function ladder(level: Level, boxes: Boxes, state: State, input: Input, feel: Feel): boolean {
  const { hero } = state;
  if (hero.wish > 0) {
    hero.rest = 12;
    if (input.down) { Object.assign(hero, { mode: 'free', wish: 0, peak: hero.y }); return false; }
    leap(state, feel, input.x * feel.run * hero.speed);
    return true;
  }
  // It closes, or ends at the side.
  if (!ladderAt(level, state, hero.x, hero.y + 0.3) && !ladderAt(level, state, hero.x, hero.y - 0.1)) { Object.assign(hero, { mode: 'free', rest: 12, peak: hero.y }); return false; }
  hero.x = toward(hero.x, Math.floor(hero.x) + 0.5, 6 * DT);
  const way = (input.up ? 1 : 0) - (input.down ? 1 : 0);
  hero.vy = way * feel.climb;
  if (way > 0) {
    const to = hero.y + hero.vy * DT;
    // Its top is a floor.
    if (!ladderAt(level, state, hero.x, to) && to > hero.y && !isWall(tileAt(level, Math.floor(hero.x), Math.floor(to)))) { hero.y = Math.floor(to); Object.assign(hero, { mode: 'free', vy: 0, ground: true, peak: hero.y }); return true; }
    if (riseTo(boxes, hero, to)) hero.vy = 0;
  } else if (way < 0 && fallTo(boxes, hero, hero.y + hero.vy * DT, true) !== 0) { Object.assign(hero, { mode: 'free', vy: 0, peak: hero.y }); return true; }
  // Without up or down, a step to the side leaves it on a floor at the same height.
  if (way === 0 && Math.abs(input.x) > 0.5 && hero.y - Math.floor(hero.y) < 0.12) {
    const column = Math.floor(hero.x) + (input.x > 0 ? 1 : -1);
    if (tileAt(level, column, Math.floor(hero.y) - 1) & (TILE.solid | TILE.ledge) && !isWall(tileAt(level, column, Math.floor(hero.y)))) { hero.y = Math.floor(hero.y); Object.assign(hero, { mode: 'free', ground: true, rest: 12, peak: hero.y }); return false; }
  }
  hero.ground = false;
  return true;
}

function takesRope(level: Level, state: State): boolean {
  const { hero } = state;
  for (const [i, one] of (level.ropes ?? []).entries()) {
    const [sin, cos] = wayOf(one, state.steps);
    const [dx, dy] = [hero.x - one.x, one.y - (hero.y + hero.h * HAND)];
    const along = dx * sin + dy * cos;
    if (along < 0.6 || along > one.length + 0.2 || Math.abs(dx * cos - dy * sin) > 0.4) continue;
    Object.assign(hero, { mode: 'rope', rope: i, along: Math.min(one.length, along), vx: 0, vy: 0, jumping: false, wish: 0 });
    tell(state, 'hold');
    return true;
  }
  return false;
}

function rope(level: Level, state: State, input: Input, feel: Feel): void {
  const { hero } = state;
  const one = level.ropes![hero.rope];
  hero.along = clamp(hero.along + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * feel.climb * 0.7 * DT, 0.6, one.length);
  const at = (steps: number) => { const [sin, cos] = wayOf(one, steps); return [one.x + sin * hero.along, one.y - cos * hero.along - hero.h * HAND] as const; };
  const [now, was] = [at(state.steps), at(state.steps - 1)];
  [hero.x, hero.y] = now;
  [hero.vx, hero.vy] = [(now[0] - was[0]) * RATE, (now[1] - was[1]) * RATE];
  if (hero.wish === 0) return;
  hero.rest = 24;
  const { vx, vy } = hero;
  if (input.down) return void Object.assign(hero, { mode: 'free', wish: 0, peak: hero.y });
  leap(state, feel, vx + input.x * feel.run * 0.5, vy * 0.5);
}

/** Holds the edge that the hands have just passed. */
function takesEdge(level: Level, state: State, side: 1 | -1): boolean {
  const { hero } = state;
  const column = Math.floor(hero.x + side * (hero.w / 2 + 0.05));
  const hands = hero.y + hero.h;
  const top = Math.floor(hands + 0.25);
  if (Math.abs(hands - top) > 0.25 || !isWall(tileAt(level, column, top - 1))) return false;
  const free = (y: number) => !isWall(tileAt(level, column, y)) && !isWall(tileAt(level, Math.floor(hero.x), y));
  if (!free(top) || (hero.h > 1 && !free(top + 1))) return false;
  Object.assign(hero, { mode: 'hang', y: top - hero.h, vx: 0, vy: 0, face: side, jumping: false, late: 0, wish: 0 });
  tell(state, 'hold');
  return true;
}
/** Steps to climb over an edge. */
export const PULL = 20;
function hang(state: State, input: Input, feel: Feel): void {
  const { hero } = state;
  if (input.down) return void Object.assign(hero, { mode: 'free', rest: 16, wish: 0, peak: hero.y });
  if (hero.wish > 0 && input.x * hero.face < 0) { hero.rest = 10; return leap(state, feel, input.x * feel.run * hero.speed); }
  if (input.up || hero.wish > 0) Object.assign(hero, { mode: 'pull', rope: PULL, wish: 0 });
}
function pull(hero: Hero): void {
  hero.rope--;
  // Up along the wall first, then over it.
  if (hero.rope >= PULL / 4) hero.y += hero.h / (PULL * 0.75);
  else hero.x += (hero.face * (hero.w + 0.1)) / (PULL / 4);
  if (hero.rope > 0) return;
  hero.y = Math.round(hero.y);
  Object.assign(hero, { mode: 'free', ground: true, rider: -1, rope: -1, peak: hero.y });
}
