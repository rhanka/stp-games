/** The 2D view of the family, and what both views show around the board: the plates of the two sides and the buttons. No state is changed here. */
import { drawButton, drawUndo, inkOf } from '../gl/ivory';
import { roundOf } from '../gl/options';
import type { Color, Renderer } from '../gl/types';
import { drawFrame, drawMarkBox, drawMarkDot, drawMarkRing, drawPlate, drawTable, woodsOf } from '../gl/wood';
import type { GameShape } from '../core/contract';
import type { BoardSize } from '../gl3d/board/board';
import type { ShownPiece } from '../gl3d/board/playback';
import type { Area } from '../gl3d/types';
import { texts } from './texts';
import type { BoardGame, Layout, PieceLook, Side } from './types';

export const VIEW = { width: 360, height: 460 };
const FRAME = 9;

export type ButtonName = 'undo' | 'hint';
export type Button = Area & { readonly name: ButtonName };
export const buttonAt = (buttons: readonly Button[], x: number, y: number): ButtonName | null =>
  buttons.find((box) => x >= box.x && x <= box.x + box.width && y >= box.y - 2 && y <= box.y + box.height + 2)?.name ?? null;

/** Where everything is, in the box of a phone or on the whole of a screen held flat. */
export interface Place {
  readonly width: number;
  readonly height: number;
  /** The cells of the 2D view. */
  readonly layout: Layout;
  /** The board of the 3D view, its frame and its pieces; the arc is under it. */
  readonly seated: Area;
  readonly helpY: number;
  /** Of the small letters: the others are a little larger. */
  readonly letter: number;
  readonly plates: readonly [Area, Area];
  readonly buttons: readonly [Button, Button];
  /** Held upright on the usable stage (`meta.upright`): sizes are CSS pixels turned into units with `pixels`. */
  readonly upright: boolean;
  readonly pixels: number;
  /** The two plates are split, one over the board and one under it, instead of side by side over it. */
  readonly split: boolean;
}

/** The cells as large as this part of the view lets them be, with the frame around them. */
function layoutIn({ columns, rows }: BoardSize, { x, y, width, height }: Area, most: number): Layout {
  const cell = Math.min((width - 2 * FRAME) / columns, (height - 2 * FRAME) / rows, most);
  return { x: x + width / 2 - (cell * (columns - 1)) / 2, y: y + height / 2 - (cell * (rows - 1)) / 2, cell };
}

const button = (name: ButtonName, x: number, y: number, width: number, height = 47): Button => ({ name, x, y, width, height });

/** The board between the two plates and the two buttons. */
const uprightPlace = (size: BoardSize): Place => ({
  ...VIEW,
  layout: layoutIn(size, { x: 1, y: 50, width: 358, height: 356 }, 60),
  seated: { x: 0, y: 44, width: VIEW.width, height: 322 },
  helpY: 396,
  letter: 12,
  plates: [{ x: 2, y: 3, width: 168, height: 42 }, { x: 190, y: 3, width: 168, height: 42 }],
  buttons: [button('undo', 4, 411, 172), button('hint', 184, 411, 172)],
  upright: false,
  pixels: 1,
  split: false,
});

/** The height of the box on a screen held flat, where the board has all of it. */
export const WIDE_HEIGHT = 460;
/** At the right of the box, over the board: the buttons of the page for the view. */
const VIEW_BUTTONS = 66;
/** 44 px and 12 px on a phone of 568 x 320 held flat. In a lesson the bar is above the stage, which is then lower still. A plate has one line there.
 * `aside`: the seated board goes that much to the right, away from the name of the game. */
const LOW = { round: { key: 69, plate: 31, letter: 18.8, left: 200, aside: 20 }, lesson: { key: 87, plate: 40, letter: 23.6, left: 236, aside: 0 } } as const;

/**
 * The board has the height of the screen. At its left, the message of the page, then the plates and the buttons, one above the other under the thumb;
 * at its right, the buttons of the page.
 */
function widePlace(size: BoardSize, { width, height, over }: GameShape): Place {
  // As wide as the message of the page: src/shell/placeBoard.ts.
  const low = over.left > 0 ? over.left > 0.35 * height && LOW.round : width > 2.1 * height && LOW.lesson;
  const { key, plate, letter } = low || { key: 47, plate: 42, letter: 12 };
  const left = low ? low.left : Math.min(196, Math.max(148, width * 0.24));
  // The name of the game, above the message, can be a little wider.
  const beside = Math.max(left, 168) + 4;
  const free = { x: beside, y: 4, width: width - beside - VIEW_BUTTONS, height: height - 8 };
  const column = left - 12;
  const foot = height - 6;
  /** Of the two buttons. */
  const top = foot - 2 * key - 5;
  return {
    width,
    height,
    layout: layoutIn(size, free, 120),
    // From a chair, the far side is narrower than the near one: only that one is beside the buttons of the page, which are larger on a phone.
    seated: { x: left + 8 + (low ? low.aside : 0), y: 10, width: width - left - (low ? 108 : 36), height: height - 56 },
    helpY: height - letter * 1.2,
    letter,
    plates: [{ x: 6, y: top - 2 * plate - 9, width: column, height: plate }, { x: 6, y: top - plate - 5, width: column, height: plate }],
    buttons: [button('undo', 6, top, column, key), button('hint', 6, foot - key, column, key)],
    upright: false,
    pixels: 1,
    split: false,
  };
}

