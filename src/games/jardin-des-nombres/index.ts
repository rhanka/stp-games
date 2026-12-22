/**
 * Jardin des nombres: trace a path through neighbouring numbered tiles
 * so the values add up (or multiply) to the target. Flowered tiles are
 * replaced by new tiles falling from the top. Ten targets make a round,
 * with no countdown. Playable by touch (tap or drag, plus the Indice,
 * Annuler and Effacer buttons) and by keyboard alone (arrows or WASD to
 * move the cursor, primary to add a tile, secondary to undo, or to get
 * the hint when the path is empty).
 *
 * The board is drawn in logical units on a 360 x 640 view. At a 360 px
 * wide screen one logical unit is about 0.91 CSS px, so tiles of 57.6
 * units and buttons of 54 units stay above the 44 CSS px minimum.
 */
import { signal } from '@preact/signals';
import type { GameInstance, GameModule, InputEvent, Outcome, Renderer } from '../../core/contract';
import { withAlpha, mix } from '../../gl/color';
import type { Color } from '../../gl/types';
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
export const VIEW_HEIGHT = 640;

/** Top-left corner of the 5x5 board, in logical units. */
export const BOARD_X = 16;
export const BOARD_Y = 108;
/** Distance between the centres of two neighbouring cells. */
export const CELL_PITCH = 65.6;
export const TILE_SIZE = 57.6;

export interface ButtonRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const BUTTON_HINT: ButtonRect = { x: 16, y: 486, width: 104, height: 54 };
export const BUTTON_UNDO: ButtonRect = { x: 128, y: 486, width: 104, height: 54 };
export const BUTTON_CLEAR: ButtonRect = { x: 240, y: 486, width: 104, height: 54 };

const FLOWER_TIME = 0.55;
const FALL_TIME = 0.38;
/** Dark text on the amber warning badge, readable in light and dark themes. */
const ON_WARNING: Color = [0.12, 0.08, 0.0, 1];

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
    'Boutons Indice, Annuler et Effacer ou flèches, Entrée, Retour arrière au clavier.',
    'Retour arrière sans tuile choisie : indice.',
  ],
  players: 1,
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

