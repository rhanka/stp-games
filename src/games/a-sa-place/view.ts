/** What is flat in both views: the paper and its text, the marks of the places, the button. Then the flat view of the same room. */
import { mix } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { drawTable } from '../../gl/wood';
import { LEFT, outline, rounded } from '../../gl3d/toys/options';
import { createRoomOf, MARK, PAINTED, type Room } from '../../gl3d/toys/paints';
import { drawButton, drawFocus, drawPaper, drawStar } from '../../gl3d/toys/table';
import { drawFlatToy } from '../../gl3d/toys/toy';
import type { MutableVec3 } from '../../gl3d/types';
import { BANDS, FLAGS, FURNITURE, LAYER_OF, LAYERS, RUG, TOYS } from './art';
import { CLOSE, type Layout, layOut, layOutPage, LOW, PAPER, STRIP, UNDER_TASK } from './page';
import { CHECK, ROOM, screenOf, SPOT_RECTS, TABLE, TRAY, trayAt, trayRect } from './room';
import { missing, pageOf } from './rules';
import { CALL, LIGHTING, type Shown } from './scene';
import { texts } from './texts';
import { SPOTS } from './words';

const roomOf = createRoomOf();

/** The room itself: painted wood, the same by day and in the evening. */
export const TONES = {
  wall: mix(PAINTED.blue.face, PAINTED.white.face, 0.68),
  stripe: mix(PAINTED.blue.face, PAINTED.white.face, 0.6),
  floor: mix(PAINTED.pine.face, PAINTED.wood.face, 0.35),
  plank: mix(PAINTED.pine.face, PAINTED.wood.face, 0.62),
  rug: mix(PAINTED.purple.face, PAINTED.white.face, 0.42),
  middle: mix(PAINTED.purple.face, PAINTED.white.face, 0.66),
  felt: mix(PAINTED.teal.face, PAINTED.ink.face, 0.38),
  nest: mix(PAINTED.teal.face, PAINTED.ink.face, 0.54),
} as const;
const TRUE = mix(PAINTED.green.face, PAINTED.white.face, 0.62);
const GREEN = mix(PAINTED.leaf.face, PAINTED.ink.face, 0.3);
const LIT = mix(PAINTED.yellow.face, PAINTED.white.face, 0.42);
const FRAME = PAINTED.orange.face;
const LINE = PAINTED.blue.face;

/** Whether the sentence is shown as true now. */
const isRight = (shown: Shown, sentence: number, still: boolean) => (shown.passing >= 0 ? still || shown.passing >= sentence * LIGHTING : shown.right.includes(sentence));

/** Lays the text out again when it changes, or when the letters do: the font of the page may come after the first frame. */
interface Pages { readonly task: Layout | null; readonly text: Layout; readonly strip: Layout | null }
function createPages(shown: Shown): (r: Renderer) => Pages {
  let edition = -1;
  let wide = 0;
  let known: Pages;
  return (r) => {
    const now = r.measureText('Dans la chambre', 16);
    if (edition !== shown.edition || now !== wide) {
      [edition, wide] = [shown.edition, now];
      const { strip } = shown;
      known = { ...layOutPage(r, shown.task, shown.sentences, shown.under), strip: strip && layOut(r, strip.lines, [{ sentence: 1, from: strip.from, to: strip.to }], strip.low ? LOW : STRIP, strip.lines.length > 1 ? 16 : 20, 0, CLOSE) };
    }
    return known;
  };
}

function drawText(r: Renderer, room: Room, { runs, size, under }: Layout): void {
  for (let i = 0; i < under.length; i++) r.rect(under[i].x, under[i].y, under[i].width, 2.6, LINE, rounded(1.3));
  for (let i = 0; i < runs.length; i++) r.text(runs[i].text, runs[i].x, runs[i].y, size, room.ink, LEFT);
}

function drawPage(r: Renderer, room: Room, shown: Shown, { task, text: layout }: Pages): void {
  drawPaper(r, room, PAPER.x, PAPER.y, PAPER.width, PAPER.height, 12);
  if (task) {
    drawText(r, room, task);
    r.rect(PAPER.x + 10, UNDER_TASK.y + 1, PAPER.width - 20, 1.6, LINE, rounded(0.8));
  }
  const { runs, line, size } = layout;
  for (let i = 0; i < runs.length; i++) {
    const { x, y, width, sentence, last } = runs[i];
    const right = isRight(shown, sentence, r.reducedMotion);
    const lit = shown.lit.includes(sentence);
    if (right || lit) r.rect(x - 6, y - line / 2 + 1, width + (right && last ? 20 : 12), line - 2, right ? TRUE : LIT, rounded(6));
    if (sentence === shown.framed) r.rect(x - 7, y - line / 2, width + 14, line, FRAME, outline(7, 2.4));
    if (right && last) {
      const left = x + width + 3;
      r.line(left, y, left + 3, y + 4, 2.6, GREEN);
      r.line(left + 3, y + 4, left + 9, y - size * 0.3, 2.6, GREEN);
    }
  }
  drawText(r, room, layout);
}