/**
 * Held upright on the usable stage: the board takes the width less 4 px a side (its frame is inside the outline), centred in what the plates and the
 * buttons leave; the plates grow to their CSS size, and split over and under the board when the height would
 * otherwise leave a wide band empty on each side of it. On a short stage the pads, the plates,
 * then the buttons (48 px, then 44) give way before the board does; under the least height of `meta.upright` the
 * shell never gives this shape, and the old box is kept exactly. Sizes in CSS pixels are turned into units with
 * `pixels`, as in `makeLayout` of `vu-d-en-haut`.
 */
function stagePlace(size: BoardSize, shape: GameShape): Place {
  const { width, height } = shape;
  const pixels = shape.pixels ?? 1;
  const cssH = height * pixels;
  const pad = 4 / pixels;
  const innerW = width - 2 * pad;
  /** The height of the board with its frame at the full width. */
  const needH = (innerW * size.rows) / size.columns;
  // The least region that still holds the upright rule: the full width, or 68 % of the stage (the message band
  // and the row of the view buttons, 58 + 52 px in `placeBoard.ts`, over the box). At 768 x 1024 the old box
  // gave the board 73 % of the height and the first upright stage 64.6 %: the region grows to hold 69 % there.
  const targetH = Math.min(needH - 0.02 * width, (0.68 * (cssH + 110)) / pixels);
  let btnCss = 52;
  let plateCss = Math.min(84, Math.max(38, cssH * 0.12));
  let topPad = 9;
  let bottomPad = 9;
  let gapTop = 12;
  let gapBelow = 12;
  let gapBtn = 8;
  let split = false;
  const regionH = (): number =>
    height - topPad - bottomPad - plateCss / pixels - gapTop - gapBelow - btnCss / pixels - (split ? plateCss / pixels + gapBtn : 0);
  if ((regionH() - needH) / 2 > (0.06 * (cssH + 110)) / pixels) split = true;
  if (regionH() < targetH) {
    topPad = 5;
    bottomPad = 5;
    gapTop = 6;
    gapBelow = 6;
    gapBtn = 4;
  }
  if (regionH() < targetH) plateCss = Math.max(34, plateCss - (targetH - regionH()) * pixels);
  if (regionH() < targetH && btnCss > 48) btnCss = 48;
  if (regionH() < targetH && split) split = false;
  if (regionH() < targetH) plateCss = Math.max(30, plateCss - (targetH - regionH()) * pixels);
  if (regionH() < targetH) {
    topPad = 4;
    bottomPad = 4;
    gapTop = 4;
    gapBelow = 4;
    gapBtn = 3;
  }
  if (regionH() < targetH) btnCss = 44;
  const plateH = plateCss / pixels;
  const btnH = btnCss / pixels;
  const buttonsY = height - bottomPad - btnH;
  const belowTop = split ? buttonsY - gapBtn - plateH : buttonsY;
  const regionY = topPad + plateH + gapTop;
  const region = { x: pad, y: regionY, width: innerW, height: Math.max(20, regionH()) };
  const nameCss = Math.min(22, Math.max(12, plateCss * 0.34));
  const countCss = Math.max(12, Math.min(nameCss, plateCss * 0.3, nameCss * 0.82 + 12 * 0.18));
  const letter = Math.max(countCss, 12) / pixels;
  const pillHalf = Math.max(0, letter - 0.5);
  // The board as the eye sees it in 3D: on a tall box the eye is steep (`view3d`), so its height is 0.95 of its width, else 0.77.
  const steep = height > 1.4 * width;
  const outlineH = Math.min(region.height, needH * (steep ? 0.95 : 0.77));
  const outlineBottom = regionY + region.height / 2 + outlineH / 2;
  // Lift the fitted area when the line of help would not fit under the board, without putting the board over the plate above.
  const lift = Math.min(
    Math.max(0, outlineBottom + 6 + 2 * pillHalf + 2 + gapBelow - belowTop),
    Math.max(0, region.height / 2 - outlineH / 2 + gapTop - 2),
  );
  // The line of help, just under the board as the eye sees it in 3D, clear of the plate or the buttons under it.
  const helpY = Math.min(belowTop - gapBelow - pillHalf - 2, outlineBottom - lift + pillHalf + 6);
  const plateGap = 8;
  const halfW = (innerW - plateGap) / 2;
  const btnGap = 8;
  const btnW = (innerW - btnGap) / 2;
  return {
    width,
    height,
    layout: layoutIn(size, region, 120),
    seated: { ...region, y: regionY - lift },
    helpY,
    letter,
    plates: split
      ? [
          { x: pad, y: topPad, width: innerW, height: plateH },
          { x: pad, y: belowTop, width: innerW, height: plateH },
        ]
      : [
          { x: pad, y: topPad, width: halfW, height: plateH },
          { x: pad + halfW + plateGap, y: topPad, width: halfW, height: plateH },
        ],
    buttons: [button('undo', pad, buttonsY, btnW, btnH), button('hint', pad + btnW + btnGap, buttonsY, btnW, btnH)],
    upright: true,
    pixels,
    split,
  };
}

