import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { mix, withAlpha } from '../../gl/color';
import { drawButton, inkOf } from '../../gl/ivory';
import { drawFrame, drawHollow, drawPlate, drawTable, woodsOf } from '../../gl/wood';
import type { Color, Renderer, Theme } from '../../gl/types';
import {
  TOOLBAR_HEIGHT,
  TOOLBAR_WIDTH,
  TOOLBAR_X,
  TOOLBAR_Y,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  cellRect,
  colOf,
  createBoard,
  generateMines,
  layoutFor,
  nearestCellAt,
  neighborStats,
  parseLevel,
  placeMines,
  remainingMarks,
  rowOf,
  toggleFlag,
  totalSafeCells,
  uncover,
  uncoveredSafeCount,
} from './rules';
import type { BoardLayout, BoardState, LevelConfig, LevelId } from './rules';
import { texts } from './texts';

/**
 * Démineur doux: the mines are hedgehogs asleep in the grass. Uncovering
 * one only wakes it; the round then ends kindly, after a short animation.
 *
 * Input follows the real event order of the core: actions happen on
 * pointer release, and never before it. On the board the finger can
 * rest as long as it likes and slide to correct its aim before
 * releasing — the highlighted cell and the enlarged bubble (always
 * above the finger, or beside it in the top rows) always show exactly
 * what the release will play with the selected tool, and sliding out
 * of the board cancels. Both read the same `cellAction` below, so
 * they cannot disagree: on an open number whose marks are all placed
 * the release opens its neighbors with either tool, and on any other
 * open number bubble and status say the same thing with both tools.
 * Marking is the visible mark tool, or the secondary action (right
 * mouse button, X key). A swipe reported after the pointer up never
 * triggers a second action.
 */

function levelName(id: LevelId): string {
  if (id === 'moyen') return texts.levelMoyen;
  if (id === 'difficile') return texts.levelDifficile;
  return texts.levelFacile;
}

const meta: GameMeta = {
  id: 'demineur',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [...texts.rules],
  players: 1,
  hands: 'one',
  categories: ['reflexion'],
  // Nothing moves by itself: there is all the time needed.
  energy: 'calm',
  view: { width: VIEW_WIDTH, height: VIEW_HEIGHT },
  // Each safe square is deduced from the numbers around it, with all the time needed.
  educational: true,
  options: [
    {
      id: 'niveau',
      label: texts.optionLevel,
      choices: [
        { value: 'facile', label: texts.levelFacile },
        { value: 'moyen', label: texts.levelMoyen },
        { value: 'difficile', label: texts.levelDifficile },
      ],
      default: 'facile',
    },
  ],
};

export type Tool = 'uncover' | 'mark';
export type Phase = 'playing' | 'preparing' | 'ending' | 'ended';

/** Toolbar geometry: two segments of 104 units, then the remaining-marks counter. */
export const SEGMENT_WIDTH = 104;
const SEGMENT_GAP = 8;
const COUNTER_X = TOOLBAR_X + SEGMENT_WIDTH * 2 + SEGMENT_GAP;
const COUNTER_WIDTH = TOOLBAR_WIDTH - SEGMENT_WIDTH * 2 - SEGMENT_GAP;

/** Seconds the final position stays visible before the outcome is set. */
const WIN_HOLD_SECONDS = 0.8;
const LOSE_HOLD_SECONDS = 0.9;
/** Mines tried per frame while the solvable placement is searched in slices. */
const GENERATION_ATTEMPTS_PER_FRAME = 3;
/**
 * Smallest canvas text size in logical units. At the real scale of a
 * 360x640 window (about 336/360, see VIEW_HEIGHT in rules.ts) 14 units
 * is about 13.1 CSS px, so every canvas text stays at or above the
 * 12 CSS px floor there.
 */
export const MIN_TEXT_SIZE = 14;
/** Revealed number size in logical units: 19 is about 17.7 CSS px at that scale. */
export const NUMBER_TEXT_SIZE = 19;

function segmentAt(x: number, y: number): Tool | null {
  if (y < TOOLBAR_Y || y > TOOLBAR_Y + TOOLBAR_HEIGHT) return null;
  if (x >= TOOLBAR_X && x < TOOLBAR_X + SEGMENT_WIDTH) return 'uncover';
  const markX = TOOLBAR_X + SEGMENT_WIDTH + SEGMENT_GAP;
  if (x >= markX && x < markX + SEGMENT_WIDTH) return 'mark';
  return null;
}

/** Largest size at or below `base`, never under `floor`, whose measured width fits `maxWidth`. */
function fitTextSize(
  r: Renderer,
  text: string,
  maxWidth: number,
  base: number,
  floor: number,
  weight: 'normal' | 'bold' = 'bold',
): number {
  let size = base;
  while (size > floor && r.measureText(text, size, { weight }) > maxWidth) size -= 0.5;
  return size;
}

function luminance(color: Color): number {
  const linear = (channel: number): number => {
    const c = Math.min(1, Math.max(0, channel));
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2]);
}

export function contrastRatio(a: Color, b: Color): number {
  const first = luminance(a);
  const second = luminance(b);
  const [hi, lo] = first >= second ? [first, second] : [second, first];
  return (hi + 0.05) / (lo + 0.05);
}

/** Background of a revealed cell, shared by the drawing and the digit color choice. */
export function revealedBackground(theme: Theme): Color {
  return mix(theme.surface, theme.background, 0.35);
}

