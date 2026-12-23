/**
 * 2D drawing and shared layout for Le mot mystère.
 *
 * Layout in logical units on a 360 x 520 view: a flower scene on top (SCENE_H high), then the
 * clue, the word slots, and three rows of 52 units for the on-screen keyboard or the letter tray.
 * At 360 x 640 the shell scales the view by about 0.93, so a 52-unit row is about 48 CSS px.
 * Every text is at least 13 units (about 12 CSS px).
 *
 * Nothing is told by colour alone: a found key carries a bar under its letter, a missed key is
 * crossed out, the keyboard cursor is a double frame, a placed tray tile leaves a dotted ghost
 * in the tray, and a wrongly ordered word is crossed out in its slots.
 */
import { tied, worded } from '../../core/words';
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import type { Texts } from './texts';
import { ALPHABET, KEY_ROWS, MAX_MISTAKES, placedLetters, plainForm, type RoundState, revealedSlots } from './rules';

export const VIEW = { width: 360, height: 520 };
/** Height of the flower scene; the 3D camera shows this area only. */
export const SCENE_H = 228;
export const MIN_TEXT = 13;

const CLUE_SIZE = 15;
const SLOT_Y = 278;
const SLOT_H = 48;
const ROW_Y = [332, 390, 448];
const ROW_H = 52;
const ROW_PITCH = 58;
const KEY_PITCH_X = 40;
const KEY_W = 34;

/** Everything the views need beyond the rules state: cursor, pressed target and animation progress. */
export interface ViewInfo {
  state: RoundState;
  texts: Texts;
  /** Keyboard key index 0-25 (guessing) or tray tile index (ordering). */
  cursor: number;
  /** Index under the pointer while it is down, or -1. Same domain as `cursor`. */
  pressed: number;
  /** 0..1 progress of the petal currently falling, 1 when none is falling. */
  fallT: number;
  /** 0..1 progress of the last letter/tile pop, 1 when settled. */
  popT: number;
  /** Plain letter of the last correct guess (guessing mode pop target), '' when none. */
  popPlain: string;
  /** 0..1 progress of the win bloom, 1 when settled (always 1 under reduced motion). */
  bloomT: number;
}

// --- Layout -------------------------------------------------------------------------------------------------------

export function keyRect(index: number): { x: number; y: number; width: number; height: number } {
  let base = 0;
  for (let row = 0; row < KEY_ROWS.length; row++) {
    const keys = KEY_ROWS[row];
    if (index < base + keys.length) {
      const col = index - base;
      const offset = ((KEY_ROWS[0].length - keys.length) * KEY_PITCH_X) / 2;
      return { x: offset + col * KEY_PITCH_X + 3, y: ROW_Y[row], width: KEY_W, height: ROW_H };
    }
    base += keys.length;
  }
  return { x: 3, y: ROW_Y[0], width: KEY_W, height: ROW_H };
}

export function keyAt(x: number, y: number): number {
  for (let index = 0; index < ALPHABET.length; index++) {
    const rect = keyRect(index);
    // The touch zone covers the whole 40-unit pitch, so a tap between two keys is not lost.
    if (x >= rect.x - 3 && x < rect.x - 3 + KEY_PITCH_X && y >= rect.y && y < rect.y + ROW_PITCH) return index;
  }
  return -1;
}

/** Keyboard cursor position as row/column over the three key rows. */
export function keyRowCol(index: number): { row: number; col: number } {
  let base = 0;
  for (let row = 0; row < KEY_ROWS.length; row++) {
    if (index < base + KEY_ROWS[row].length) return { row, col: index - base };
    base += KEY_ROWS[row].length;
  }
  return { row: 2, col: KEY_ROWS[2].length - 1 };
}

export function keyIndexAt(row: number, col: number): number {
  const clampedRow = Math.max(0, Math.min(KEY_ROWS.length - 1, row));
  const clampedCol = Math.max(0, Math.min(KEY_ROWS[clampedRow].length - 1, col));
  let base = 0;
  for (let r = 0; r < clampedRow; r++) base += KEY_ROWS[r].length;
  return base + clampedCol;
}

