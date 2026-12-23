/**
 * The same round with thick cards in a tray, on the table of the board games. The view reads the phases of the cards and shows how they go
 * from one to the next: it decides nothing. A card is given to the renderer with its face from the moment it starts to turn, until it has
 * turned back: before and after, nothing in the scene says what it is.
 */
import type { InputEvent } from '../../core/contract';
import type { Color, Renderer, Theme } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { type BoardSize, createSeatedCamera, drawTable, TABLE_TOP } from '../../gl3d/board/board';
import { type BoardStep, seenStep } from '../../gl3d/board/keys';
import { type SeatColors, createArc, createHelp, seatColors } from '../../gl3d/board/seat';
import { WIDE, drawAround, lookAround } from '../../gl3d/cards/around';
import { type CardPose, type Cast, createCast, createPose, drawCard, drawMark } from '../../gl3d/cards/card';
import { type CardMotion, createMotion } from '../../gl3d/cards/motion';
import { cardAt, groundAt } from '../../gl3d/cards/pick';
import type { Orbit } from '../../gl3d/orbit';
import { project } from '../../gl3d/picking';
import { WOODS, drawThings } from '../../gl3d/places/table';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { drawBox, drawHidden, drawOpen, drawWon, shapeOf } from './cards3d';
import type { BoardLayout, CardPhase, CardRect, MemoryState } from './rules';

/** Under the line of the score, with room for the arc and the help under the tray, over the message. The page can leave more room on both sides. */
export const AREA = { x: 0, y: 66, width: 360, height: 375 };
const BESIDE = 3;
const HELP_Y = 484;
const PITCH = (54 * Math.PI) / 180;
const CONVERGE = 0.74;
/** Width of a card in metres, for the number of columns and of rows: the tray is as large as a board of the other games. */
const widthFor = (columns: number, rows: number) => Math.min(8 / (columns * PITCH_X), 10.4 / (rows * PITCH_Z));
/** From one card to the next, in widths. */
const PITCH_X = 1.13;
const PITCH_Z = 1.42;

/** Of a card in the air: how high, in widths, how much larger, and how it leans towards the eye. A small card grows more. */
const FLOAT_HEIGHT = 0.44;
const FLOAT_TILT = 0.42;
const FLOAT_SCALE: Readonly<Record<number, number>> = { 12: 1.12, 16: 1.18, 24: 1.3 };
/** It comes a little towards the middle, so that its edge stays on the screen, under the line of the score. */
const INWARD = { x: 0.94, z: 0.88 };

/** For each metre of its height it comes this much towards the eye: it is seen over its own place, and hides no other card behind it. */
const TOWARDS = 1.05 / Math.tan(PITCH);

/** Seconds. */
const OPENING = 0.42;
/** After a touch, the face shows from here on: the card is upright, half way of its turn. */
export const SHOWS_AT = OPENING / 2;
/** Two cards that differ stay in the air, then lie down open in their place, so that the eye keeps the face and the place together. */
const LIES_AT = 1.55;
const LYING = 0.32;
const TURNING_BACK = 0.52;
/** The same for the first of two cards that turn back. */
export const HIDES_AT = TURNING_BACK / 2;
const ONE_AFTER_THE_OTHER = 0.16;
/** A pair: a moment to see that both are the same, a jump, and home. */
const SEEN = 0.16;
const JUMPING = 0.24;
const HOME = 0.5;
const SEALING = 0.22;
const SPARKLING = 0.6;
const DEALING = 0.4;
const DEAL_STEP = 0.032;
const WAVE_STEP = 0.055;
const WAVE = 0.42;
/** How fast a card in the air turns with the eye, per second. */
const FACING = 9;

const CLOTH: Color = [0.4, 0.16, 0.2, 1];
const SPARK: Color = [1, 0.78, 0.36, 1];
const SPARKS = 11;
const CURSOR_OUT = [0.075, 0.05, -0.01] as const;

/** What the view reads of the round. */
export interface Table {
  readonly state: MemoryState;
  readonly cursor: number;
  /** The keyboard or a mouse points at a card. */
  readonly cursorShown: boolean;
  /** Before the first card: the view says that it turns. */
  readonly showsHelp: boolean;
}

