import { type Body, carry, fallTo, moveX, riseTo } from './body';
import { type Level, TILE, tileAt } from './level';
import { DT, nextDice } from './maths';
import { type Boxes, BOX } from './movers';
import { type State, type Thing, thingAt } from './state';

const GRAVITY = 42;
/** Under this speed, a fall is over. */
const LAST = 2.5;

/** The slope under the feet: 1 when it goes down to the right, -1 to the left, 0 when it is flat. */
function slopeAt(level: Level, { x, y, rider }: Body, { now }: Boxes): number {
  if (rider >= 0) return -Math.sign(now[rider * BOX + 4]);
  const tile = tileAt(level, Math.floor(x), Math.floor(y - 0.001)) | tileAt(level, Math.floor(x), Math.floor(y + 0.001));
  return tile & TILE.down ? 1 : tile & TILE.up ? -1 : 0;
}

function floorAhead(level: Level, { x, y, w, side, rider }: Thing): boolean {
  const foot = x + (side * w) / 2;
  if (rider >= 0) return true;
  for (const row of [Math.floor(y + 0.4), Math.floor(y - 0.1), Math.floor(y - 0.6)]) if (tileAt(level, Math.floor(foot), row) & (TILE.solid | TILE.ledge | TILE.spring | TILE.up | TILE.down)) return true;
  return false;
}

/** One step of what lives, rolls and is thrown. */
export function stepThings(level: Level, boxes: Boxes, state: State): void {
  for (const { kind, x, y, side = 1, every, ahead = 0, up = 0 } of level.throwers ?? []) {
    const turns = (steps: number) => Math.floor((steps * DT + ahead) / every + 1e-9);
    if (turns(state.steps) === turns(state.steps - 1)) continue;
    const thing = thingAt(level, kind, x, y, side);
    thing.vy = up;
    state.things.push(thing);
    state.events.push({ type: 'thrown', x, y, name: kind });
  }
  let left = 0;
  for (const thing of state.things) if (move(level, boxes, state, thing)) state.things[left++] = thing;
  state.things.length = left;
}

/** Returns false for one that is over. */
function move(level: Level, boxes: Boxes, state: State, thing: Thing): boolean {
  const kind = level.kinds![thing.kind];
  thing.age++;
  if ((kind.life && thing.age * DT > kind.life) || thing.y < -3) return false;
  if (kind.flies) {
    thing.vx = thing.side * kind.speed;
    thing.x += thing.vx * DT;
    return thing.x > -3 && thing.x < level.width + 3;
  }
  if (thing.climbs) {
    thing.y -= 4 * DT;
    thing.vx = 0;
    if (tileAt(level, Math.floor(thing.x), Math.floor(thing.y)) & TILE.ladder) return true;
    thing.climbs = false;
  }
  carry(boxes, thing);
  if (thing.ground) {
    const slope = kind.rolls ? slopeAt(level, thing, boxes) : 0;
    if (slope !== 0) thing.side = slope > 0 ? 1 : -1;
    const column = Math.floor(thing.x);
    if (kind.climbs && column !== thing.tried && Math.abs(thing.x - column - 0.5) < 0.1 && tileAt(level, column, Math.floor(thing.y - 0.1)) & TILE.ladder) {
      state.dice = nextDice(state.dice);
      thing.tried = column;
      if (state.dice / 2147483647 < kind.climbs) { Object.assign(thing, { climbs: true, ground: false, x: column + 0.5, y: thing.y - 0.1 }); return true; }
    }
    if (kind.careful && !floorAhead(level, thing)) thing.side = thing.side > 0 ? -1 : 1;
  }
  thing.vx = thing.side * kind.speed;
  const by = thing.vx * DT;
  if (moveX(boxes, thing, by)) thing.side = thing.side > 0 ? -1 : 1;
  const [before, stood] = [thing.vy, thing.ground];
  thing.vy = Math.max(-19, thing.vy - GRAVITY * DT);
  const to = thing.y + ((before + thing.vy) / 2) * DT;
  if (to > thing.y) { if (riseTo(boxes, thing, to)) thing.vy = 0; return true; }
  if (fallTo(boxes, thing, to, false, stood ? Math.abs(by) + 0.12 : 0) === 0) return true;
  const back = -thing.vy * (kind.bounce ?? 0);
  if (!stood && back > LAST) { thing.vy = back; thing.ground = false; state.events.push({ type: 'land', x: thing.x, y: thing.y, name: thing.kind, speed: back }); } else thing.vy = 0;
  return true;
}