/**
 * Background of a covered cell: the raised surface tinted toward the
 * green of the lawns, so a covered cell reads clearly apart from the
 * pale revealed background in light and dark themes alike (the grass
 * blades on top carry the same distinction by shape).
 */
export function coveredBackground(theme: Theme): Color {
  return mix(theme.raised, theme.vivid[4], theme.dark ? 0.42 : 0.58);
}

/**
 * Color for a revealed number: the theme piece color for that number,
 * darkened or lightened until it reaches 4.5:1 on the revealed-cell
 * background in the current theme. The digit glyph itself carries the
 * distinction, so color is never the only cue.
 */
export function numberColor(r: Renderer, count: number): Color {
  const theme = r.theme;
  const background = revealedBackground(theme);
  const piece = theme.pieces[(count - 1 + 8) % 8];
  const target: Color = luminance(background) > 0.4 ? [0, 0, 0, 1] : [1, 1, 1, 1];
  let color: Color = piece;
  for (let step = 0; step < 16 && contrastRatio(color, background) < 4.5; step++) {
    color = mix(color, target, 0.18);
  }
  return color;
}

/** Magnifying glass: the uncover tool icon (circle outline plus handle). */
function drawUncoverIcon(r: Renderer, cx: number, cy: number, color: Color): void {
  r.circle(cx - 1.5, cy - 2, 6, color, { stroke: 3 });
  r.line(cx + 2.5, cy + 2.5, cx + 8, cy + 8, 3.5, color);
}

/** The flag on ivory, in both lights. */
const FLAG: Color = [0.7, 0.2, 0.12, 1];

/** Flag on a pole: the mark tool icon, also used on marked cells. */
function drawFlagIcon(r: Renderer, cx: number, cy: number, color: Color, flagColor: Color, reach: number): void {
  const half = reach * 0.72;
  r.line(cx, cy - half, cx, cy + half, 3, color);
  r.line(cx - reach * 0.55, cy + half, cx + reach * 0.55, cy + half, 3, color);
  r.poly([cx, cy - half, cx + reach * 0.95, cy - half + reach * 0.42, cx, cy - half + reach * 0.84], flagColor);
}

/** Grass blades on a covered cell: every covered cell looks the same, mines included. */
function drawGrass(r: Renderer, cx: number, cy: number, size: number): void {
  const blade = withAlpha(r.theme.success, 0.85);
  const droop = size * 0.22;
  const rise = size * 0.3;
  r.line(cx - droop * 0.8, cy + droop * 0.55, cx - droop, cy - rise * 0.4, 2.2, blade);
  r.line(cx, cy + droop * 0.6, cx - droop * 0.15, cy - rise, 2.2, blade);
  r.line(cx + droop * 0.8, cy + droop * 0.55, cx + droop, cy - rise * 0.5, 2.2, blade);
  r.circle(cx - droop * 0.45, cy + droop * 0.62, 1.4, blade);
  r.circle(cx + droop * 0.5, cy + droop * 0.62, 1.4, blade);
}

/**
 * A hedgehog drawn with shapes only: spiky half-disc body, pale face at
 * the front, an ear and a nose. Asleep it shows a closed eye and a drawn
 * "Z"; awake the eye opens and an exclamation mark pops above its back.
 */
function drawHedgehog(r: Renderer, cx: number, cy: number, size: number, awake: boolean, scale: number): void {
  const theme = r.theme;
  const unit = size * scale;
  const rx = unit * 0.4;
  const ry = unit * 0.3;
  const bodyCx = cx - unit * 0.03;
  const bodyCy = cy + unit * 0.1;
  const body = mix(theme.pieces[1], theme.text, 0.3);

  const arc: number[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const angle = Math.PI - (i / steps) * Math.PI;
    arc.push(bodyCx + Math.cos(angle) * rx, bodyCy - Math.sin(angle) * ry);
  }
  arc.push(bodyCx + rx, bodyCy, bodyCx - rx, bodyCy);
  r.poly(arc, body);

  const spike = withAlpha(theme.text, 0.75);
  for (let i = 0; i < 7; i++) {
    const angle = Math.PI * (0.12 + (i / 6) * 0.76);
    const x1 = bodyCx + Math.cos(angle) * rx * 0.96;
    const y1 = bodyCy - Math.sin(angle) * ry * 0.96;
    r.line(x1, y1, x1 + Math.cos(angle) * unit * 0.09, y1 - Math.sin(angle) * unit * 0.09, 2, spike);
  }

  const faceX = bodyCx + rx * 0.58;
  const faceY = bodyCy - ry * 0.18;
  const faceR = unit * 0.17;
  r.circle(faceX, faceY, faceR, mix(theme.pieces[1], theme.raised, 0.55));
  // Ear: a small triangle on top of the face.
  r.poly(
    [faceX - faceR * 0.5, faceY - faceR * 0.75, faceX + faceR * 0.25, faceY - faceR * 1.25, faceX + faceR * 0.55, faceY - faceR * 0.55],
    body,
  );
  // Nose at the front point of the face.
  r.circle(faceX + faceR * 0.92, faceY + faceR * 0.28, Math.max(1.4, unit * 0.04), theme.text);
  const eyeX = faceX + faceR * 0.22;
  const eyeY = faceY - faceR * 0.22;
  if (awake) {
    r.circle(eyeX, eyeY, Math.max(1.5, unit * 0.045), theme.text);
    // Exclamation above the back: a stroke and a dot, both shapes.
    const bangX = bodyCx - rx * 0.55;
    const bangY = bodyCy - ry - unit * 0.2;
    r.line(bangX, bangY - unit * 0.12, bangX, bangY + unit * 0.03, 2.6, theme.text);
    r.circle(bangX, bangY + unit * 0.11, 1.8, theme.text);
  } else {
    r.line(eyeX - unit * 0.05, eyeY, eyeX + unit * 0.05, eyeY + unit * 0.02, 2, theme.text);
    // A "Z" drawn with three strokes, floating by the back spikes.
    const zx = bodyCx - rx - unit * 0.16;
    const zy = bodyCy - ry - unit * 0.16;
    const zw = unit * 0.13;
    const zh = unit * 0.15;
    const zed = withAlpha(theme.textSecondary, 0.9);
    r.line(zx, zy, zx + zw, zy, 2, zed);
    r.line(zx + zw, zy, zx, zy + zh, 2, zed);
    r.line(zx, zy + zh, zx + zw, zy + zh, 2, zed);
  }
}

