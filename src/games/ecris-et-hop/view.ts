/** What is flat in both views: the letters, the words, the thoughts of the snail and the buttons. Then the flat view. */
import type { Rect } from '../../core/contract';
import { mix } from '../../gl/color';
import { drawButton as drawIvory, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { drawTable } from '../../gl/wood';
import { createRoomOf, PAINTED, type Room } from '../../gl3d/toys/paints';
import { drawButton, drawFocus, drawPaper, drawStar } from '../../gl3d/toys/table';
import { drawFlatToy, type FlatPose, type Toy } from '../../gl3d/toys/toy';
import { PLATE, TOYS } from './art';
import { measured, wordCell, wordPaper } from './garden';
import { AGAIN, againRect, boxRects, BUTTONS, FRAME, HINT, METRE, RAIL, SAID, SCENE, screenX, screenY, textWidth, THOUGHT, thoughtRect, trayRect, VIEW } from './layout';
import { BOARD, compose, labelPlace, RIVER, ROAD, type Shown, skyFor, type Tile } from './stage';
import { texts } from './texts';

/** Where the bubble is, open or closed: null while the snail goes past, and in the garden. */
export const bubbleOf = ({ obstacle, thought, used }: Shown): Rect | null =>
  (!obstacle || used ? null : thought ? thoughtRect(thought.written ? thought.thing.word : null) : HINT);

const NIGHTS = 8;
export interface Skies { readonly day: Color; readonly rain: Color; /** From the dark to the light of a lamp. */ readonly night: readonly Color[]; readonly hill: Color; readonly grass: Color; readonly nightGrass: readonly Color[]; readonly road: Color; /** The ground under a lamp. */ readonly lit: Color }
const steps = (from: Color, to: Color) => Array.from({ length: NIGHTS + 1 }, (_, i) => mix(from, to, i / NIGHTS));
/** Colours of the landscape: painted wood, the same by day and in the evening. */
export function createSkies({ paints }: Pick<Room, 'paints'>): Skies {
  const day = mix(mix(paints.water.face, paints.blue.face, 0.25), paints.white.face, 0.42);
  const night = mix(paints.ink.face, paints.blue.face, 0.26);
  const grass = mix(paints.green.face, paints.leaf.face, 0.35);
  const nightGrass = steps(mix(grass, night, 0.66), mix(grass, night, 0.22));
  return {
    day,
    rain: mix(mix(paints.blue.face, paints.grey.face, 0.6), paints.white.face, 0.3),
    night: steps(night, mix(paints.ink.face, paints.blue.face, 0.62)),
    hill: mix(paints.leaf.face, day, 0.4),
    grass,
    nightGrass,
    road: mix(paints.grey.face, paints.ink.face, 0.35),
    lit: mix(nightGrass[NIGHTS], paints.yellow.face, 0.5),
  };
}
export const skyOf = (skies: Skies, { obstacle }: Shown, glow: number): Color => {
  const sky = skyFor(obstacle);
  return sky === 'ink' ? skies.night[Math.round(glow * NIGHTS)] : sky === 'grey' ? skies.rain : skies.day;
};
export const grassOf = ({ grass, nightGrass }: Skies, { obstacle }: Shown, glow: number): Color => (skyFor(obstacle) === 'ink' ? nightGrass[Math.round(glow * NIGHTS)] : grass);
/** Seconds for each piece, when a word is read again. */
export const READING = 0.42;
/** Index on the rail of the piece being read, or -1. */
export const readNow = ({ echo }: Shown): number => (echo?.kind === 'nothing' ? Math.floor(echo.age / READING) : -1);
/** Where the tiles are drawn. With less movement, they are at once where they go. */
export const tilesOf = ({ tiles, goals }: Shown, still: boolean): readonly Tile[] => (still ? goals : tiles);
export const onRail = (shown: Shown): readonly number[] => shown.echo?.picked ?? shown.state.picked;
/** Index on the tray of the piece to light, or -1. */
export function litTile(shown: Shown): number {
  const now = readNow(shown);
  return now < 0 ? -1 : (onRail(shown)[now] ?? -1);
}

const roomOf = createRoomOf();
const skies = createSkies({ paints: PAINTED });

const LABEL = { weight: 'bold' } as const;
const tip = [0, 0, 0, 0, 0, 0];
function drawArrow(r: Renderer, color: Color, from: number, to: number, y: number): void {
  if (to - from < 12) return;
  r.line(from, y, to - 8, y, 5, color);
  tip[0] = to - 12; tip[1] = y - 8; tip[2] = to; tip[3] = y; tip[4] = to - 12; tip[5] = y + 8;
  r.poly(tip, color);
}

function drawLetters(r: Renderer, room: Room, { pieces }: Shown, tiles: readonly Tile[], raise: number): void {
  for (let i = 0; i < pieces.length; i++) {
    const { x, y, set } = tiles[i];
    r.text(pieces[i], x, y - raise, 22 + 4 * set, room.ink, LABEL);
  }
}

/** What a flat toy covers, in metres from its foot, y down. */
export const boundsOf = measured((toy): Rect => {
  const [xs, ys]: number[][] = [[], []];
  for (const { shape, x, y, width, height, turn } of toy.parts) {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    for (const [px, py] of shape === 'cone' ? [[-1, -1], [1, -1], [0, 1]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      xs.push(x + (px * width * cos - py * height * sin) / 2);
      ys.push(-y - (px * width * sin + py * height * cos) / 2);
    }
  }
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
});

/**
 * The arrow that turns, around the middle of its disc. The point of its head is on the circle and goes the way of the circle there, `lean` apart from it. The
 * line leaves the middle of the back straight on, then bends into the circle. Angles go clockwise from the right; the arrow goes the other way.
 */
const TURNING = (() => {
  const [radius, end, length, half, lean] = [6.3, -2, 5, 3.9, (14 * Math.PI) / 180];
  const on = (angle: number) => [radius * Math.cos(angle), radius * Math.sin(angle)] as const;
  const way = end + Math.PI / 2 + lean; // from the point to the back
  const [ux, uy] = [Math.cos(way), Math.sin(way)];
  const [x, y] = on(end);
  const [backX, backY] = [x + ux * length, y + uy * length];
  const joins = end + 2.1;
  const [toX, toY] = on(joins);
  const pull = 3.8; // how far each end of the bend goes straight on
  const bend = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    const [a, b, c, d] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
    return [
      a * backX + b * (backX + ux * pull) + c * (toX + Math.sin(joins) * pull) + d * toX,
      a * backY + b * (backY + uy * pull) + c * (toY - Math.cos(joins) * pull) + d * toY,
    ] as const;
  });
  // The other end is well apart from the point: at this size, that is what tells one from the other.
  const rest = Array.from({ length: 10 }, (_, i) => on(joins + ((i + 1) / 10) * (2 * Math.PI - 1.5 - 2.1)));
  return {
    arc: [[backX - ux, backY - uy] as const, ...bend, ...rest], // from inside the head
    head: [x, y, backX - uy * half, backY + ux * half, backX + uy * half, backY - ux * half],
  };
})();