/** Moves the keyboard cursor; columns clamp at row ends (the last row has one key fewer). */
export function moveKeyCursor(index: number, direction: 'up' | 'down' | 'left' | 'right'): number {
  const { row, col } = keyRowCol(index);
  if (direction === 'left') return keyIndexAt(row, col - 1);
  if (direction === 'right') return keyIndexAt(row, col + 1);
  if (direction === 'up') return keyIndexAt(row - 1, col);
  return keyIndexAt(row + 1, col);
}

export function slotPitch(count: number): number {
  if (count <= 6) return 42;
  if (count <= 8) return 38;
  if (count === 9) return 36;
  return 34;
}

export function slotRect(position: number, count: number): { x: number; y: number; width: number; height: number } {
  const pitch = slotPitch(count);
  const width = pitch - 6;
  const x0 = (VIEW.width - (count * pitch - 6)) / 2;
  return { x: x0 + position * pitch, y: SLOT_Y, width, height: SLOT_H };
}

export function trayColumns(count: number): number {
  return count <= 5 ? count : Math.min(5, Math.ceil(count / 2));
}

export function trayRect(index: number, count: number): { x: number; y: number; width: number; height: number } {
  const cols = trayColumns(count);
  const rows = Math.ceil(count / cols);
  const width = Math.min(62, 344 / cols - 8);
  const pitchX = width + 8;
  const row = Math.floor(index / cols);
  const col = index % cols;
  const inRow = row === rows - 1 ? count - row * cols : cols;
  const totalWidth = cols * pitchX - 8;
  const rowOffset = ((cols - inRow) * pitchX) / 2;
  return {
    x: (VIEW.width - totalWidth) / 2 + rowOffset + col * pitchX,
    y: ROW_Y[0] + row * ROW_PITCH,
    width,
    height: ROW_H,
  };
}

export function trayAt(x: number, y: number, count: number): number {
  for (let index = 0; index < count; index++) {
    const rect = trayRect(index, count);
    if (x >= rect.x - 4 && x < rect.x - 4 + (rect.width + 8) && y >= rect.y && y < rect.y + ROW_PITCH) return index;
  }
  return -1;
}

/** Moves the tray cursor over the tray grid. */
export function moveTrayCursor(index: number, direction: 'up' | 'down' | 'left' | 'right', count: number): number {
  const cols = trayColumns(count);
  const row = Math.min(Math.floor(index / cols), Math.ceil(count / cols) - 1);
  const col = index - row * cols;
  const rows = Math.ceil(count / cols);
  const at = (r: number, c: number) => {
    const clampedRow = Math.max(0, Math.min(rows - 1, r));
    const inRow = clampedRow === rows - 1 ? count - clampedRow * cols : cols;
    const clampedCol = Math.max(0, Math.min(inRow - 1, c));
    return clampedRow * cols + clampedCol;
  };
  if (direction === 'left') return at(row, col - 1);
  if (direction === 'right') return at(row, col + 1);
  if (direction === 'up') return at(row - 1, col);
  return at(row + 1, col);
}

export const UNDO_RECT = { x: 8, y: ROW_Y[2], width: VIEW.width - 16, height: ROW_H };

export function insideUndo(x: number, y: number): boolean {
  return x >= UNDO_RECT.x && x < UNDO_RECT.x + UNDO_RECT.width && y >= UNDO_RECT.y && y < UNDO_RECT.y + UNDO_RECT.height;
}

/** Which slot was tapped, or -1. The touch zone covers the whole slot pitch. */
export function slotAt(x: number, y: number, count: number): number {
  for (let position = 0; position < count; position++) {
    const rect = slotRect(position, count);
    if (x >= rect.x - 3 && x < rect.x - 3 + (rect.width + 6) && y >= rect.y && y < rect.y + rect.height) return position;
  }
  return -1;
}

// --- Small drawing helpers ----------------------------------------------------------------------------------------

function fitSize(r: Renderer, text: string, preferred: number, maxWidth: number): number {
  let size = preferred;
  while (size > MIN_TEXT && r.measureText(text, size, { weight: 'bold' }) > maxWidth) size -= 1;
  return size;
}

