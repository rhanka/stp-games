/**
 * 3D salon view of Cinq fois cinq: nearly top-down orthographic camera aligned 1:1 with layout.ts so every
 * card, brass plate, pack, hand card and preview sits exactly where planned with zero perspective distortion.
 * Walnut desk, framed green baize mat with brass corner pins, real linen cards (lightweight bodies at `plain`),
 * bevelled brass plates with two pins, ivory total plaque, and smooth slide/turn/lift motion.
 */
import type { GameShape, Rect } from '../../core/contract';
import { hex, mix, withAlpha } from '../../gl/color';
import { readable } from '../../gl/readable';
import type { TextOptions, Theme, Renderer } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { type CameraRig, createIsometricCamera } from '../../gl3d/camera';
import { type CardPose, type CardShape, type Cast, createCast, createPose, drawBody, drawCard, pushCard, pushSide } from '../../gl3d/cards/card';
import { type CardMotion, createMotion } from '../../gl3d/cards/motion';
import { groundAt } from '../../gl3d/cards/pick';
import { type Printed, prints } from '../../gl3d/cards/print';
import type { Mood } from '../../gl3d/moods';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { type Card, rankOf, suitOf } from '../../patience/cards';
import { rankLabel } from '../../patience/names';
import {
  drawBlank, drawHidden, drawInk, drawOpen, drawShade, drawTurning, REAL_SHAPE, underLamp,
} from '../../patience/realCards3d';
import { RANKS } from '../../patience/realFaces';
import { LIGHTS, SALON } from '../../patience/salon';
import { hitRect, type Layout, layoutOf, squareAt, VIEW } from './layout';
import {
  CELLS, colOf, currentCard, GRID, LEVEL_CONFIG, type LinePreview, linePreview,
  previewCards, remainingCount, rowOf, type State,
} from './rules';
import {
  beginFrame2D, cardTiltOf, cardWaveLift, drawButtons2D, drawCardFace2D,
  drawIvoryPlaque, drawPlateFaceContent, drawSummaryTable, type View2DState,
} from './view2d';

const PITCH = (82 * Math.PI) / 180;
const SIN_PITCH = Math.sin(PITCH);

const CARD_W = REAL_SHAPE.width;
const CARD_L = REAL_SHAPE.length;
const THICK = REAL_SHAPE.thickness;
const PLAIN_SHAPE: CardShape = { ...REAL_SHAPE, steps: 2 };

const GOLD = SALON.mark;
const WOOD = SALON.table.edge;
const WOOD_DARK = mix(WOOD, hex(0x090503), 0.45);
const CLOTH = SALON.table.felt;
const SLOT_OUTER = hex(0x112a1f);
const SLOT_INNER = hex(0x163628);
const ZERO_EDGE = hex(0x3a2d1b);
const ZERO_FACE = hex(0x2a241c);
const BRASS = hex(0xc99c41);
const BRASS_LIGHT = hex(0xe8c775);
const BRASS_EDGE = hex(0x4a310a);
const BRASS_SHINE = hex(0xf8e5af);
const PIN_DARK = hex(0x4a3a22);
const PIN_BRIGHT = hex(0x785316);
const HINT_GLOW = hex(0x54d39c);
const FOCUS_LINE = hex(0xfff4d4);
const IVORY = SALON.card.paper;
const PAPER_EDGE = SALON.card.side;
const NAVY = SALON.back;
const NAVY_PALE = mix(NAVY, IVORY, 0.72);
const BRASS_INK = hex(0x1c1208);
const SHADOW_SOFT = withAlpha(hex(0x040907), 0.36);

const TXT_CENTER_BOLD: TextOptions = { align: 'center', baseline: 'middle', weight: 'bold' };