export const placeOf = (size: BoardSize, shape?: GameShape): Place =>
  shape?.wide ? widePlace(size, shape) : shape?.upright ? stagePlace(size, shape) : uprightPlace(size);
/** The cells of the upright 2D view, for the target of a tutorial. */
export const layoutOf = (size: BoardSize): Layout => uprightPlace(size).layout;

/** The outline of the board with its frame, in the 2D view. */
export function outlineOf({ columns, rows }: BoardSize, { x, y, cell }: Layout): number[] {
  const [left, top] = [x - cell / 2 - FRAME, y - cell / 2 - FRAME];
  const [right, bottom] = [left + cell * columns + 2 * FRAME, top + cell * rows + 2 * FRAME];
  return [left, top, right, top, right, bottom, left, bottom];
}

/** Everything that a view shows now. */
export interface Scene {
  pieces: readonly ShownPiece[];
  names: readonly [string, string];
  plates: readonly [string, string];
  /** Who plays, or who has won; null for a draw. */
  lit: Side | null;
  won: boolean;
  /** The cells of the last move, and those that decided the round. */
  last: readonly number[];
  decided: readonly number[];
  /** Where a gesture does something now. */
  targets: readonly number[];
  /** Pieces that can be taken now. */
  victims: readonly number[];
  chosen: number | null;
  /** The cell aimed at by a finger or by the keyboard, and the piece that would enter there, or 0. */
  aimed: number | null;
  held: number;
  hinted: readonly number[];
  /** As for `Ground`. */
  glad: number;
  /** As for `TileLook`, by cell; empty when no place goes away. */
  gone: readonly number[];
  button: { focused: ButtonName | null; pressed: ButtonName | null; undo: boolean; hint: boolean };
}

/** The middle of a cell in the 2D view. */
export const centreOf = (size: BoardSize, { x, y, cell }: Layout, index: number) => ({ x: x + (index % size.columns) * cell, y: y + Math.floor(index / size.columns) * cell });

/** Around a cell of the board of an upright box, in the 2D view: a target of the tutorial. */
export function areaOf(size: BoardSize, index: number): Area {
  const layout = layoutOf(size);
  const { x, y } = centreOf(size, layout, index);
  return { x: x - layout.cell / 2, y: y - layout.cell / 2, width: layout.cell, height: layout.cell };
}

/** The frame of the board and its ground; `radius` rounds the corners. */
export function drawPanel(r: Renderer, size: BoardSize, { x, y, cell }: Layout, ground: Color, radius = 3): void {
  const [left, top, width, height] = [x - cell / 2, y - cell / 2, cell * size.columns, cell * size.rows];
  drawFrame(r, left, top, width, height, woodsOf(r.theme).frame, FRAME);
  r.rect(left, top, width, height, ground, roundOf(radius));
}

/** Around the plate of who plays and of who wins, on ivory in both lights. */
const PLAYS: Color = [0.64, 0.4, 0.1, 1];
const WINS: Color = [0.17, 0.42, 0.2, 1];
const NAME = { align: 'left', weight: 'bold' } as const;
const LINE = { align: 'left' } as const;
const BOLD = { weight: 'bold' } as const;

/** Around a piece that can be taken: the red between two lines of ivory, as in 3D. */
function drawAlarm(r: Renderer, x: number, y: number, radius: number): void {
  const { alarm, ivory } = woodsOf(r.theme);
  r.circle(x, y, radius + 1.5, ivory.face, roundOf(0, 6));
  r.circle(x, y, radius, alarm, roundOf(0, 3));
}

