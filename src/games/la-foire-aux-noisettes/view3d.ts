/**
 * 3D autumn guild-hall view of La foire aux noisettes: square-on orthographic camera aligned 1:1
 * with layout.ts, walnut desk, green baize mat with brass corner pins, thick wooden harvest crates
 * vs cracked slate soaked crates, bevelled ivory cards (via src/gl3d/cards/), and synced flip motion.
 * Never passes an unrevealed opponent card value into the renderer before reveal.
 */
import type { GameShape, Rect } from '../../core/contract';
import { hex } from '../../gl/color';
import { readable } from '../../gl/readable';
import type { Renderer, TextOptions, Theme } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { type CameraRig, createIsometricCamera } from '../../gl3d/camera';
import {
  type CardPose, type CardShape, type Cast, createCast, createPose, drawBody,
  drawCard, drawMark, pushSide,
} from '../../gl3d/cards/card';
import { groundAt } from '../../gl3d/cards/pick';
import { type Printed, prints } from '../../gl3d/cards/print';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { cardAt, type Layout, layoutOf, VIEW } from './layout';
import { activeCrates, currentCrateValue, HAND_SIZE, isCardAvailable, isComplete, sumOf } from './rules';
import { signed, texts } from './texts';
import {
  beginFrame2D, C, drawAcornIcon, drawBidCard2D, drawButtons2D, drawLeafIcon,
  drawOpponentPips2D, drawPassCurtain2D, drawRaindrop, drawScoreBadges2D, drawSummary2D,
  type View2DState,
} from './view2d';

export const REVEAL_FLIP_AT = 0.16;

const PITCH = (81 * Math.PI) / 180;
const SIN_PITCH = Math.sin(PITCH);

const CARD_SHAPE: CardShape = { width: 1.0, length: 1.24, thickness: 0.045, radius: 0.09, steps: 2 };

const WOOD = hex(0x6c4226);
const WOOD_DARK = hex(0x3a2110);
const FELT = hex(0x2d4a36);
const FELT_DARK = hex(0x1f3526);
const BRASS = hex(0xcfa144);
const IVORY = hex(0xf6eedb);
const IVORY_EDGE = hex(0xd5c4a1);
const BACK_NAVY = hex(0x23384a);
const BACK_INNER = hex(0x345169);
const CRATE_WOOD = hex(0x7e4c23);
const CRATE_EDGE = hex(0x40240f);
const SLATE = hex(0x324756);
const SLATE_EDGE = hex(0x1a2630);
const ZERO_STONE = hex(0x4d463c);
const HINT_GLOW = hex(0x57d69b);
const FOCUS_LINE = hex(0xfff4d4);
const GOLD_MARK = hex(0xe7c36c);
const SPENT_PAD = hex(0x203527);

const DAY_MOOD: Mood = {
  ...DAY,
  pool: { full: 8, end: 22, rest: 0.58 },
  sky: [0.3, 0.3, 0.34],
  bounce: [0.28, 0.22, 0.16],
  vignette: 0.18,
};
const EVENING_MOOD: Mood = {
  ...EVENING,
  pool: { full: 7.5, end: 20, rest: 0.5 },
  sky: [0.22, 0.23, 0.28],
  bounce: [0.22, 0.17, 0.12],
  vignette: 0.26,
};

const TXT_CENTER_BOLD: TextOptions = { align: 'center', baseline: 'middle', weight: 'bold' };
const TXT_CENTER_LABEL: TextOptions = { align: 'center', baseline: 'middle', weight: 'label' };

// Geometric-only card face & back prints (zero missing-glyph throws, ultra-light triangle count).
let facePrintCache: readonly Printed[] | null = null;
const getFacePrint = (): readonly Printed[] => (facePrintCache ??= prints(null, {}, 48, 1, (pen) => {
  pen.poly([-20, -26, 20, -26, 22, -24, 22, 24, 20, 26, -20, 26, -22, 24, -22, -24], IVORY);
  pen.rect(-19, -23, 38, 46, IVORY_EDGE, { radius: 2, stroke: 1.2 });
}));