/** Beside the bubble, when something else would help too. */
function drawAgain(r: Renderer, { ink, paper, paperEdge }: Room, bubble: Rect): void {
  const place = againRect(bubble);
  const [x, y] = [place.x + AGAIN, place.y + AGAIN];
  r.circle(x, y, AGAIN, paperEdge);
  r.circle(x, y, AGAIN - 1.5, paper);
  const { arc, head } = TURNING;
  for (let i = 1; i < arc.length; i++) r.line(x + arc[i - 1][0], y + arc[i - 1][1], x + arc[i][0], y + arc[i][1], 2, ink);
  for (let i = 0; i < 6; i++) tip[i] = head[i] + (i % 2 ? y : x);
  r.poly(tip, ink);
}

/** From the head of the snail to its bubble. */
function drawTail(r: Renderer, { paper, paperEdge }: Room): void {
  for (let layer = 0; layer < 2; layer++) {
    const color = layer ? paper : paperEdge;
    const edge = layer ? 0 : 1.5;
    r.circle(THOUGHT.x, 161, 5 + edge, color);
    r.circle(THOUGHT.x + 1, 171, 3 + edge, color);
  }
}

/** The question mark of the closed bubble: its size, and how far it sways to each side. */
export const ASKS = { size: 46, sway: 3 };
/** The closed bubble: a button with a large question mark, that sways slowly. */
function drawHint(r: Renderer, room: Room, { focus, pressed, time }: Shown): void {
  drawTail(r, room);
  const middle = drawIvory(r, HINT, 'ready', pressed?.kind === 'hint', focus?.kind === 'hint', 24);
  const ink = inkOf(r.theme, 'ready');
  r.text('?', THOUGHT.x + (r.reducedMotion ? 0 : ASKS.sway * Math.sin(time * 2.2)), middle - 10, ASKS.size, ink, LABEL);
  r.text(texts.idea, THOUGHT.x, middle + 24, SAID, ink, LABEL);
}

