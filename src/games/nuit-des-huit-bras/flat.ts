/** The flat view: says all that the scene says. */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { ArmState } from './arms';
import { AFAR, beamOf, isAfar } from './beam';
import type { Frame } from './frame';
import type { Place } from './place';
import { createReach, floorUnder, JOINTS, reachOf } from './reach';
import { leanOf } from './rules';
import { COLUMNS, ROWS } from './screens';
import { STORM } from './storm';
import { placeMover, wayOf } from '../../platform';
import { FLOAT_RADIUS, SEA, type World } from './world';

/** The keeper is drawn larger than what can be hit: seen at first glance, and a near miss is a miss. */
export const LARGE = 1.18;
export const paint = (hex: string): Color => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255, 1];
type Name = Exclude<keyof typeof STORM, 'name'>;
export const INK = Object.fromEntries(Object.entries(STORM).filter(([key]) => key !== 'name').map(([key, hex]) => [key, paint(hex)])) as Record<Name, Color>;
const GLOW = withAlpha(INK.flame, 0.5);
const DROP = withAlpha(INK.rain, 0.55);
const WATER = withAlpha(INK.sea, 0.93);
const HOLE = INK.outline;
const reach = createReach();


export function drawFlat(r: Renderer, world: World, frame: Frame): void {
  const { place, keeper, arms, lit, oil, clock } = world;
  const { unit, left, from, width, height } = frame;
  const X = (x: number) => left + x * unit;
  const Y = (y: number) => (y - from) * unit;
  const still = r.reducedMotion;
  const time = still ? 0 : clock;

  if (isAfar(world)) return drawAfar(r, frame, world.done - AFAR);
  r.clear(INK.skyLow);
  r.rect(-400, -200, width + 800, 200 + Y(6), INK.skyHigh);
  // The tower.
  const inside = place.screen.id === 'stair' || place.screen.id === 'lantern';
  const [a, b] = inside ? [0, COLUMNS] : place.screen.id === 'crane' ? [2, 9] : [3, 13];
  r.poly([X(a + 0.5), Y(-3), X(b - 0.5), Y(-3), X(b), Y(ROWS + 4), X(a), Y(ROWS + 4)], INK.wall);
  for (let row = 0; row < ROWS; row += 2) r.rect(X(a + 0.4), Y(row + 1.4), (b - a - 0.8) * unit, 1.5, INK.wallShade);
  // A lit storey is warm, for good.
  place.lamps.forEach((lamp, i) => { if (lit[i]) r.rect(X(a + 0.4), Y(lamp.row - 2.6), (b - a - 0.8) * unit, 3.5 * unit, INK.storeyLit, { radius: 8 }); });

  for (const { x, top, bottom } of place.ladders) {
    for (const side of [-0.3, 0.3]) r.line(X(x + side), Y(top - 0.1), X(x + side), Y(bottom), 2.6, INK.ladder);
    for (let y = top + 0.3; y < bottom; y += 0.5) r.line(X(x - 0.3), Y(y), X(x + 0.3), Y(y), 2, INK.ladder);
  }
  for (const ledge of place.ledges) {
    const lean = ledge.tilts ? leanOf(arms.states, ledge.row) : 0;
    const [y0, y1] = [ledge.from - lean, ledge.to + lean];
    r.line(X(ledge.left) + 3, Y(y0) + 4, X(ledge.right) - 3, Y(y1) + 4, 6, INK.ledge);
    r.line(X(ledge.left) + 2, Y(y0) + 1, X(ledge.right) - 2, Y(y1) + 1, 2, INK.ledgeEdge);
  }

  drawMoving(r, world, X, Y, unit);

  const flame = (x: number, y: number, size: number) => {
    const high = size * (1 + 0.14 * Math.sin(time * 13 + x));
    r.circle(x, y, size * 5, GLOW, { halo: true });
    r.circle(x, y, size * 0.62, INK.flame);
    r.poly([x - size * 0.6, y - size * 0.1, x, y - high * 1.6, x + size * 0.6, y - size * 0.1], INK.flame);
    r.circle(x, y + size * 0.1, size * 0.3, INK.lampLight);
  };
  const lamp = (column: number, row: number, burns: boolean) => {
    const [x, y] = [X(column + 0.5), Y(row + 1)];
    r.rect(x - 1.5, y - unit * 0.7, 3, unit * 0.7, INK.iron);
    r.rect(x - unit * 0.32, y - unit * 1.42, unit * 0.64, unit * 0.78, INK.iron, { radius: 3, stroke: 2 });
    r.poly([x - unit * 0.42, y - unit * 1.4, x, y - unit * 1.75, x + unit * 0.42, y - unit * 1.4], INK.iron);
    if (burns) flame(x, y - unit * 0.98, unit * 0.24);
  };
  lamp(place.first.column, place.first.row, true);
  place.lamps.forEach(({ column, row }, i) => lamp(column, row, lit[i]));
  place.oil.forEach(({ column, row }, i) => {
    if (!oil[i]) return;
    const [x, y] = [X(column + 0.5), Y(row + 0.62)];
    r.circle(x, y, unit * 0.24, INK.lampLight);
    r.rect(x - unit * 0.08, y - unit * 0.48, unit * 0.16, unit * 0.3, INK.lampLight, { radius: 1 });
  });

  if (place.screen.id === 'lantern') {
    // The mirrors, the beam, and the great lamp.
    beamOf(world, (ax, ay, bx, by) => r.line(X(ax), Y(ay), X(bx), Y(by), 9, withAlpha(INK.lampLight, 0.4)));
    for (const { column, row } of place.lamps) r.line(X(column + 0.1), Y(row + 0.35), X(column + 0.9), Y(row - 0.35), 4, INK.foam);
    r.rect(X(6.6), Y(-0.4), 2.8 * unit, 1.5 * unit, INK.iron, { radius: 8, stroke: 3 });
    r.circle(X(8), Y(0.4), 0.6 * unit, world.done >= 0 ? INK.lampLight : INK.outline);
    if (world.done >= 0) r.circle(X(8), Y(0.4), 8 * unit * Math.min(1, world.done * 2), GLOW, { halo: true });
  }

  for (const float of world.state.things) {
    const [x, y, size, turn] = [X(float.x), Y(ROWS - float.y - FLOAT_RADIUS), FLOAT_RADIUS * unit, float.x / FLOAT_RADIUS];
    r.circle(x, y, size * 2.2, withAlpha(INK.float, 0.3), { halo: true });
    r.circle(x, y, size, INK.float);
    for (const more of [0, Math.PI / 2]) {
      const [c, s] = [Math.cos(turn + more) * size * 0.85, Math.sin(turn + more) * size * 0.85];
      r.line(x - c, y - s, x + c, y + s, 1.6, INK.outline);
    }
  }

  for (const state of arms.states) {
    if (reachOf(reach, place, state, time)) {
      for (let i = 1; i < JOINTS; i++) {
        const [k, j] = [i * 4, i * 4 - 4];
        // Behind the tower.
        if (reach[k + 2] < -2.2 && reach[k] > a && reach[k] < b) continue;
        r.line(X(reach[j]), Y(reach[j + 1]), X(reach[k]), Y(reach[k + 1]), reach[k + 3] * 1.8 * unit, INK.arm);
      }
      for (let i = 6; i < JOINTS; i += 2) if (reach[i * 4 + 2] > -2.2 || reach[i * 4] < a || reach[i * 4] > b) r.circle(X(reach[i * 4]), Y(reach[i * 4 + 1] + reach[i * 4 + 3] * 0.4), reach[i * 4 + 3] * 0.42 * unit, INK.armPale);
    }
    if (state.phase === 'sign') drawSign(r, X, Y, world, state, unit);
  }

  drawKeeper(r, X(keeper.x), Y(keeper.y), unit, world, time);
  if (keeper.flame) flame(X(keeper.x + keeper.face * 0.62), Y(keeper.y - 0.72), unit * 0.26);

  // The sea, and the wave in its openings.
  const top = (x: number) => Y(SEA + 0.12 * Math.sin(time * 1.6 + x * 0.05));
  for (let x = -400; x < width + 400; x += 60) r.poly([x, top(x), x + 60, top(x + 60), x + 60, height + 300, x, height + 300], WATER);
  r.line(-400, Y(SEA), width + 400, Y(SEA), 2, INK.foam);
  if (!still) for (let i = 0; i < 26; i++) {
    const [x, y] = [((i * 97.3 + time * 60) % (width + 60)) - 30, ((i * 53.7 + time * 520) % (height + 60)) - 30];
    r.line(x, y, x - 2.5, y + 13, 1, DROP);
  }
}