const point: MutableVec3 = [0, 0, 0];
const flat: { x: number; y: number }[] = SPOTS.map((spot) => ({ x: SPOT_RECTS[spot].x + SPOT_RECTS[spot].width / 2, y: SPOT_RECTS[spot].y + SPOT_RECTS[spot].height / 2 }));

/** Every free spot gets the same mark: it tells where one can put, never where one should. */
function drawMarks(r: Renderer, { chosen, over, state, replay, passing }: Shown): void {
  if (chosen < 0 || replay || passing >= 0) return;
  for (let i = 0; i < SPOTS.length; i++) {
    const { x, y } = flat[i];
    if (over === SPOTS[i]) {
      const { x: left, y: top, width, height } = SPOT_RECTS[SPOTS[i]];
      r.rect(left - 3, top - 3, width + 6, height + 6, MARK.rim, outline(16, 5));
      r.rect(left - 2, top - 2, width + 4, height + 4, MARK.fill, outline(15, 3));
    } else if (!state.placed.includes(SPOTS[i])) {
      r.circle(x, y, 9.5, MARK.rim);
      r.circle(x, y, 6.5, MARK.fill);
    }
  }
}

export type DrawOver = (r: Renderer) => void;
/** Over the room, in both views. */
export function createOver(shown: Shown): DrawOver {
  const pagesOf = createPages(shown);
  return (r) => {
    const room = roomOf(r.theme);
    const { focus, state, strip, passing, replay } = shown;
    const pages = pagesOf(r);
    drawPage(r, room, shown, pages);
    drawMarks(r, shown);
    const paper = strip && !replay ? (strip.low ? LOW : STRIP) : null;
    if (paper && pages.strip) {
      drawPaper(r, room, paper.x, paper.y, paper.width, paper.height, 12);
      drawText(r, room, pages.strip);
    }
    const ready = missing(state) === 0 && passing < 0 && !replay;
    if (paper !== LOW) drawButton(r, CHECK, texts.check, { tone: 'main', dim: !ready, size: 20, focused: focus?.kind === 'check', pressed: shown.pressed?.kind === 'check' });
    if (shown.star) drawStar(r, room, 160, 291, r.reducedMotion ? 34 : 34 * Math.min(1, passing / 0.3));
    if (!focus || (focus.kind === 'check' && paper !== LOW)) return;
    const at = focus.kind === 'text' ? PAPER : focus.kind === 'check' ? LOW : focus.kind === 'spot' ? SPOT_RECTS[focus.spot] : trayRect(focus.index, shown.bodies.length);
    drawFocus(r, room, at.x, at.y, at.width, at.height, 12);
  };
}

// The flat view ----------------------------------------------------------------------------------------------------

const onScreen = (points: readonly (readonly [number, number, number])[]): number[] => points.flatMap(([x, y, z]) => screenOf(x, y, z).slice(0, 2));
interface Face { readonly points: readonly number[]; readonly color: Color }
/** The top and the front of a block, as the camera of the other view sees them. */
function facesOf(x: number, y: number, z: number, width: number, height: number, depth: number, top: Color, front: Color): Face[] {
  const [l, t, b, f] = [x - width / 2, y + height / 2, z - depth / 2, z + depth / 2];
  return [
    { points: onScreen([[l, t, b], [l + width, t, b], [l + width, t, f], [l, t, f]]), color: top },
    { points: onScreen([[l, t, f], [l + width, t, f], [l + width, t - height, f], [l, t - height, f]]), color: front },
  ];
}