let backPrintCache: readonly Printed[] | null = null;
const getBackPrint = (): readonly Printed[] => (backPrintCache ??= prints(null, {}, 48, 1, (pen) => {
  pen.poly([-20, -26, 20, -26, 22, -24, 22, 24, 20, 26, -20, 26, -22, 24, -22, -24], IVORY);
  pen.poly([-18, -23, 18, -23, 19.5, -21.5, 19.5, 21.5, 18, 23, -18, 23, -19.5, 21.5, -19.5, -21.5], BACK_NAVY);
  pen.poly([0, -9, 7, 0, 0, 9, -7, 0], BACK_INNER);
  pen.poly([0, -4.5, 3.5, 0, 0, 4.5, -3.5, 0], BRASS);
}));

function drawFaceModel(r3: Renderer3D): void {
  r3.material('matte');
  drawBody(r3, CARD_SHAPE, IVORY_EDGE);
  pushSide(r3, CARD_SHAPE, 'face');
  r3.material('satin');
  r3.scale(1, 0.16, 1);
  for (const { mesh, color } of getFacePrint()) r3.mesh(mesh, 0, 0, 0, color);
  r3.pop();
}

function drawBackModel(r3: Renderer3D): void {
  r3.material('matte');
  drawBody(r3, CARD_SHAPE, IVORY_EDGE);
  pushSide(r3, CARD_SHAPE, 'back');
  r3.material('satin');
  r3.scale(1, 0.16, 1);
  for (const { mesh, color } of getBackPrint()) r3.mesh(mesh, 0, 0, 0, color);
  r3.pop();
}

export interface View3D {
  fit(shape: Pick<GameShape, 'width' | 'height' | 'wide'>, layout: Layout): void;
  field(): number[];
  cardAtScreen(x: number, y: number): number;
  draw(r3: Renderer3D, view: View2DState): void;
  drawOver(r: Renderer, layout: Layout, view: View2DState): void;
}