/** Around a thing, so that a white one is as clear as a red one. */
const EDGE = 1.6;
const thing: FlatPose = { scale: 1 };
/** The thing as it is, in its own colours, on ivory: at every level, from the hint until the right answer. */
function drawThought(r: Renderer, room: Room, { thought }: Shown, bubble: Rect): void {
  if (!thought) return;
  const { word, toy: name } = thought.thing;
  const { x, bottom, margin, alone, over, line } = THOUGHT;
  const { x: left, y: top, width, height } = bubble;
  drawTail(r, room);
  drawPaper(r, room, left, top, width, height, 18);
  const toy = TOYS[name];
  const box = boundsOf(toy);
  const size = thought.written ? over : alone;
  thing.scale = (size - 2 * EDGE) / Math.max(box.width, box.height);
  const footX = x - (box.x + box.width / 2) * thing.scale;
  const footY = top + margin + size / 2 - (box.y + box.height / 2) * thing.scale;
  thing.one = room.ink;
  for (let i = 0; i < 8; i++) drawFlatToy(r, toy, room.paints, footX + EDGE * Math.cos((i * Math.PI) / 4), footY + EDGE * Math.sin((i * Math.PI) / 4), thing);
  thing.one = undefined;
  drawFlatToy(r, toy, room.paints, footX, footY, thing);
  if (thought.written) r.text(word, x, bottom - margin - line / 2 + 1, SAID, room.ink, LABEL);
  if (thought.others) drawAgain(r, room, bubble);
}

function drawLabel(r: Renderer, room: Room, shown: Shown): void {
  const { label } = shown;
  if (!label) return;
  const { word, plain, mark, accent, age } = label;
  const at = labelPlace(shown);
  const width = textWidth(word, SAID) + 22;
  const x = Math.max(6 + width / 2, Math.min(VIEW.width - 6 - width / 2, screenX(at.x)));
  const y = screenY(at.z, at.lift);
  drawPaper(r, room, x - width / 2, y - 15, width, 33, 10);
  // The accent that was missing falls on its letter.
  const falls = mark >= 0 && age < 0.7 && !r.reducedMotion;
  r.text(falls ? plain : word, x, y, SAID, room.ink, LABEL);
  if (mark < 0) return;
  const letter = x - textWidth(plain, SAID) / 2 + mark;
  if (falls) r.text(accent, letter, y - (1 - age / 0.7) ** 2 * 40, SAID, room.paints.red.face, LABEL);
  r.circle(letter, y - 1, 12, room.paints.red.face, { stroke: 2.5 });
}

/** Every word of the round, to be read again under the garden. */
function drawWords(r: Renderer, room: Room, { state: { written } }: Shown): void {
  const paper = wordPaper(written.length);
  drawPaper(r, room, paper.x, paper.y, paper.width, paper.height, 14);
  for (let i = 0; i < written.length; i++) {
    const { x, y, size } = wordCell(i, written.length);
    r.text(written[i].word, x, y, size, room.ink, LABEL);
  }
}

