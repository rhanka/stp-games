/**
 * Jardin des nombres: trace a path through neighbouring numbered tiles
 * so the values add up (or multiply) to the target. Flowered tiles are
 * replaced by new tiles falling from the top. Ten targets make a round,
 * with no countdown. Playable by touch (tap or drag, plus the Indice,
 * Annuler and Effacer buttons) and by keyboard alone (arrows or WASD to
 * move the cursor, primary to add a tile, secondary to undo, or to get
 * the hint when the path is empty).
 *
 * The board is drawn in logical units on a 360 x 520 view. The view is
 * short enough that the shell scales it by width at 360 px across: the
 * usable width there is about 336 CSS px, so one logical unit is about
 * 0.933 CSS px. Every text is at least 13 units (about 12 CSS px), the
 * 55-unit tiles render at about 51 CSS px and the 50-unit buttons at
 * about 47 CSS px, above the 44 CSS px minimum. The shell already shows
 * the score and the target wording (in the status line), so the canvas
 * draws only the target number, as its largest text.
 */
import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, InputEvent, Outcome, Renderer, SoundEffect } from '../../core/contract';
import { worded, type Words } from '../../core/words';
import { withAlpha } from '../../gl/color';
import { drawButton as drawIvory, drawUndo, inkOf } from '../../gl/ivory';
import type { Color } from '../../gl/types';
import { drawFrame, drawHollow, drawMarkBox, drawPlate, drawTable, drawTile as drawIvoryTile, tintOf, woodsOf } from '../../gl/wood';
import {
  COLS,
  ROUND_TARGETS,
  ROWS,
  areAdjacent,
  chooseTarget,
  generateBoard,
  indexOf,
  inBounds,
  isValidPath,
  operationOf,
  pathTerms,
  pathValue,
  refillBoard,
} from './rules';
import type { Coord, LevelId } from './rules';

export const VIEW_WIDTH = 360;
export const VIEW_HEIGHT = 520;

/** Smallest text size anywhere: 13 units is about 12 CSS px at 360 px across. */
export const MIN_TEXT_SIZE = 13;

/** Top-left corner of the 5x5 board, in logical units. */
export const BOARD_X = 28;
export const BOARD_Y = 72;
/** Distance between the centres of two neighbouring cells. */
export const CELL_PITCH = 61;
export const TILE_SIZE = 55;

/** Board panel hugging the tiles with 8 units of padding on every side. */
export const BOARD_PANEL_X = BOARD_X - 8;
export const BOARD_PANEL_Y = 64;
export const BOARD_PANEL_WIDTH = COLS * CELL_PITCH + 16;
export const BOARD_PANEL_HEIGHT = ROWS * CELL_PITCH + 16;

export interface ButtonRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const BUTTON_HINT: ButtonRect = { x: 8, y: 426, width: 110, height: 50 };
export const BUTTON_UNDO: ButtonRect = { x: 125, y: 426, width: 110, height: 50 };
export const BUTTON_CLEAR: ButtonRect = { x: 242, y: 426, width: 110, height: 50 };

const EQUATION_Y = 404;
const HELP_Y = 490;
const HELP_LINE_GAP = 18;

const FLOWER_TIME = 0.55;
const FALL_TIME = 0.38;
/** Dark text on the amber warning badge, readable in light and dark themes. */
const ON_WARNING: Color = [0.12, 0.08, 0.0, 1];
/** Signs on ivory, which stays light in the evening. */
const DONE: Color = [0.17, 0.42, 0.2, 1];
const TOO_MUCH: Color = [0.65, 0.16, 0.11, 1];
const HINT: Color = [0.54, 0.29, 0.05, 1];

export function tileCenter(coord: Coord): { x: number; y: number } {
  return {
    x: BOARD_X + coord.col * CELL_PITCH + CELL_PITCH / 2,
    y: BOARD_Y + coord.row * CELL_PITCH + CELL_PITCH / 2,
  };
}