/** Cursor frame, drawn before the cell it surrounds so no fill or text can cover it. */
function drawCursorFrame(r: Renderer, x: number, y: number, size: number): void {
  const grow = 3;
  const { mark } = woodsOf(r.theme);
  r.rect(x - grow, y - grow, size + grow * 2, size + grow * 2, mark, { radius: 11, stroke: 3.5 });
  const d = 4.5;
  const corners: readonly (readonly [number, number])[] = [
    [x - grow, y - grow],
    [x + size + grow, y - grow],
    [x - grow, y + size + grow],
    [x + size + grow, y + size + grow],
  ];
  for (const [cornerX, cornerY] of corners) {
    r.poly([cornerX, cornerY - d, cornerX + d, cornerY, cornerX, cornerY + d, cornerX - d, cornerY], mark);
  }
}

interface PointerTrack {
  x: number;
  y: number;
  /** Tool segment under the pointer at press time, 'board' for a press on the field, or null elsewhere. */
  downSegment: Tool | 'board' | null;
  /** Cell the finger currently aims at (board presses only); null when it aims outside the field. */
  aim: number | null;
}

export interface AimBubblePlacement {
  x: number;
  y: number;
  width: number;
  height: number;
  /** True when the bubble sits beside the finger (top rows) instead of above it. */
  beside: boolean;
}

/**
 * How far the bubble's pointer tip reaches past its nearest edge, in
 * logical units (the tip point drawn by `aimBubbleTip`).
 */
export const BUBBLE_TIP_REACH = 10;
/**
 * Gap in logical units between the contact point and the bubble's
 * nearest edge, tip included: with the tip reaching 10 units toward
 * the finger, the tip point itself stays 28 units away — about
 * 26 CSS px at the real scale (336/360), clear of a circle of
 * 24 CSS px around the finger.
 */
export const BUBBLE_GAP = 38;
const BUBBLE_MARGIN = 4;
/** Shortest compact (beside) bubble height, even just under the toolbar. */
const BUBBLE_MIN_COMPACT_HEIGHT = 28;
/** Shortest fallback compact height when the bubble must shrink to keep its gap. */
const BUBBLE_MIN_FALLBACK_HEIGHT = 16;

/**
 * Tip point of the bubble placed at `place` for a finger at
 * (fingerX, fingerY): on the edge facing the finger, aiming at it as
 * closely as the edge allows. The drawing builds its pointer
 * triangle on this point, so tests measure clearance to the exact
 * tip that is drawn.
 */
export function aimBubbleTip(
  place: AimBubblePlacement,
  fingerX: number,
  fingerY: number,
): { x: number; y: number } {
  const clamp = (value: number, lo: number, hi: number): number => Math.min(Math.max(value, lo), hi);
  if (!place.beside || (fingerX > place.x && fingerX < place.x + place.width)) {
    return {
      x: clamp(fingerX, place.x + 10, place.x + place.width - 10),
      y: place.y + place.height + BUBBLE_TIP_REACH,
    };
  }
  const tipY = clamp(fingerY, place.y + 10, place.y + place.height - 10);
  return place.x >= fingerX
    ? { x: place.x - BUBBLE_TIP_REACH, y: tipY }
    : { x: place.x + place.width + BUBBLE_TIP_REACH, y: tipY };
}

/**
 * Where the aim bubble goes for a finger at (fingerX, fingerY):
 * above the finger when the whole bubble fits there with its bottom
 * edge at least `rowAboveClearance` above the contact point (so the
 * row above the aimed cell stays readable, tip included) — it may
 * then cover the toolbar — and otherwise beside the finger, on the
 * side with more room, with a full gap to the contact point, never
 * below it. When neither side fits with the full gap (a wide compact
 * bubble near the middle of the top rows), the compact bubble stays
 * above the finger and shrinks in height rather than breaking the
 * gap, even just under the toolbar. The result always lies inside
 * the view, and both the nearest edge and the tip point stay clear
 * of a circle of 24 CSS px around the contact point.
 */