/** Over the landscape and the pieces of both views. `raise`: how far the middle of the face of a piece is above the middle of the piece. */
export function renderOver(r: Renderer, shown: Shown, raise = 0): void {
  const room = roomOf(r.theme);
  const { echo, focus, pressed, state } = shown;
  const tiles = tilesOf(shown, r.reducedMotion);
  if (!shown.obstacle) {
    drawWords(r, room, shown);
    return;
  }
  drawLetters(r, room, shown, tiles, raise);
  drawLabel(r, room, shown);
  const bubble = bubbleOf(shown);
  if (bubble === HINT) drawHint(r, room, shown);
  else if (bubble) drawThought(r, room, shown, bubble);
  if (shown.star) drawStar(r, room, VIEW.width - 38, 58, r.reducedMotion ? 26 : 26 * Math.min(1, shown.passing / 0.3));
  if (echo?.kind === 'backwards') {
    const { picked } = echo;
    const [first, last] = [tiles[picked[0]], tiles[picked[picked.length - 1]]];
    const from = first.x - first.width / 2 + 4;
    const to = last.x + last.width / 2 - 2;
    const way = r.reducedMotion ? 1 : Math.min(1, echo.age / 0.8);
    drawArrow(r, room.paints.red.face, from, from + (to - from) * way, RAIL.y + RAIL.height + 1);
  }
  const ready = state.picked.length > 0 && !echo;
  drawButton(r, BUTTONS.clear, texts.clear, { dim: !ready, focused: focus?.kind === 'clear', pressed: pressed?.kind === 'clear' });
  drawButton(r, BUTTONS.go, texts.go, { tone: 'main', icon: 'go', dim: !ready, size: 22, focused: focus?.kind === 'go', pressed: pressed?.kind === 'go' });
  if (focus?.kind === 'piece') {
    const { x, y, width, height } = tiles[focus.index];
    drawFocus(r, room, x - width / 2, y - height / 2, width, height, 9);
  } else if (focus?.kind === 'thought' && bubble) {
    const { x, y, width, height } = bubble;
    drawFocus(r, room, x, y, width, height, 18);
  }
}

// The flat view ----------------------------------------------------------------------------------------------------

/** Fills `points` with a part of an ellipse, from one angle to another. */
function arc(points: number[], x: number, y: number, rx: number, ry: number, from: number, to: number): number[] {
  for (let i = 0; i <= 24; i++) {
    const angle = from + ((to - from) * i) / 24;
    points[2 * i] = x + rx * Math.cos(angle);
    points[2 * i + 1] = y + ry * Math.sin(angle);
  }
  return points;
}
const HORIZON = screenY(BOARD.back, 0);
const HILLS = [[62, 118, 30], [212, 104, 20], [322, 96, 30]].map(([x, rx, ry]) => arc([], x, HORIZON + 2, rx, ry, Math.PI, 2 * Math.PI));
/** The plate of the bear lies on the grass: from the side it would only be a line. */
const DISH = ([[17, 6.4, 1.4, 'white', 'shade'], [17, 6.4, 0, 'white', 'face'], [13, 4.6, 0, 'blue', 'face'], [10.5, 3.5, 0, 'white', 'face']] as const).map(([rx, ry, drop, paint, tone]) => ({ rx, ry, drop, paint, tone, points: [] as number[] }));

function drawDish(r: Renderer, { paints }: Room, x: number, y: number, scale: number): void {
  if (scale > 0) for (const { rx, ry, drop, paint, tone, points } of DISH) r.poly(arc(points, x, y + drop * scale, rx * scale, ry * scale, 0, 2 * Math.PI), paints[paint][tone]);
}