function createGame(ctx: { random: () => number; options: Readonly<Record<string, string>> }): GameInstance {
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
      ? `Cible : ${target}. Produit des voisines.`
      : `Cible : ${target}. Somme des voisines.`;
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
      return;
    }
    const last = pathTiles[pathTiles.length - 1];
    if (last && !areAdjacent(last, coord)) {
      statusSignal.value = 'Choisis une tuile voisine.';
      return;
    }
    pathTiles = [...pathTiles, coord];
    if (hintTile && pathTiles.length === 1 && sameTile(coord, hintTile)) {
      hintTile = null;
    }
    afterPathChange();
  }

  function undoTile(): void {
    if (pathTiles.length === 0) {
      // Secondary with nothing to undo gives the hint, so the keyboard reaches it too.
      activateHint();
      return;
    }
    pathTiles = pathTiles.slice(0, -1);
    afterPathChange();
  }

  function clearPath(): void {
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

  function drawButton(r: Renderer, rect: ButtonRect, label: string, icon: 'hint' | 'undo' | 'clear'): void {
    const theme = r.theme;
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    r.rect(rect.x, rect.y, rect.width, rect.height, theme.raised, { radius: 14 });
    r.rect(rect.x, rect.y, rect.width, rect.height, theme.borderStrong, { radius: 14, stroke: 2 });
    const iconX = rect.x + 20;
    if (icon === 'hint') {
      r.poly(
        [iconX, cy - 10, iconX + 9, cy, iconX, cy + 10, iconX - 9, cy],
        theme.warning,
      );
    } else if (icon === 'undo') {
      r.line(iconX + 10, cy, iconX - 6, cy, 3.5, theme.accent);
      r.poly([iconX - 12, cy, iconX - 2, cy - 7, iconX - 2, cy + 7], theme.accent);
    } else {
      r.line(iconX - 7, cy - 7, iconX + 7, cy + 7, 3.5, theme.error);
      r.line(iconX - 7, cy + 7, iconX + 7, cy - 7, 3.5, theme.error);
    }
    r.text(label, cx + 12, cy + 1, 17, theme.text, { weight: 'bold' });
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
    const fill: Color = selected
      ? theme.accent
      : options.flowering
        ? mix(theme.raised, theme.success, 0.3)
        : mix(theme.raised, piece, 0.22);
    r.rect(x, y, TILE_SIZE, TILE_SIZE, fill, { radius: 12 });
    r.rect(x, y, TILE_SIZE, TILE_SIZE, selected ? theme.accent : theme.borderStrong, {
      radius: 12,
      stroke: selected ? 3 : 1.5,
    });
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
          withAlpha(theme.success, 0.85),
        );
      }
      r.circle(cx, cy, 8 + 3 * t, theme.warning);
    }
    const numberColor: Color = selected
      ? theme.accentText
      : options.flowering
        ? withAlpha(theme.text, 1 - 0.45 * options.flowerT)
        : theme.text;
    r.text(String(value), cx, cy + 1, 27, numberColor, { weight: 'bold' });
    if (selected) {
      const badgeX = x + TILE_SIZE - 3;
      const badgeY = y + 3;
      r.circle(badgeX, badgeY, 10, theme.warning);
      r.text(String(options.selectedIndex + 1), badgeX, badgeY + 1, 12, ON_WARNING, {
        weight: 'bold',
      });
    }
    if (options.hinted) {
      const pulse = r.reducedMotion ? 4 : 4 + 2 * Math.sin(time * 4);
      r.rect(x + pulse, y + pulse, TILE_SIZE - 2 * pulse, TILE_SIZE - 2 * pulse, theme.warning, {
        radius: 10,
        stroke: 3,
      });
      const hintX = x + 10;
      const hintY = y + 10;
      r.poly([hintX, hintY - 6, hintX + 6, hintY, hintX, hintY + 6, hintX - 6, hintY], theme.warning);
    }
    if (phase === 'pick' && sameTile(coord, cursor)) {
      const cursorColor = options.selectedIndex >= 0 ? theme.warning : theme.accent;
      r.rect(x - 3, y - 3, TILE_SIZE + 6, TILE_SIZE + 6, cursorColor, { radius: 14, stroke: 3.5 });
    }
  }

  function handleRender(r: Renderer): void {
    const theme = r.theme;
    r.clear(theme.background);
    const flowerT = r.reducedMotion ? 1 : Math.min(1, phaseT / FLOWER_TIME);
    const fallProgress = r.reducedMotion ? 1 : Math.min(1, phaseT / FALL_TIME);
    const fallRemaining = (1 - fallProgress) ** 3;

    // board panel
    r.rect(8, 100, VIEW_WIDTH - 16, ROWS * CELL_PITCH + 16, theme.surface, { radius: 16 });
    r.rect(8, 100, VIEW_WIDTH - 16, ROWS * CELL_PITCH + 16, theme.border, { radius: 16, stroke: 1.5 });

    // path links, under the tiles
    for (let i = 1; i < pathTiles.length; i++) {
      const from = tileCenter(pathTiles[i - 1]);
      const to = tileCenter(pathTiles[i]);
      r.line(from.x, from.y, to.x, to.y, 6, theme.accent);
    }
    if (phase === 'flower') {
      for (let i = 1; i < floweredTiles.length; i++) {
        const from = tileCenter(floweredTiles[i - 1]);
        const to = tileCenter(floweredTiles[i]);
        r.line(from.x, from.y, to.x, to.y, 6, theme.success);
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

    // opaque header band: falling tiles slide in behind it, never under the text
    r.rect(0, 0, VIEW_WIDTH, 100, theme.background);
    r.text(LEVEL_LABELS[level], 16, 28, 13, theme.textSecondary, { align: 'left' });
    r.text(`Score : ${scoreSignal.value}`, VIEW_WIDTH - 16, 28, 14, theme.text, {
      align: 'right',
      weight: 'bold',
    });
    r.text(`Cible : ${target}`, 16, 62, 30, theme.text, { align: 'left', weight: 'bold' });
    r.text(`${completed} sur ${ROUND_TARGETS} fleurs`, VIEW_WIDTH - 16, 62, 14, theme.textSecondary, {
      align: 'right',
    });
    for (let i = 0; i < ROUND_TARGETS; i++) {
      const cx = VIEW_WIDTH / 2 - 81 + i * 18;
      if (i < completed) {
        for (let petal = 0; petal < 5; petal++) {
          const angle = (petal * Math.PI * 2) / 5 - Math.PI / 2;
          r.circle(cx + Math.cos(angle) * 4.5, 88 + Math.sin(angle) * 4.5, 3.2, theme.success);
        }
        r.circle(cx, 88, 2.6, theme.warning);
      } else {
        r.circle(cx, 88, 6, theme.borderStrong, { stroke: 2 });
      }
    }

    // current equation, shrunk when a long path would overflow the view
    const equationY = 468;
    const fitSize = (value: string, size: number): number => {
      const width = r.measureText(value, size, { weight: 'bold' });
      const maxWidth = VIEW_WIDTH - 24;
      return width > maxWidth ? Math.max(11, (size * maxWidth) / width) : size;
    };
    if (phase === 'flower' || phase === 'done') {
      r.text(flowerEquation, VIEW_WIDTH / 2, equationY, fitSize(flowerEquation, 24), theme.success, {
        weight: 'bold',
      });
    } else if (phase === 'fall') {
      r.text('De nouvelles tuiles tombent.', VIEW_WIDTH / 2, equationY, 16, theme.textSecondary);
    } else if (pathTiles.length === 0) {
      r.text('Touche des tuiles voisines', VIEW_WIDTH / 2, equationY, 16, theme.textSecondary);
    } else {
      const value = currentValue();
      const equation = formatEquation(board, pathTiles, level);
      const shown = value > target ? `${equation} — trop grand` : equation;
      r.text(shown, VIEW_WIDTH / 2, equationY, fitSize(shown, 23), value > target ? theme.error : theme.text, {
        weight: 'bold',
      });
    }

    drawButton(r, BUTTON_HINT, 'Indice', 'hint');
    drawButton(r, BUTTON_UNDO, 'Annuler', 'undo');
    drawButton(r, BUTTON_CLEAR, 'Effacer', 'clear');
    r.text('Flèches ou glisser pour tracer un chemin.', VIEW_WIDTH / 2, 568, 12.5, theme.textSecondary);
    r.text('Entrée : choisir. Retour arrière : annuler/aide.', VIEW_WIDTH / 2, 590, 12.5, theme.textSecondary);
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
