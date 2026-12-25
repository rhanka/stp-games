// 2D and 3D renderers and shared HUD/badge overlay for Taquin. The 2D draw loop allocates no objects per frame.
import { withAlpha } from '../../gl/color';
import { drawButton, inkOf } from '../../gl/ivory';
import { roundOf } from '../../gl/options';
import type { Color, Renderer, Theme } from '../../gl/types';
import { drawFrame, drawInset, woodsOf } from '../../gl/wood';
import { DAY, EVENING } from '../../gl3d/moods';
import type { Pose, StageCamera } from '../../gl3d/stage';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { ensureMesh, PICTURES, tileArt } from './art';
import { BUTTON_IDS, type ButtonId, type Layout, projectPoint, TILE_H, TRAY_PAD } from './layout';
import { formatTime, type ModeId, type PicId } from './rules';
import { texts } from './texts';

const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
export const NUM_COLORS = {
  day: { bg: hex(0xfff8e8), ink: hex(0x2c1a0f), tile: hex(0xedd4a8), edge: hex(0x8c6034) },
  evening: { bg: hex(0x231710), ink: hex(0xfbf2df), tile: hex(0x3f2a1d), edge: hex(0x785436) },
} as const;
const paletteOf = (theme: Pick<Theme, 'dark'>) => (theme.dark ? NUM_COLORS.evening : NUM_COLORS.day);
const RIM_DAY = hex(0x2c1a0f), RIM_DARK = hex(0xf2d9ab);
const TABLE_DAY = hex(0x8a5837), TABLE_DARK = hex(0x3a2418);
const RAIL_DAY = hex(0x633b22), RAIL_DARK = hex(0x4a2c1a);
const WELL_DAY = hex(0x361f12), WELL_DARK = hex(0x1f120b);
const WOOD_TILE_DAY = hex(0xe6c897), WOOD_TILE_DARK = hex(0x523624);
const BRASS = hex(0xf1b043), BRASS_RIM = hex(0x472808);
const SCRIM_DAY = withAlpha(hex(0xfbf3e3), 0.72), SCRIM_DARK = withAlpha(hex(0x1f140d), 0.78);
const LOOK_DAY: SceneLook = { mood: DAY, whole: true, background: hex(0xcfc4b4), ambient: 0.52, stage: { min: [-4.2, -0.4, -4.2], max: [4.2, 1.2, 4.2] } };
const LOOK_DARK: SceneLook = { mood: EVENING, whole: true, background: hex(0x2b1c17), ambient: 0.4, stage: { min: [-4.2, -0.4, -4.2], max: [4.2, 1.2, 4.2] } };
const TILE_LABELS = Array.from({ length: 25 }, (_, i) => String(i));
const STARS = ['☆☆☆', '★☆☆', '★★☆', '★★★'] as const;
const UNDO_LABELS = Array.from({ length: 16 }, (_, i) => `↺${i}`);
const BOLD = { align: 'center', baseline: 'middle', weight: 'bold' } as const;
const LABEL = { align: 'center', baseline: 'middle', weight: 'label' } as const;
const pt = [0, 0] as [number, number];

export interface SlideAnim { readonly moved: readonly number[]; readonly from: readonly number[]; readonly to: readonly number[]; readonly t: number }
export interface ViewState {
  readonly board: readonly number[];
  readonly n: number;
  readonly mode: ModeId;
  readonly pic: PicId;
  readonly moves: number;
  readonly elapsed: number;
  readonly undoLeft: number | null;
  readonly hintTile: number;
  readonly peek: boolean;
  readonly pressed: ButtonId | null;
  readonly focus: ButtonId | null;
  readonly anim: SlideAnim | null;
  readonly stars: number;
}

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
function tilePos(index: number, n: number, val: number, anim: SlideAnim | null, out: [number, number]) {
  if (anim) {
    const k = anim.moved.indexOf(val);
    if (k >= 0) {
      const f = anim.from[k], t = anim.to[k], e = easeOut(anim.t);
      out[0] = (f % n) + ((t % n) - (f % n)) * e;
      out[1] = Math.floor(f / n) + (Math.floor(t / n) - Math.floor(f / n)) * e;
      return;
    }
  }
  out[0] = index % n; out[1] = Math.floor(index / n);
}

/** Pre-warms 3D meshes for the active picture and board size outside the frame loop. */
export function warmMeshes(pic: PicId, n: number): void {
  const art = tileArt(pic, n);
  for (let v = 1; v < n * n; v++) for (const sh of art[v]) if (!sh.rect) ensureMesh(sh, 0.92);
}