/** Greedy word wrap to `maxLines` lines fitting `maxWidth` at `size`; the last line is cut with … when needed. */
export function wrapLines(
  r: Renderer,
  text: string,
  size: number,
  maxWidth: number,
  maxLines: number,
  weight?: 'bold' | 'normal',
): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of tied(text).split(' ')) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && r.measureText(candidate, size, weight ? { weight } : undefined) > maxWidth) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    } else {
      current = candidate;
    }
  }
  if (lines.length < maxLines && current) lines.push(current);
  if (lines.length === maxLines) {
    // Anything left over is folded into an ellipsis on the last line.
    const joined = lines.join(' ');
    if (joined.length < text.length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && r.measureText(`${last}…`, size, weight ? { weight } : undefined) > maxWidth) last = last.slice(0, -1).trimEnd();
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

function petalPoints(cx: number, cy: number, angle: number, length: number, width: number): number[] {
  const tipX = cx + Math.cos(angle) * length;
  const tipY = cy + Math.sin(angle) * length;
  const sideX = -Math.sin(angle);
  const sideY = Math.cos(angle);
  const mid = 0.55;
  return [
    cx, cy,
    cx + Math.cos(angle) * length * mid + sideX * width * 0.5,
    cy + Math.sin(angle) * length * mid + sideY * width * 0.5,
    tipX, tipY,
    cx + Math.cos(angle) * length * mid - sideX * width * 0.5,
    cy + Math.sin(angle) * length * mid - sideY * width * 0.5,
  ];
}

function leafPoints(cx: number, cy: number, angle: number, length: number): number[] {
  return petalPoints(cx, cy, angle, length, length * 0.42);
}

export interface Palette {
  petal: Color;
  petalShade: Color;
  center: Color;
  ink: Color;
  leaf: Color;
  leafShade: Color;
  pot: Color;
  potDark: Color;
  soil: Color;
  ground: Color;
  groundLight: Color;
  /** Over the scene, then under it, where the texts and the letters are. */
  sky: Color;
  meadow: Color;
}

function createPalette(theme: Theme): Palette {
  const dark = theme.dark ? theme.background : theme.inverse;
  return {
    petal: mix(theme.pieces[7], theme.background, 0.22),
    petalShade: mix(theme.pieces[7], dark, 0.18),
    center: mix(theme.pieces[5], theme.background, 0.3),
    ink: dark,
    leaf: mix(theme.pieces[4], dark, 0.15),
    leafShade: mix(theme.pieces[4], dark, 0.32),
    pot: mix(theme.pieces[1], theme.background, 0.3),
    potDark: mix(theme.pieces[1], dark, 0.2),
    soil: mix(theme.pieces[1], dark, 0.55),
    ground: mix(theme.pieces[4], theme.background, 0.62),
    groundLight: mix(theme.pieces[4], theme.background, 0.45),
    sky: mix(theme.pieces[0], theme.background, 0.8),
    meadow: mix(theme.pieces[4], theme.background, 0.82),
  };
}

const palettes = new WeakMap<Theme, Palette>();

/** The palette of a theme, mixed once and kept: a frame builds none. */
export function paletteFor(theme: Theme): Palette {
  let palette = palettes.get(theme);
  if (!palette) palettes.set(theme, (palette = createPalette(theme)));
  return palette;
}

const GROUND_TOP = 196;
/** Where each fallen petal comes to rest, by petal index: [x, y, angle]. */
const RESTING: readonly (readonly [number, number, number])[] = [
  [88, 214, 0.4], [126, 206, -0.3], [244, 210, 2.8], [282, 202, 3.4],
  [52, 204, 0.9], [216, 216, -2.6], [152, 218, 0.2], [308, 216, 3.0],
];
const HEAD = { x: 180, y: 86 };
const HEAD_DROOPED = { x: 208, y: 102 };

function drawGroundPetal(r: Renderer, p: Palette, index: number): void {
  const [x, y, angle] = RESTING[index];
  r.poly(petalPoints(x, y, angle, 20, 10), p.petalShade);
}

function drawLeaf(r: Renderer, p: Palette, x: number, y: number, angle: number, length: number): void {
  r.poly(leafPoints(x, y, angle, length), p.leaf);
  r.line(x, y, x + Math.cos(angle) * length * 0.85, y + Math.sin(angle) * length * 0.85, 1.5, p.leafShade);
}

function drawSmallFlower(r: Renderer, p: Palette, x: number, baseY: number, scale: number, lean: number): void {
  const topY = baseY - 34 * scale;
  r.line(x, baseY, x + lean * 6 * scale, topY + 6 * scale, 2.5 * scale, p.leafShade);
  const cx = x + lean * 6 * scale;
  const cy = topY;
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5 - Math.PI / 2;
    r.poly(petalPoints(cx, cy, angle, 11 * scale, 6 * scale), withAlpha(p.petal, 0.85));
  }
  r.circle(cx, cy, 4.5 * scale, p.center);
}