/** The last picture: the lighthouse from the sea, every storey lit, the boats that turn away and the octopus that goes. */
function drawAfar(r: Renderer, { width, height }: Frame, t: number): void {
  const time = r.reducedMotion ? 3 : t;
  const [x, foot, unit] = [width / 2, height * 0.78, Math.min(width, height) / 20];
  r.clear(INK.skyHigh);
  r.rect(-400, height * 0.3, width + 800, height * 0.4, INK.skyLow);
  for (const turn of [-1, 1]) {
    const away = turn * (0.16 + 0.1 * Math.sin(time * 0.7));
    r.poly([x, foot - 11.5 * unit, x + turn * width, foot - 11.5 * unit - width * (away * turn + 0.12), x + turn * width, foot - 11.5 * unit - width * (away * turn - 0.12)], withAlpha(INK.lampLight, 0.3));
  }
  r.poly([x - 1.7 * unit, foot, x - 1.1 * unit, foot - 10.4 * unit, x + 1.1 * unit, foot - 10.4 * unit, x + 1.7 * unit, foot], INK.ladder);
  for (let i = 0; i < 4; i++) {
    r.rect(x - 0.45 * unit, foot - (2.2 + i * 2.3) * unit, 0.9 * unit, 1.2 * unit, INK.flame, { radius: 3 });
    r.circle(x, foot - (1.6 + i * 2.3) * unit, 2.6 * unit, GLOW, { halo: true });
  }
  r.rect(x - 1 * unit, foot - 12.2 * unit, 2 * unit, 1.8 * unit, INK.lampLight, { radius: 3 });
  r.poly([x - 1.4 * unit, foot - 12.2 * unit, x, foot - 13.6 * unit, x + 1.4 * unit, foot - 12.2 * unit], INK.boots);
  r.circle(x, foot - 11.4 * unit, 8 * unit, GLOW, { halo: true });
  r.rect(-400, foot - 0.4 * unit, width + 800, height, INK.sea);
  for (const [side, far] of [[-1, 0.3], [1, 0.36], [-1, 0.42]] as const) {
    const [bx, by] = [x + side * (width * (far + 0.06) - time * 5), foot + (far - 0.28) * 16 * unit * 0.6];
    r.poly([bx - unit, by, bx + unit, by, bx + 0.7 * unit, by + 0.45 * unit, bx - 0.7 * unit, by + 0.45 * unit], INK.boots);
    r.poly([bx, by - 1.9 * unit, bx, by - 0.2 * unit, bx + side * unit, by - 0.2 * unit], INK.foam);
  }
  const ox = x + width * 0.12 + time * 9;
  r.circle(ox, foot + 1.7 * unit, 1.1 * unit, INK.arm);
  for (const eye of [-0.4, 0.4]) r.circle(ox + eye * unit, foot + 1.5 * unit, 0.2 * unit, INK.outline);
  r.rect(ox - 1.6 * unit, foot + 2 * unit, 3.2 * unit, 1.2 * unit, INK.sea);
  for (let i = 0; i < 4; i++) r.circle(ox - (1.7 + i * 0.8) * unit, foot + (2 + 0.15 * Math.sin(time * 3 + i)) * unit, 0.3 * unit, INK.arm);
}