const baseDay = underLamp(LIGHTS.day);
const baseEvening = underLamp(LIGHTS.evening);
const DAY_MOOD: Mood = {
  ...baseDay,
  pool: { full: 7.5, end: 22, rest: 0.56 },
  sky: [0.24, 0.24, 0.26],
  bounce: [0.26, 0.22, 0.16],
  vignette: 0.2,
};
const EVENING_MOOD: Mood = {
  ...baseEvening,
  pool: { full: 7.0, end: 20, rest: 0.48 },
  sky: [0.2, 0.2, 0.24],
  bounce: [0.22, 0.17, 0.12],
  vignette: 0.28,
};

// Lightweight card parts used only at `plain` quality so total triangles stay well under 25,000.
let plainPaperCache: readonly Printed[] | null = null;
const getPlainPaper = (): readonly Printed[] => (plainPaperCache ??= prints(null, RANKS, 48, 1, (pen) => {
  pen.poly([-21, -34.5, 21, -34.5, 23.5, -32, 23.5, 32, 21, 34.5, -21, 34.5, -23.5, 32, -23.5, -32], IVORY);
}));
let plainBackCache: readonly Printed[] | null = null;
const getPlainBack = (): readonly Printed[] => (plainBackCache ??= prints(null, RANKS, 48, 1, (pen) => {
  pen.poly([-21, -34.5, 21, -34.5, 23.5, -32, 23.5, 32, 21, 34.5, -21, 34.5, -23.5, 32, -23.5, -32], IVORY);
  pen.poly([-18.5, -31.5, 18.5, -31.5, 20.5, -29.5, 20.5, 29.5, 18.5, 31.5, -18.5, 31.5, -20.5, 29.5, -20.5, -29.5], NAVY);
  pen.poly([0, -10, 8, 0, 0, 10, -8, 0], NAVY_PALE);
  pen.poly([0, -5, 4, 0, 0, 5, -4, 0], IVORY);
}));

function drawPlainBlank(r3: Renderer3D): void {
  r3.material('matte');
  drawBody(r3, PLAIN_SHAPE, PAPER_EDGE);
}

function drawPlainOpen(r3: Renderer3D): void {
  drawPlainBlank(r3);
  pushSide(r3, PLAIN_SHAPE, 'face');
  r3.material('satin');
  r3.scale(1, 0.16, 1);
  for (const { mesh, color } of getPlainPaper()) r3.mesh(mesh, 0, 0, 0, color);
  r3.pop();
}

function drawPlainHidden(r3: Renderer3D): void {
  drawPlainBlank(r3);
  pushSide(r3, PLAIN_SHAPE, 'back');
  r3.material('satin');
  r3.scale(1, 0.16, 1);
  for (const { mesh, color } of getPlainBack()) r3.mesh(mesh, 0, 0, 0, color);
  r3.pop();
}

interface SlotMotion {
  card: Card;
  motion: CardMotion;
  pose: CardPose;
  target: CardPose;
}

export interface View3D {
  readonly busy: boolean;
  fit(shape: Pick<GameShape, 'width' | 'height' | 'wide'>, layout: Layout): void;
  field(): number[];
  squareAtScreen(x: number, y: number): number;
  isHandAtScreen(x: number, y: number): boolean;
  update(dt: number, reducedMotion: boolean, state: State): void;
  draw(r3: Renderer3D, view: View2DState): void;
  drawOver(r: Renderer, layout: Layout, view: View2DState): void;
}