/** Flower head centre for the current state (droops when every petal has fallen). */
export function headPosition(state: RoundState): { x: number; y: number } {
  return state.mode === 'deviner' && state.over && !state.won ? HEAD_DROOPED : HEAD;
}

function drawFlower(r: Renderer, p: Palette, info: ViewInfo): void {
  const { state } = info;
  const drooped = state.mode === 'deviner' && state.over && !state.won;
  const head = headPosition(state);
  const bloom = state.won ? 1 + 0.16 * (r.reducedMotion ? 1 : info.bloomT) : 1;
  // Stem and leaves.
  if (drooped) {
    r.line(180, 172, 187, 134, 5, p.leafShade);
    r.line(187, 134, head.x, head.y + 4, 5, p.leafShade);
  } else {
    r.line(180, 172, 180, head.y + 10, 5, p.leafShade);
  }
  drawLeaf(r, p, 180, 150, Math.PI * 0.85, 30);
  drawLeaf(r, p, 180, 138, Math.PI * 0.15, 27);
  // Petals still on the flower.
  const fallen = state.mode === 'deviner' ? state.mistakes : 0;
  const fallT = r.reducedMotion ? 1 : info.fallT;
  const falling = fallT < 1 && fallen > 0 ? fallen - 1 : -1;
  for (let i = 0; i < MAX_MISTAKES; i++) {
    if (i < fallen && i !== falling) continue;
    if (i === falling) continue;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    r.poly(petalPoints(head.x, head.y, angle, 36 * bloom, 17 * bloom), i % 2 ? p.petal : p.petalShade);
  }
  // Centre with a calm face.
  r.circle(head.x, head.y, 15 * bloom, p.center);
  r.circle(head.x - 5 * bloom, head.y - 2 * bloom, 1.8, p.ink);
  r.circle(head.x + 5 * bloom, head.y - 2 * bloom, 1.8, p.ink);
  r.line(head.x - 4 * bloom, head.y + 5 * bloom, head.x, head.y + 7.5 * bloom, 1.6, p.ink);
  r.line(head.x, head.y + 7.5 * bloom, head.x + 4 * bloom, head.y + 5 * bloom, 1.6, p.ink);
  // The falling petal, then the ones already on the ground.
  if (falling >= 0) {
    const [rx, ry] = RESTING[falling];
    const t = fallT;
    const x = head.x + (rx - head.x) * t + Math.sin(t * Math.PI * 2) * 10 * (1 - t);
    const y = head.y + (ry - head.y) * t * t;
    r.poly(petalPoints(x, y, t * 4.2, 20, 10), p.petal);
  }
  for (let i = 0; i < MAX_MISTAKES; i++) {
    if (i < fallen && i !== falling) drawGroundPetal(r, p, i);
  }
}

