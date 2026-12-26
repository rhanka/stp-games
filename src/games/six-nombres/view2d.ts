import { tied } from '../../core/words';
import { drawButton, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { ACTION_IDS, type ActionId, type Layout } from './layout';
import { OP_SYM, OPS, type Op, type Step, type Stone, type Tier, formatStep, opBlockReason } from './rules';
import { formatTime, texts } from './texts';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
export const P = {
  wallDay: hex(0x88a8b8), wallNight: hex(0x1f283a), passDay: hex(0x6c8696), passNight: hex(0x151c2c),
  deskDay: hex(0x7c5335), deskNight: hex(0x3f281a), plankDay: hex(0x664128), plankNight: hex(0x2e1c12),
  slateDay: hex(0x232c33), slateNight: hex(0x1a2128), slateFrame: hex(0x5b3b24), chalk: hex(0xf5f2e8),
  paperDay: hex(0xf6eedf), paperNight: hex(0x2c2420), paperEdgeDay: hex(0x846c50), paperEdgeNight: hex(0x7a6a58),
  woodDay: hex(0xf2e2c4), woodNight: hex(0xd9c5a0), woodRim: hex(0x78522d),
  brassDay: hex(0xebd080), brassNight: hex(0xd4b25c), brassRim: hex(0x8a6120),
  madeDay: hex(0xf5efe2), madeNight: hex(0xe2d7c2), madeRim: hex(0x6e542e),
  stoneInk: hex(0x1c140e), gold: hex(0xf2b938), hint: hex(0x3b8e4f), warn: hex(0xc63d2c),
  parcel: hex(0xc79964), parcelDark: hex(0x8f6639), twine: hex(0xb53c2d),
  btnDay: hex(0xf6eedf), btnNight: hex(0x352f2b), btnOffDay: hex(0xd3c8b8), btnOffNight: hex(0x26211e),
  btnOffInkDay: hex(0x4f3e2b), btnOffInkNight: hex(0xb8a894),
  btnEdgeDay: hex(0x785c42), btnEdgeNight: hex(0x8e7c68), white: hex(0xffffff),
};

export interface ReviewInfo {
  readonly reached: number;
  readonly points: number;
  readonly tier: Tier;
  readonly solution: readonly Step[];
}
export interface DrawState {
  readonly stones: readonly Stone[];
  readonly target: number;
  readonly roundIndex: number;
  readonly roundTotal: number;
  readonly totalScore: number;
  readonly showTimer: boolean;
  readonly elapsedMs: number;
  readonly history: readonly Step[];
  readonly selA: number;
  readonly selB: number;
  readonly selOp: Op | null;
  readonly hintA: number;
  readonly hintB: number;
  readonly hintOp: Op | null;
  readonly hintUndo: boolean;
  readonly cursor: number;
  readonly focusBtn?: Op | ActionId | 'next' | null;
  readonly pressed: Op | ActionId | 'next' | null;
  readonly dragFrom: number;
  readonly dragMoved: boolean;
  readonly dragX: number;
  readonly dragY: number;
  readonly exactHit: boolean;
  readonly bellT: number;
  readonly parcelT: number;
  readonly review: ReviewInfo | null;
}

const optR = { radius: 0 }, optRS = { radius: 0, stroke: 0 }, optS = { stroke: 0 };
const optC = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optBold = { align: 'center' as const, baseline: 'middle' as const, weight: 'bold' as const };

function drawUndoLabel(r: Renderer, label: string, cx: number, cy: number, fs: number, color: Color): void {
  const half = r.measureText(label, fs, optBold) / 2;
  const x = cx + fs * (19 / 28);
  const tip = x - half - fs * (19 / 14);
  const wing = Math.round(fs * (4 / 14));
  const lw = Math.max(1.4, fs * (1.8 / 14));
  r.line(tip, cy, tip + fs * (11 / 14), cy, lw, color);
  r.line(tip, cy, tip + wing, cy - wing, lw, color);
  r.line(tip, cy, tip + wing, cy + wing, lw, color);
  r.text(label, x, cy, fs, color, optBold);
}
const optT = { align: 'center' as const, baseline: 'middle' as const, weight: 'title' as const };
const optL = { align: 'left' as const, baseline: 'middle' as const, weight: 'normal' as const };
const optRLabel = { align: 'right' as const, baseline: 'middle' as const, weight: 'label' as const };
const mtn = [0, 0, 0, 0, 0, 0];

const stoneFill = (s: Stone, dark: boolean): Color =>
  s.kind === 'brass' ? (dark ? P.brassNight : P.brassDay) : s.kind === 'made' ? (dark ? P.madeNight : P.madeDay) : (dark ? P.woodNight : P.woodDay);
const stoneRim = (s: Stone): Color => (s.kind === 'brass' ? P.brassRim : s.kind === 'made' ? P.madeRim : P.woodRim);

export function drawCounter2D(r: Renderer, l: Layout, s: DrawState) {
  const dark = r.theme.dark;
  r.clear(dark ? P.deskNight : P.deskDay);
  const topH = l.wide ? 12 : 42;
  r.rect(0, 0, l.width, topH, dark ? P.wallNight : P.wallDay);
  if (!l.wide) {
    mtn[0] = 20; mtn[1] = topH; mtn[2] = 105; mtn[3] = 8; mtn[4] = 190; mtn[5] = topH;
    r.poly(mtn, dark ? P.passNight : P.passDay);
    mtn[0] = 160; mtn[1] = topH; mtn[2] = 260; mtn[3] = 12; mtn[4] = 350; mtn[5] = topH;
    r.poly(mtn, dark ? P.passNight : P.passDay);
  }
  const plank = dark ? P.plankNight : P.plankDay;
  for (let y = topH + 34; y < l.height; y += 44) r.line(0, y, l.width, y, 2, plank);
  optR.radius = 12;
  r.rect(l.counter.x - 6, l.counter.y - 6, l.counter.width + 12, l.counter.height + 12, plank, optR);
  for (let i = 0; i < s.stones.length; i++) {
    if (i === s.dragFrom && s.dragMoved) continue;
    drawStoneShape(r, l.stones[i].x, l.stones[i].y, l.stones[i].width, l.stones[i].height, s.stones[i], dark);
  }
}

function drawStoneShape(r: Renderer, x: number, y: number, w: number, h: number, st: Stone, dark: boolean) {
  const fill = stoneFill(st, dark), rim = stoneRim(st);
  if (st.kind === 'brass') {
    const rad = Math.min(w, h) * 0.48, cx = x + w / 2, cy = y + h / 2;
    r.circle(cx + 1, cy + 3, rad, P.plankNight);
    r.circle(cx, cy, rad, fill);
    optS.stroke = 3; r.circle(cx, cy, rad, rim, optS);
    optS.stroke = 1.5; r.circle(cx, cy, rad * 0.78, rim, optS);
  } else if (st.kind === 'made') {
    optR.radius = Math.min(w, h) * 0.34;
    r.rect(x + 1, y + 3, w, h, P.plankNight, optR);
    r.rect(x, y, w, h, fill, optR);
    optRS.radius = optR.radius; optRS.stroke = 3; r.rect(x, y, w, h, rim, optRS);
    optRS.radius = optR.radius - 4; optRS.stroke = 1.5; r.rect(x + 4, y + 4, w - 8, h - 8, rim, optRS);
  } else {
    optR.radius = 10;
    r.rect(x + 1, y + 3, w, h, P.plankNight, optR);
    r.rect(x, y, w, h, fill, optR);
    optRS.radius = 10; optRS.stroke = 3; r.rect(x, y, w, h, rim, optRS);
  }
}

export function drawOverlay(r: Renderer, l: Layout, s: DrawState, is3D: boolean) {
  const dark = r.theme.dark;
  const ink = dark ? P.chalk : P.stoneInk;
  const minFont = 12.2 / (r.pixels ?? 1);
  const labelFs = Math.max(15, minFont);
  const sl = l.slate;
  optR.radius = 10;
  r.rect(sl.x - 3, sl.y - 3, sl.width + 6, sl.height + 6, P.slateFrame, optR);
  optR.radius = 7;
  r.rect(sl.x, sl.y, sl.width, sl.height, dark ? P.slateNight : P.slateDay, optR);
  r.text(texts.targetLabel, sl.x + 14, sl.y + 20, labelFs, P.chalk, optL);
  r.text(String(s.target), sl.x + sl.width / 2, sl.y + sl.height * 0.54, Math.max(l.wide ? 36 : 40, minFont * 2), P.chalk, optT);
  r.text(`${s.roundIndex + 1} / ${s.roundTotal}`, sl.x + sl.width - 14, sl.y + 20, labelFs, P.chalk, optRLabel);
  if (s.showTimer) r.text(formatTime(s.elapsedMs), sl.x + sl.width - 14, sl.y + sl.height - 18, labelFs, P.chalk, optRLabel);

  const bellX = sl.x + sl.width / 2 + 54, bellY = sl.y + sl.height - 20;
  const wobble = !r.reducedMotion && s.bellT > 0 ? Math.sin(s.bellT * 30) * 3 : 0;
  r.circle(bellX + wobble, bellY, 10, P.brassDay);
  optR.radius = 2;
  r.rect(bellX - 13 + wobble, bellY + 4, 26, 4, P.brassRim, optR);
  if (!r.reducedMotion && s.bellT > 0) {
    optS.stroke = 2; r.circle(bellX, bellY, 14 + (1 - s.bellT) * 14, P.gold, optS);
  }
  const parcelStart = bellX + 18;
  const parcelMaxX = sl.x + sl.width - (s.showTimer ? 87 : 36);
  const travel = Math.max(0, parcelMaxX - parcelStart);
  const px = parcelStart + (r.reducedMotion ? (s.exactHit ? travel : 0) : s.parcelT * travel);
  optR.radius = 3;
  r.rect(px, sl.y + sl.height - 28, 22, 16, P.parcel, optR);
  r.line(px + 11, sl.y + sl.height - 28, px + 11, sl.y + sl.height - 12, 2, P.twine);

  const ex = l.expr;
  optR.radius = 9;
  r.rect(ex.x, ex.y, ex.width, ex.height, dark ? P.paperNight : P.paperDay, optR);
  optRS.radius = 9; optRS.stroke = 2;
  r.rect(ex.x, ex.y, ex.width, ex.height, dark ? P.paperEdgeNight : P.paperEdgeDay, optRS);
  const last = s.history.length ? s.history[s.history.length - 1] : null;
  const live = s.selA >= 0 && s.selOp && s.selB >= 0 ? `${s.stones[s.selA].value} ${OP_SYM[s.selOp]} ${s.stones[s.selB].value}`
    : s.selA >= 0 && s.selOp ? `${s.stones[s.selA].value} ${OP_SYM[s.selOp]} ?`
    : last ? formatStep(last) : texts.historyEmpty;
  const padX = ex.width < 120 ? 6 : 10;
  const maxW = ex.width - padX * 2;
  const maxBottom = ex.y + ex.height - 12;
  const liveFs = Math.max(l.wide ? 15 : 16, minFont);
  const nextY = drawPanelText(r, live, ex.x + padX, ex.y + 18, maxW, maxBottom, liveFs, minFont, ink);
  const rowH = Math.max(21, labelFs * 1.35);
  const histStart = Math.max(nextY + (ex.width < 120 ? 4 : 6), ex.y + 42);
  const maxLines = l.wide ? Math.max(0, Math.floor((maxBottom - histStart) / rowH) + 1) : 2;
  const start = Math.max(0, s.history.length - maxLines);
  let histY = histStart;
  for (let i = start; i < s.history.length && histY <= maxBottom; i++) {
    histY = drawPanelText(r, formatStep(s.history[i]), ex.x + padX, histY, maxW, maxBottom, labelFs, minFont, ink);
  }

  const stoneFs = Math.max(26, minFont * 1.4);
  for (let i = 0; i < s.stones.length; i++) {
    const st = s.stones[i], b = l.stones[i];
    if (i === s.dragFrom && s.dragMoved) continue;
    if (is3D) {
      r.circle(b.x + b.width / 2, b.y + b.height / 2, Math.min(b.width, b.height) * 0.42, stoneFill(st, dark));
      optS.stroke = 2; r.circle(b.x + b.width / 2, b.y + b.height / 2, Math.min(b.width, b.height) * 0.42, stoneRim(st), optS);
    }
    if (i === s.selA || i === s.selB) { optRS.radius = 12; optRS.stroke = 4; r.rect(b.x - 2, b.y - 2, b.width + 4, b.height + 4, P.gold, optRS); }
    if (i === s.hintA || i === s.hintB) { optRS.radius = 14; optRS.stroke = 3; r.rect(b.x - 4, b.y - 4, b.width + 8, b.height + 8, P.hint, optRS); }
    if (i === s.cursor) { optRS.radius = 10; optRS.stroke = 2.5; r.rect(b.x + 2, b.y + 2, b.width - 4, b.height - 4, P.warn, optRS); }
    r.text(String(st.value), b.x + b.width / 2, b.y + b.height / 2, stoneFs, P.stoneInk, optC);
  }
  if (s.dragFrom >= 0 && s.dragMoved && s.stones[s.dragFrom]) {
    const st = s.stones[s.dragFrom], b = l.stones[s.dragFrom];
    drawStoneShape(r, s.dragX - b.width / 2, s.dragY - b.height / 2, b.width, b.height, st, dark);
    r.text(String(st.value), s.dragX, s.dragY, stoneFs, P.stoneInk, optC);
  }

  for (const op of OPS) {
    const b = l.ops[op];
    const blocked = s.selA >= 0 && s.selB >= 0 && opBlockReason(s.stones[s.selA].value, op, s.stones[s.selB].value) !== null;
    const active = s.selOp === op || s.pressed === op;
    const hinted = s.hintOp === op;
    const focused = s.focusBtn === op;
    const fill = active ? P.gold : blocked ? (dark ? P.btnOffNight : P.btnOffDay) : (dark ? P.btnNight : P.btnDay);
    const txt = active ? P.stoneInk : blocked ? (dark ? P.btnOffInkNight : P.btnOffInkDay) : (dark ? P.chalk : P.stoneInk);
    optR.radius = 10; r.rect(b.x, b.y, b.width, b.height, fill, optR);
    optRS.radius = 10; optRS.stroke = focused || hinted ? 3.5 : 2;
    r.rect(b.x, b.y, b.width, b.height, focused ? P.warn : hinted ? P.hint : (dark ? P.btnEdgeNight : P.btnEdgeDay), optRS);
    r.text(OP_SYM[op], b.x + b.width / 2, b.y + b.height / 2, Math.max(28, minFont * 1.4), txt, optC);
    if (blocked) r.line(b.x + 12, b.y + b.height - 12, b.x + b.width - 12, b.y + 12, 2.5, P.warn);
  }

  if (s.review) {
    drawReviewCard(r, l, s.review, s.roundIndex + 1 >= s.roundTotal, s.pressed === 'next', s.focusBtn === 'next', dark, minFont);
    return;
  }
  for (const id of ACTION_IDS) {
    const b = l.actions[id];
    const held = s.pressed === id;
    const focused = s.focusBtn === id;
    if (id === 'undo') {
      const look = s.history.length > 0 ? 'ready' : 'flat';
      const mid = drawButton(r, b, look, held, focused, 10);
      const fs = Math.max(b.width < 96 ? 12.2 : l.wide ? 14 : 15, minFont);
      drawUndoLabel(r, texts.buttons.undo, b.x + b.width / 2, mid, fs, inkOf(r.theme, look));
      if (s.hintUndo) {
        optRS.radius = 10; optRS.stroke = 3.5;
        r.rect(b.x, b.y, b.width, b.height, P.hint, optRS);
      }
      continue;
    }
    const pulse = id === 'validate' && s.exactHit;
    const fill = held || pulse ? P.gold : (dark ? P.btnNight : P.btnDay);
    const txt = held || pulse ? P.stoneInk : (dark ? P.chalk : P.stoneInk);
    optR.radius = 10; r.rect(b.x, b.y, b.width, b.height, fill, optR);
    optRS.radius = 10; optRS.stroke = focused ? 3.5 : 2;
    r.rect(b.x, b.y, b.width, b.height, focused ? P.warn : (dark ? P.btnEdgeNight : P.btnEdgeDay), optRS);
    r.text(texts.buttons[id], b.x + b.width / 2, b.y + b.height / 2, Math.max(l.wide ? 15 : 16, minFont), txt, optC);
  }
}

export function drawPanelText(
  r: Renderer, text: string, x: number, y: number, maxW: number, maxBottom: number, fs: number, minFont: number, color: Color,
): number {
  const fullW = r.measureText(text, fs, optL);
  if (fullW <= maxW) {
    r.text(text, x, y, fs, color, optL);
    return y + Math.max(20, fs * 1.35);
  }
  const words = tied(text).split(' ');
  if (words.length > 1) {
    const wrappedFs = Math.max(minFont, Math.min(fs, maxW < 100 ? 10 : fs));
    const step = Math.max(15, wrappedFs * 1.35);
    let cur = '';
    let cy = y;
    for (let i = 0; i < words.length; i++) {
      const cand = cur ? `${cur} ${words[i]}` : words[i];
      if (cur && r.measureText(cand, wrappedFs, optL) > maxW) {
        const cw = r.measureText(cur, wrappedFs, optL);
        const lineFs = cw > maxW ? Math.max(minFont, (wrappedFs * maxW) / cw) : wrappedFs;
        if (cy <= maxBottom) r.text(cur, x, cy, lineFs, color, optL);
        cy += step;
        cur = words[i];
      } else {
        cur = cand;
      }
    }
    if (cur && cy <= maxBottom) {
      const cw = r.measureText(cur, wrappedFs, optL);
      const lineFs = cw > maxW ? Math.max(minFont, (wrappedFs * maxW) / cw) : wrappedFs;
      r.text(cur, x, cy, lineFs, color, optL);
      cy += step;
    }
    return cy;
  }
  const shrunk = Math.max(minFont, (fs * maxW) / fullW);
  r.text(text, x, y, shrunk, color, optL);
  return y + Math.max(20, shrunk * 1.35);
}

function drawReviewCard(
  r: Renderer, l: Layout, rev: ReviewInfo, last: boolean, held: boolean, focused: boolean, dark: boolean, minFont: number,
) {
  const c = l.card, nb = l.nextBtn;
  optR.radius = 14; r.rect(c.x, c.y, c.width, c.height, dark ? P.paperNight : P.paperDay, optR);
  optRS.radius = 14; optRS.stroke = 3; r.rect(c.x, c.y, c.width, c.height, P.brassRim, optRS);
  const ink = dark ? P.chalk : P.stoneInk;
  const cx = c.x + c.width / 2;
  const bodyFs = Math.max(l.wide ? 15 : 16, minFont);
  const target = rev.solution.length ? rev.solution[rev.solution.length - 1].result : rev.reached;
  r.text(texts.tierTitle[rev.tier], cx, c.y + 30, Math.max(24, minFont), ink, optT);
  r.text(`${texts.reached(rev.reached, target)}  ·  ${texts.pts(rev.points)}`, cx, c.y + 62, bodyFs, ink, optC);
  r.text(texts.solutionLabel, c.x + 18, c.y + 94, bodyFs, ink, optL);
  const gap = l.wide ? 24 : 30;
  for (let i = 0; i < rev.solution.length; i++) {
    r.text(formatStep(rev.solution[i]), c.x + 24, c.y + 124 + i * gap, Math.max(l.wide ? 15 : 17, minFont), ink, optL);
  }
  optR.radius = 12; r.rect(nb.x, nb.y, nb.width, nb.height, held ? P.brassNight : P.gold, optR);
  optRS.radius = 12; optRS.stroke = focused ? 3.5 : 2; r.rect(nb.x, nb.y, nb.width, nb.height, focused ? P.warn : P.brassRim, optRS);
  r.text(last ? texts.buttons.finish : texts.buttons.next, nb.x + nb.width / 2, nb.y + nb.height / 2, Math.max(18, minFont), P.stoneInk, optC);
}