const box = new Float64Array(5);
/** The lifts, the rope, the openings of the waves and the pennant of the wind. */
function drawMoving(r: Renderer, world: World, X: (x: number) => number, Y: (y: number) => number, unit: number): void {
  const { place: { level, waves, screen }, state: { steps }, crest, swell, clock, wind, blowing } = world;
  for (const mover of level.movers ?? []) {
    placeMover(mover, steps, box);
    const [x, y, w] = [box[0], ROWS - box[1] - box[3], box[2]];
    for (const at of [0.15, w - 0.15]) r.line(X(x + at), Y(y), X(x + w / 2), Y(y - 1.9), 1.2, INK.rope);
    r.line(X(x + w / 2), Y(y - 1.9), X(x + w / 2), Y(mover.path![0][0] ? 1 : -1), 1.6, INK.rope);
    r.rect(X(x), Y(y), w * unit, 0.3 * unit, INK.iron, { radius: 3 });
    r.rect(X(x) + 2, Y(y), w * unit - 4, 2, INK.ledgeEdge);
  }
  for (const rope of level.ropes ?? []) {
    const [sin, cos] = wayOf(rope, steps);
    const [x, y] = [rope.x + sin * rope.length, rope.y - cos * rope.length];
    r.line(X(rope.x), Y(ROWS - rope.y), X(x), Y(ROWS - y), 3.4, INK.rope);
    r.circle(X(x), Y(ROWS - y), 4.5, INK.ledgeEdge);
  }
  for (const [first, last] of waves) {
    const [a, b] = [X(first + 0.1), X(last + 0.9)];
    if (swell > 0 && crest > SEA - 0.1) {
      // Its sign: the sea swells and boils there, and bubbles rise.
      const high = Math.min(1, swell) * unit * 1.1;
      r.poly([a - 6, Y(SEA) + 3, a + (b - a) * 0.2, Y(SEA) - high * 0.8, (a + b) / 2, Y(SEA) - high, b - (b - a) * 0.2, Y(SEA) - high * 0.8, b + 6, Y(SEA) + 3], INK.sea);
      for (let i = 0; i < 7; i++) r.circle(a + ((b - a) * (i + 0.5)) / 7, Y(SEA) - high * Math.sin(((i + 0.5) / 7) * Math.PI) + 1.5 * Math.sin(clock * 11 + i * 2), 4.5, INK.foam);
      for (let i = 0; i < 7; i++) r.circle(a + (b - a) * ((i * 0.618) % 1), Y(SEA) - high - ((clock * 0.9 + i * 0.29) % 1) * unit * 2.6, 2 + (i % 3), INK.foam, { stroke: 1.5 });
    } else if (crest < SEA - 0.1) {
      r.rect(a, Y(crest), b - a, Y(SEA) - Y(crest) + 4, withAlpha(INK.foam, 0.45), { radius: 8 });
      for (let i = 0; i < 5; i++) r.circle(a + ((b - a) * (i + 0.5)) / 5, Y(crest) + 3 + 3 * Math.sin(clock * 9 + i * 2), 8, INK.foam);
    }
  }
  if (screen.gust > 0) {
    // The pennant hangs, stands out at the sign, and beats in the wind.
    const [x, y] = [X(8), Y(-0.9)];
    const out = blowing < 0 ? 0.15 : 1;
    r.line(x, y, x, y + 26, 2.4, INK.iron);
    const side = wind || 1;
    r.poly([x, y, x + side * 34 * out, y + 7 + (1 - out) * 14 + (wind ? 2 * Math.sin(clock * 15) : 0), x, y + 13], INK.boots);
  }
}

