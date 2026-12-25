/**
 * 3D salon view of Cinq fois cinq: green baize under a warm lamp, walnut rail, real linen cards,
 * 25 thin gold squares, 10 bevelled brass plates, pack stack, large hand card, and smooth slide/turn/lift motion.
 * Reuses src/gl3d/cards/* and src/patience/realCards3d.ts directly.
 */
import type { GameShape, InputEvent } from '../../core/contract';
import { hex, mix, withAlpha } from '../../gl/color';
import { readable } from '../../gl/readable';
import type { Renderer, TextOptions, Theme } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { type BoardSize, createSeatedCamera } from '../../gl3d/board/camera';
import { type BoardStep, seenStep } from '../../gl3d/board/keys';
import { type CardPose, type Cast, createCast, createPose, drawCard, pushCard } from '../../gl3d/cards/card';
import { type CardMotion, createMotion } from '../../gl3d/cards/motion';
import { cardAt, groundAt } from '../../gl3d/cards/pick';
import { type Printed, prints } from '../../gl3d/cards/print';
import { project } from '../../gl3d/picking';
import type { Area, MutableVec3, Renderer3D } from '../../gl3d/types';
import { type Card, rankOf, suitOf } from '../../patience/cards';
import { rankLabel } from '../../patience/names';
import {
  drawBlank, drawCloth, drawHidden, drawInk, drawOpen, drawPack, drawShade, drawTurning,
  REAL_SHAPE, underLamp,
} from '../../patience/realCards3d';
import { RANKS } from '../../patience/realFaces';
import { LIGHTS, SALON } from '../../patience/salon';
import type { Layout } from './layout';
import {
  CELLS, colOf, currentCard, GRID, LEVEL_CONFIG, type LinePreview, linePreview,
  previewCards, remainingCount, rowOf, scoreAllLines, type State, totalScore,
} from './rules';
import { texts } from './texts';
import { cardTiltOf, cardWaveLift, drawButtons2D, drawSummaryTable, type View2DState } from './view2d';

const GOLD = SALON.mark;
const BRASS = hex(0xc99c41);
const BRASS_DARK = hex(0x6e4d17);
const HINT_GLOW = hex(0x54d39c);
const FOCUS_LINE = hex(0xfff4d4);
const BRASS_INK = hex(0x1c1208);
const BRASS_MUTED = hex(0x3d2809);
const IVORY = SALON.card.paper;
const SHADOW_SOFT = withAlpha(hex(0x040907), 0.35);

const TXT_CENTER_BOLD: TextOptions = { align: 'center', baseline: 'middle', weight: 'bold' };
const TXT_CENTER_LABEL: TextOptions = { align: 'center', baseline: 'middle', weight: 'label' };
const TXT_LEFT_LABEL: TextOptions = { align: 'left', baseline: 'middle', weight: 'label' };

const [DAY_MOOD, EVENING_MOOD] = [underLamp(LIGHTS.day), underLamp(LIGHTS.evening)];

/** World layout constants in metres (one card is 1.0 x 1.458 m). */
const CARD_W = REAL_SHAPE.width;
const CARD_L = REAL_SHAPE.length;
const THICK = REAL_SHAPE.thickness;
const STEP_X = 1.12;
const STEP_Z = 1.56;
const PLATE_W = 1.18;
const PLATE_L = 0.68;
const GRID_LEFT = -2.24;
const GRID_TOP = -3.12;
const ROW_PLATE_X = GRID_LEFT + 4 * STEP_X + 0.5 + 0.14 + PLATE_W / 2;
const COL_PLATE_Z = GRID_TOP + 4 * STEP_Z + CARD_L / 2 + 0.14 + PLATE_L / 2;

const PACK_POS = { x: -4.15, z: -1.1 };
const HAND_POS = { x: -4.15, z: 1.1 };
const PREV_POS = [
  { x: -4.15, z: 2.8 },
  { x: -3.2, z: 2.8 },
  { x: -2.25, z: 2.8 },
] as const;

const BOARD_SIZE: BoardSize = { columns: 9.8, rows: 9.2 };
const UPRIGHT_AREA: Area = { x: 0, y: 2, width: 360, height: 430 };

const gridWorldX = (col: number) => GRID_LEFT + col * STEP_X;
const gridWorldZ = (row: number) => GRID_TOP + row * STEP_Z;