export function createView3D(id: string, initialState?: State): View3D {
  let layout: Layout = layoutOf(VIEW, 1);
  let viewW = VIEW.width;
  let viewH = VIEW.height;
  let worldScale = 1 / layout.cardW;
  let camera: CameraRig = makeCamera();
  let tableKey = '';

  const pt: MutableVec3 = [0, 0, 0];
  const cachedField = [0, 0, 0, 0, 0, 0, 0, 0];
  const stageBox = { min: [-6, -0.4, -6] as const, max: [6, 2.0, 6] as const };
  let theme: Theme | null = null;
  let cast: Cast | null = null;
  let calm = false;
  let lastGrid: readonly number[] = [];

  const slots: (SlotMotion | null)[] = Array.from({ length: CELLS }, () => null);
  const handPose = createPose();
  const prevPoses: CardPose[] = [createPose(), createPose(), createPose()];
  const packPose = createPose({ turn: Math.PI });
  const packBasePose = createPose({ turn: Math.PI });
  const startPose = createPose();

  const toWorldX = (lx: number) => (lx - viewW / 2) * worldScale;
  const toWorldZ = (ly: number) => ((ly - viewH / 2) * worldScale) / SIN_PITCH;
  const fromWorldX = (wx: number) => viewW / 2 + wx / worldScale;
  const fromWorldZ = (wz: number) => viewH / 2 + (wz * SIN_PITCH) / worldScale;

  function makeCamera(): CameraRig {
    return createIsometricCamera(
      { width: viewW, height: viewH },
      {
        show: { width: viewW * worldScale, height: 0, depth: (viewH * worldScale) / SIN_PITCH },
        target: [0, 0, 0],
        yaw: 0,
        pitch: PITCH,
      },
    );
  }

  function applyRectToPose(rect: Rect, target: CardPose, y: number, spin = 0, turn = 0): void {
    target.x = toWorldX(rect.x + rect.width / 2);
    target.y = y;
    target.z = toWorldZ(rect.y + rect.height / 2);
    target.spin = spin;
    target.tilt = 0;
    target.turn = turn;
    target.wide = (rect.width * worldScale) / CARD_W;
    target.long = ((rect.height * worldScale) / SIN_PITCH) / CARD_L;
  }

  function syncLayoutPoses(): void {
    applyRectToPose(layout.hand, handPose, 0.14, 0, 0);
    applyRectToPose(layout.pack, packPose, 0.08, 0, Math.PI);
    applyRectToPose(layout.pack, packBasePose, THICK / 2, 0, Math.PI);
    for (let i = 0; i < prevPoses.length; i++) {
      applyRectToPose(layout.previews[i], prevPoses[i], 0.04, 0, 0);
    }
    const { gridX, gridY, gridW, gridH } = layout;
    cachedField[0] = gridX;
    cachedField[1] = gridY;
    cachedField[2] = gridX + gridW;
    cachedField[3] = gridY;
    cachedField[4] = gridX + gridW;
    cachedField[5] = gridY + gridH;
    cachedField[6] = gridX;
    cachedField[7] = gridY + gridH;
    const tb = layout.tableBox;
    tableKey = `${viewW}x${viewH}:${layout.wide ? 1 : 0}:${gridX},${gridY},${layout.cardW}x${layout.cardH},${layout.gapX},${layout.gapY}:${tb.x},${tb.y},${tb.width}x${tb.height}`;
  }

  const syncCards = (state: State, forceSettle: boolean) => {
    for (let sq = 0; sq < CELLS; sq++) {
      const card = state.grid[sq];
      const cur = slots[sq];
      if (card < 0) {
        slots[sq] = null;
        continue;
      }
      const rect = layout.squares[sq];
      if (!cur || cur.card !== card) {
        const target = createPose();
        applyRectToPose(rect, target, THICK / 2 + 0.002, cardTiltOf(sq, card), 0);
        const animate = lastGrid.length > 0 && !forceSettle;
        if (animate) {
          applyRectToPose(layout.hand, startPose, 0.36, 0, Math.PI * 0.25);
          const motion = createMotion(REAL_SHAPE, startPose);
          motion.go({ to: target, time: 0.28, arc: 0.32, ease: 'soft' });
          slots[sq] = { card, motion, pose: createPose(motion.pose), target };
        } else {
          const motion = createMotion(REAL_SHAPE, target);
          motion.settle();
          slots[sq] = { card, motion, pose: createPose(target), target };
        }
      } else if (forceSettle) {
        applyRectToPose(rect, cur.target, THICK / 2 + 0.002, cardTiltOf(sq, card), 0);
        cur.motion.go({ to: cur.target, time: 0 });
        cur.motion.settle();
      }
    }
    lastGrid = state.grid;
  };

  const drawTable = (r3: Renderer3D) => {
    const tableW = viewW * worldScale + 6;
    const tableD = (viewH * worldScale) / SIN_PITCH + 6;
    r3.material('varnish', 7);
    r3.box(0, -0.14, 0, tableW, 0.24, tableD, WOOD, 0);

    // Framed green baize felt mat matching layout.tableBox (strictly around grid + plates on wide screens).
    const tb = layout.tableBox;
    const pad = layout.wide ? 4 : 5;
    const fx = toWorldX(tb.x + tb.width / 2);
    const fz = toWorldZ(tb.y + tb.height / 2);
    const fw = (tb.width - 2 * pad) * worldScale;
    const fd = ((tb.height - 2 * pad) * worldScale) / SIN_PITCH;
    const rail = pad * worldScale;

    r3.material('felt', 3);
    r3.box(fx, -0.015, fz, fw, 0.03, fd, CLOTH, 0);

    r3.material('polish', 2);
    r3.box(fx, 0.01, fz - (fd + rail) / 2, fw + 2 * rail, 0.06, rail, WOOD_DARK, 0);
    r3.box(fx, 0.01, fz + (fd + rail) / 2, fw + 2 * rail, 0.06, rail, WOOD_DARK, 0);
    r3.box(fx - (fw + rail) / 2, 0.01, fz, rail, 0.06, fd, WOOD_DARK, 0);
    r3.box(fx + (fw + rail) / 2, 0.01, fz, rail, 0.06, fd, WOOD_DARK, 0);

    // Brass corner pins on the walnut rail.
    r3.material('brass');
    const pinW = Math.max(0.05, rail * 0.45);
    const cxOff = (fw + rail) / 2;
    const czOff = (fd + rail) / 2;
    r3.box(fx - cxOff, 0.044, fz - czOff, pinW, 0.012, pinW, BRASS, 0);
    r3.box(fx + cxOff, 0.044, fz - czOff, pinW, 0.012, pinW, BRASS, 0);
    r3.box(fx - cxOff, 0.044, fz + czOff, pinW, 0.012, pinW, BRASS, 0);
    r3.box(fx + cxOff, 0.044, fz + czOff, pinW, 0.012, pinW, BRASS, 0);

    // 25 thin inlaid gold slot frames (4 sharp boxes each to stay light on triangles).
    const bar = Math.max(0.018, 1.3 * worldScale);
    for (let sq = 0; sq < CELLS; sq++) {
      const sr = layout.squares[sq];
      const sx = toWorldX(sr.x + sr.width / 2);
      const sz = toWorldZ(sr.y + sr.height / 2);
      const sw = sr.width * worldScale;
      const sd = (sr.height * worldScale) / SIN_PITCH;
      r3.box(sx, 0.004, sz - sd / 2, sw + bar, 0.006, bar, GOLD, 0);
      r3.box(sx, 0.004, sz + sd / 2, sw + bar, 0.006, bar, GOLD, 0);
      r3.box(sx - sw / 2, 0.004, sz, bar, 0.006, sd, GOLD, 0);
      r3.box(sx + sw / 2, 0.004, sz, bar, 0.006, sd, GOLD, 0);
    }
  };

  const drawPlate3D = (r3: Renderer3D, rect: Rect, kind: 'empty' | 'preview' | 'zero' | 'brass' | 'brassActive') => {
    const px = toWorldX(rect.x + rect.width / 2);
    const pz = toWorldZ(rect.y + rect.height / 2);
    const pw = rect.width * worldScale;
    const pd = (rect.height * worldScale) / SIN_PITCH;
    const pinOff = Math.max(0.09, pw * 0.42);
    const pinSize = Math.max(0.04, 2.8 * worldScale);

    if (kind === 'empty' || kind === 'preview') {
      r3.material('felt', 3);
      r3.box(px, 0.008, pz, pw, 0.016, pd, SLOT_OUTER, 0);
      r3.box(px, 0.016, pz, pw - 0.05, 0.008, pd - 0.05, SLOT_INNER, 0);
      if (kind === 'preview') {
        const rim = Math.max(0.02, 1.6 * worldScale);
        r3.material('enamel');
        r3.box(px, 0.024, pz - pd / 2, pw + rim, 0.008, rim, BRASS_LIGHT, 0);
        r3.box(px, 0.024, pz + pd / 2, pw + rim, 0.008, rim, BRASS_LIGHT, 0);
        r3.box(px - pw / 2, 0.024, pz, rim, 0.008, pd, BRASS_LIGHT, 0);
        r3.box(px + pw / 2, 0.024, pz, rim, 0.008, pd, BRASS_LIGHT, 0);
      }
      r3.material('brass');
      r3.box(px - pinOff, 0.024, pz, pinSize, 0.008, pinSize, PIN_DARK, 0);
      r3.box(px + pinOff, 0.024, pz, pinSize, 0.008, pinSize, PIN_DARK, 0);
      return;
    }

    if (kind === 'zero') {
      r3.material('matte');
      r3.box(px, 0.011, pz, pw, 0.022, pd, ZERO_EDGE, 0);
      r3.box(px, 0.023, pz, pw - 0.05, 0.012, pd - 0.05, ZERO_FACE, 0);
      r3.material('brass');
      r3.box(px - pinOff, 0.031, pz, pinSize, 0.008, pinSize, PIN_DARK, 0);
      r3.box(px + pinOff, 0.031, pz, pinSize, 0.008, pinSize, PIN_DARK, 0);
      return;
    }

    const active = kind === 'brassActive';
    r3.material('brass');
    r3.box(px, 0.012, pz, pw, 0.024, pd, BRASS_EDGE, 0);
    r3.box(px, 0.025, pz, pw - 0.05, 0.018, pd - 0.05, active ? BRASS_LIGHT : BRASS, 0);
    r3.box(px, 0.035, pz - (pd - 0.1) / 2, pw - 0.1, 0.005, 0.035, BRASS_SHINE, 0);
    r3.box(px - pinOff, 0.036, pz, pinSize, 0.01, pinSize, PIN_BRIGHT, 0);
    r3.box(px + pinOff, 0.036, pz, pinSize, 0.01, pinSize, PIN_BRIGHT, 0);
  };

  const drawFrameRing = (r3: Renderer3D, rect: Rect, color: typeof GOLD, out: number) => {
    const cx = toWorldX(rect.x + rect.width / 2);
    const cz = toWorldZ(rect.y + rect.height / 2);
    const w = rect.width * worldScale + out * 2;
    const l = (rect.height * worldScale) / SIN_PITCH + out * 2;
    const bar = Math.max(0.05, 2.8 * worldScale);
    r3.push();
    r3.translate(cx, 0.018, cz);
    r3.material('enamel');
    r3.glow(0.55);
    r3.box(0, 0, -l / 2, w + bar, 0.02, bar, color, 0);
    r3.box(0, 0, l / 2, w + bar, 0.02, bar, color, 0);
    r3.box(-w / 2, 0, 0, bar, 0.02, l, color, 0);
    r3.box(w / 2, 0, 0, bar, 0.02, l, color, 0);
    r3.glow(0);
    r3.pop();
  };

  const drawFaceCard = (r3: Renderer3D, card: Card, pose: Readonly<CardPose>, isTurning = false) => {
    const plain = r3.level === 'plain';
    const name = plain ? 'open-plain' : isTurning ? 'turning' : 'open';
    const drawModel = plain ? drawPlainOpen : isTurning ? drawTurning : drawOpen;
    cast!.add(name, pose);
    drawCard(r3, name, pose, drawModel);
    if (!plain) {
      r3.push();
      r3.translate(pose.x, 0, pose.z);
      r3.rotateY(pose.spin);
      drawShade(r3);
      r3.pop();
    }
    pushCard(r3, pose);
    drawInk(r3, rankOf(card), suitOf(card), rankLabel(rankOf(card)), 99, false, 1);
    r3.pop();
    if (r3.level === 'low' || plain) {
      r3.shadow(pose.x + 0.14 * pose.y, 0.004, pose.z + 0.14 * pose.y, CARD_W * pose.wide, CARD_L * pose.long);
    }
  };

  syncLayoutPoses();
  if (initialState) syncCards(initialState, true);

  return {
    get busy() {
      return slots.some((s) => s !== null && s.motion.busy);
    },
    fit(shape, nextLayout) {
      viewW = shape.width;
      viewH = shape.height;
      layout = nextLayout;
      worldScale = 1 / layout.cardW;
      camera = makeCamera();
      theme = null;
      syncLayoutPoses();
      for (let sq = 0; sq < CELLS; sq++) {
        const s = slots[sq];
        if (!s) continue;
        applyRectToPose(layout.squares[sq], s.target, THICK / 2 + 0.002, cardTiltOf(sq, s.card), 0);
        s.motion.go({ to: s.target, time: 0 });
        s.motion.settle();
        Object.assign(s.pose, s.motion.pose);
      }
    },
    field: () => cachedField,
    squareAtScreen(x, y) {
      if (!groundAt(camera, x, y, 0, pt)) return -1;
      return squareAt(layout, fromWorldX(pt[0]), fromWorldZ(pt[2]));
    },
    isHandAtScreen(x, y) {
      if (!groundAt(camera, x, y, 0, pt)) return false;
      return hitRect(layout.hand, fromWorldX(pt[0]), fromWorldZ(pt[2]), 4);
    },
    update(dt, reducedMotion, state) {
      calm = reducedMotion;
      syncCards(state, reducedMotion);
      for (let sq = 0; sq < CELLS; sq++) {
        const s = slots[sq];
        if (!s) continue;
        if (reducedMotion) s.motion.settle();
        else s.motion.update(dt);
      }
    },
    draw(r3, view) {
      const {
        state, lineScores: scores, hoverSquare, hintSquare, cursorSquare,
        cursorButton, keyboard, waves, ended, dragging,
      } = view;
      calm = r3.reducedMotion;
      syncCards(state, calm || ended);
      if (r3.theme !== theme || !cast) {
        theme = r3.theme;
        const mood = theme.dark ? EVENING_MOOD : DAY_MOOD;
        cast = createCast({
          set: `${id}-salon`,
          mood,
          backdrop: mood.backdrop,
          stage: stageBox,
          whole: true,
        });
      }
      r3.begin(camera, cast.look);
      r3.still('table', bake, drawTable, `${r3.theme.dark}:${r3.level}:${tableKey}`);
      const activeSq = !ended && hoverSquare >= 0 && state.grid[hoverSquare] < 0
        ? hoverSquare
        : !ended && keyboard && cursorButton === null && cursorSquare >= 0 && state.grid[cursorSquare] < 0
          ? cursorSquare
          : -1;
      const activeRow = activeSq >= 0 ? rowOf(activeSq) : -1;
      const activeCol = activeSq >= 0 ? colOf(activeSq) : -1;

      for (let row = 0; row < GRID; row++) {
        const sc = scores[row];
        const kind = sc.complete
          ? (sc.points > 0 ? 'brass' : 'zero')
          : row === activeRow
            ? (sc.figure !== 'none' ? 'brassActive' : 'preview')
            : (sc.figure !== 'none' ? 'brass' : 'empty');
        drawPlate3D(r3, layout.rowPlates[row], kind);
      }
      for (let col = 0; col < GRID; col++) {
        const sc = scores[GRID + col];
        const kind = sc.complete
          ? (sc.points > 0 ? 'brass' : 'zero')
          : col === activeCol
            ? (sc.figure !== 'none' ? 'brassActive' : 'preview')
            : (sc.figure !== 'none' ? 'brass' : 'empty');
        drawPlate3D(r3, layout.colPlates[col], kind);
      }

      if (activeSq >= 0) drawFrameRing(r3, layout.squares[activeSq], GOLD, 0.03);
      if (!ended && hintSquare >= 0 && state.grid[hintSquare] < 0) drawFrameRing(r3, layout.squares[hintSquare], HINT_GLOW, 0.06);
      if (!ended && keyboard && cursorButton === null && cursorSquare >= 0) drawFrameRing(r3, layout.squares[cursorSquare], FOCUS_LINE, 0.02);

      for (let sq = 0; sq < CELLS; sq++) {
        const s = slots[sq];
        if (!s) continue;
        Object.assign(s.pose, s.motion.pose);
        s.pose.y += calm ? 0 : cardWaveLift(waves, sq) * 0.25;
        const turning = s.motion.busy && s.pose.turn > 0.05;
        drawFaceCard(r3, s.card, s.pose, turning);
      }

      const left = remainingCount(state);
      if (left > 0) {
        const plain = r3.level === 'plain';
        const layers = Math.min(3, Math.ceil(left / 8));
        for (let i = 0; i < layers - 1; i++) {
          packBasePose.y = THICK / 2 + i * THICK * 1.25;
          drawCard(r3, plain ? 'blank-plain' : 'blank', packBasePose, plain ? drawPlainBlank : drawBlank);
        }
        packPose.y = THICK / 2 + (layers - 1) * THICK * 1.25 + 0.002;
        cast.add(plain ? 'hidden-plain' : 'hidden', packPose);
        drawCard(r3, plain ? 'hidden-plain' : 'hidden', packPose, plain ? drawPlainHidden : drawHidden);
      }

      const hand = currentCard(state);
      if (hand !== null && !ended && !dragging) {
        drawFrameRing(r3, layout.hand, GOLD, 0.03);
        drawFaceCard(r3, hand, handPose);
      }

      const previews = previewCards(state);
      for (let i = 0; i < previews.length && i < prevPoses.length; i++) {
        drawFaceCard(r3, previews[i], prevPoses[i]);
      }

      cast.end();
    },
    drawOver(r, nextLayout, view) {
      beginFrame2D();
      const {
        state, lineScores: scores, total, hoverSquare, cursorSquare,
        cursorButton, keyboard, ended, won, dragging,
      } = view;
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
        const pr = nextLayout.rowPlates[row];
        project(camera, toWorldX(pr.x + pr.width / 2), 0.036, toWorldZ(pr.y + pr.height / 2), pt);
        drawPlateFaceContent(r, pt[0] - pr.width / 2, pt[1] - pr.height / 2, pr.width, pr.height, scores[row], row === activeRow ? rowPrev : null, false);
      }
      for (let col = 0; col < GRID; col++) {
        const pr = nextLayout.colPlates[col];
        project(camera, toWorldX(pr.x + pr.width / 2), 0.036, toWorldZ(pr.y + pr.height / 2), pt);
        drawPlateFaceContent(r, pt[0] - pr.width / 2, pt[1] - pr.height / 2, pr.width, pr.height, scores[GRID + col], col === activeCol ? colPrev : null, false);
      }

      const left = remainingCount(state);
      if (left > 0) {
        const pk = nextLayout.pack;
        project(camera, toWorldX(pk.x + pk.width / 2), 0.09, toWorldZ(pk.y + pk.height / 2), pt);
        const br = Math.max(12, readable(r, 12.2) * 0.9);
        r.circle(pt[0], pt[1] + 1.5, br, SHADOW_SOFT);
        r.circle(pt[0], pt[1], br, IVORY);
        r.circle(pt[0], pt[1], br, BRASS);
        r.circle(pt[0], pt[1], br - 1.6, IVORY);
        r.text(String(left), pt[0], pt[1], readable(r, 12.6), BRASS_INK, TXT_CENTER_BOLD);
      }

      drawIvoryPlaque(r, nextLayout.scoreBox, total, target);
      drawButtons2D(r, nextLayout, view);

      if (dragging && hand !== null) {
        const hr = nextLayout.hand;
        drawCardFace2D(r, dragging.card, dragging.x - hr.width / 2, dragging.y - hr.height / 2, hr.width, hr.height, 0.04, true);
      }

      if (ended) drawSummaryTable(r, nextLayout, state, scores, total, won);
    },
  };
}