/** Where the mark of a sign stands: over the head of the ladder, or over the arm. It hides neither. */
export const markOf = (place: Place, first: number, last: number, row: number, ladder?: { x: number; top: number }): [number, number] => {
  const x = (first + last + 1) / 2;
  return ladder ? [ladder.x, ladder.top - 1.3] : [x, floorUnder(place, row, x) - 2.7];
};

/** Before an arm moves: what it is about to take is outlined, drops fall, and a mark says it. Three signs that are not a colour. */
export function drawSign(r: Renderer, X: (x: number) => number, Y: (y: number) => number, { place, clock }: World, state: ArmState, unit: number): void {
  const { kind, row, columns: [first, last] } = state.arm;
  const beat = r.reducedMotion ? 0.8 : 0.55 + 0.45 * Math.sin(clock * 14);
  const line = withAlpha(INK.sign, beat);
  const ladder = kind === 'wind' ? place.ladders.find((one) => one.column === first && one.row === row) : undefined;
  const [x, top] = markOf(place, first, last, row, ladder);
  if (ladder) r.rect(X(ladder.x) - unit * 0.6, Y(ladder.top + 0.2), unit * 1.2, (ladder.bottom - ladder.top - 0.4) * unit, line, { radius: 6, stroke: 2.5 });
  else for (let column = first; column <= last; column++) {
    const y = Y(floorUnder(place, row, column + 0.5)) - 2;
    r.line(X(column + 0.2), y, X(column + 0.8), y, 3.5, line);
  }
  const [mx, my] = [X(x), Y(top)];
  r.poly([mx, my - 13, mx + 13, my + 10, mx - 13, my + 10], HOLE);
  r.poly([mx, my - 10, mx + 10, my + 8, mx - 10, my + 8], INK.sign);
  r.rect(mx - 1.3, my - 4, 2.6, 7, HOLE);
  r.circle(mx, my + 5.2, 1.5, HOLE);
}