export function draw2d(r: Renderer, layout: Layout, s: ViewState): void {
  const w = woodsOf(r.theme), pal = paletteOf(r.theme), { x: gx, y: gy, size: gsize } = layout.grid;
  r.clear(w.planks[0]);
  drawFrame(r, gx, gy, gsize, gsize, w.frame, 8, 10);
  r.rect(gx, gy, gsize, gsize, w.hole);
  drawInset(r, gx, gy, gsize, gsize, 3, false);
  const cell = gsize / s.n, pad = Math.max(1.5, cell * 0.03), side = cell - 2 * pad, rad = Math.min(8, side * 0.12);
  const art = tileArt(s.pic, s.n), p = s.anim && !r.reducedMotion ? s.anim : null;
  for (let i = 0; i < s.board.length; i++) {
    const v = s.board[i];
    if (!v) continue;
    tilePos(i, s.n, v, p, pt);
    const tx = gx + pt[0] * cell + pad, ty = gy + pt[1] * cell + pad, faceH = side - 2.5;
    r.rect(tx, ty + 2.5, side, faceH, pal.edge, roundOf(rad));
    r.rect(tx, ty, side, faceH, pal.tile, roundOf(rad));
    if (s.mode === 'image') {
      const shapes = art[v];
      for (let k = 0; k < shapes.length; k++) {
        const sh = shapes[k];
        if (sh.rect) r.rect(tx + sh.rect[0] * side, ty + sh.rect[1] * faceH, sh.rect[2] * side, sh.rect[3] * faceH, sh.color);
        else {
          const b = sh.buf, src = sh.pts;
          for (let j = 0; j < src.length; j += 2) { b[j] = tx + src[j] * side; b[j + 1] = ty + src[j + 1] * faceH; }
          r.poly(b, sh.color);
        }
      }
    }
    r.rect(tx, ty, side, faceH, r.theme.dark ? RIM_DARK : RIM_DAY, roundOf(rad, 1.5));
    if (s.hintTile === i) {
      r.rect(tx - 1, ty - 1, side + 2, side + 0.5, BRASS_RIM, roundOf(rad + 1, 6));
      r.rect(tx, ty, side, side - 1.5, BRASS, roundOf(rad, 3.5));
    }
  }
}

export function draw3d(r3: Renderer3D, camera: StageCamera, s: ViewState): void {
  const dark = r3.theme.dark, n = s.n, half = n / 2 + TRAY_PAD, span = half * 2, rail = TRAY_PAD;
  r3.begin(camera, dark ? LOOK_DARK : LOOK_DAY);
  r3.material('wood', 1);
  r3.box(0, -0.14, 0, 22, 0.2, 22, dark ? TABLE_DARK : TABLE_DAY, 0);
  r3.material('varnish', 2);
  r3.box(0, -0.02, 0, span, 0.08, span, dark ? WELL_DARK : WELL_DAY, 0.02);
  r3.box(0, 0.1, -half + rail / 2, span, 0.24, rail, dark ? RAIL_DARK : RAIL_DAY, 0.03);
  r3.box(0, 0.1, half - rail / 2, span, 0.24, rail, dark ? RAIL_DARK : RAIL_DAY, 0.03);
  r3.box(-half + rail / 2, 0.1, 0, rail, 0.24, span - 2 * rail, dark ? RAIL_DARK : RAIL_DAY, 0.03);
  r3.box(half - rail / 2, 0.1, 0, rail, 0.24, span - 2 * rail, dark ? RAIL_DARK : RAIL_DAY, 0.03);
  const art = tileArt(s.pic, n), tileW = 0.92, p = s.anim && !r3.reducedMotion ? s.anim : null, tileCol = dark ? WOOD_TILE_DARK : WOOD_TILE_DAY;
  for (let i = 0; i < s.board.length; i++) {
    const v = s.board[i];
    if (!v) continue;
    tilePos(i, n, v, p, pt);
    const hinted = s.hintTile === i;
    r3.push(); r3.translate(pt[0] + 0.5 - n / 2, 0, pt[1] + 0.5 - n / 2); r3.material('varnish', v);
    if (hinted) r3.glow(0.35);
    r3.box(0, TILE_H / 2, 0, tileW, TILE_H, tileW, hinted ? BRASS : tileCol, 0.032);
    r3.glow(0);
    if (s.mode === 'image') {
      r3.material('matte');
      const shapes = art[v];
      for (let k = 0; k < shapes.length; k++) {
        const sh = shapes[k], ly = TILE_H + 0.002 + k * 0.0018;
        if (sh.rect) {
          const [rx, ry, rw, rh] = sh.rect;
          r3.box((rx + rw / 2 - 0.5) * tileW, ly, (ry + rh / 2 - 0.5) * tileW, rw * tileW, 0.004, rh * tileW, sh.color, 0);
        } else {
          r3.push(); r3.translate(0, ly, 0); r3.rotateX(-Math.PI / 2); r3.mesh(ensureMesh(sh, tileW), 0, 0, 0, sh.color); r3.pop();
        }
      }
    }
    r3.pop();
  }
}

