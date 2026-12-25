import { carry, overlaps, push } from './body';
import { speedTo, stepHero } from './hero';
import { type Level, TILE, tileAt } from './level';
import { DT } from './maths';
import { boxesOf } from './movers';
import { type Fall, FEEL, type Feel, type Input, placeHero, type State, thingsOf } from './state';
import { stepThings } from './things';

/** Sixty times in a second, and nothing else changes a state. The same level, seed and inputs give the same run. */
export function step(level: Level, state: State, input: Input, feel: Feel = FEEL): void {
  state.events.length = 0;
  if (state.won) return;
  state.steps++;
  const boxes = boxesOf(level, state.steps);
  const { hero } = state;
  if (state.down > 0) {
    stepThings(level, boxes, state);
    if (--state.down === 0) comeBack(level, state);
    return;
  }
  const given = hero.mode === 'free' ? carry(boxes, hero) : { vx: 0, vy: 0, crushed: false };
  (feel.body ?? stepHero)(level, boxes, state, input, feel, given);
  const crushed = push(boxes, hero) || given.crushed;
  stepThings(level, boxes, state);
  if (level.water) state.water = Math.min(level.water.to, state.water + level.water.speed * DT);
  if (crushed) return fall(state, 'crushed', feel);
  if (hero.y < -2) return fall(state, 'hole', feel);
  if (hero.y + hero.h * 0.6 < state.water) return fall(state, 'water', feel);
  if (inDanger(level, state)) return fall(state, 'danger', feel);
  touch(level, state);
  if (!state.won) meet(level, state, feel);
}

function fall(state: State, name: Fall, feel: Feel): void {
  state.falls++;
  state.down = feel.down;
  state.events.push({ type: 'down', x: state.hero.x, y: state.hero.y, name });
}

/** At the last lamp, with everything that lives where it was at first. What was taken stays taken. */
function comeBack(level: Level, state: State): void {
  const { x, y } = state.lamp < 0 ? level.start : level.marks[state.lamp];
  placeHero(state, x, y);
  state.things = thingsOf(level);
  if (level.water) state.water = Math.min(state.water, Math.max(level.water.from, y - (level.water.below ?? 6)));
  state.events.push({ type: 'back', x, y });
}

/** The points of the tiles that hurt fill less than their tile. */
function inDanger(level: Level, { hero }: State): boolean {
  for (let row = Math.floor(hero.y); row <= Math.floor(hero.y + hero.h); row++) for (let column = Math.floor(hero.x - hero.w / 2); column <= Math.floor(hero.x + hero.w / 2); column++) {
    if (tileAt(level, column, row) & TILE.danger && overlaps(hero, column + 0.2, row, 0.6, 0.55)) return true;
  }
  return false;
}

function touch(level: Level, state: State): void {
  const { hero } = state;
  for (let i = 0; i < level.marks.length; i++) {
    const { name, x, y } = level.marks[i];
    // A lamp and the way out take whoever passes, even in a jump over them.
    const near = Math.abs(hero.x - x) < 0.5 + hero.w / 2 && hero.y < y + (name === 'lamp' || name === 'exit' ? 5 : 1) && hero.y + hero.h > y;
    const kept = name === 'piece' || name === 'lamp' || name === 'exit';
    if (near && !state.taken[i]) {
      if (name === 'lamp') state.lamp = i;
      if (name === 'exit') state.won = true;
      state.events.push({ type: name === 'exit' ? 'won' : 'mark', x, y, name, index: i });
    }
    state.taken[i] = near || (kept && state.taken[i]);
  }
}

function meet(level: Level, state: State, feel: Feel): void {
  const { hero } = state;
  for (let i = 0; i < state.things.length; i++) {
    const thing = state.things[i];
    const kind = level.kinds![thing.kind];
    if (!overlaps(hero, thing.x - thing.w / 2 + 0.08, thing.y, thing.w - 0.16, thing.h)) continue;
    // From above, or both on their way down with the feet over its middle.
    if (kind.top && hero.mode === 'free' && !hero.ground && hero.vy <= Math.max(0, thing.vy) && hero.y > thing.y + thing.h * 0.4) {
      Object.assign(hero, { y: thing.y + thing.h, vy: speedTo(feel, (hero.held ? feel.jump : feel.hop) * hero.spring), jumping: hero.held });
      state.events.push({ type: 'hop', x: thing.x, y: thing.y, name: thing.kind });
      if (kind.top === 'ends') { state.things.splice(i, 1); state.events.push({ type: 'gone', x: thing.x, y: thing.y, name: thing.kind }); }
      return;
    }
    if (!kind.harmless) return fall(state, 'thing', feel);
  }
}