export const blinks = (safe: number, time: number): boolean => safe > 0 && Math.sin(time * 22) > 0.3;
export const shade = ([r, g, b, a]: Color): Color => [r * 0.55, g * 0.55, b * 0.55, a];

function drawKeeper(r: Renderer, x: number, y: number, unit: number, { keeper }: World, time: number): void {
  const { face, stance, way, safe, stun } = keeper;
  // After a blow it blinks, half bright at the lowest: never out of sight.
  const dim = blinks(safe, time);
  const m = (value: number) => value * unit * LARGE;
  const step = stance === 'ground' ? Math.sin(way * 4.2) * 0.26 : stance === 'air' ? 0.24 : 0;
  const climb = stance === 'ladder' || stance === 'rope' ? Math.sin(way * 5) * 0.14 : 0;
  const body = y - m(stun > 0 ? 0.5 : 0.62);
  const part = (dx: number, dy: number, w: number, h: number, color: Color, radius = 3) => {
    r.rect(x + m(dx * face) - m(w / 2) - 1.4, body + m(dy) - m(h / 2) - 1.4, m(w) + 2.8, m(h) + 2.8, INK.outline, { radius: radius + 1.4 });
    r.rect(x + m(dx * face) - m(w / 2), body + m(dy) - m(h / 2), m(w), m(h), dim ? shade(color) : color, { radius });
  };
  part(step, 0.46 - Math.abs(climb), 0.3, 0.32, INK.boots);
  part(-step, 0.46 + climb, 0.3, 0.32, INK.boots);
  part(0, 0.05, 0.62, 0.68, INK.oilskin, m(0.2));
  part(0.06, -0.5, 0.52, 0.46, INK.skin, m(0.2));
  part(-0.03, -0.75, 0.84, 0.16, INK.oilskin);
  part(-0.02, -0.9, 0.5, 0.26, INK.oilskin, m(0.12));
  if (stance !== 'ladder') r.circle(x + m(0.2 * face), body - m(0.5), m(0.06), INK.outline);
  // The lantern in its hand.
  part(0.54, 0.02, 0.36, 0.46, INK.iron, 2);
}