/** The 2D flower scene. Clears the canvas; the 3D view replaces this with its own scene. */
export function drawScene(r: Renderer, info: ViewInfo): void {
  const p = paletteFor(r.theme);
  r.clear(p.sky);
  // Sky decor: a soft sun and two clouds.
  r.circle(316, 36, 15, mix(r.theme.pieces[5], r.theme.background, 0.35));
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    r.line(316 + Math.cos(angle) * 20, 36 + Math.sin(angle) * 20, 316 + Math.cos(angle) * 26, 36 + Math.sin(angle) * 26, 2.5, mix(r.theme.pieces[5], r.theme.background, 0.35));
  }
  const cloud = withAlpha(mix(r.theme.raised, r.theme.background, 0.4), 0.9);
  for (const [cx, cy, s] of [[58, 40, 1], [252, 72, 0.8]] as const) {
    r.circle(cx, cy, 12 * s, cloud);
    r.circle(cx + 13 * s, cy - 4 * s, 9 * s, cloud);
    r.circle(cx - 13 * s, cy - 3 * s, 9 * s, cloud);
    r.circle(cx + 2 * s, cy + 5 * s, 10 * s, cloud);
  }
  // Ground and grass.
  r.rect(0, GROUND_TOP, VIEW.width, SCENE_H - GROUND_TOP, p.ground);
  r.rect(0, GROUND_TOP, VIEW.width, 3, p.groundLight);
  for (const [gx, gy, lean] of [[36, 204, -3], [96, 212, 3], [150, 200, -2], [318, 206, 2], [268, 200, -3], [60, 216, 2]] as const) {
    r.line(gx, gy, gx + lean, gy - 9, 1.8, p.leafShade);
    r.line(gx + 5, gy, gx + 5 + lean, gy - 7, 1.8, p.leafShade);
  }
  drawSmallFlower(r, p, 48, 202, 0.9, 1);
  drawSmallFlower(r, p, 314, 204, 0.75, -1);
  // Pot.
  r.poly([152, 176, 208, 176, 200, 218, 160, 218], p.pot);
  r.rect(152, 192, 56, 8, p.potDark);
  r.rect(144, 164, 72, 15, p.potDark, { radius: 6 });
  r.rect(150, 162, 60, 9, p.soil, { radius: 4 });
  drawFlower(r, p, info);
}

// --- Clue, slots, keyboard and tray --------------------------------------------------------------------------------

function drawCursorFrame(r: Renderer, rect: { x: number; y: number; width: number; height: number }): void {
  const frame = r.theme.inverse;
  r.rect(rect.x, rect.y, rect.width, rect.height, frame, { radius: 10, stroke: 3 });
  r.rect(rect.x + 4, rect.y + 4, rect.width - 8, rect.height - 8, frame, { radius: 7, stroke: 1.5 });
}

function drawClue(r: Renderer, info: ViewInfo): void {
  const { state, texts } = info;
  const full = `${texts.clueLabel} : ${state.entry.clue}`;
  const lines = wrapLines(r, full, CLUE_SIZE, VIEW.width - 32, 2, 'bold');
  lines.forEach((line, i) => {
    r.text(line, VIEW.width / 2, 242 + i * 19, CLUE_SIZE, r.theme.textSecondary, { weight: 'bold' });
  });
}