export function aimBubblePlacement(
  fingerX: number,
  fingerY: number,
  width: number,
  height: number,
  compactWidth: number,
  rowAboveClearance: number,
): AimBubblePlacement {
  const clamp = (value: number, lo: number, hi: number): number => Math.min(Math.max(value, lo), hi);
  const aboveBottomOffset = Math.max(BUBBLE_GAP, rowAboveClearance);
  const aboveY = fingerY - aboveBottomOffset - height;
  if (aboveY >= BUBBLE_MARGIN) {
    return {
      x: clamp(fingerX - width / 2, BUBBLE_MARGIN, VIEW_WIDTH - BUBBLE_MARGIN - width),
      y: aboveY,
      width,
      height,
      beside: false,
    };
  }
  const roomLeft = fingerX - BUBBLE_MARGIN;
  const roomRight = VIEW_WIDTH - BUBBLE_MARGIN - fingerX;
  const preferRight = roomRight >= roomLeft;
  const rightX = fingerX + BUBBLE_GAP;
  const leftX = fingerX - BUBBLE_GAP - compactWidth;
  const rightFits = rightX + compactWidth <= VIEW_WIDTH - BUBBLE_MARGIN;
  const leftFits = leftX >= BUBBLE_MARGIN;
  const sideX = preferRight
    ? rightFits
      ? rightX
      : leftFits
        ? leftX
        : null
    : leftFits
      ? leftX
      : rightFits
        ? rightX
        : null;
  if (sideX !== null) {
    const compactHeight = Math.min(
      56,
      Math.max(BUBBLE_MIN_COMPACT_HEIGHT, fingerY - BUBBLE_GAP - BUBBLE_MARGIN),
    );
    return {
      x: sideX,
      y: Math.max(BUBBLE_MARGIN, fingerY - BUBBLE_GAP - compactHeight),
      width: compactWidth,
      height: compactHeight,
      beside: true,
    };
  }
  const fallbackHeight = Math.min(
    56,
    Math.max(BUBBLE_MIN_FALLBACK_HEIGHT, fingerY - BUBBLE_GAP - BUBBLE_MARGIN),
  );
  const preferredX = preferRight ? rightX : leftX;
  return {
    x: clamp(preferredX, BUBBLE_MARGIN, VIEW_WIDTH - BUBBLE_MARGIN - compactWidth),
    y: Math.max(BUBBLE_MARGIN, fingerY - BUBBLE_GAP - fallbackHeight),
    width: compactWidth,
    height: fallbackHeight,
    beside: true,
  };
}

export type CellActionKind =
  | 'none'
  | 'uncover'
  | 'chord'
  | 'mark'
  | 'unmark'
  | 'flagged'
  | 'alreadyOpen'
  | 'missingMarks'
  | 'stillHidden';

export interface CellAction {
  kind: CellActionKind;
  /** Bubble label for this action; empty when no bubble is ever shown (`none`). */
  bubbleLabel: string;
}

/**
 * The one action a release on `index` plays for `tool` in `phase` —
 * the single source both the aim bubble label and the release itself
 * derive from, so they can never differ. Rules:
 * - outside `playing` (preparation, end of round): nothing happens;
 * - an open number whose marks are all placed (exactly as many
 *   flagged neighbors as its count, with hidden neighbors left)
 *   opens its neighbors with either tool;
 * - any other open number does nothing and says the same thing with
 *   both tools: already open when nothing hidden remains next to it,
 *   marks still missing when too few are placed, neighbors still
 *   hidden when too many are placed;
 * - a marked covered cell is unmarked by the mark tool and refused
 *   by the uncover tool; a covered unmarked cell is uncovered or
 *   marked according to the tool.
 * The bubble label is the short form of the status the release sets
 * for the no-op kinds, and the exact same string for `alreadyOpen`.
 */
export function cellAction(board: BoardState, phase: Phase, tool: Tool, index: number): CellAction {
  if (phase !== 'playing') return { kind: 'none', bubbleLabel: '' };
  if (board.revealed[index]) {
    if (board.count[index] === 0) return { kind: 'alreadyOpen', bubbleLabel: texts.alreadyOpen };
    const stats = neighborStats(board, index);
    if (stats.hidden === 0) return { kind: 'alreadyOpen', bubbleLabel: texts.alreadyOpen };
    if (stats.flagged === board.count[index]) return { kind: 'chord', bubbleLabel: texts.bubbleChord };
    return stats.flagged < board.count[index]
      ? { kind: 'missingMarks', bubbleLabel: texts.bubbleMissingMarks }
      : { kind: 'stillHidden', bubbleLabel: texts.bubbleStillHidden };
  }
  if (board.flagged[index]) {
    return tool === 'mark'
      ? { kind: 'unmark', bubbleLabel: texts.bubbleUnmark }
      : { kind: 'flagged', bubbleLabel: texts.bubbleFlagged };
  }
  return tool === 'mark'
    ? { kind: 'mark', bubbleLabel: texts.toolbarMark }
    : { kind: 'uncover', bubbleLabel: texts.toolbarUncover };
}

class DemineurGame implements GameInstance {
  readonly status = signal('');
  readonly score = signal<number | null>(0);
  readonly outcome = signal<Outcome | null>(null);