/** Lazy gold slot outline so importing this module in Node does not build meshes. */
let cachedSlotFrame: readonly Printed[] | null = null;
const getSlotFrame = (): readonly Printed[] => (cachedSlotFrame ??= prints(null, RANKS, 48, CARD_W, (pen) => {
  pen.rect(-23.5, -34.5, 47, 69, GOLD, { radius: 3.4, stroke: 1.2 });
}));

interface SlotMotion {
  card: Card;
  motion: CardMotion;
  pose: CardPose;
}

export interface View3D {
  readonly camera: ReturnType<typeof createSeatedCamera>;
  readonly busy: boolean;
  step(across: number, down: number): BoardStep;
  fit(shape: Pick<GameShape, 'width' | 'height' | 'wide'>, layout: Layout): void;
  field(): number[];
  squareAtScreen(x: number, y: number): number;
  isHandAtScreen(x: number, y: number): boolean;
  input(event: InputEvent, isFree: (x: number, y: number) => boolean): boolean;
  update(dt: number, reducedMotion: boolean, state: State): void;
  draw(r3: Renderer3D, view: View2DState): void;
  drawOver(r: Renderer, layout: Layout, view: View2DState): void;
}

export function createView3D(id: string): View3D {
  const flat = { scale: 48, x: 180, y: 240 };
  const camera = createSeatedCamera(
    { width: 360, height: 486 },
    BOARD_SIZE,
    { fit: UPRIGHT_AREA, pitch: (54 * Math.PI) / 180, converge: 0.94, tallest: 0.65, flat, arrives: true },
  );
  const pt: MutableVec3 = [0, 0, 0];
  let theme: Theme | null = null;
  let cast: Cast | null = null;
  let calm = false;
  let lastGrid: readonly number[] = [];
  const slots: (SlotMotion | null)[] = Array.from({ length: CELLS }, () => null);
  const handPose = createPose({ x: HAND_POS.x, y: 0.28, z: HAND_POS.z, tilt: 0.22, wide: 1.12, long: 1.12 });
  const prevPoses: CardPose[] = PREV_POS.map((p) => createPose({ x: p.x, y: 0.08, z: p.z, wide: 0.72, long: 0.72, tilt: 0.06 }));
  const packPose = createPose({ x: PACK_POS.x, y: 0.14, z: PACK_POS.z, turn: Math.PI });
  const packBasePose = createPose({ x: PACK_POS.x, y: THICK / 2, z: PACK_POS.z, turn: Math.PI });
  const markPose = createPose();

  const syncCards = (state: State, forceSettle: boolean) => {
    for (let sq = 0; sq < CELLS; sq++) {
      const card = state.grid[sq];
      const cur = slots[sq];
      if (card < 0) {
        slots[sq] = null;
        continue;
      }
      const target = createPose({
        x: gridWorldX(colOf(sq)),
        y: THICK / 2 + 0.002,
        z: gridWorldZ(rowOf(sq)),
        spin: cardTiltOf(sq, card),
        turn: 0,
      });
      if (!cur || cur.card !== card) {
        const start = lastGrid.length > 0 && !forceSettle
          ? createPose({ x: HAND_POS.x, y: 0.45, z: HAND_POS.z, tilt: 0.18, turn: Math.PI * 0.25, wide: 1.08, long: 1.08 })
          : target;
        const motion = createMotion(REAL_SHAPE, start);
        if (start !== target) motion.go({ to: target, time: 0.3, arc: 0.36, ease: 'soft' });
        else motion.settle();
        slots[sq] = { card, motion, pose: createPose(motion.pose) };
      } else if (forceSettle) {
        cur.motion.settle();
      }
    }
    lastGrid = state.grid;
  };

  const drawTable = (r3: Renderer3D) => {
    drawCloth(r3, 18, 13);
    const frame = getSlotFrame();
    r3.material('brass');
    for (let sq = 0; sq < CELLS; sq++) {
      r3.push();
      r3.translate(gridWorldX(colOf(sq)), 0.002, gridWorldZ(rowOf(sq)));
      for (const { mesh, color } of frame) r3.mesh(mesh, 0, 0, 0, color);
      r3.pop();
    }
    for (let r = 0; r < GRID; r++) {
      const px = ROW_PLATE_X;
      const pz = gridWorldZ(r);
      r3.material('brass');
      r3.box(px, 0.014, pz, PLATE_W, 0.028, 1.02, BRASS_DARK, 0.015);
      r3.box(px, 0.024, pz, PLATE_W - 0.06, 0.024, 0.96, BRASS, 0.012);
    }
    for (let c = 0; c < GRID; c++) {
      const px = gridWorldX(c);
      const pz = COL_PLATE_Z;
      r3.material('brass');
      r3.box(px, 0.014, pz, 1.0, 0.028, PLATE_L, BRASS_DARK, 0.015);
      r3.box(px, 0.024, pz, 0.94, 0.024, PLATE_L - 0.06, BRASS, 0.012);
    }
    r3.push();
    r3.translate(PACK_POS.x - 1.35, 0, PACK_POS.z - 0.6);
    r3.rotateY(0.28);
    drawPack(r3);
    r3.pop();
  };

  const drawFrameRing = (r3: Renderer3D, pose: Readonly<CardPose>, color: typeof GOLD, out: number) => {
    const w = CARD_W * pose.wide + out * 2;
    const l = CARD_L * pose.long + out * 2;
    const bar = 0.075;
    r3.push();
    r3.translate(pose.x, 0.016, pose.z);
    r3.rotateY(pose.spin);
    r3.material('enamel');
    r3.glow(0.6);
    r3.box(0, 0, -l / 2, w + bar, 0.02, bar, color, 0);
    r3.box(0, 0, l / 2, w + bar, 0.02, bar, color, 0);
    r3.box(-w / 2, 0, 0, bar, 0.02, l, color, 0);
    r3.box(w / 2, 0, 0, bar, 0.02, l, color, 0);
    r3.glow(0);
    r3.pop();
  };

  const drawFaceCard = (r3: Renderer3D, name: string, card: Card, pose: Readonly<CardPose>, isTurning = false) => {
    cast!.add(name, pose);
    drawCard(r3, name, pose, isTurning ? drawTurning : drawOpen);
    r3.push();
    r3.translate(pose.x, 0, pose.z);
    r3.rotateY(pose.spin);
    drawShade(r3);
    r3.pop();
    pushCard(r3, pose);
    drawInk(r3, rankOf(card), suitOf(card), rankLabel(rankOf(card)), 99, false, 1);
    r3.pop();
    if (r3.level === 'low' || r3.level === 'plain') {
      r3.shadow(pose.x + 0.2 * pose.y, 0.004, pose.z + 0.2 * pose.y, CARD_W * pose.wide, CARD_L * pose.long);
    }
  };

  const drawFitted = (
    r: Renderer,
    value: string,
    cx: number,
    cy: number,
    maxW: number,
    wanted: number,
    color: typeof BRASS_INK,
    opts: TextOptions,
  ) => {
    const minS = readable(r, 12.2);
    let size = Math.max(wanted, minS);
    const mw = r.measureText(value, size, opts);
    if (mw > maxW && maxW > 0) size = Math.max(minS * 0.94, (size * maxW) / mw);
    r.text(value, cx, cy, size, color, opts);
  };

  return {
    camera,
    get busy() { return camera.shown.peek() !== '2d' && slots.some((s) => s !== null && s.motion.busy); },
    step: (across, down) => seenStep(BOARD_SIZE, camera.camera.pose.yaw, across, down),
    fit(shape, layout) {
      flat.x = layout.gridX + layout.gridW / 2;
      flat.y = layout.gridY + layout.gridH / 2;
      const area: Area = shape.wide
        ? { x: Math.max(6, layout.gridX - 180), y: 4, width: Math.min(shape.width - 12, layout.gridW + 240), height: shape.height - 8 }
        : UPRIGHT_AREA;
      camera.fitTo(area, { width: shape.width, height: shape.height });
      theme = null;
    },
    field: () => [[-4.8, -3.9], [3.8, -3.9], [3.8, 3.9], [-4.8, 3.9]].flatMap(([x, z]) => {
      project(camera.base, x, 0, z, pt);
      return [pt[0], pt[1]];
    }),
    squareAtScreen(x, y) {
      if (!groundAt(camera, x, y, 0, pt)) return -1;
      const wx = pt[0];
      const wz = pt[2];
      for (let sq = 0; sq < CELLS; sq++) {
        const cx = gridWorldX(colOf(sq));
        const cz = gridWorldZ(rowOf(sq));
        if (Math.abs(wx - cx) <= STEP_X / 2 && Math.abs(wz - cz) <= STEP_Z / 2) return sq;
      }
      return -1;
    },
    isHandAtScreen(x, y) {
      return cardAt(camera, REAL_SHAPE, 1, () => handPose, x, y) >= 0;
    },
    input: (event, isFree) => camera.input(event, isFree),
    update(dt, reducedMotion, state) {
      calm = reducedMotion;
      syncCards(state, reducedMotion);
      for (let sq = 0; sq < CELLS; sq++) {
        const s = slots[sq];
        if (!s) continue;
        if (reducedMotion) s.motion.settle();
        else s.motion.update(dt);
      }
      camera.update(dt, reducedMotion);
    },
    draw(r3, view) {
      const { state, hoverSquare, hintSquare, cursorSquare, cursorButton, keyboard, waves, ended } = view;
      calm = r3.reducedMotion;
      syncCards(state, calm);
      if (r3.theme !== theme || !cast) {
        theme = r3.theme;
        const mood = theme.dark ? EVENING_MOOD : DAY_MOOD;
        cast = createCast({
          set: `${id}-salon`,
          mood,
          backdrop: mood.backdrop,
          stage: { min: [-6.5, -0.3, -5.5], max: [5.5, 2.2, 5.2] },
          whole: true,
        });
      }
      r3.begin(camera, cast.look);
      r3.still('table', bake, drawTable, `${r3.theme.dark}`);

      const activeSq = !ended && hoverSquare >= 0 && state.grid[hoverSquare] < 0
        ? hoverSquare
        : !ended && keyboard && cursorButton === null && cursorSquare >= 0 && state.grid[cursorSquare] < 0
          ? cursorSquare
          : -1;
      if (activeSq >= 0) {
        markPose.x = gridWorldX(colOf(activeSq));
        markPose.z = gridWorldZ(rowOf(activeSq));
        markPose.spin = 0;
        drawFrameRing(r3, markPose, GOLD, 0.04);
      }
      if (!ended && hintSquare >= 0 && state.grid[hintSquare] < 0) {
        markPose.x = gridWorldX(colOf(hintSquare));
        markPose.z = gridWorldZ(rowOf(hintSquare));
        markPose.spin = 0;
        drawFrameRing(r3, markPose, HINT_GLOW, 0.08);
      }
      if (!ended && keyboard && cursorButton === null && cursorSquare >= 0) {
        markPose.x = gridWorldX(colOf(cursorSquare));
        markPose.z = gridWorldZ(rowOf(cursorSquare));
        markPose.spin = 0;
        drawFrameRing(r3, markPose, FOCUS_LINE, 0.02);
      }

      for (let sq = 0; sq < CELLS; sq++) {
        const s = slots[sq];
        if (!s) continue;
        Object.assign(s.pose, s.motion.pose);
        s.pose.y += calm ? 0 : cardWaveLift(waves, sq) * 0.28;
        const turning = s.motion.busy && s.pose.turn > 0.05;
        drawFaceCard(r3, turning ? 'turning' : 'open', s.card, s.pose, turning);
      }

      const left = remainingCount(state);
      if (left > 0) {
        const layers = Math.min(4, Math.ceil(left / 6));
        for (let i = 0; i < layers; i++) {
          packPose.y = THICK / 2 + i * THICK * 1.4;
          cast.add('hidden', packPose);
          drawCard(r3, 'hidden', packPose, drawHidden);
        }
        drawCard(r3, 'blank', packBasePose, drawBlank);
      }

      const hand = currentCard(state);
      if (hand !== null && !ended) {
        drawFaceCard(r3, 'open', hand, handPose);
      }

      const previews = previewCards(state);
      for (let i = 0; i < previews.length && i < prevPoses.length; i++) {
        drawFaceCard(r3, 'open', previews[i], prevPoses[i]);
      }

      cast.end();
    },
    drawOver(r, layout, view) {
      if (camera.ink >= 1) return;
      const { state, hoverSquare, cursorSquare, cursorButton, keyboard, ended, won } = view;
      r.opacity(1 - camera.ink);

      const scores = scoreAllLines(state.grid);
      const total = totalScore(state.grid);
      const target = LEVEL_CONFIG[state.level].target;
      const hand = currentCard(state);
      const activeSq = !ended && hoverSquare >= 0 && state.grid[hoverSquare] < 0
        ? hoverSquare
        : !ended && keyboard && cursorButton === null && cursorSquare >= 0 && state.grid[cursorSquare] < 0
          ? cursorSquare
          : -1;
      const activeRow = activeSq >= 0 ? rowOf(activeSq) : -1;
      const activeCol = activeSq >= 0 ? colOf(activeSq) : -1;
      const rowPrev: LinePreview | null = activeSq >= 0 && hand !== null ? linePreview(state, activeRow, hand) : null;
      const colPrev: LinePreview | null = activeSq >= 0 && hand !== null ? linePreview(state, GRID + activeCol, hand) : null;

      for (let row = 0; row < GRID; row++) {
        project(camera, ROW_PLATE_X, 0.06, gridWorldZ(row), pt);
        const sc = scores[row];
        const prev = row === activeRow ? rowPrev : null;
        if (prev && !prev.complete) {
          drawFitted(r, texts.lineNow[prev.now], pt[0], pt[1] - 7, 62, readable(r, 12.2), BRASS_INK, TXT_CENTER_BOLD);
          if (prev.now !== prev.best) drawFitted(r, `→${texts.lineNow[prev.best]}`, pt[0], pt[1] + 8, 62, readable(r, 12.2), BRASS_MUTED, TXT_CENTER_LABEL);
        } else if (sc.complete) {
          drawFitted(r, texts.shortFigures[sc.figure], pt[0], pt[1] - 7, 62, readable(r, 12.2), BRASS_INK, TXT_CENTER_LABEL);
          drawFitted(r, sc.points > 0 ? `+${sc.points}` : '0', pt[0], pt[1] + 8, 62, readable(r, 12.5), BRASS_INK, TXT_CENTER_BOLD);
        } else if (sc.figure !== 'none') {
          drawFitted(r, texts.lineNow[sc.figure], pt[0], pt[1], 62, readable(r, 12.2), BRASS_INK, TXT_CENTER_BOLD);
        }
      }
      for (let col = 0; col < GRID; col++) {
        project(camera, gridWorldX(col), 0.06, COL_PLATE_Z, pt);
        const sc = scores[GRID + col];
        const prev = col === activeCol ? colPrev : null;
        if (prev && !prev.complete) {
          drawFitted(r, texts.lineNow[prev.now], pt[0], pt[1] - 7, 54, readable(r, 12.2), BRASS_INK, TXT_CENTER_BOLD);
          if (prev.now !== prev.best) drawFitted(r, `→${texts.lineNow[prev.best]}`, pt[0], pt[1] + 8, 54, readable(r, 12.2), BRASS_MUTED, TXT_CENTER_LABEL);
        } else if (sc.complete) {
          drawFitted(r, texts.shortFigures[sc.figure], pt[0], pt[1] - 7, 54, readable(r, 12.2), BRASS_INK, TXT_CENTER_LABEL);
          drawFitted(r, sc.points > 0 ? `+${sc.points}` : '0', pt[0], pt[1] + 8, 54, readable(r, 12.5), BRASS_INK, TXT_CENTER_BOLD);
        } else if (sc.figure !== 'none') {
          drawFitted(r, texts.lineNow[sc.figure], pt[0], pt[1], 54, readable(r, 12.2), BRASS_INK, TXT_CENTER_BOLD);
        }
      }

      const left = remainingCount(state);
      if (left > 0) {
        project(camera, PACK_POS.x, 0.25, PACK_POS.z, pt);
        const br = Math.max(12, readable(r, 12.2));
        r.circle(pt[0], pt[1] + 2, br, SHADOW_SOFT);
        r.circle(pt[0], pt[1], br, IVORY);
        r.text(String(left), pt[0], pt[1], readable(r, 13), BRASS_INK, TXT_CENTER_BOLD);
      }

      const sb = layout.scoreBox;
      r.rect(sb.x, sb.y, sb.width, sb.height, mix(BRASS, BRASS_DARK, 0.1));
      r.text(texts.totalLabel, sb.x + 8, sb.y + sb.height * 0.3, readable(r, 12.2), BRASS_MUTED, TXT_LEFT_LABEL);
      r.text(texts.scoreLabel(total, target), sb.x + sb.width / 2, sb.y + sb.height * 0.68, readable(r, 13.5), BRASS_INK, TXT_CENTER_BOLD);

      drawButtons2D(r, layout, view);
      if (ended) drawSummaryTable(r, layout, state, won);
      r.opacity(1);
    },
  };
}