/** forgiving hit test: the whole cell pitch counts, gaps included. */
export function tileAt(x: number, y: number): Coord | null {
  const col = Math.floor((x - BOARD_X) / CELL_PITCH);
  const row = Math.floor((y - BOARD_Y) / CELL_PITCH);
  const coord = { row, col };
  return inBounds(coord) ? coord : null;
}

function inside(rect: ButtonRect, x: number, y: number): boolean {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

const LEVEL_LABELS: Record<LevelId, string> = {
  add10: "Addition jusqu'à 10",
  add20: "Addition jusqu'à 20",
  mult: 'Multiplication',
};

function parseLevel(value: string | undefined): LevelId {
  return value === 'add20' || value === 'mult' ? value : 'add10';
}

function formatEquation(board: readonly number[], path: readonly Coord[], level: LevelId): string {
  const separator = operationOf(level) === 'mult' ? ' × ' : ' + ';
  const terms = pathTerms(board, path);
  return `${terms.join(separator)} = ${pathValue(board, path, level)}`;
}

/** Largest size, at most `preferred` and at least MIN_TEXT_SIZE, whose measured width fits `maxWidth`. */
function fitSize(r: Renderer, value: string, preferred: number, maxWidth: number, weight?: 'bold'): number {
  const width = r.measureText(value, preferred, weight ? { weight } : undefined);
  if (width <= maxWidth) return preferred;
  return Math.max(MIN_TEXT_SIZE, Math.floor((preferred * maxWidth) / width));
}

export interface EquationLayout {
  text: string;
  size: number;
}

/**
 * Equation text and size for a path: shrink to fit the view width, never
 * below MIN_TEXT_SIZE; a path too long even at that size is abbreviated
 * to its first and last terms around an ellipsis.
 */
export function layoutEquation(
  r: Renderer,
  board: readonly number[],
  path: readonly Coord[],
  level: LevelId,
  target: number,
): EquationLayout {
  const maxWidth = VIEW_WIDTH - 24;
  const overshoot = path.length > 0 && pathValue(board, path, level) > target;
  const full = formatEquation(board, path, level);
  const shown = overshoot ? `${full} — trop grand` : full;
  if (r.measureText(shown, MIN_TEXT_SIZE, { weight: 'bold' }) <= maxWidth) {
    return { text: shown, size: fitSize(r, shown, 23, maxWidth, 'bold') };
  }
  const separator = operationOf(level) === 'mult' ? '×' : '+';
  const terms = pathTerms(board, path);
  const abbreviated = `${terms[0]} ${separator} … ${separator} ${terms[terms.length - 1]} = ${pathValue(board, path, level)}`;
  const text =
    overshoot && r.measureText(`${abbreviated} — trop grand`, MIN_TEXT_SIZE, { weight: 'bold' }) <= maxWidth
      ? `${abbreviated} — trop grand`
      : abbreviated;
  return { text, size: fitSize(r, text, 23, maxWidth, 'bold') };
}

export type ButtonIcon = 'hint' | 'clear';

/** Icon extents and the gap kept between icon and label, in logical units. */
const ICON_WIDTH: Record<ButtonIcon, number> = { hint: 14, clear: 12 };
const ICON_GAP = 8;
/** Padding kept between the centred icon+label group and every button edge. */
export const BUTTON_MIN_PADDING = 8;
const BUTTON_FONT_SIZE = 16;

export interface ButtonLayout {
  /** Left edge of the label text. */
  labelX: number;
  labelSize: number;
  /** Centre of the icon, or null when the icon was dropped to make the label fit. */
  iconCenterX: number | null;
}

/**
 * Centre icon, gap and label as one group inside the button, measured
 * with the renderer. The icon is dropped when the group would not fit
 * with BUTTON_MIN_PADDING on both sides; the label then shrinks, never
 * below MIN_TEXT_SIZE.
 */
export function layoutButton(r: Renderer, rect: ButtonRect, label: string, icon: ButtonIcon): ButtonLayout {
  const available = rect.width - 2 * BUTTON_MIN_PADDING;
  let size = BUTTON_FONT_SIZE;
  let labelWidth = r.measureText(label, size, { weight: 'bold' });
  let iconWidth = ICON_WIDTH[icon];
  let groupWidth = iconWidth + ICON_GAP + labelWidth;
  if (groupWidth > available) {
    iconWidth = 0;
    groupWidth = labelWidth;
  }
  while (groupWidth > available && size > MIN_TEXT_SIZE) {
    size -= 1;
    labelWidth = r.measureText(label, size, { weight: 'bold' });
    groupWidth = iconWidth + (iconWidth > 0 ? ICON_GAP : 0) + labelWidth;
  }
  const startX = rect.x + (rect.width - groupWidth) / 2;
  return {
    labelX: startX + iconWidth + (iconWidth > 0 ? ICON_GAP : 0),
    labelSize: size,
    iconCenterX: iconWidth > 0 ? startX + iconWidth / 2 : null,
  };
}

/** In the place of the sum, as long as no tile is chosen. */
const FIRST_STEP = 'Au moins deux tuiles qui se touchent';
/** Under the buttons. */
const HELP_LINES: readonly Words[] = [
  ['Glisse pour tracer un chemin,', 'Flèches : tracer un chemin.'],
  ['ou touche les tuiles une à une.', 'Entrée : choisir · Retour arrière : annuler.'],
];

const meta: GameModule['meta'] = {
  id: 'jardin-des-nombres',
  title: 'Jardin des nombres',
  summary:
    'Trace des chemins de tuiles voisines pour atteindre chaque cible et faire fleurir le jardin.',
  learning:
    "Addition jusqu'à 20 et multiplication par le calcul mental, en suivant des chemins de tuiles voisines.",
  rules: [
    'Un chemin de tuiles voisines, au moins deux, sans repasser par la même tuile.',
    'Additionne les tuiles pour atteindre la cible, ou multiplie-les au niveau Multiplication.',
    'Quand le total égale la cible, les tuiles fleurissent et de nouvelles tuiles tombent.',
    'Termine dix cibles pour finir la partie, sans compte à rebours.',
    ['Trois boutons t’aident : Indice, Annuler et Effacer.', 'Au clavier : flèches, Entrée et Retour arrière ; sans tuile choisie, Retour arrière donne un indice.'],
  ],
  players: 1,
  hands: 'one',
  view: { width: VIEW_WIDTH, height: VIEW_HEIGHT },
  options: [
    {
      id: 'level',
      label: 'Niveau',
      choices: [
        { value: 'add10', label: "Addition jusqu'à 10" },
        { value: 'add20', label: "Addition jusqu'à 20" },
        { value: 'mult', label: 'Multiplication' },
      ],
      default: 'add10',
    },
  ],
};

type Phase = 'pick' | 'flower' | 'fall' | 'done';

function createGame(ctx: GameContext): GameInstance {
  const level = parseLevel(ctx.options.level);
  const statusSignal = signal('');
  const scoreSignal = signal(0);
  const outcomeSignal = signal<Outcome | null>(null);

  let board = generateBoard(ctx.random);
  let target = 0;
  let solution: Coord[] = [];
  let pathTiles: Coord[] = [];
  let cursor: Coord = { row: 2, col: 2 };
  let phase: Phase = 'pick';
  let phaseT = 0;
  let time = 0;
  let completed = 0;
  let floweredTiles: Coord[] = [];
  let flowerEquation = '';
  let fallRows: readonly number[] = board.map(() => 0);
  let hintUsed = false;
  let hintTile: Coord | null = null;
  let pointerActive = false;

  const sameTile = (a: Coord, b: Coord): boolean => a.row === b.row && a.col === b.col;

  function targetStatus(): string {
    return operationOf(level) === 'mult'
      ? `Cible : ${target}. Multiplie au moins 2 tuiles qui se touchent.`
      : `Cible : ${target}. Ajoute au moins 2 tuiles qui se touchent.`;
  }

  function setupTarget(): void {
    const choice = chooseTarget(board, ctx.random, level);
    target = choice.target;
    solution = choice.solution;
    pathTiles = [];
    hintUsed = false;
    hintTile = null;
    statusSignal.value = targetStatus();
  }

  function currentValue(): number {
    return pathValue(board, pathTiles, level);
  }

  function startFlower(): void {
    const earned = Math.max(50, 100 + 25 * (pathTiles.length - 2) - (hintUsed ? 30 : 0));
    scoreSignal.value += earned;
    completed += 1;
    floweredTiles = [...pathTiles];
    flowerEquation = formatEquation(board, pathTiles, level);
    pathTiles = [];
    hintTile = null;
    pointerActive = false;
    phase = 'flower';
    phaseT = 0;
    statusSignal.value = `Bravo ! ${flowerEquation}.`;
  }

  function finishFlower(): void {
    if (completed >= ROUND_TARGETS) {
      phase = 'done';
      const message = `Partie terminée : ${completed} fleurs cueillies.`;
      outcomeSignal.value = { result: 'finished', score: scoreSignal.value, message };
      statusSignal.value = message;
      return;
    }
    const refill = refillBoard(board, floweredTiles, ctx.random);
    board = refill.board;
    fallRows = refill.fallRows;
    floweredTiles = [];
    pathTiles = [];
    phase = 'fall';
    phaseT = 0;
  }

  function finishFall(): void {
    phase = 'pick';
    phaseT = 0;
    setupTarget();
  }

  function afterPathChange(): void {
    if (isValidPath(board, pathTiles, target, level)) {
      startFlower();
      return;
    }
    const value = currentValue();
    if (pathTiles.length === 1 && value === target) {
      statusSignal.value = 'Il faut au moins deux tuiles.';
    } else if (value > target) {
      statusSignal.value = 'Trop grand : annule une tuile.';
    } else {
      statusSignal.value = targetStatus();
    }
  }

  /** A path that reaches the target flowers, whatever brought it there. */
  function hear(effect: SoundEffect): void {
    ctx.sound?.(phase === 'flower' ? 'pickup' : effect);
  }

  function tryAddTile(coord: Coord, viaMove = false): void {
    const existing = pathTiles.findIndex((tile) => sameTile(tile, coord));
    if (existing >= 0) {
      if (viaMove) {
        // The finger is still moving inside a tile already under it: keep the path.
        // Dragging back onto an earlier tile keeps that tile and drops the rest.
        if (existing === pathTiles.length - 1) return;
        pathTiles = pathTiles.slice(0, existing + 1);
      } else {
        // Tapping the last tile undoes it; tapping an earlier tile rewinds to before it.
        pathTiles = pathTiles.slice(0, existing);
      }
      // the hint marker stays available until the target changes
      afterPathChange();
      hear('card');
      return;
    }
    const last = pathTiles[pathTiles.length - 1];
    if (last && !areAdjacent(last, coord)) {
      statusSignal.value = 'Choisis une tuile voisine.';
      // A finger that slides says it again at each of its movements.
      if (!viaMove) hear('tap');
      return;
    }
    pathTiles = [...pathTiles, coord];
    if (hintTile && pathTiles.length === 1 && sameTile(coord, hintTile)) {
      hintTile = null;
    }
    afterPathChange();
    hear(currentValue() > target ? 'tap' : 'move');
  }

  function undoTile(): void {
    if (pathTiles.length === 0) {
      // Secondary with nothing to undo gives the hint, so the keyboard reaches it too.
      activateHint();
      return;
    }
    pathTiles = pathTiles.slice(0, -1);
    afterPathChange();
    hear('card');
  }

  function clearPath(): void {
    if (pathTiles.length > 0) hear('card');
    pathTiles = [];
    afterPathChange();
  }

  function activateHint(): void {
    if (solution.length === 0) return;
    hintUsed = true;
    hintTile = { ...solution[0] };
    cursor = { ...solution[0] };
    statusSignal.value = `Indice : ligne ${solution[0].row + 1}, colonne ${solution[0].col + 1}.`;
  }

  function moveCursor(dRow: number, dCol: number): void {
    cursor = {
      row: Math.min(ROWS - 1, Math.max(0, cursor.row + dRow)),
      col: Math.min(COLS - 1, Math.max(0, cursor.col + dCol)),
    };
  }

  function handleInput(event: InputEvent): void {
    // A release must land even during the flower or fall phases, or the
    // hovering mouse keeps tracing a path on the next target.
    if (event.type === 'pointer' && (event.phase === 'up' || event.phase === 'cancel')) {
      pointerActive = false;
    }
    if (outcomeSignal.value || phase !== 'pick') return;
    if (event.type === 'action') {
      if (event.phase !== 'down') return;
      if (event.action === 'up') moveCursor(-1, 0);
      else if (event.action === 'down') moveCursor(1, 0);
      else if (event.action === 'left') moveCursor(0, -1);
      else if (event.action === 'right') moveCursor(0, 1);
      else if (event.action === 'primary') tryAddTile({ ...cursor });
      else if (event.action === 'secondary') undoTile();
      return;
    }
    if (event.type === 'swipe') return;
    if (event.phase === 'down') {
      if (inside(BUTTON_HINT, event.x, event.y)) {
        activateHint();
        pointerActive = false;
      } else if (inside(BUTTON_UNDO, event.x, event.y)) {
        undoTile();
        pointerActive = false;
      } else if (inside(BUTTON_CLEAR, event.x, event.y)) {
        clearPath();
        pointerActive = false;
      } else {
        const tile = tileAt(event.x, event.y);
        pointerActive = tile !== null;
        if (tile) {
          cursor = { ...tile };
          tryAddTile(tile);
        }
      }
      return;
    }
    if (event.phase === 'move') {
      if (!pointerActive) return;
      const tile = tileAt(event.x, event.y);
      if (tile) {
        cursor = { ...tile };
        tryAddTile(tile, true);
      }
      return;
    }
    pointerActive = false;
  }

  function handleUpdate(dt: number): void {
    if (outcomeSignal.value) return;
    time += dt;
    if (phase === 'flower') {
      phaseT += dt;
      if (phaseT >= FLOWER_TIME) finishFlower();
    } else if (phase === 'fall') {
      phaseT += dt;
      if (phaseT >= FALL_TIME) finishFall();
    }
  }

  /** The sum in progress, on a strip of ivory. */
  function drawEquation(r: Renderer, { text, size }: EquationLayout, color: Color): void {
    const wide = Math.min(VIEW_WIDTH - 8, r.measureText(text, size, { weight: 'bold' }) + 24);
    drawPlate(r, (VIEW_WIDTH - wide) / 2, EQUATION_Y - 15, wide, 31, 9);
    r.text(text, VIEW_WIDTH / 2, EQUATION_Y - 0.5, size, color, { weight: 'bold' });
  }

  function drawButton(r: Renderer, rect: ButtonRect, label: string, icon: ButtonIcon): void {
    const theme = r.theme;
    const cy = drawIvory(r, rect, 'ready');
    const layout = layoutButton(r, rect, label, icon);
    if (layout.iconCenterX !== null) {
      const iconX = layout.iconCenterX;
      if (icon === 'hint') {
        r.poly(
          [iconX, cy - 8, iconX + 7, cy, iconX, cy + 8, iconX - 7, cy],
          HINT,
        );
      } else {
        r.line(iconX - 6, cy - 6, iconX + 6, cy + 6, 3.5, TOO_MUCH);
        r.line(iconX - 6, cy + 6, iconX + 6, cy - 6, 3.5, TOO_MUCH);
      }
    }
    r.text(label, layout.labelX, cy + 0.5, layout.labelSize, inkOf(theme, 'ready'), { weight: 'bold', align: 'left' });
  }

  function drawTile(
    r: Renderer,
    coord: Coord,
    options: { selectedIndex: number; flowering: boolean; flowerT: number; fallOffsetY: number; hinted: boolean },
  ): void {
    const theme = r.theme;
    const value = board[indexOf(coord)];
    const piece: Color = theme.pieces[(value - 1) % 8];
    const base = tileCenter(coord);
    const cx = base.x;
    const cy = base.y + options.fallOffsetY;
    const x = cx - TILE_SIZE / 2;
    const y = cy - TILE_SIZE / 2;
    const selected = options.selectedIndex >= 0;
    const { ebony } = woodsOf(theme);
    const tone = selected ? ebony : options.flowering ? tintOf(theme, theme.success, 0.3) : tintOf(theme, piece, 0.2);
    drawIvoryTile(r, x, y, TILE_SIZE, TILE_SIZE, tone, 12, 4);
    if (options.flowering) {
      const t = options.flowerT;
      const petalDistance = 12 + 8 * t;
      const petalRadius = 7 + 4 * t;
      const rotation = r.reducedMotion ? 0 : time * 0.9;
      for (let petal = 0; petal < 6; petal++) {
        const angle = (petal * Math.PI) / 3 + rotation;
        r.circle(
          cx + Math.cos(angle) * petalDistance,
          cy + Math.sin(angle) * petalDistance,
          petalRadius,
          withAlpha(DONE, 0.85),
        );
      }
      r.circle(cx, cy, 8 + 3 * t, woodsOf(theme).brass);
    }
    // Frames first, then the number, then the order badge: a frame stroke
    // must never paint over the badge it surrounds.
    if (options.hinted) {
      const pulse = r.reducedMotion ? 4 : 4 + 2 * Math.sin(time * 4);
      r.rect(x + pulse, y + pulse, TILE_SIZE - 2 * pulse, TILE_SIZE - 2 * pulse, HINT, {
        radius: 10,
        stroke: 3,
      });
      const hintX = x + 10;
      const hintY = y + 10;
      r.poly([hintX, hintY - 6, hintX + 6, hintY, hintX, hintY + 6, hintX - 6, hintY], HINT);
    }
    if (phase === 'pick' && sameTile(coord, cursor)) {
      drawMarkBox(r, x - 2, y - 2, TILE_SIZE + 4, TILE_SIZE + 4, 13);
    }
    const numberColor: Color = options.flowering ? withAlpha(tone.mark, 1 - 0.45 * options.flowerT) : tone.mark;
    r.text(String(value), cx, cy - 1, 28, numberColor, { weight: 'bold' });
    if (selected) {
      const badgeX = x + TILE_SIZE - 5;
      const badgeY = y + 5;
      r.circle(badgeX, badgeY, 10, woodsOf(theme).brass);
      r.text(String(options.selectedIndex + 1), badgeX, badgeY + 1, MIN_TEXT_SIZE, ON_WARNING, {
        weight: 'bold',
      });
    }
  }

  function handleRender(r: Renderer): void {
    const theme = r.theme;
    const woods = woodsOf(theme);
    drawTable(r);
    const flowerT = r.reducedMotion ? 1 : Math.min(1, phaseT / FLOWER_TIME);
    const fallProgress = r.reducedMotion ? 1 : Math.min(1, phaseT / FALL_TIME);
    const fallRemaining = (1 - fallProgress) ** 3;

    // board panel
    drawFrame(r, BOARD_PANEL_X, BOARD_PANEL_Y, BOARD_PANEL_WIDTH, BOARD_PANEL_HEIGHT, woods.frame, 7, 14);
    drawHollow(r, BOARD_PANEL_X, BOARD_PANEL_Y, BOARD_PANEL_WIDTH, BOARD_PANEL_HEIGHT, woods.walnut, 8);

    // path links, under the tiles
    for (let i = 1; i < pathTiles.length; i++) {
      const from = tileCenter(pathTiles[i - 1]);
      const to = tileCenter(pathTiles[i]);
      r.line(from.x, from.y, to.x, to.y, 9, woods.markRim);
      r.line(from.x, from.y, to.x, to.y, 5, woods.mark);
    }
    if (phase === 'flower') {
      for (let i = 1; i < floweredTiles.length; i++) {
        const from = tileCenter(floweredTiles[i - 1]);
        const to = tileCenter(floweredTiles[i]);
        r.line(from.x, from.y, to.x, to.y, 6, woods.brass);
      }
    }

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const coord = { row, col };
        const fallOffsetY =
          phase === 'fall' ? -fallRows[indexOf(coord)] * CELL_PITCH * fallRemaining : 0;
        const selectedIndex = pathTiles.findIndex((tile) => sameTile(tile, coord));
        drawTile(r, coord, {
          selectedIndex,
          flowering: phase === 'flower' && floweredTiles.some((tile) => sameTile(tile, coord)),
          flowerT,
          fallOffsetY,
          hinted:
            phase === 'pick' &&
            selectedIndex < 0 &&
            hintTile !== null &&
            sameTile(coord, hintTile),
        });
      }
    }

    // Opaque header band: falling tiles slide in behind it, never under the
    // text. The shell shows the score and spells out the target in its
    // status line, so here only the target number itself is drawn, as the
    // largest text on screen, with the level and the flower progress.
    r.rect(0, 0, VIEW_WIDTH, BOARD_PANEL_Y - 8, woods.planks[0]);
    r.rect(BOARD_PANEL_X, BOARD_PANEL_Y - 7, BOARD_PANEL_WIDTH, 5.5, woods.frame.face);
    drawPlate(r, 8, 3, VIEW_WIDTH - 16, 52, 12);
    const { mark: ink } = woods.ivory;
    r.text(LEVEL_LABELS[level], 18, 16, MIN_TEXT_SIZE, ink, { align: 'left' });
    r.text(String(target), VIEW_WIDTH / 2, 34, 34, ink, { weight: 'bold' });
    for (let i = 0; i < ROUND_TARGETS; i++) {
      const cx = VIEW_WIDTH - 22 - (ROUND_TARGETS - 1 - i) * 12.5;
      if (i < completed) {
        for (let petal = 0; petal < 5; petal++) {
          const angle = (petal * Math.PI * 2) / 5 - Math.PI / 2;
          r.circle(cx + Math.cos(angle) * 4.5, 42 + Math.sin(angle) * 4.5, 3.2, DONE);
        }
        r.circle(cx, 42, 2.6, woods.brass);
      } else {
        r.circle(cx, 42, 5, woods.ivory.edge, { stroke: 1.8 });
      }
    }

    // current equation, shrunk (then abbreviated) when a long path would
    // overflow the view, never below MIN_TEXT_SIZE
    if (phase === 'flower' || phase === 'done') {
      const layout = layoutEquation(r, board, floweredTiles, level, target);
      drawEquation(r, layout, DONE);
    } else if (phase === 'fall') {
      r.text('De nouvelles tuiles tombent.', VIEW_WIDTH / 2, EQUATION_Y, 16, woods.ink);
    } else if (pathTiles.length === 0) {
      r.text(FIRST_STEP, VIEW_WIDTH / 2, EQUATION_Y, 16, woods.ink);
    } else {
      const layout = layoutEquation(r, board, pathTiles, level, target);
      const overshoot = currentValue() > target;
      drawEquation(r, layout, overshoot ? TOO_MUCH : woods.ivory.mark);
    }

    drawButton(r, BUTTON_HINT, 'Indice', 'hint');
    drawUndo(r, BUTTON_UNDO, phase === 'pick' && pathTiles.length > 0 ? 'ready' : 'flat', false, false, BUTTON_FONT_SIZE);
    drawButton(r, BUTTON_CLEAR, 'Effacer', 'clear');
    const helpLines = HELP_LINES.map(worded);
    for (const [index, line] of helpLines.entries()) {
      r.text(line, VIEW_WIDTH / 2, HELP_Y + index * HELP_LINE_GAP, fitSize(r, line, 14, VIEW_WIDTH - 24), woods.ink);
    }
  }

  setupTarget();

  return {
    status: statusSignal,
    score: scoreSignal,
    outcome: outcomeSignal,
    input: handleInput,
    update: handleUpdate,
    render: handleRender,
    dispose: () => undefined,
  };
}

const gameModule: GameModule = { meta, create: (ctx) => createGame(ctx) };

export default gameModule;
