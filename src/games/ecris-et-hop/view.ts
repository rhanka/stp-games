/** What is flat in both views: the letters, the words, the thoughts of the snail and the buttons. Then the flat view. */
import { mix } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { createRoomOf, PAINTED, type Room } from '../../gl3d/toys/paints';
import { drawButton, drawFlatPlanks, drawFocus, drawPaper, drawStar } from '../../gl3d/toys/table';
import { drawFlatToy } from '../../gl3d/toys/toy';
import { PLATE } from './art';
import { wordCell, wordPaper } from './garden';
import { BUTTONS, METRE, RAIL, SAID, SCENE, screenX, screenY, textWidth, trayRect, VIEW } from './layout';
import { BOARD, compose, FRONT, labelPlace, RIVER, ROAD, type Shown, SKIES, type Tile } from './stage';
import { texts } from './texts';

const NIGHTS = 8;
export interface Skies { readonly day: Color; readonly rain: Color; /** From the dark to the light of a lamp. */ readonly night: readonly Color[]; readonly hill: Color; readonly grass: Color; readonly nightGrass: readonly Color[]; readonly road: Color }
const steps = (from: Color, to: Color) => Array.from({ length: NIGHTS + 1 }, (_, i) => mix(from, to, i / NIGHTS));
/** Colours of the landscape: painted wood, the same by day and in the evening. */
export function createSkies({ paints }: Pick<Room, 'paints'>): Skies {
  const day = mix(mix(paints.water.face, paints.blue.face, 0.25), paints.white.face, 0.42);
  const night = mix(paints.ink.face, paints.blue.face, 0.26);
  const grass = mix(paints.green.face, paints.leaf.face, 0.35);
  return {
    day,
    rain: mix(mix(paints.blue.face, paints.grey.face, 0.6), paints.white.face, 0.3),
    night: steps(night, mix(paints.ink.face, paints.blue.face, 0.62)),
    hill: mix(paints.leaf.face, day, 0.4),
    grass,
    nightGrass: steps(mix(grass, night, 0.66), mix(grass, night, 0.22)),
    road: mix(paints.grey.face, paints.ink.face, 0.35),
  };
}
export const skyOf = (skies: Skies, { obstacle }: Shown, glow: number): Color => {
  const sky = obstacle ? SKIES[obstacle] : 'blue';
  return sky === 'ink' ? skies.night[Math.round(glow * NIGHTS)] : sky === 'grey' ? skies.rain : skies.day;
};
export const grassOf = ({ grass, nightGrass }: Skies, { obstacle }: Shown, glow: number): Color => (obstacle === 'nuit' ? nightGrass[Math.round(glow * NIGHTS)] : grass);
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
    r.text(pieces[i], x, y - raise, 22 + 4 * set, room.ink, { weight: 'bold' });
  }
}

function drawThought(r: Renderer, room: Room, { outline, obstacle, used, entering }: Shown): void {
  if (outline.length === 0 || !obstacle || used || entering < 1) return;
  const width = 18 + outline.length * 62;
  const x = 8;
  drawPaper(r, room, x, 26, width, 76, 20);
  r.circle(screenX(FRONT) - 8, 114, 6, room.paper);
  r.circle(screenX(FRONT) + 1, 129, 4.4, room.paper);
  r.circle(screenX(FRONT) + 9, 142, 3.4, room.paper);
  for (let i = 0; i < outline.length; i++) drawFlatToy(r, outline[i], room.paints, x + 40 + i * 62, 94, { scale: 32, one: room.quietInk });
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
  r.text(falls ? plain : word, x, y, SAID, room.ink, { weight: 'bold' });
  if (mark < 0) return;
  const letter = x - textWidth(plain, SAID) / 2 + mark;
  if (falls) r.text(accent, letter, y - (1 - age / 0.7) ** 2 * 40, SAID, room.paints.red.face, { weight: 'bold' });
  r.circle(letter, y - 1, 12, room.paints.red.face, { stroke: 2.5 });
}

/** Every word of the round, to be read again under the garden. */
function drawWords(r: Renderer, room: Room, { state: { written } }: Shown): void {
  const paper = wordPaper(written.length);
  drawPaper(r, room, paper.x, paper.y, paper.width, paper.height, 14);
  for (let i = 0; i < written.length; i++) {
    const { x, y, size } = wordCell(i, written.length);
    r.text(written[i].word, x, y, size, room.ink, { weight: 'bold' });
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
  drawThought(r, room, shown);
  drawLabel(r, room, shown);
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
  drawButton(r, room, BUTTONS.clear, texts.clear, { dim: !ready, focused: focus?.kind === 'clear', pressed: pressed?.kind === 'clear' });
  drawButton(r, room, BUTTONS.go, texts.go, { tone: 'main', icon: 'go', dim: !ready, size: 22, focused: focus?.kind === 'go', pressed: pressed?.kind === 'go' });
  if (focus?.kind === 'piece') {
    const { x, y, width, height } = tiles[focus.index];
    drawFocus(r, room, x - width / 2, y - height / 2, width, height, 9);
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

function drawTiles(r: Renderer, room: Room, shown: Shown): void {
  const { paints } = room;
  const { pieces, pressed } = shown;
  const tiles = tilesOf(shown, r.reducedMotion);
  r.rect(RAIL.x + 1, RAIL.y + 4, RAIL.width, RAIL.height, room.veil, { radius: 11 });
  r.rect(RAIL.x, RAIL.y, RAIL.width, RAIL.height, paints.walnut.face, { radius: 11 });
  r.rect(RAIL.x + 3, RAIL.y + 3, RAIL.width - 6, RAIL.height - 6, paints.walnut.shade, { radius: 9 });
  if (onRail(shown).length === 0) for (let i = 0; i < 3; i++) r.rect(RAIL.x + 8 + i * 100, RAIL.y + 7, 96, RAIL.height - 14, paints.wood.shade, { radius: 8, stroke: 2 });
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
  const { actors, count, glow } = compose(shown, r.reducedMotion);
  const { obstacle, entering } = shown;
  r.clear(room.planks[0]);
  drawFlatPlanks(r, room);
  const horizon = HORIZON;
  const front = screenY(BOARD.front, 0);
  r.rect(0, 0, VIEW.width, horizon + 2, skyOf(skies, shown, glow));
  if (obstacle !== 'nuit') for (let i = 0; i < HILLS.length; i++) r.poly(HILLS[i], skies.hill);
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
  if (glow > 0) r.circle(screenX(-0.4), screenY(-0.5, 0), 44 * glow, mix(skies.nightGrass[NIGHTS], paints.yellow.face, 0.5));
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
function drawTurned(r: Renderer, room: Room, toy: Parameters<typeof drawFlatToy>[1], x: number, y: number, scale: number, wide: number, tall: number): void {
  if (scale <= 0) return;
  pose.scale = scale;
  pose.wide = wide;
  pose.tall = tall;
  drawFlatToy(r, toy, room.paints, x, y, pose);
}