const SHELL: readonly Face[] = [
  ...facesOf(0, (TABLE + TRAY.top) / 2, (TRAY.back + TRAY.front) / 2, 2 * ROOM.half + 0.3, TRAY.top - TABLE, TRAY.front - TRAY.back + 0.2, PAINTED.walnut.face, PAINTED.walnut.shade),
  ...facesOf(0, (TRAY.top + TABLE) / 2 + 0.01, (TRAY.back + TRAY.front) / 2, 2 * ROOM.half, TRAY.top - TABLE, TRAY.front - TRAY.back - 0.1, TONES.felt, TONES.felt),
  ...facesOf(0, ROOM.wall / 2, ROOM.back - 0.1, 2 * ROOM.half + 0.3, ROOM.wall + 0.2, 0.16, PAINTED.wood.face, PAINTED.wood.shade),
  ...facesOf(0, ROOM.wall / 2, ROOM.back - 0.05, 2 * ROOM.half, ROOM.wall, 0.1, PAINTED.wood.face, TONES.wall),
  ...Array.from({ length: 6 }, (_, i) => facesOf(-3.02 + i * 1.2, ROOM.wall / 2, ROOM.back - 0.04, 0.6, ROOM.wall, 0.08, TONES.stripe, TONES.stripe)[1]),
  ...facesOf(0, -0.21, (ROOM.back + ROOM.front) / 2, 2 * ROOM.half + 0.3, 0.42, ROOM.front - ROOM.back, PAINTED.walnut.face, PAINTED.walnut.face),
  ...Array.from({ length: 6 }, (_, i) => facesOf((i - 2.5) * (ROOM.half / 3), -0.02, (ROOM.back + ROOM.front) / 2, ROOM.half / 3 - 0.03, 0.04, ROOM.front - ROOM.back - 0.05, i % 2 ? TONES.floor : TONES.plank, PAINTED.wood.shade)).flat(),
  ...facesOf(0, 0.1, ROOM.back + 0.03, 2 * ROOM.half, 0.2, 0.06, PAINTED.white.face, PAINTED.cream.face),
  ...facesOf(RUG.x, 0.02, RUG.z, RUG.wide, 0.04, RUG.deep, TONES.rug, PAINTED.purple.face),
  ...BANDS.map(([x, wide]) => facesOf(RUG.x + x, 0.02, RUG.z, wide, 0.04, RUG.deep, TONES.middle, TONES.middle)[0]),
  ...FLAGS.map(({ x, y, paint }): Face => ({ points: onScreen([[x - 0.26, y, ROOM.back + 0.06], [x + 0.26, y, ROOM.back + 0.06], [x, y - 0.4, ROOM.back + 0.06]]), color: PAINTED[paint].face })),
];
/** The faces of the furniture, by layer. */
const PIECES: readonly (readonly Face[])[] = Array.from({ length: LAYERS }, (_, layer) =>
  FURNITURE.filter((one) => one.layer === layer).flatMap(({ x, y, z, width, height, depth, paint, tone }) => facesOf(x, y, z, width, height, depth, tone ?? PAINTED[paint].face, tone ? mix(tone, PAINTED.ink.face, 0.26) : PAINTED[paint].shade)));

const pose = { scale: 1, tall: 0.94 };
const drawFaces = (r: Renderer, faces: readonly Face[]) => { for (let i = 0; i < faces.length; i++) r.poly(faces[i].points, faces[i].color); };

/** How far a chosen thing is held up, and how it is happy to be at its place. */
export function liftOf({ chosen, dragging, passing, calling, time }: Shown, index: number, still: boolean): number {
  if (chosen === index && !dragging) return still ? 0.12 : 0.13 + 0.05 * Math.sin(time * 5);
  if (calling >= 0) return still ? 0.12 : 0.24 * Math.abs(Math.sin((calling / CALL) * 2 * Math.PI)) * (1 - calling / CALL / 2);
  return passing > 0 && !still ? 0.16 * Math.max(0, Math.sin(passing * 9 - index)) * Math.max(0, 1 - passing / 1.2) : 0;
}
/** Things are larger while they wait: they are chosen there. */
export const sizeAt = (z: number): number => 0.92 + 0.26 * Math.max(0, Math.min(1, (z - ROOM.front) / 0.6));

function drawThing(r: Renderer, room: Room, shown: Shown, index: number): void {
  const { x, y, z } = shown.bodies[index];
  const lift = liftOf(shown, index, r.reducedMotion);
  screenOf(x + 0.5, y, z, point);
  const right = point[0];
  screenOf(x - 0.5, y, z, point);
  pose.scale = (right - point[0]) * sizeAt(z);
  const foot = point[1];
  const middle = (right + point[0]) / 2;
  if (lift < 0.05 && !shown.dragging) r.rect(middle - pose.scale * 0.36, foot - 4, pose.scale * 0.78, 8, room.veil, rounded(4));
  drawFlatToy(r, TOYS[pageOf(shown.state).things[index]], room.paints, middle, foot - lift * 40, pose);
}

/** After which layer a thing is drawn: with its spot, unless it is on its way. */
function layerOf({ bodies, state, chosen, dragging, replay }: Shown, index: number): number {
  const spot = state.placed[index];
  return bodies[index].t < 0.75 || replay || !spot || (dragging && chosen === index) ? LAYERS : LAYER_OF[spot];
}

export function createView2D(shown: Shown): DrawOver {
  const over = createOver(shown);
  return (r) => {
    const room = roomOf(r.theme);
    const { bodies, gone } = shown;
    drawTable(r);
    drawFaces(r, SHELL);
    for (let i = 0; i < bodies.length; i++) {
      screenOf(...trayAt(i, bodies.length), point);
      r.rect(point[0] - 30, point[1] - 9, 60, 18, TONES.nest, rounded(9));
    }
    for (let layer = 0; layer <= LAYERS; layer++) {
      if (layer < LAYERS) drawFaces(r, PIECES[layer]);
      for (let i = 0; i < bodies.length; i++) if (!gone[i] && layerOf(shown, i) === layer) drawThing(r, room, shown, i);
    }
    over(r);
  };
}