export function createView3D(id: string): View3D {
  let layout: Layout = layoutOf(VIEW, 1);
  let viewW = VIEW.width;
  let viewH = VIEW.height;
  let worldScale = 1 / layout.handCards[0].width;
  let tableKey = '';

  const pt: MutableVec3 = [0, 0, 0];
  const cachedField = [0, 0, 0, 0, 0, 0, 0, 0];
  const stageBox = { min: [-7, -0.5, -7] as const, max: [7, 2.2, 7] as const };
  let theme: Theme | null = null;
  let cast: Cast | null = null;

  const handPoses: CardPose[] = Array.from({ length: HAND_SIZE }, () => createPose());
  const deckPose = createPose({ turn: Math.PI });
  const myPedPose = createPose();
  const oppPedPose = createPose({ turn: Math.PI });

  const toWorldX = (lx: number) => (lx - viewW / 2) * worldScale;
  const toWorldZ = (ly: number) => ((ly - viewH / 2) * worldScale) / SIN_PITCH;
  const fromWorldX = (wx: number) => viewW / 2 + wx / worldScale;
  const fromWorldZ = (wz: number) => viewH / 2 + (wz * SIN_PITCH) / worldScale;

  let camera: CameraRig = makeCamera();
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

  function applyRect(rect: Rect, pose: CardPose, y: number, spin = 0, turn = 0): void {
    pose.x = toWorldX(rect.x + rect.width / 2);
    pose.y = y;
    pose.z = toWorldZ(rect.y + rect.height / 2);
    pose.spin = spin;
    pose.tilt = 0;
    pose.turn = turn;
    pose.wide = (rect.width * worldScale) / CARD_SHAPE.width;
    pose.long = ((rect.height * worldScale) / SIN_PITCH) / CARD_SHAPE.length;
  }

  function syncPoses(): void {
    for (let i = 0; i < HAND_SIZE; i++) applyRect(layout.handCards[i], handPoses[i], 0.03, 0, 0);
    applyRect(layout.deckBox, deckPose, 0.08, 0, Math.PI);
    applyRect(layout.myPedestal, myPedPose, 0.04, 0, 0);
    applyRect(layout.oppPedestal, oppPedPose, 0.04, 0, Math.PI);
    const tb = layout.tableBox;
    cachedField[0] = tb.x;
    cachedField[1] = tb.y;
    cachedField[2] = tb.x + tb.width;
    cachedField[3] = tb.y;
    cachedField[4] = tb.x + tb.width;
    cachedField[5] = tb.y + tb.height;
    cachedField[6] = tb.x;
    cachedField[7] = tb.y + tb.height;
    tableKey = `${viewW}x${viewH}:${layout.wide ? 1 : 0}:${tb.x},${tb.y},${tb.width}x${tb.height}`;
  }

  function drawTable(r3: Renderer3D): void {
    const deskW = viewW * worldScale + 6;
    const deskD = (viewH * worldScale) / SIN_PITCH + 6;
    r3.material('varnish', 5);
    r3.box(0, -0.15, 0, deskW, 0.24, deskD, WOOD, 0);

    const tb = layout.tableBox;
    const fx = toWorldX(tb.x + tb.width / 2);
    const fz = toWorldZ(tb.y + tb.height / 2);
    const fw = tb.width * worldScale;
    const fd = (tb.height * worldScale) / SIN_PITCH;
    const rail = 0.14;

    r3.material('felt', 3);
    r3.box(fx, -0.015, fz, fw - rail, 0.03, fd - rail, FELT, 0);

    r3.material('polish', 2);
    r3.box(fx, 0.02, fz - fd / 2, fw + rail, 0.08, rail, WOOD_DARK, 0);
    r3.box(fx, 0.02, fz + fd / 2, fw + rail, 0.08, rail, WOOD_DARK, 0);
    r3.box(fx - fw / 2, 0.02, fz, rail, 0.08, fd, WOOD_DARK, 0);
    r3.box(fx + fw / 2, 0.02, fz, rail, 0.08, fd, WOOD_DARK, 0);

    r3.material('brass');
    const pin = 0.08;
    r3.box(fx - fw / 2, 0.065, fz - fd / 2, pin, 0.016, pin, BRASS, 0);
    r3.box(fx + fw / 2, 0.065, fz - fd / 2, pin, 0.016, pin, BRASS, 0);
    r3.box(fx - fw / 2, 0.065, fz + fd / 2, pin, 0.016, pin, BRASS, 0);
    r3.box(fx + fw / 2, 0.065, fz + fd / 2, pin, 0.016, pin, BRASS, 0);

    // Subtle recessed felt pads under pedestals & rollover tray.
    r3.material('felt', 2);
    for (const rect of [layout.myPedestal, layout.oppPedestal, layout.rolloverBox]) {
      const rx = toWorldX(rect.x + rect.width / 2);
      const rz = toWorldZ(rect.y + rect.height / 2);
      r3.box(rx, 0.005, rz, rect.width * worldScale, 0.012, (rect.height * worldScale) / SIN_PITCH, FELT_DARK, 0);
    }
  }

  function drawCrate3D(r3: Renderer3D, rect: Rect, val: number): void {
    const cx = toWorldX(rect.x + rect.width / 2);
    const cz = toWorldZ(rect.y + rect.height / 2);
    const w = rect.width * worldScale;
    const d = (rect.height * worldScale) / SIN_PITCH;
    const good = val > 0;
    const bad = val < 0;

    r3.material(good ? 'wood' : 'stone', 4);
    r3.box(cx, 0.04, cz, w, 0.08, d, good ? CRATE_EDGE : bad ? SLATE_EDGE : ZERO_STONE, 0.02);
    r3.box(cx, 0.095, cz, w - 0.08, 0.04, d - 0.08, good ? CRATE_WOOD : bad ? SLATE : ZERO_STONE, 0.02);
    if (good) {
      r3.material('brass');
      const bw = 0.09;
      r3.box(cx - w / 2 + 0.09, 0.12, cz - d / 2 + 0.09, bw, 0.016, bw, BRASS, 0);
      r3.box(cx + w / 2 - 0.09, 0.12, cz - d / 2 + 0.09, bw, 0.016, bw, BRASS, 0);
      r3.box(cx - w / 2 + 0.09, 0.12, cz + d / 2 - 0.09, bw, 0.016, bw, BRASS, 0);
      r3.box(cx + w / 2 - 0.09, 0.12, cz + d / 2 - 0.09, bw, 0.016, bw, BRASS, 0);
    }
  }

  syncPoses();

  return {
    fit(shape, nextLayout) {
      viewW = shape.width;
      viewH = shape.height;
      layout = nextLayout;
      worldScale = 1 / layout.handCards[0].width;
      camera = makeCamera();
      theme = null;
      syncPoses();
    },
    field: () => cachedField,
    cardAtScreen(x, y) {
      if (!groundAt(camera, x, y, 0.03, pt)) return -1;
      return cardAt(layout, fromWorldX(pt[0]), fromWorldZ(pt[2]));
    },
    draw(r3, view) {
      const { state, phase, selectedCard, hintLow, hintHigh, cursor, keyboard, reveal, ended } = view;
      if (r3.theme !== theme || !cast) {
        theme = r3.theme;
        const mood = theme.dark ? EVENING_MOOD : DAY_MOOD;
        cast = createCast({ set: `${id}-hall`, mood, backdrop: mood.backdrop, stage: stageBox, whole: true });
      }
      r3.begin(camera, cast.look);
      r3.still('table', bake, drawTable, `${r3.theme.dark}:${r3.level}:${tableKey}`);

      if ((phase === 'pass' || (phase === 'pass0' && !reveal)) && !ended) {
        cast.end();
        return;
      }

      const calm = r3.reducedMotion;
      const shownReveal = !reveal || calm || reveal.t >= REVEAL_FLIP_AT;
      const hideReveal = reveal !== null && !shownReveal;
      const shown = hideReveal && view.preState ? view.preState : state;

      const active = activeCrates(shown);
      const crateVal = reveal ? reveal.crateSum : currentCrateValue(shown);
      if (active.length > 0 || reveal) drawCrate3D(r3, layout.crateBox, crateVal);

      const leftCrates = Math.max(0, HAND_SIZE - shown.turn);
      if (leftCrates > 0) {
        cast.add('card-back', deckPose);
        drawCard(r3, 'card-back', deckPose, drawBackModel);
      }

      // Synced flip motion during simultaneous reveal.
      const flipProgress = reveal && !calm ? Math.min(1, reveal.t / 0.28) : 1;
      const flipAngle = (1 - flipProgress) * Math.PI;
      const liftY = reveal && !calm ? Math.sin(flipProgress * Math.PI) * 0.26 : 0;

      if (reveal) {
        myPedPose.y = 0.04 + liftY;
        myPedPose.turn = flipAngle;
        myPedPose.spin = -0.03;
        cast.add('card-face', myPedPose);
        drawCard(r3, 'card-face', myPedPose, drawFaceModel);

        oppPedPose.y = 0.04 + liftY;
        oppPedPose.turn = flipAngle;
        oppPedPose.spin = 0.03;
        cast.add('card-face', oppPedPose);
        drawCard(r3, 'card-face', oppPedPose, drawFaceModel);
      } else {
        if (selectedCard > 0) {
          myPedPose.y = 0.06;
          myPedPose.turn = 0;
          myPedPose.spin = -0.02;
          cast.add('card-face', myPedPose);
          drawCard(r3, 'card-face', myPedPose, drawFaceModel);
        } else if (phase === 'pick1') {
          myPedPose.y = 0.05;
          myPedPose.turn = Math.PI;
          myPedPose.spin = 0;
          cast.add('card-back', myPedPose);
          drawCard(r3, 'card-back', myPedPose, drawBackModel);
        }
        // SECURITY: hidden opponent card is rendered exclusively as card-back before reveal.
        if (!isComplete(state) && (state.mode !== 'duo' || phase === 'pick1')) {
          oppPedPose.y = 0.05;
          oppPedPose.turn = Math.PI;
          oppPedPose.spin = 0;
          cast.add('card-back', oppPedPose);
          drawCard(r3, 'card-back', oppPedPose, drawBackModel);
        }
      }

      // Active player's 12 hand cards. Hidden during duo reveal so P2 never sees P1's next hand.
      if (state.mode !== 'duo' || !reveal) {
        const activeMask = phase === 'pick1' ? shown.usedMask1 : shown.usedMask0;
        for (let i = 0; i < HAND_SIZE; i++) {
          const card = i + 1;
          const pose = handPoses[i];
          const avail = isCardAvailable(activeMask, card);
          const focused = keyboard && cursor.kind === 'card' && cursor.index === i;
          if (!avail) {
            r3.material('felt', 2);
            r3.box(pose.x, 0.006, pose.z, CARD_SHAPE.width * pose.wide, 0.012, CARD_SHAPE.length * pose.long, SPENT_PAD, 0);
            if (focused) drawMark(r3, CARD_SHAPE, pose, 0.04, 0.018, FOCUS_LINE);
            continue;
          }
          const sel = selectedCard === card;
          const hint = hintLow > 0 && card >= hintLow && card <= hintHigh;
          pose.y = sel ? 0.1 : 0.03;
          if (hint) drawMark(r3, CARD_SHAPE, pose, 0.055, 0.02, HINT_GLOW);
          else if (sel) drawMark(r3, CARD_SHAPE, pose, 0.045, 0.02, GOLD_MARK);
          if (focused) drawMark(r3, CARD_SHAPE, pose, 0.06, 0.022, FOCUS_LINE);
          cast.add('card-face', pose);
          drawCard(r3, 'card-face', pose, drawFaceModel);
        }
      }

      // Rollover stacked brass blocks when ties carry crates forward.
      if (shown.rollover.length > 0) {
        const rx = toWorldX(layout.rolloverBox.x + layout.rolloverBox.width / 2);
        const rz = toWorldZ(layout.rolloverBox.y + layout.rolloverBox.height / 2);
        const rw = layout.rolloverBox.width * worldScale * 0.85;
        const rd = ((layout.rolloverBox.height * worldScale) / SIN_PITCH) * 0.82;
        const layers = Math.min(4, shown.rollover.length);
        r3.material('brass');
        for (let i = 0; i < layers; i++) {
          r3.box(rx, 0.035 + i * 0.045, rz, rw, 0.038, rd, BRASS, 0.01);
        }
      }

      cast.end();
    },
    drawOver(r, nextLayout, view) {
      beginFrame2D();
      const { state, phase, selectedCard, dragging, reveal, ended, endMessage } = view;
      const calm = r.reducedMotion;
      const shownReveal = !reveal || calm || reveal.t >= REVEAL_FLIP_AT;
      const hideReveal = reveal !== null && !shownReveal;
      const shown = hideReveal && view.preState ? view.preState : state;
      drawScoreBadges2D(r, nextLayout, shown);

      if ((phase === 'pass' || (phase === 'pass0' && !reveal)) && !ended) {
        drawPassCurtain2D(r, nextLayout, view);
        drawButtons2D(r, nextLayout, view);
        return;
      }

      drawOpponentPips2D(r, nextLayout, shown, hideReveal && state.mode === 'duo' ? 'pick1' : phase);

      // Projected crate label.
      const active = activeCrates(shown);
      const crateVal = reveal ? reveal.crateSum : currentCrateValue(shown);
      if (active.length > 0 || reveal) {
        const cb = nextLayout.crateBox;
        project(camera, toWorldX(cb.x + cb.width / 2), 0.12, toWorldZ(cb.y + cb.height / 2), pt);
        const good = crateVal > 0;
        const bad = crateVal < 0;
        const ink = good ? C.crateGoodInk : bad ? C.crateBadInk : C.ivory;
        const vs = Math.max(readable(r, 22), Math.min(34, cb.height * 0.42));
        r.text(signed(crateVal), pt[0] + 10, pt[1] - 4, vs, ink, TXT_CENTER_BOLD);
        if (good) drawAcornIcon(r, pt[0] - vs * 1.1, pt[1] - 4, Math.min(24, cb.height * 0.28), C.brassLight, C.crateGoodEdge);
        else if (bad) drawRaindrop(r, pt[0] - vs * 1.1, pt[1] - 4, Math.min(22, cb.height * 0.26), C.raindrop);
        const sub = good ? texts.crateGood : bad ? texts.crateBad : texts.crateZero;
        r.text(sub, pt[0], pt[1] + cb.height * 0.28, readable(r, 12.2), ink, TXT_CENTER_LABEL);
      }

      // Deck count badge.
      const leftCrates = Math.max(0, HAND_SIZE - shown.turn);
      if (leftCrates > 0) {
        const db = nextLayout.deckBox;
        project(camera, toWorldX(db.x + db.width / 2), 0.1, toWorldZ(db.y + db.height / 2), pt);
        r.circle(pt[0], pt[1], Math.max(12, readable(r, 12.2) * 0.9), C.ivory);
        r.text(String(leftCrates), pt[0], pt[1], readable(r, 12.4), C.ink, TXT_CENTER_BOLD);
      }

      // Rollover label.
      const rb = nextLayout.rolloverBox;
      if (shown.rollover.length > 0) {
        r.text(texts.rollLabel, rb.x + rb.width / 2, rb.y + 16, readable(r, 12.2), C.amberText, TXT_CENTER_LABEL);
        r.text(signed(sumOf(shown.rollover)), rb.x + rb.width / 2, rb.y + rb.height * 0.6, readable(r, 18), C.ivory, TXT_CENTER_BOLD);
      } else {
        const last = shown.history[shown.history.length - 1];
        r.text(texts.histLabel, rb.x + rb.width / 2, rb.y + 16, readable(r, 12.2), C.spentInk, TXT_CENTER_LABEL);
        r.text(last ? `${last.card0}/${last.card1}` : '—', rb.x + rb.width / 2, rb.y + rb.height * 0.6, readable(r, 13), C.ivory, TXT_CENTER_LABEL);
      }

      // Reveal / selected card numerals projected cleanly above pedestals.
      const drawCardOverlay = (pose: CardPose, rect: Rect, value: number) => {
        project(camera, pose.x, pose.y + 0.03, pose.z, pt);
        const w = rect.width;
        const h = rect.height;
        const ns = Math.max(readable(r, 12.6), Math.min(22, h * 0.36, w * 0.44));
        r.text(String(value), pt[0], pt[1] - h * 0.16, ns, C.ink, TXT_CENTER_BOLD);
        const isz = Math.min(w * 0.4, h * 0.32, 20);
        if (value >= 7) drawAcornIcon(r, pt[0], pt[1] + h * 0.22, isz, C.acornBody, C.acornCap);
        else drawLeafIcon(r, pt[0], pt[1] + h * 0.22, isz, C.leafBody, C.leafInk);
      };

      if (reveal && shownReveal) {
        drawCardOverlay(myPedPose, nextLayout.myPedestal, reveal.card0);
        drawCardOverlay(oppPedPose, nextLayout.oppPedestal, reveal.card1);
        const arrow = reveal.winner === 0 ? '▸' : reveal.winner === 1 ? '◂' : '=';
        r.text(arrow, nextLayout.vsBox.x + nextLayout.vsBox.width / 2, nextLayout.vsBox.y + nextLayout.vsBox.height / 2, readable(r, 20), C.brassLight, TXT_CENTER_BOLD);
      } else if (!reveal) {
        if (selectedCard > 0) drawCardOverlay(myPedPose, nextLayout.myPedestal, selectedCard);
        if (!nextLayout.flatPhone) {
          r.text(texts.vsLabel, nextLayout.vsBox.x + nextLayout.vsBox.width / 2, nextLayout.vsBox.y + nextLayout.vsBox.height / 2, readable(r, 12.2), C.amberText, TXT_CENTER_LABEL);
        }
      }

      // Active player hand numerals & acorn/leaf shapes.
      if (state.mode !== 'duo' || !reveal) {
        const activeMask = phase === 'pick1' ? shown.usedMask1 : shown.usedMask0;
        for (let i = 0; i < HAND_SIZE; i++) {
          const rect = nextLayout.handCards[i];
          const card = i + 1;
          const pose = handPoses[i];
          if (!isCardAvailable(activeMask, card)) {
            r.text(String(card), rect.x + rect.width / 2, rect.y + rect.height / 2, readable(r, 12.2), C.spentInk, TXT_CENTER_LABEL);
            continue;
          }
          project(camera, pose.x, pose.y + 0.03, pose.z, pt);
          const ns = Math.max(readable(r, 12.6), Math.min(22, rect.height * 0.36, rect.width * 0.44));
          r.text(String(card), pt[0], pt[1] - rect.height * 0.16, ns, C.ink, TXT_CENTER_BOLD);
          const isz = Math.min(rect.width * 0.38, rect.height * 0.3, 18);
          if (card >= 7) drawAcornIcon(r, pt[0], pt[1] + rect.height * 0.22, isz, C.acornBody, C.acornCap);
          else drawLeafIcon(r, pt[0], pt[1] + rect.height * 0.22, isz, C.leafBody, C.leafInk);
        }
      }

      drawButtons2D(r, nextLayout, view);

      if (dragging) {
        const dRect: Rect = {
          x: dragging.x - nextLayout.handCards[0].width / 2,
          y: dragging.y - nextLayout.handCards[0].height / 2,
          width: nextLayout.handCards[0].width,
          height: nextLayout.handCards[0].height,
        };
        drawBidCard2D(r, dRect, dragging.card, true, false, false, 0.04, 8);
      }

      if (ended) drawSummary2D(r, nextLayout, state, endMessage);
    },
  };
}