const BOX_EDGE = { radius: 10 };
const BOX_HOLE = { radius: 8 };
function drawTiles(r: Renderer, room: Room, shown: Shown): void {
  const { paints } = room;
  const { pieces, pressed } = shown;
  const tiles = tilesOf(shown, r.reducedMotion);
  r.rect(RAIL.x + 1, RAIL.y + 4, RAIL.width, RAIL.height, room.veil, { radius: 11 });
  r.rect(RAIL.x, RAIL.y, RAIL.width, RAIL.height, paints.walnut.face, { radius: 11 });
  r.rect(RAIL.x + 3, RAIL.y + 3, RAIL.width - 6, RAIL.height - 6, paints.walnut.shade, { radius: 9 });
  const boxes = boxRects(shown.boxes);
  for (let i = 0; i < boxes.length; i++) {
    const { x, y, width, height } = boxes[i];
    r.rect(x, y, width, height, paints.pine.face, BOX_EDGE);
    r.rect(x + FRAME, y + FRAME, width - 2 * FRAME, height - 2 * FRAME, room.ink, BOX_HOLE);
  }
  const lit = litTile(shown);
  for (let i = 0; i < pieces.length; i++) {
    const nest = trayRect(i, pieces.length);
    r.rect(nest.x + 2, nest.y + 2, nest.width - 4, nest.height - 4, room.veil, { radius: 9 });
  }
  for (let i = 0; i < pieces.length; i++) {
    const { x, y, width, height } = tiles[i];
    const { face, shade } = i === lit ? paints.yellow : paints.cream;
    const down = pressed?.kind === 'piece' && pressed.index === i ? 2 : 0;
    if (!down) r.rect(x - width / 2 + 1.5, y - height / 2 + 4, width, height, room.veil, { radius: 9 });
    r.rect(x - width / 2, y - height / 2 + down, width - 0.8, height - down, shade, { radius: 8 });
    r.rect(x - width / 2, y - height / 2 + down, width - 0.8, height - 4, face, { radius: 8 });
  }
}

export function render2d(r: Renderer, shown: Shown): void {
  const room = roomOf(r.theme);
  const { paints } = room;
  const { actors, count, glow, glowAt } = compose(shown, r.reducedMotion);
  const { obstacle, entering } = shown;
  drawTable(r);
  const horizon = HORIZON;
  const front = screenY(BOARD.front, 0);
  r.rect(0, 0, VIEW.width, horizon + 2, skyOf(skies, shown, glow));
  if (skyFor(obstacle) !== 'ink') for (let i = 0; i < HILLS.length; i++) r.poly(HILLS[i], skies.hill);
  r.rect(0, front, VIEW.width, SCENE - front, paints.wood.shade);
  r.rect(0, front, VIEW.width, 3, paints.brass.face);
  r.rect(0, horizon, VIEW.width, front - horizon, grassOf(skies, shown, glow));
  if (obstacle === 'riviere') {
    const middle = screenX((RIVER.left + RIVER.right) / 2);
    const half = ((RIVER.right - RIVER.left) / 2) * METRE * (r.reducedMotion ? 1 : entering);
    r.rect(middle - half - 4, horizon, half * 2 + 8, front - horizon, paints.pine.face);
    r.rect(middle - half, horizon, half * 2, front - horizon, paints.water.face);
    for (let i = 0; i < 5; i++) r.rect(middle - half * 0.7 + ((i * 29) % 40), horizon + 10 + ((i * 21 + (r.reducedMotion ? 0 : shown.time * 9)) % (front - horizon - 16)), 26 * (r.reducedMotion ? 1 : entering), 3, paints.white.face, { radius: 1.5 });
  } else if (obstacle === 'route') {
    r.rect(0, screenY(ROAD.back, 0), VIEW.width, screenY(ROAD.front, 0) - screenY(ROAD.back, 0), skies.road);
    for (let i = 0; i < 7; i++) r.rect(i * 52 + 6, screenY(0.06, 0) - 1.5, 26, 3, paints.white.face);
  }
  if (glow > 0) r.circle(screenX(glowAt), screenY(-0.5, 0), 44 * glow, skies.lit);
  // From the back to the front, as they stand.
  for (let z = -3; z < 1.5; z += 0.25) {
    for (let i = 0; i < count; i++) {
      const one = actors[i];
      if (one.z < z || one.z >= z + 0.25) continue;
      if (one.toy === PLATE) drawDish(r, room, screenX(one.x), screenY(one.z, one.lift), one.scale);
      else drawTurned(r, room, one.toy, screenX(one.x), screenY(one.z, one.lift), one.scale * 38, one.wide, one.tall);
    }
  }
  drawTiles(r, room, shown);
  renderOver(r, shown, 2);
}

const pose = { scale: 1, wide: 1, tall: 1 };
function drawTurned(r: Renderer, room: Room, toy: Toy, x: number, y: number, scale: number, wide: number, tall: number): void {
  if (scale <= 0) return;
  drawFlatToy(r, toy, room.paints, x, y, Object.assign(pose, { scale, wide, tall }));
}