function drawSlots(r: Renderer, info: ViewInfo): void {
  const { state } = info;
  const { theme } = r;
  const count = state.letters.length;
  const revealed = state.mode === 'deviner' ? revealedSlots(state) : null;
  const placed = state.mode === 'ordonner' ? placedLetters(state) : null;
  const wrong = state.mode === 'ordonner' && state.placed.length === count && !state.won;
  for (let position = 0; position < count; position++) {
    const rect = slotRect(position, count);
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    const showLetter = revealed ? revealed[position] : placed !== null && position < placed.length;
    const letter = revealed ? state.letters[position] : placed?.[position] ?? '';
    const justPopped =
      info.popT < 1 &&
      ((state.mode === 'deviner' && revealed?.[position] === true && plainForm(state.letters[position]) === info.popPlain) ||
        (state.mode === 'ordonner' && position === (placed?.length ?? 0) - 1));
    const size = justPopped && !r.reducedMotion ? 22 + Math.round(6 * (1 - info.popT)) : 22;
    if (!showLetter) {
      r.rect(rect.x, rect.y, rect.width, rect.height, theme.surface, { radius: 8 });
      r.rect(rect.x, rect.y, rect.width, rect.height, theme.borderStrong, { radius: 8, stroke: 1.5 });
      r.line(rect.x + 8, rect.y + rect.height - 9, rect.x + rect.width - 8, rect.y + rect.height - 9, 3, theme.textMuted);
      continue;
    }
    r.rect(rect.x, rect.y, rect.width, rect.height, mix(theme.raised, theme.accent, 0.16), { radius: 8 });
    r.rect(rect.x, rect.y, rect.width, rect.height, theme.accent, { radius: 8, stroke: 2 });
    r.text(letter, cx, cy - 2, size, theme.text, { weight: 'bold' });
    r.line(rect.x + 7, rect.y + rect.height - 7, rect.x + rect.width - 7, rect.y + rect.height - 7, 3.5, theme.accent);
    if (wrong) {
      r.line(rect.x + 6, rect.y + 6, rect.x + rect.width - 6, rect.y + rect.height - 6, 2.5, theme.error);
      r.line(rect.x + rect.width - 6, rect.y + 6, rect.x + 6, rect.y + rect.height - 6, 2.5, theme.error);
    }
  }
}

function drawKeyboard(r: Renderer, info: ViewInfo): void {
  const { state } = info;
  const { theme } = r;
  ALPHABET.forEach((letter, index) => {
    const rect = keyRect(index);
    const pressed = info.pressed === index && !state.over;
    const y = pressed ? rect.y + 3 : rect.y;
    const plain = plainForm(letter);
    const tried = state.guessed.includes(plain);
    const inWord = tried && state.plain.includes(plain);
    const fill = inWord ? theme.accent : tried ? theme.surface : theme.raised;
    r.rect(rect.x, rect.y + 3, rect.width, rect.height - 3, theme.borderStrong, { radius: 10 });
    r.rect(rect.x, y, rect.width, rect.height - 3, fill, { radius: 10 });
    if (!inWord) r.rect(rect.x, y, rect.width, rect.height - 3, theme.borderStrong, { radius: 10, stroke: 1.5 });
    const cx = rect.x + rect.width / 2;
    const cy = y + (rect.height - 3) / 2;
    const ink = inWord ? theme.accentText : tried ? theme.textMuted : theme.text;
    r.text(letter, cx, cy - 3, 20, ink, { weight: 'bold' });
    if (tried && inWord) {
      r.line(cx - 8, cy + 12, cx + 8, cy + 12, 3.5, theme.accentText);
    } else if (tried) {
      r.line(cx - 8, cy - 12, cx + 8, cy + 8, 2.5, theme.textMuted);
      r.line(cx + 8, cy - 12, cx - 8, cy + 8, 2.5, theme.textMuted);
    }
    if (info.cursor === index && !state.over) {
      drawCursorFrame(r, { ...rect, y });
    }
  });
}