export interface View3D {
  readonly camera: Orbit;
  /** Something is still seen moving. */
  readonly busy: boolean;
  step(across: number, down: number): BoardStep;
  /** The card meant by a touch, or -1. */
  cardAt(x: number, y: number): number;
  /** The middle of a card, as it is seen now. */
  centre(index: number): { x: number; y: number };
  /** True when the event turned the view: the game ignores it. */
  input(event: InputEvent): boolean;
  settle(): void;
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D): void;
  drawOver(r: Renderer): void;
}

interface Shown {
  phase: CardPhase;
  motion: CardMotion;
  /** Its place in the tray, on its back and on its face. */
  closed: CardPose;
  open: CardPose;
  /** It has come over its place: before, a finger there meets nothing. */
  dealt: boolean;
  /** Its face may be seen now. */
  known: boolean;
  /** 1 when it turns with the eye. */
  faces: boolean;
  facing: number;
  /** Seconds since the pair is home, or before that when negative. `null`: no pair. */
  sealed: number | null;
  /** The same for its sparks. */
  sparks: number | null;
  /** Where it is drawn. */
  pose: CardPose;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** Always the same number from -1 to 1 for the same card. */
const wobble = (index: number, seed: number) => Math.sin((index + 1) * 12.9898 + seed * 78.233);

export function createView3D(table: Table, layout: BoardLayout, view: { width: number; height: number }): View3D {
  const { cards: rects, cols, rows } = layout;
  const count = rects.length;
  const wide = widthFor(cols, rows);
  const shape = shapeOf(wide);
  const size: BoardSize = { columns: cols * PITCH_X * wide, rows: rows * PITCH_Z * wide };
  const flatScale = rects[0].width / wide;
  const [flatX, flatY] = [view.width / 2, rects[0].y + (rects[count - 1].y + rects[count - 1].height - rects[0].y) / 2];
  const last = rects[count - 1];
  const flatSize: BoardSize = {
    columns: (last.x + last.width - rects[0].x) / flatScale + (PITCH_X - 1) * wide, rows: (last.y + last.height - rects[0].y) / flatScale + (PITCH_X - 1) * wide,
  };
  const camera = createSeatedCamera(view, size, {
    fit: AREA, pitch: PITCH, converge: CONVERGE, tallest: 0.3, flat: { scale: flatScale, x: flatX, y: flatY }, arrives: true,
  });
  const arc = createArc(camera, size);
  const help = createHelp('Glisse la table pour tourner autour.', HELP_Y);
  const point: MutableVec3 = [0, 0, 0];
  const spark: [number, number, number, number] = [...SPARK];
  const mark = createPose();
  const lying = shape.thickness / 2;
  let theme: Theme | null = null;
  let colors: SeatColors;
  let cast: Cast;
  let freeX = 0;
  let freeWidth = view.width;
  /** The table shows on both sides of the tray. */
  let isWide = false;
  /** The wave of the end has been sent. */
  let waved = false;

  const shown = rects.map(({ index, col, row }): Shown => {
    const x = (col - (cols - 1) / 2) * PITCH_X * wide;
    const z = (row - (rows - 1) / 2) * PITCH_Z * wide;
    const open = createPose({ x, y: lying, z, spin: 0.018 * wobble(index, 1) });
    const closed = { ...open, turn: Math.PI };
    // From one pile in the middle of the tray, the top first.
    const pile = createPose({ y: lying + (count - 1 - index) * shape.thickness, spin: 0.05 * wobble(index, 2), turn: Math.PI });
    const motion = createMotion(shape, pile);
    motion.go({ to: closed, time: DEALING, after: 0.12 + index * DEAL_STEP, arc: 0.35 * wide, ease: 'soft' });
    return { phase: 'hidden', motion, closed, open, dealt: false, known: false, faces: false, facing: 0, sealed: null, sparks: null, pose: createPose(pile) };
  });

  const inAir = ({ open }: Shown, height = FLOAT_HEIGHT): CardPose => {
    const larger = FLOAT_SCALE[count] ?? 1.2;
    return { ...open, x: open.x * INWARD.x, y: height * wide + 0.5 * shape.length * Math.sin(FLOAT_TILT) * larger, z: open.z * INWARD.z, spin: 0, tilt: FLOAT_TILT, wide: larger, long: larger };
  };
  const open = (card: Shown) => {
    card.known = card.faces = true;
    card.motion.go({ to: inAir(card), time: OPENING, ease: 'soft', arc: 0.12 * wide });
  };
  const layDown = (card: Shown, after: number) => card.motion.then({ to: card.open, time: LYING, after, ease: 'soft' });
  const turnBack = (card: Shown, after: number) => {
    card.faces = false;
    card.motion.go({ to: card.closed, time: TURNING_BACK, after, arc: 0.12 * wide, ease: 'soft' });
  };
  const celebrate = (card: Shown, wasHidden: boolean) => {
    if (wasHidden) open(card);
    else card.motion.go();
    const wait = SEEN + (wasHidden ? 0 : OPENING);
    const home = { ...card.open, spin: card.open.spin + 2 * Math.PI };
    card.motion.then({ to: inAir(card, FLOAT_HEIGHT + 0.28), time: JUMPING, after: wait });
    card.motion.then({ to: home, time: HOME, ease: 'soft' });
    // The same place, without the whole turn.
    card.motion.then({ to: card.open, time: 0 });
    const lands = OPENING + SEEN + JUMPING + HOME;
    card.sealed = -lands;
    card.sparks = -lands + HOME + 0.06;
  };

  /** Follows the phases of the round. Called before anything is shown or touched. */
  const follow = () => {
    const { cards, phase, firstIndex, secondIndex } = table.state;
    let back = 0;
    for (let i = 0; i < count; i++) {
      const card = shown[i];
      const before = card.phase;
      const next = cards[i].phase;
      if (before === next) continue;
      card.phase = next;
      if (next === 'revealed') open(card);
      else if (next === 'matched') celebrate(card, before === 'hidden');
      else turnBack(card, ONE_AFTER_THE_OTHER * back++);
      if (next === 'revealed' && phase === 'resolving' && i === secondIndex && firstIndex !== null) {
        layDown(card, LIES_AT - OPENING);
        layDown(shown[firstIndex], LIES_AT);
      }
    }
  };

  const settleCard = (card: Shown) => {
    card.motion.settle();
    card.dealt = true;
    card.facing = card.faces ? 1 : 0;
    if (card.phase === 'hidden') card.known = card.faces = false;
    if (card.phase === 'matched') card.faces = false;
    if (!card.faces) card.facing = 0;
    if (card.sealed !== null) card.sealed = SEALING;
    card.sparks = null;
  };
  const isBusy = () => {
    follow();
    return shown.some(({ motion, sealed, sparks, phase, faces }) =>
      (motion.busy && !(phase === 'revealed' && faces)) || (sealed !== null && sealed < SEALING) || sparks !== null);
  };

  /** Where a card is drawn now: with the eye when it is in the air, and on its 2D drawing when the scene is flat. */
  const place = (card: Shown, index: number) => {
    const { pose, motion, facing } = card;
    Object.assign(pose, motion.pose);
    const { yaw } = camera.camera.pose;
    pose.spin += facing * Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const nearer = facing * TOWARDS * (pose.y - lying);
    pose.x += nearer * Math.sin(yaw);
    pose.z += nearer * Math.cos(yaw);
    flatten(pose, rects[index]);
  };
  /** Lays a pose down on the 2D drawing of its card, as far as the scene is flat. */
  const flatten = (pose: CardPose, rect: CardRect) => {
    const { depth } = camera;
    if (depth === 1) return;
    const flat = 1 - depth;
    const to = (from: number, goal: number) => from + (goal - from) * flat;
    pose.x = to(pose.x, (rect.x + rect.width / 2 - flatX) / flatScale);
    pose.z = to(pose.z, (rect.y + rect.height / 2 - flatY) / flatScale);
    pose.y = to(pose.y, lying);
    pose.spin *= depth;
    pose.tilt *= depth;
    pose.wide = to(pose.wide, 1);
    pose.long = to(pose.long, rect.height / flatScale / shape.length);
  };
  /** What a touch meets: a hidden card in its place, even while it still turns back, the others as they are drawn. */
  const touched = (index: number) => {
    const card = shown[index];
    return card.phase === 'hidden' ? card.closed : card.pose;
  };
  const isFlat = () => camera.shown.peek() === '2d';
  const refresh = () => {
    follow();
    for (let i = 0; i < count; i++) place(shown[i], i);
  };

  /** The card of a place, or -1 while the place is still empty. */
  const dealtAt = (index: number) => (shown[index].dealt || shown[index].phase !== 'hidden' ? index : -1);
  const pick = (x: number, y: number): number => {
    refresh();
    const seen = cardAt(camera, shape, count, touched, x, y);
    if (seen >= 0) return dealtAt(seen);
    // Between two cards, or on the edge of one: the nearest.
    if (!groundAt(camera, x, y, lying, point)) return -1;
    const col = Math.floor(point[0] / (PITCH_X * wide) + cols / 2);
    const row = Math.floor(point[2] / (PITCH_Z * wide) + rows / 2);
    return col >= 0 && col < cols && row >= 0 && row < rows ? dealtAt(row * cols + col) : -1;
  };
  /** A drag from here turns the view: nothing would answer a tap. */
  const isFree = (x: number, y: number): boolean => {
    const index = pick(x, y);
    const { cards, phase } = table.state;
    return index < 0 || cards[index].phase !== 'hidden' || phase === 'resolving' || phase === 'finished';
  };

  const drawTray = (r3: Renderer3D) => {
    const { rim } = camera;
    const high = 0.13;
    r3.material('varnish', 5);
    r3.box(0, (TABLE_TOP - 0.05) / 2, 0, size.columns + 2 * rim, -TABLE_TOP - 0.05, size.rows + 2 * rim, WOODS.frame, 0.05);
    for (const end of [-1, 1]) {
      r3.material('varnish', 7 + end);
      r3.box(0, (high - 0.2) / 2, end * (size.rows + rim) / 2, size.columns + 2 * rim, high + 0.2, rim, WOODS.frame, 0.06);
      r3.box(end * (size.columns + rim) / 2, (high - 0.2) / 2, 0, rim, high + 0.2, size.rows + 2 * rim, WOODS.frame, 0.06);
      r3.material('brass');
      r3.box(0, high, end * (size.rows + rim) / 2, size.columns + rim + 0.04, 0.012, 0.045, WOODS.brass);
      r3.box(end * (size.columns + rim) / 2, high, 0, 0.045, 0.012, size.rows + rim, WOODS.brass);
    }
    r3.material('felt', 3);
    r3.box(0, -0.05, 0, size.columns, 0.1, size.rows, CLOTH, 0);
  };

  const drawCursor = (r3: Renderer3D) => {
    if (!table.cursorShown || table.state.phase === 'finished') return;
    Object.assign(mark, shown[table.cursor].closed);
    flatten(mark, rects[table.cursor]);
    r3.push();
    r3.material('enamel');
    drawMark(r3, shape, mark, CURSOR_OUT[0] * wide, 0.03, WOODS.ebony);
    r3.glow(0.45);
    drawMark(r3, shape, mark, CURSOR_OUT[1] * wide, 0.05, WOODS.boxwood);
    r3.glow(0);
    r3.material('felt', 3);
    // Seen when the card is in the air: the place is empty.
    drawMark(r3, shape, mark, CURSOR_OUT[2] * wide, 0.054, CLOTH);
    r3.pop();
  };

  const drawSparks = (r3: Renderer3D, { sparks, pose }: Shown, index: number) => {
    if (sparks === null || sparks <= 0) return;
    const t = sparks / SPARKLING;
    const out = 1 - (1 - t) ** 3;
    spark[3] = 1 * (1 - t) ** 1.5;
    for (let i = 0; i < SPARKS; i++) {
      const angle = ((i + 0.5 * wobble(index + i, 3)) * 2 * Math.PI) / SPARKS;
      const far = wide * (0.5 + (0.55 + 0.2 * wobble(i, index)) * out);
      r3.halo(pose.x + Math.cos(angle) * far, pose.y + wide * (0.75 * out - 0.7 * t * t), pose.z + Math.sin(angle) * far, wide * (0.24 - 0.12 * t), spark);
    }
  };

  return {
    camera,
    get busy() { return !isFlat() && isBusy(); },
    step: (across, down) => seenStep(size, camera.camera.pose.yaw, across, down),
    cardAt: pick,
    centre(index) {
      refresh();
      const { x, y, z } = touched(index);
      project(camera, x, y, z, point);
      return { x: point[0], y: point[1] };
    },
    input: (event) => camera.input(event, isFree),
    settle() {
      follow();
      shown.forEach(settleCard);
    },
    update(dt, reducedMotion) {
      follow();
      let landed = true;
      for (let i = 0; i < count; i++) {
        const card = shown[i];
        if (reducedMotion) settleCard(card);
        card.motion.update(dt);
        const { pose } = card.motion;
        card.dealt ||= Math.hypot(pose.x - card.closed.x, pose.z - card.closed.z) < wide / 2;
        // It turns with the eye while it is held in the air, and lies as its place asks.
        if (card.phase === 'revealed') card.faces = pose.tilt > 0.05 || pose.turn > 0;
        else card.faces = card.phase === 'matched' && card.sealed !== null && card.sealed < -HOME;
        const goal = card.faces ? 1 : 0;
        card.facing += (goal - card.facing) * (1 - Math.exp(-FACING * dt));
        if (Math.abs(goal - card.facing) < 1e-3) card.facing = goal;
        if (card.phase === 'hidden' && !card.motion.busy) card.known = false;
        if (card.sealed !== null) card.sealed = Math.min(SEALING, card.sealed + dt);
        if (card.sparks !== null && (card.sparks += dt) >= SPARKLING) card.sparks = null;
        landed &&= card.phase === 'matched' && !card.motion.busy;
      }
      if (landed && !waved) {
        waved = true;
        if (!reducedMotion) {
          rects.forEach(({ row, col }, i) => {
            const card = shown[i];
            const after = (rows - 1 - row + col) * WAVE_STEP;
            card.motion.go({ to: card.open, time: WAVE, after, arc: 0.42 * wide });
            card.sparks = -after - 0.1;
          });
        }
      }
      if (dt > 0 || !camera.still) camera.update(dt, reducedMotion);
      arc.update(dt, reducedMotion);
      if (!isFlat()) help.update(dt);
    },
    draw(r3) {
      const { free } = r3;
      if (free.x !== freeX || free.width !== freeWidth) {
        [freeX, freeWidth] = [free.x, free.width];
        const left = Math.min(0, free.x + BESIDE);
        camera.fitTo({ ...AREA, x: left, width: Math.max(view.width, free.x + free.width - BESIDE) - left });
        isWide = free.width / 2 / camera.base.pose.scale > WIDE;
        theme = null;
      }
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = seatColors(theme, camera, size, view.width);
        const { stage, ...look } = isWide ? lookAround(colors.look) : colors.look;
        // A card in the air goes higher than a piece of a board game.
        cast = createCast({ ...look, set: `paires-${count}`, stage: { min: stage!.min, max: [stage!.max[0], 3.4, stage!.max[2]] } });
      }
      // Told by the renderer only: not even the first frame shows a movement.
      if (r3.reducedMotion) {
        follow();
        shown.forEach(settleCard);
        camera.update(0, true);
      }
      refresh();
      r3.begin(camera, cast.look);
      // The rows of the 2D cards are further from each other: the tray keeps them inside. At rest it is scenery, outside any group.
      if (camera.depth === 1) r3.still('tray', bake, drawTray);
      else {
        const flat = 1 - camera.depth;
        r3.push();
        r3.scale(1 + (flatSize.columns / size.columns - 1) * flat, 1, 1 + (flatSize.rows / size.rows - 1) * flat);
        r3.still('tray', bake, drawTray);
        r3.pop();
      }
      drawTable(r3, camera, size, (inner, back) => inner.still('things', bake, (model) => (isWide ? drawAround(model, drawBox) : drawThings(model, back)), `${isWide} ${r3.theme.dark}`));
      arc.draw(r3, colors);
      drawCursor(r3);
      const discs = r3.level === 'low' || r3.level === 'plain';
      for (let i = 0; i < count; i++) {
        const card = shown[i];
        const { pose } = card;
        const faceId = card.known ? table.state.cards[i].faceId : '';
        const name = faceId ? `face:${faceId}` : 'hidden';
        cast.add(name, pose);
        drawCard(r3, name, pose, (model) => (faceId ? drawOpen(model, shape, faceId) : drawHidden(model, shape)));
        if (card.sealed !== null && card.sealed > 0) {
          drawCard(r3, 'won', pose, (model) => drawWon(model, shape), 0.35 * (1 - clamp(card.sealed / SEALING)));
        }
        drawSparks(r3, card, i);
        if (discs) r3.shadow(pose.x + 0.3 * pose.y, 0.003, pose.z + 0.25 * pose.y, shape.width * pose.wide * 1.25, shape.length * pose.long * 1.2);
      }
      cast.end();
    },
    drawOver(r) {
      const opacity = 1 - camera.ink;
      if (opacity <= 0 || !table.showsHelp || camera.turned) return;
      if (opacity < 1) r.opacity(opacity);
      help.draw(r, opacity);
      if (opacity < 1) r.opacity(1);
    },
  };
}