  private readonly ctx: GameContext;
  private readonly config: LevelConfig;
  private readonly layout: BoardLayout;
  private board: BoardState;
  private cursor = 0;
  private tool: Tool = 'uncover';
  private phase: Phase = 'playing';
  private time = 0;
  private pointer: PointerTrack | null = null;
  private pendingSafe: number | null = null;
  private woke: number | null = null;
  private wokeAt = 0;
  private pendingOutcome: Outcome | null = null;
  private endTimer = 0;
  private disposed = false;
  private readonly revealedAt: number[];

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.config = parseLevel(ctx.options.niveau);
    this.layout = layoutFor(this.config);
    this.board = createBoard(this.config);
    this.revealedAt = Array.from({ length: this.config.cols * this.config.rows }, () => -1000);
    this.cursor = Math.floor(this.config.rows / 2) * this.config.cols + Math.floor(this.config.cols / 2);
    this.status.value = texts.initialStatus(levelName(this.config.id));
  }

  private get interactive(): boolean {
    return !this.disposed && !this.outcome.value && this.phase !== 'ending' && this.phase !== 'ended';
  }

  private syncScore(): void {
    this.score.value = uncoveredSafeCount(this.board);
  }

  private moveCursor(dr: number, dc: number): void {
    const row = rowOf(this.config.cols, this.cursor);
    const col = colOf(this.config.cols, this.cursor);
    const nextRow = Math.min(this.config.rows - 1, Math.max(0, row + dr));
    const nextCol = Math.min(this.config.cols - 1, Math.max(0, col + dc));
    this.cursor = nextRow * this.config.cols + nextCol;
  }

  /**
   * Plays the single action `cellAction` returns for this cell, tool
   * and phase. The aim bubble reads the same function's label, so
   * the release always plays exactly what the bubble announced —
   * including the chord on a satisfied number, with either tool.
   */
  private applyCell(index: number, tool: Tool): void {
    const action = cellAction(this.board, this.phase, tool, index);
    this.listen(action.kind);
    switch (action.kind) {
      case 'none':
        return;
      case 'flagged':
        this.status.value = texts.flaggedCell;
        return;
      case 'alreadyOpen':
        this.status.value = texts.alreadyOpen;
        return;
      case 'missingMarks':
        this.status.value = texts.missingMarks;
        return;
      case 'stillHidden':
        this.status.value = texts.stillHidden;
        return;
      case 'mark':
      case 'unmark': {
        const result = toggleFlag(this.board, index);
        if (result.changed) this.status.value = result.flagged ? texts.flagPlaced : texts.flagRemoved;
        return;
      }
      case 'uncover':
      case 'chord':
        this.performUncover(index);
        return;
    }
  }

  /** What is heard at once. An uncovered cell waits for what comes of it: grass, or a hedgehog. */
  private listen(kind: CellAction['kind']): void {
    if (kind === 'mark' || kind === 'unmark') this.ctx.sound?.('move');
    // Nothing happened: short and neutral, for a child who is thinking.
    else if (kind !== 'none' && kind !== 'uncover' && kind !== 'chord') this.ctx.sound?.('tap');
  }

  /** Uncovers a covered cell, or chords a satisfied number (see `cellAction`). */
  private performUncover(index: number): void {
    if (!this.board.placed) {
      // The first uncover starts the sliced search for a solvable placement
      // that keeps this cell and its neighbors free of hedgehogs.
      this.pendingSafe = index;
      this.phase = 'preparing';
      this.status.value = texts.preparing;
      return;
    }

    const result = uncover(this.board, index);
    for (const cell of result.revealed) this.revealedAt[cell] = this.time;
    this.syncScore();
    // One rustle of grass, for one cell as for a whole meadow. The hedgehog that wakes up only jumps.
    if (result.woke !== null) this.ctx.sound?.('hop');
    else if (result.changed) this.ctx.sound?.('card');

    if (result.woke !== null) {
      this.woke = result.woke;
      this.wokeAt = this.time;
      this.phase = 'ending';
      this.endTimer = LOSE_HOLD_SECONDS;
      this.pendingOutcome = {
        result: 'lost',
        score: uncoveredSafeCount(this.board),
        message: texts.lostMessage,
      };
      this.status.value = texts.wokeStatus;
      return;
    }
    if (result.won) {
      // Every remaining covered cell is a hedgehog: mark them kindly.
      for (let cell = 0; cell < this.board.mine.length; cell++) {
        if (this.board.mine[cell] && !this.board.revealed[cell]) this.board.flagged[cell] = true;
      }
      this.phase = 'ending';
      this.endTimer = WIN_HOLD_SECONDS;
      this.pendingOutcome = {
        result: 'won',
        score: uncoveredSafeCount(this.board),
        message: texts.wonMessage,
      };
      this.status.value = texts.wonStatus;
      return;
    }
    if (!result.changed) {
      // Unreachable for the uncover/chord kinds `cellAction` returns;
      // the message still comes from the same action kind.
      const action = cellAction(this.board, this.phase, 'uncover', index);
      this.status.value =
        action.kind === 'missingMarks'
          ? texts.missingMarks
          : action.kind === 'stillHidden'
            ? texts.stillHidden
            : texts.alreadyOpen;
      return;
    }
    const remaining = totalSafeCells(this.board) - uncoveredSafeCount(this.board);
    this.status.value = remaining === 1 ? texts.remainingOne : texts.remainingMany(remaining);
  }

  /**
   * Cell aimed at from a board position: the nearest cell center, so a
   * press starting just outside the field still aims at the edge cell.
   * The toolbar strip never aims at the board, which keeps highlight,
   * bubble and release in agreement everywhere.
   */
  private aimAt(x: number, y: number): number | null {
    if (x >= TOOLBAR_X && x <= TOOLBAR_X + TOOLBAR_WIDTH && y >= TOOLBAR_Y && y <= TOOLBAR_Y + TOOLBAR_HEIGHT) {
      return null;
    }
    return nearestCellAt(this.layout, this.config, x, y);
  }

  input(event: InputEvent): void {
    if (this.disposed || this.outcome.value) return;

    if (event.type === 'swipe') {
      // Reported after the pointer up, when the press itself has already
      // acted (or cancelled): there is never a second action to take here.
      return;
    }

    if (event.type === 'action') {
      if (event.phase !== 'down') return;
      switch (event.action) {
        case 'up':
          this.moveCursor(-1, 0);
          break;
        case 'down':
          this.moveCursor(1, 0);
          break;
        case 'left':
          this.moveCursor(0, -1);
          break;
        case 'right':
          this.moveCursor(0, 1);
          break;
        case 'primary':
          // Keyboard primary is the uncover tool, independent of the
          // touch tool segment; both go through the same `cellAction`.
          this.applyCell(this.cursor, 'uncover');
          break;
        case 'secondary':
          this.applyCell(this.cursor, 'mark');
          break;
      }
      return;
    }

    // Pointer events. A hovering mouse sends moves with no preceding down:
    // those only move the cursor, never act.
    if (event.phase === 'down') {
      const segment = segmentAt(event.x, event.y);
      const aim = segment === null ? this.aimAt(event.x, event.y) : null;
      const downSegment: Tool | 'board' | null = segment ?? (aim !== null ? 'board' : null);
      this.pointer = {
        x: event.x,
        y: event.y,
        downSegment,
        aim: downSegment === 'board' ? aim : null,
      };
      if (downSegment === 'board' && aim !== null) this.cursor = aim;
      return;
    }
    if (event.phase === 'move') {
      if (this.pointer) {
        const track = this.pointer;
        track.x = event.x;
        track.y = event.y;
        if (track.downSegment === 'board') {
          // Sliding only moves the aim: nothing acts before the release,
          // however long the finger rests on a cell.
          track.aim = this.aimAt(event.x, event.y);
          if (track.aim !== null && this.phase !== 'ending') this.cursor = track.aim;
        }
      } else {
        const cell = this.aimAt(event.x, event.y);
        if (cell !== null && this.phase !== 'ending') this.cursor = cell;
      }
      return;
    }
    if (event.phase === 'cancel') {
      this.pointer = null;
      return;
    }
    // Release: the only moment a press acts, so a misplaced finger can
    // rest and slide to its real target first. A tool button activates
    // whenever the finger stayed within it, however slow or far the
    // travel — including while the field is preparing, so what it
    // shows as pressed is always what it does.
    const track = this.pointer;
    this.pointer = null;
    if (!track || !this.interactive) return;

    if (track.downSegment === 'uncover' || track.downSegment === 'mark') {
      if (segmentAt(event.x, event.y) === track.downSegment) this.tool = track.downSegment;
      return;
    }
    if (this.phase === 'preparing') return;
    if (track.downSegment !== 'board') return;
    const cell = this.aimAt(event.x, event.y);
    if (cell === null) {
      this.status.value = texts.slideCancelled;
      return;
    }
    this.cursor = cell;
    this.applyCell(cell, this.tool);
  }

  update(dt: number): void {
    if (this.disposed || this.outcome.value || !Number.isFinite(dt) || dt <= 0) return;
    this.time += dt;

    if (this.phase === 'preparing' && this.pendingSafe !== null) {
      const mines = generateMines(this.config, this.pendingSafe, this.ctx.random, GENERATION_ATTEMPTS_PER_FRAME);
      if (mines) {
        placeMines(this.board, mines);
        const safe = this.pendingSafe;
        this.pendingSafe = null;
        this.phase = 'playing';
        this.applyCell(safe, 'uncover');
      }
      return;
    }

    if (this.phase === 'ending' && this.pendingOutcome) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) {
        const outcome = this.pendingOutcome;
        this.pendingOutcome = null;
        this.phase = 'ended';
        // The status keeps its short one-line wording; the longer outcome
        // message is shown by the shell end panel.
        // Set only here, after the last animation has played.
        this.outcome.value = outcome;
      }
      return;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.pointer = null;
  }

  private drawToolbar(r: Renderer): void {
    const theme = r.theme;
    const segments: readonly { tool: Tool; label: string }[] = [
      { tool: 'uncover', label: texts.toolbarUncover },
      { tool: 'mark', label: texts.toolbarMark },
    ];
    segments.forEach(({ tool, label }, index) => {
      const x = TOOLBAR_X + index * (SEGMENT_WIDTH + SEGMENT_GAP);
      const active = this.tool === tool;
      const look = active ? 'strong' : 'ready';
      const ink = inkOf(theme, look);
      // Pressed look only while the finger is inside this very segment:
      // lifting anywhere else cancels, and the highlight says so.
      const pressed =
        this.pointer !== null &&
        this.pointer.downSegment === tool &&
        segmentAt(this.pointer.x, this.pointer.y) === tool;
      const middle = drawButton(r, { x, y: TOOLBAR_Y, width: SEGMENT_WIDTH, height: TOOLBAR_HEIGHT }, look, pressed, false, 14);
      const iconX = x + SEGMENT_WIDTH / 2;
      const iconY = middle - 9;
      if (tool === 'uncover') drawUncoverIcon(r, iconX, iconY, ink);
      else drawFlagIcon(r, iconX, iconY, ink, ink, 11);
      const labelSize = fitTextSize(r, label, SEGMENT_WIDTH - 16, 15, MIN_TEXT_SIZE);
      r.text(label, x + SEGMENT_WIDTH / 2, middle + 13, labelSize, ink, {
        baseline: 'middle',
        weight: 'bold',
      });
    });

    const counterText = texts.counter(remainingMarks(this.board));
    const { ivory } = woodsOf(theme);
    drawPlate(r, COUNTER_X + 6, TOOLBAR_Y + 4, COUNTER_WIDTH - 6, TOOLBAR_HEIGHT - 8, 10);
    drawFlagIcon(r, COUNTER_X + 21, TOOLBAR_Y + TOOLBAR_HEIGHT / 2 - 1, ivory.mark, FLAG, 11);
    r.text(
      counterText,
      COUNTER_X + 38,
      TOOLBAR_Y + TOOLBAR_HEIGHT / 2 - 1,
      fitTextSize(r, counterText, COUNTER_WIDTH - 46, 15, MIN_TEXT_SIZE),
      ivory.mark,
      { align: 'left', baseline: 'middle', weight: 'bold' },
    );
  }

  /**
   * Enlarged aim bubble while a finger is down: a magnified copy of the
   * aimed cell with the action release would play. It always sits above
   * the finger (covering the toolbar when needed) or, in the top rows,
   * beside it higher than the contact point — never under the finger
   * or the hand (see aimBubblePlacement). Drawn last, frame first, so
   * nothing covers its label.
   */
  private drawAimBubble(r: Renderer, aim: number): void {
    const theme = r.theme;
    const track = this.pointer;
    if (!track) return;
    const label = cellAction(this.board, this.phase, this.tool, aim).bubbleLabel;
    const mini = Math.max(36, Math.min(64, this.layout.cell * 1.9));
    const labelSize = fitTextSize(r, label, 180, 15, MIN_TEXT_SIZE);
    const labelWidth = r.measureText(label, labelSize, { weight: 'bold' });
    const bubbleW = Math.ceil(Math.max(mini + 16, labelWidth + 16));
    const bubbleH = mini + 44;
    // Beside bubble (top rows): the cell and its label side by side.
    const compactW = Math.ceil(44 + labelWidth + 24);
    // Keep the row above the aimed cell readable: an above bubble's
    // bottom edge (and its tip) stays clear of that row's top edge.
    const aimRect = cellRect(this.layout, this.config.cols, aim);
    const rowAboveTop = aimRect.y - this.layout.gap - this.layout.cell;
    const rowAboveClearance = track.y - (rowAboveTop - BUBBLE_TIP_REACH - 2);
    const place = aimBubblePlacement(track.x, track.y, bubbleW, bubbleH, compactW, rowAboveClearance);
    const { x: bx, y: by, width: placedW, height: placedH, beside } = place;

    r.rect(bx, by, placedW, placedH, theme.raised, { radius: 14 });
    r.rect(bx, by, placedW, placedH, theme.accent, { radius: 14, stroke: 3 });
    // Pointer tip toward the finger, on the edge facing it.
    const tip = aimBubbleTip(place, track.x, track.y);
    if (!beside || (track.x > bx && track.x < bx + placedW)) {
      r.poly([tip.x - 7, by + placedH - 2, tip.x + 7, by + placedH - 2, tip.x, tip.y], theme.accent);
    } else if (bx >= track.x) {
      r.poly([bx + 2, tip.y - 7, bx + 2, tip.y + 7, tip.x, tip.y], theme.accent);
    } else {
      r.poly([bx + placedW - 2, tip.y - 7, bx + placedW - 2, tip.y + 7, tip.x, tip.y], theme.accent);
    }

    const miniPlaced = beside ? placedH - 12 : mini;
    const cellX = beside ? bx + 8 : bx + (placedW - miniPlaced) / 2;
    const cellY = beside ? by + 6 : by + 8;
    const revealed = this.board.revealed[aim];
    r.rect(cellX, cellY, miniPlaced, miniPlaced, revealed ? revealedBackground(theme) : coveredBackground(theme), { radius: 10 });
    r.rect(cellX, cellY, miniPlaced, miniPlaced, theme.borderStrong, { radius: 10, stroke: 2 });
    const cx = cellX + miniPlaced / 2;
    const cy = cellY + miniPlaced / 2;
    if (revealed) {
      const count = this.board.count[aim];
      if (count === 0) {
        const reach = miniPlaced * 0.16;
        r.poly([cx, cy - reach, cx + reach, cy, cx, cy + reach, cx - reach, cy], withAlpha(theme.success, 0.8));
      } else {
        r.text(String(count), cx, cy + 1, NUMBER_TEXT_SIZE * (miniPlaced / this.layout.cell), numberColor(r, count), {
          baseline: 'middle',
          weight: 'bold',
        });
      }
    } else if (this.board.flagged[aim]) {
      drawFlagIcon(r, cx, cy, theme.text, theme.accent, miniPlaced * 0.32);
    } else {
      drawGrass(r, cx, cy, miniPlaced);
    }
    if (beside) {
      r.text(label, bx + 8 + miniPlaced + 8, by + placedH / 2, labelSize, theme.text, {
        align: 'left',
        baseline: 'middle',
        weight: 'bold',
      });
    } else {
      r.text(label, bx + placedW / 2, cellY + miniPlaced + 17, labelSize, theme.text, {
        baseline: 'middle',
        weight: 'bold',
      });
    }
  }

  render(r: Renderer): void {
    const theme = r.theme;
    const { cols, rows } = this.config;
    const layout = this.layout;
    const lost = this.woke !== null;
    const showCursor = this.phase === 'playing' || this.phase === 'preparing';
    // What release would play right now — and only that — is highlighted.
    // A board press sliding outside the field aims at nothing: no
    // highlight, no bubble, and the cursor frame steps aside too.
    const aiming =
      this.pointer && this.pointer.downSegment === 'board' && this.phase === 'playing' ? this.pointer.aim : null;
    const aimlessBoardPress =
      this.pointer !== null && this.pointer.downSegment === 'board' && this.pointer.aim === null;

    const woods = woodsOf(theme);
    drawTable(r);
    this.drawToolbar(r);

    const pad = 6;
    drawFrame(r, layout.left - pad, layout.top - pad, layout.width + pad * 2, layout.height + pad * 2, woods.frame, 6, 12);
    drawHollow(r, layout.left - pad, layout.top - pad, layout.width + pad * 2, layout.height + pad * 2, woods.walnut, 7);

    const revealedBg = revealedBackground(theme);
    const coveredBg = coveredBackground(theme);
    for (let index = 0; index < cols * rows; index++) {
      const rect = cellRect(layout, cols, index);
      const cx = rect.x + rect.size / 2;
      const cy = rect.y + rect.size / 2;

      if (showCursor && index === this.cursor && !aimlessBoardPress) drawCursorFrame(r, rect.x, rect.y, rect.size);

      const revealed = this.board.revealed[index];
      r.rect(rect.x, rect.y, rect.size, rect.size, revealed ? revealedBg : coveredBg, { radius: 9 });
      if (revealed) {
        // Earth, lower than the grass around it.
        r.rect(rect.x + 1, rect.y, rect.size - 2, 3, woods.shades[1], { radius: 1.5 });
      } else {
        r.rect(rect.x + 4, rect.y + 1.5, rect.size - 8, 1.6, woods.shine, { radius: 0.8 });
        r.rect(rect.x + 1.5, rect.y + rect.size - 4.5, rect.size - 3, 4.5, woods.shades[1], { radius: 2.2 });
      }
      if (aiming === index) {
        r.rect(rect.x, rect.y, rect.size, rect.size, withAlpha(theme.accent, 0.25), { radius: 9 });
      }

      if (index === this.woke) {
        const wakeAge = r.reducedMotion ? 1 : Math.min(1, Math.max(0, (this.time - this.wokeAt) / 0.5));
        const wakeScale = 0.6 + 0.4 * (1 - (1 - wakeAge) * (1 - wakeAge));
        drawHedgehog(r, cx, cy, rect.size, true, wakeScale);
      } else if (lost && this.board.mine[index] && !this.board.flagged[index]) {
        drawHedgehog(r, cx, cy, rect.size, false, 1);
      } else if (this.board.flagged[index] && !revealed) {
        drawFlagIcon(r, cx, cy, theme.text, theme.accent, rect.size * 0.32);
        if (lost && !this.board.mine[index]) {
          const inset = rect.size * 0.18;
          r.line(rect.x + inset, rect.y + inset, rect.x + rect.size - inset, rect.y + rect.size - inset, 2.5, theme.error);
          r.line(rect.x + rect.size - inset, rect.y + inset, rect.x + inset, rect.y + rect.size - inset, 2.5, theme.error);
        }
      } else if (revealed) {
        const pop = r.reducedMotion ? 1 : Math.min(1, Math.max(0, (this.time - this.revealedAt[index]) / 0.22));
        const ease = 1 - (1 - pop) * (1 - pop);
        const count = this.board.count[index];
        if (count === 0) {
          const reach = rect.size * 0.16 * (0.7 + 0.3 * ease);
          r.poly([cx, cy - reach, cx + reach, cy, cx, cy + reach, cx - reach, cy], withAlpha(theme.success, 0.8));
        } else {
          r.text(String(count), cx, cy + 1, NUMBER_TEXT_SIZE * (0.72 + 0.28 * ease), numberColor(r, count), {
            baseline: 'middle',
            weight: 'bold',
          });
        }
      } else {
        drawGrass(r, cx, cy, rect.size);
      }
    }

    if (aiming !== null) this.drawAimBubble(r, aiming);
  }
}

const gameModule: GameModule = {
  meta,
  create: (ctx: GameContext): GameInstance => new DemineurGame(ctx),
  cover: {
    seed: 92,
    area: { x: 47, y: 207, size: 222 },
    play({ tap, wait }) {
      const touch = (row: number, column: number) => tap(26 + column * 44, 98 + row * 44);
      touch(4, 1);
      wait(0.5);
      tap(172, 34); // the mark tool
      touch(7, 2);
      touch(5, 3);
      touch(5, 4);
    },
  },
};

export default gameModule;