export function drawAround(r: Renderer, place: Place, { names, plates, lit, won, button }: Scene, look: PieceLook): void {
  const { mark } = woodsOf(r.theme).ivory;
  for (const side of [0, 1] as const) {
    const { x, y, width, height } = place.plates[side];
    drawPlate(r, x, y, width, height, 11);
    if (lit === side) r.rect(x, y, width, height - 2.5, won ? WINS : PLAYS, roundOf(11, 3));
    if (place.upright) {
      const plateCss = height * place.pixels;
      const nameSize = Math.min(22, Math.max(12, plateCss * 0.34)) / place.pixels;
      const iconCss = Math.min(18, plateCss * 0.3);
      const iconAt = (startCss: number) => ({ icon: x + (startCss + iconCss) / place.pixels, text: x + (startCss + 2 * iconCss + 8) / place.pixels });
      let at = iconAt(8);
      if (place.split) {
        // A plate over the whole width: its icon and its two lines are centred in it.
        const blockCss =
          2 * iconCss + 8 + Math.max(r.measureText(names[side], nameSize, { weight: 'bold' }), r.measureText(plates[side], place.letter)) * place.pixels;
        at = iconAt((width * place.pixels - blockCss) / 2);
      }
      look.drawFlat(r, at.icon, y + height / 2, iconCss / place.pixels, side + 1);
      r.text(names[side], at.text, y + height * 0.38, nameSize, mark, NAME);
      r.text(plates[side], at.text, y + height * 0.74, place.letter, mark, LINE);
      continue;
    }
    if (place.letter > 12) {
      // The capsule of the page has the names.
      const middle = y + height / 2 - 1;
      look.drawFlat(r, x + 16, middle, 11, side + 1);
      r.text(plates[side], x + 32, middle, place.letter, mark, LINE);
      continue;
    }
    look.drawFlat(r, x + 23, y + 19, 13, side + 1);
    r.text(names[side], x + 43, y + 13, 14, mark, NAME);
    r.text(plates[side], x + 43, y + 28.5, 12, mark, LINE);
  }
  const size = place.upright ? 14 / place.pixels : Math.max(14, place.letter);
  for (const box of place.buttons) {
    const isPressed = button.pressed === box.name;
    const look = button[box.name] ? 'ready' : 'flat';
    if (box.name === 'undo') drawUndo(r, box, look, isPressed, button.focused === box.name, size);
    else r.text(texts.hintButton, box.x + box.width / 2, drawButton(r, box, look, isPressed, button.focused === box.name), size, inkOf(r.theme, look), BOLD);
  }
}

/** `opacity`: that of the whole 2D view, for the piece in hand is lighter. */
export function drawFlat(r: Renderer, { size, drawFlat: drawGround, guides, ground, tiles }: BoardGame, look: PieceLook, layout: Layout, scene: Scene, opacity: number): void {
  const { cell } = layout;
  const radius = look.radius * cell;
  const at = (index: number) => centreOf(size, layout, index);
  if (ground) ground.drawFlat(r, layout, scene.glad);
  else drawTable(r);
  drawGround(r, layout);
  for (const [index, gone] of scene.gone.entries()) tiles!.drawFlat(r, at(index).x, at(index).y, cell, index, gone);
  for (const index of scene.last) {
    const { x, y } = at(index);
    r.circle(x, y, radius + 4, woodsOf(r.theme).brass, roundOf(0, 2.5));
  }
  for (const index of scene.targets) drawMarkDot(r, at(index).x, at(index).y, Math.min(6, cell * 0.17));
  const poses = [...scene.pieces].sort((a, b) => a.lift - b.lift);
  for (const { piece, column, row, lift, scale, tip = 0, square } of poses) {
    if (scale < 0.1 || tip >= 1) continue;
    const raise = lift + (square === scene.chosen ? 0.12 : 0);
    look.drawFlat(r, layout.x + column * cell, layout.y + (row - raise * 0.35) * cell, radius * scale * (1 + 0.12 * raise) * (1 - tip * 0.6), piece);
  }
  for (const index of scene.victims) drawAlarm(r, at(index).x, at(index).y, radius + 2);
  for (const index of scene.decided) drawMarkRing(r, at(index).x, at(index).y, radius + 2);
  for (const index of scene.hinted) drawMarkRing(r, at(index).x, at(index).y, radius + 5);
  if (scene.chosen !== null) drawMarkRing(r, at(scene.chosen).x, at(scene.chosen).y, radius + 3);
  if (scene.aimed === null) return;
  const { x, y } = at(scene.aimed);
  if (scene.held) {
    if (guides) {
      const signal = woodsOf(r.theme).mark;
      const [left, top] = [layout.x - cell / 2, layout.y - cell / 2];
      r.rect(left, y - 1.25, cell * size.columns, 2.5, signal);
      r.rect(x - 1.25, top, 2.5, cell * size.rows, signal);
    }
    r.opacity(opacity * 0.6);
    look.drawFlat(r, x, y, radius, scene.held);
    r.opacity(opacity);
  }
  const half = Math.max(cell / 2 - 1, 13);
  drawMarkBox(r, x - half, y - half, 2 * half, 2 * half);
}