function drawTray(r: Renderer, info: ViewInfo): void {
  const { state } = info;
  const { theme } = r;
  const count = state.tray.length;
  state.tray.forEach((tile, index) => {
    const rect = trayRect(index, count);
    const placed = state.placed.includes(tile.id);
    const pressed = info.pressed === index && !state.over;
    const y = pressed ? rect.y + 3 : rect.y;
    const cx = rect.x + rect.width / 2;
    const cy = y + rect.height / 2;
    if (placed) {
      // Ghost of a tile already in the answer: pale letter over a dotted underline.
      r.rect(rect.x, y, rect.width, rect.height, theme.surface, { radius: 10 });
      r.rect(rect.x, y, rect.width, rect.height, theme.border, { radius: 10, stroke: 1.5 });
      r.text(tile.letter, cx, cy - 2, 22, withAlpha(theme.textMuted, 0.55), { weight: 'bold' });
      for (let dot = 0; dot < 3; dot++) {
        r.circle(cx - 10 + dot * 10, y + rect.height - 10, 1.8, theme.textMuted);
      }
    } else {
      r.rect(rect.x, rect.y + 3, rect.width, rect.height - 3, theme.borderStrong, { radius: 10 });
      r.rect(rect.x, y, rect.width, rect.height - 3, theme.raised, { radius: 10 });
      r.rect(rect.x, y, rect.width, rect.height - 3, theme.borderStrong, { radius: 10, stroke: 1.5 });
      const justPlaced = info.popT < 1 && state.placed[state.placed.length - 1] === tile.id;
      const size = 22;
      r.text(tile.letter, cx, cy - 1, justPlaced && !r.reducedMotion ? size + Math.round(5 * (1 - info.popT)) : size, theme.text, { weight: 'bold' });
    }
    if (info.cursor === index && !state.over) {
      drawCursorFrame(r, { ...rect, y });
    }
  });
  // Undo button in the third row.
  const empty = state.placed.length === 0;
  r.rect(UNDO_RECT.x, UNDO_RECT.y + 3, UNDO_RECT.width, UNDO_RECT.height - 3, theme.borderStrong, { radius: 12 });
  r.rect(UNDO_RECT.x, UNDO_RECT.y, UNDO_RECT.width, UNDO_RECT.height - 3, empty ? theme.surface : theme.raised, { radius: 12 });
  r.rect(UNDO_RECT.x, UNDO_RECT.y, UNDO_RECT.width, UNDO_RECT.height - 3, theme.borderStrong, { radius: 12, stroke: 2 });
  const label = info.texts.undoLast;
  const size = fitSize(r, label, 17, UNDO_RECT.width - 32);
  r.text(label, VIEW.width / 2, UNDO_RECT.y + (UNDO_RECT.height - 3) / 2, size, empty ? theme.textMuted : theme.text, { weight: 'bold' });
}

function drawBottomLine(r: Renderer, info: ViewInfo): void {
  const { state, texts } = info;
  let line: string;
  if (state.mode === 'deviner') {
    line = state.guessed.length === 0 && !state.over ? worded(texts.keysHint) : texts.petalsLeft(MAX_MISTAKES - state.mistakes, MAX_MISTAKES);
  } else {
    line = texts.placedCount(state.placed.length, state.letters.length);
  }
  const size = fitSize(r, line, 14, VIEW.width - 24);
  r.text(line, VIEW.width / 2, 510, size, r.theme.textSecondary);
}

function drawEndPanel(r: Renderer, info: ViewInfo): void {
  const { state, texts } = info;
  if (!state.over) return;
  const { theme } = r;
  const x = 14;
  const y = 100;
  const width = VIEW.width - 28;
  const height = 168;
  r.rect(x, y, width, height, withAlpha(theme.raised, 0.97), { radius: 16 });
  r.rect(x, y, width, height, theme.borderStrong, { radius: 16, stroke: 2 });
  const wordLine = `${texts.wordLabel} : ${state.entry.word}`;
  r.text(wordLine, VIEW.width / 2, y + 34, fitSize(r, wordLine, 25, width - 32), theme.text, { weight: 'bold' });
  const clueLines = wrapLines(r, `${texts.clueLabel} : ${state.entry.clue}`, 15, width - 32, 2, 'bold');
  clueLines.forEach((line, i) => {
    r.text(line, VIEW.width / 2, y + 64 + i * 20, 15, theme.textSecondary, { weight: 'bold' });
  });
  const sentenceLines = wrapLines(r, `${texts.sentenceLabel} : ${state.entry.sentence}`, 15, width - 32, 3);
  sentenceLines.forEach((line, i) => {
    r.text(line, VIEW.width / 2, y + 112 + i * 20, 15, theme.text, {});
  });
}

/**
 * Texts and buttons below the scene: the same over both views.
 * In 3D it paints the lower background first (the shell must not clear over the scene).
 */
export function drawUI(r: Renderer, info: ViewInfo): void {
  r.rect(0, SCENE_H, VIEW.width, VIEW.height - SCENE_H, paletteFor(r.theme).meadow);
  drawClue(r, info);
  drawSlots(r, info);
  if (info.state.mode === 'deviner') drawKeyboard(r, info);
  else drawTray(r, info);
  drawBottomLine(r, info);
  drawEndPanel(r, info);
}