export function drawOverlay(r: Renderer, layout: Layout, pose: Pose, solid: boolean, s: ViewState): void {
  const pal = paletteOf(r.theme), px = r.pixels ?? 1, minFont = 12.2 / px;
  const p = s.anim && !r.reducedMotion ? s.anim : null, cell2d = layout.grid.size / s.n;
  for (let i = 0; i < s.board.length; i++) {
    const v = s.board[i];
    if (!v) continue;
    tilePos(i, s.n, v, p, pt);
    if (s.mode === 'image') {
      if (solid) projectPoint(pose, pt[0] + 0.24 - s.n / 2, TILE_H + 0.03, pt[1] + 0.24 - s.n / 2, pt);
      const bx = solid ? pt[0] : layout.grid.x + (pt[0] + 0.24) * cell2d, by = solid ? pt[1] : layout.grid.y + (pt[1] + 0.24) * cell2d;
      const fs = Math.min(Math.max(13, minFont, cell2d * 0.23), cell2d * 0.34);
      const bw = Math.max(fs * 1.45, v >= 10 ? fs * 1.75 : fs * 1.3), bh = fs * 1.25;
      r.rect(bx - bw / 2, by - bh / 2, bw, bh, pal.bg, roundOf(bh * 0.32));
      r.rect(bx - bw / 2, by - bh / 2, bw, bh, r.theme.dark ? RIM_DARK : RIM_DAY, roundOf(bh * 0.32, 1.2));
      r.text(TILE_LABELS[v], bx, by + 0.5, fs, pal.ink, BOLD);
    } else {
      if (solid) projectPoint(pose, pt[0] + 0.5 - s.n / 2, TILE_H + 0.02, pt[1] + 0.5 - s.n / 2, pt);
      const cx = solid ? pt[0] : layout.grid.x + (pt[0] + 0.5) * cell2d, cy = solid ? pt[1] : layout.grid.y + (pt[1] + 0.5) * cell2d;
      const numInk = s.hintTile === i && solid ? BRASS_RIM : pal.ink;
      r.text(TILE_LABELS[v], cx, cy + 0.5, Math.max(minFont, cell2d * 0.44), numInk, BOLD);
    }
  }
  const h = layout.head;
  drawButton(r, h, 'ready', false, false, 10);
  // Match the ink of the moves/time panel to drawButton's surface in both day and evening themes.
  const headInk = inkOf(r.theme, 'ready');
  const starText = STARS[Math.max(0, Math.min(3, s.stars))];
  if (!layout.wide) {
    const y = h.y + (h.height - 3) / 2, fs = Math.max(12, minFont);
    r.text(texts.moves(s.moves), h.x + h.width * 0.22, y, fs, headInk, LABEL);
    r.text(formatTime(s.elapsed), h.x + h.width * 0.54, y, fs, headInk, LABEL);
    if (s.undoLeft !== null) r.text(UNDO_LABELS[s.undoLeft] ?? `↺${s.undoLeft}`, h.x + h.width * 0.74, y, fs, headInk, LABEL);
    r.text(starText, h.x + h.width * 0.89, y, Math.max(13, minFont), headInk, BOLD);
  } else if (h.width >= 200) {
    const cx = h.x + h.width / 2, fs = Math.max(13, minFont);
    r.text(texts.moves(s.moves), cx, h.y + h.height * 0.19, fs, headInk, LABEL);
    r.text(formatTime(s.elapsed), cx, h.y + h.height * 0.41, fs, headInk, LABEL);
    r.text(starText, cx, h.y + h.height * 0.62, fs, headInk, BOLD);
    if (s.undoLeft !== null) r.text(texts.undoLeft(s.undoLeft), cx, h.y + h.height * 0.82, fs, headInk, LABEL);
  } else {
    const cx = h.x + h.width / 2, lblFs = Math.max(13, minFont);
    r.text(texts.movesLabel, cx, h.y + 22, lblFs, headInk, LABEL);
    r.text(String(s.moves), cx, h.y + 44, Math.max(20, minFont), headInk, BOLD);
    r.text(texts.timeLabel, cx, h.y + 74, lblFs, headInk, LABEL);
    r.text(formatTime(s.elapsed), cx, h.y + 96, Math.max(18, minFont), headInk, BOLD);
    r.text(starText, cx, h.y + 126, Math.max(16, minFont), headInk, BOLD);
    if (s.undoLeft !== null && h.height >= 156) r.text(texts.undoLeft(s.undoLeft), cx, h.y + 150, Math.max(12, minFont), headInk, LABEL);
  }
  for (const id of BUTTON_IDS) {
    const b = layout.buttons[id];
    const flat = (id === 'undo' && (s.undoLeft === 0 || s.moves === 0)) || (id === 'reset' && s.moves === 0);
    const look = id === 'hint' ? 'strong' : flat ? 'flat' : 'ready';
    const mid = drawButton(r, b, look, s.pressed === id, s.focus === id, 12);
    const fs = Math.max(13, minFont);
    r.text(texts.buttons[id], b.x + b.width / 2, mid, fs, inkOf(r.theme, look), LABEL);
  }
  if (s.peek) {
    r.rect(0, 0, layout.width, layout.height, r.theme.dark ? SCRIM_DARK : SCRIM_DAY);
    const { x, y, size } = layout.grid;
    drawFrame(r, x, y, size, size, woodsOf(r.theme).frame, 8, 10);
    const shapes = PICTURES[s.pic];
    for (let k = 0; k < shapes.length; k++) {
      const sh = shapes[k], src = sh.pts, b = sh.buf;
      for (let j = 0; j < src.length; j += 2) { b[j] = x + src[j] * size; b[j + 1] = y + src[j + 1] * size; }
      r.poly(b, sh.color);
    }
  }
}
