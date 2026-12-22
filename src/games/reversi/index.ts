import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, InputEvent, Outcome } from '../../core/contract';
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { planMove } from './ai';
import type { AiLevel } from './ai';
import {
  applyMove,
  columnOf,
  countDiscs,
  indexOf,
  initialBoard,
  legalMoves,
  opponent,
  resolveTurn,
  rowOf,
} from './rules';
import type { Board, Cell, Player } from './rules';

type Mode = AiLevel | 'duo';
type Phase = 'play' | 'animating' | 'passing' | 'ai-wait' | 'ai-search' | 'ended';

export const VIEW_WIDTH = 360;
export const VIEW_HEIGHT = 640;

/** Board geometry in logical units: 44-unit cells spanning almost the whole width. */
export const BOARD_LEFT = 4;
export const BOARD_TOP = 148;
export const CELL_SIZE = 44;
export const BOARD_SIZE = CELL_SIZE * 8;

export const RESTART_BUTTON = { x: 4, y: 548, width: 352, height: 48 } as const;

export function cellCenter(index: number): { x: number; y: number } {
  return {
    x: BOARD_LEFT + columnOf(index) * CELL_SIZE + CELL_SIZE / 2,
    y: BOARD_TOP + rowOf(index) * CELL_SIZE + CELL_SIZE / 2,
  };
}

const MODE_LABELS: Record<Mode, string> = {
  facile: 'Solo · facile',
  confirme: 'Solo · confirmé',
  duo: 'Duo · 2 joueurs',
};

const meta = {
  id: 'reversi',
  title: 'Reversi',
  summary: "Placez vos disques, retournez ceux de l'adversaire et terminez avec le plus de disques.",
  learning: "Anticipation spatiale : prévoir les lignes, les coins et la mobilité de l'adversaire.",
  rules: [
    "Chaque joueur place un disque sur une case vide qui retourne au moins un disque adverse.",
    "Les disques sont retournés en ligne droite : horizontale, verticale ou diagonale.",
    "Si un joueur n'a aucun coup possible, il passe son tour.",
    "La partie se termine quand les deux joueurs sont bloqués : le plus de disques l'emporte.",
  ],
  players: '1-2' as const,
  view: { width: VIEW_WIDTH, height: VIEW_HEIGHT },
  options: [
    {
      id: 'mode',
      label: 'Mode de jeu',
      choices: [
        { value: 'facile', label: 'Solo · facile' },
        { value: 'confirme', label: 'Solo · confirmé' },
        { value: 'duo', label: 'Duo · 2 joueurs' },
      ],
      default: 'facile',
    },
  ],
};

/** Relative luminance of a straight RGBA colour, for picking a symbol colour that reads on it. */
function luminance(color: Color): number {
  const linear = (channel: number): number => {
    const c = Math.min(1, Math.max(0, channel));
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2]);
}

/** The theme ink (of the inverse pair) with the stronger contrast on a disc. */
function symbolColour(r: Renderer, piece: Color): Color {
  const theme = r.theme;
  const pieceLuminance = luminance(piece);
  const contrast = (color: Color): number => {
    const other = luminance(color);
    const [hi, lo] = pieceLuminance >= other ? [pieceLuminance, other] : [other, pieceLuminance];
    return (hi + 0.05) / (lo + 0.05);
  };
  return contrast(theme.textInverse) >= contrast(theme.inverse) ? theme.textInverse : theme.inverse;
}

function ellipsePoints(cx: number, cy: number, rx: number, ry: number): number[] {
  const points: number[] = [];
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    points.push(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry);
  }
  return points;
}

/**
 * A disc, distinguished by a drawn symbol as well as its colour:
 * player 0 carries a centre point, player 1 a centre diamond.
 * `scaleX` squashes the disc edge-on for the flip animation.
 */
function drawDisc(
  r: Renderer,
  cx: number,
  cy: number,
  radius: number,
  player: Player,
  scaleX = 1,
  alpha = 1,
): void {
  const piece = r.theme.pieces[player];
  const fill = withAlpha(piece, alpha);
  if (scaleX > 0.98) {
    r.circle(cx, cy, radius, fill);
  } else {
    r.poly(ellipsePoints(cx, cy, Math.max(0.8, radius * scaleX), radius), fill);
  }
  if (scaleX <= 0.35) return;
  const symbol = withAlpha(symbolColour(r, piece), alpha);
  if (player === 0) {
    const inner = radius * 0.34;
    if (scaleX > 0.98) r.circle(cx, cy, inner, symbol);
    else r.poly(ellipsePoints(cx, cy, Math.max(0.6, inner * scaleX), inner), symbol);
  } else {
    const reach = radius * 0.44;
    r.poly(
      [cx, cy - reach, cx + reach * scaleX, cy, cx, cy + reach, cx - reach * scaleX, cy],
      symbol,
    );
  }
}

/** Greedy word wrap into at most `maxLines` lines fitting `maxWidth` at `size`. */
function wrapText(r: Renderer, value: string, size: number, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    const candidate = line === '' ? word : `${line} ${word}`;
    if (line !== '' && r.measureText(candidate, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line !== '') lines.push(line);
  if (lines.length === maxLines && line !== '' && lines.length > 0 && value.length > 0) {
    // Anything left over after the last kept line is shown with a trailing ellipsis.
    const kept = lines.join(' ');
    if (kept.length < value.length) {
      let last = lines[lines.length - 1];
      if (r.measureText(`${last}...`, size) <= maxWidth) {
        last = `${last}...`;
      } else {
        while (last.length > 0 && r.measureText(`${last}...`, size) > maxWidth) {
          last = last.slice(0, -1);
        }
        last = `${last}...`;
      }
      lines[lines.length - 1] = last;
    }
  }
  return lines;
}

class ReversiGame implements GameInstance {
  readonly status = signal('À vous de jouer.');
  readonly score = signal<number | null>(2);
  readonly outcome = signal<Outcome | null>(null);

  private readonly ctx: GameContext;
  private readonly mode: Mode;
  private board: Board = initialBoard();
  private current: Player = 0;
  private cursor = 0;
  private lastMove: number | null = null;
  private phase: Phase = 'play';
  private phaseTime = 0;
  private elapsed = 0;
  private reducedMotion = false;
  private disposed = false;

  private animMover: Player = 0;
  private animPlaced = -1;
  private animFlips: readonly number[] = [];
  private animStep = 0;
  private animDuration = 0;

  private pendingPlayer: Player = 0;
  private passDuration = 0;

  private aiGenerator: Generator<void, { index: number; flips: readonly number[] } | null> | null = null;
  private aiWaitDuration = 0;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    const raw = ctx.options.mode;
    this.mode = raw === 'confirme' || raw === 'duo' ? raw : 'facile';
    this.restartRound();
  }

  private get isAiTurn(): boolean {
    return this.mode !== 'duo' && this.current === 1;
  }

  private get isHumanTurn(): boolean {
    return this.phase === 'play' && !this.isAiTurn;
  }

  private playerLabel(player: Player): string {
    if (this.mode === 'duo') return `Joueur ${player + 1}`;
    return player === 0 ? 'Vous' : 'Ordinateur';
  }

  private discLabel(player: Player): string {
    return player === 0 ? 'Soleil' : 'Lune';
  }

  private turnStatus(player: Player): string {
    if (this.mode === 'duo') return `Au tour du Joueur ${player + 1}.`;
    return player === 0 ? 'À vous de jouer.' : "L'ordinateur réfléchit...";
  }

  private passStatus(passer: Player): string {
    if (this.mode === 'duo') return `Joueur ${passer + 1} passe : aucun coup possible.`;
    return passer === 0 ? 'Vous passez : aucun coup possible.' : "L'ordinateur passe : aucun coup possible.";
  }

  private flipStatus(mover: Player, count: number): string {
    const noun = count === 1 ? 'disque' : 'disques';
    if (this.mode !== 'duo' && mover === 1) return `L'ordinateur retourne ${count} ${noun}.`;
    return count === 1 ? '1 disque retourné.' : `${count} disques retournés.`;
  }

  private firstLegal(player: Player): number {
    const moves = legalMoves(this.board, player);
    return moves.length > 0 ? moves[0].index : this.cursor;
  }

  private restartRound(): void {
    this.board = initialBoard();
    this.current = 0;
    this.lastMove = null;
    this.outcome.value = null;
    this.score.value = countDiscs(this.board)[0];
    this.cursor = this.firstLegal(0);
    this.phase = 'play';
    this.phaseTime = 0;
    this.animFlips = [];
    this.animPlaced = -1;
    this.aiGenerator = null;
    this.status.value = this.turnStatus(0);
  }

  /** Applies a legal move at once, then animates the flips; the next turn is resolved when the animation ends. */
  private commitMove(mover: Player, index: number): boolean {
    const applied = applyMove(this.board, mover, index);
    if (!applied) return false;
    this.board = applied.board;
    this.lastMove = index;
    this.score.value = countDiscs(this.board)[0];
    this.status.value = this.flipStatus(mover, applied.flips.length);
    this.animMover = mover;
    this.animPlaced = index;
    const placedRow = rowOf(index);
    const placedColumn = columnOf(index);
    this.animFlips = [...applied.flips].sort((a, b) => {
      const distance = (value: number): number =>
        Math.max(Math.abs(rowOf(value) - placedRow), Math.abs(columnOf(value) - placedColumn));
      return distance(a) - distance(b) || a - b;
    });
    this.animStep = this.animFlips.length > 1 ? Math.min(0.045, 0.24 / this.animFlips.length) : 0;
    this.animDuration = this.reducedMotion
      ? 0
      : 0.26 + this.animStep * (this.animFlips.length - 1) + 0.04;
    this.phase = 'animating';
    this.phaseTime = 0;
    return true;
  }

  private finishAnimation(): void {
    const resolution = resolveTurn(this.board, opponent(this.animMover));
    if (resolution.kind === 'end') {
      this.phase = 'ended';
      const [first, second] = resolution.counts;
      let result: Outcome['result'];
      let message: string;
      if (this.mode === 'duo') {
        result = 'finished';
        message =
          first === second
            ? `Match nul : ${first} disques partout.`
            : `Le Joueur ${first > second ? 1 : 2} l'emporte : ${first} à ${second}.`;
      } else if (first > second) {
        result = 'won';
        message = `Victoire ! Vous avez ${first} disques contre ${second}.`;
      } else if (first < second) {
        result = 'lost';
        message = `Défaite. L'ordinateur a ${second} disques contre ${first}.`;
      } else {
        result = 'draw';
        message = `Match nul : ${first} disques partout.`;
      }
      this.outcome.value = { result, score: first, message };
      this.status.value = message;
      return;
    }
    if (resolution.kind === 'pass') {
      this.current = resolution.passer;
      this.pendingPlayer = resolution.player;
      this.phase = 'passing';
      this.phaseTime = 0;
      this.passDuration = this.reducedMotion ? 0.3 : 0.95;
      this.status.value = this.passStatus(resolution.passer);
      return;
    }
    this.current = resolution.player;
    this.beginTurn();
  }

  private beginTurn(): void {
    if (this.isAiTurn) {
      this.phase = 'ai-wait';
      this.phaseTime = 0;
      this.aiWaitDuration = this.reducedMotion ? 0.12 : 0.35;
      this.aiGenerator = null;
      this.status.value = this.turnStatus(1);
      return;
    }
    this.phase = 'play';
    const moves = legalMoves(this.board, this.current);
    if (moves.length > 0 && !moves.some((move) => move.index === this.cursor)) {
      this.cursor = moves[0].index;
    }
    this.status.value = this.turnStatus(this.current);
  }

  /** One slice of the computer search per call; the planned move is applied as soon as the plan completes. */
  private stepAi(): void {
    if (!this.aiGenerator) {
      const level: AiLevel = this.mode === 'duo' ? 'facile' : this.mode;
      this.aiGenerator = planMove(this.board, 1, level, this.ctx.random);
    }
    const step = this.aiGenerator.next();
    if (!step.done) return;
    const move = step.value;
    this.aiGenerator = null;
    if (move && this.commitMove(1, move.index)) return;
    // No move could be planned: fall back to the ordinary turn resolution.
    this.finishAnimationFallback();
  }

  private finishAnimationFallback(): void {
    this.animMover = 0;
    this.phase = 'animating';
    this.phaseTime = 0;
    this.animDuration = 0;
    this.finishAnimation();
  }

  private tryHumanMove(index: number): void {
    if (!this.isHumanTurn) return;
    if (!this.commitMove(this.current, index)) {
      this.status.value = 'Coup illégal : choisissez une case marquée.';
    }
  }

  private cellAt(x: number, y: number): number | null {
    const column = Math.floor((x - BOARD_LEFT) / CELL_SIZE);
    const row = Math.floor((y - BOARD_TOP) / CELL_SIZE);
    if (row < 0 || row >= 8 || column < 0 || column >= 8) return null;
    return indexOf(row, column);
  }

  private moveCursor(dr: number, dc: number): void {
    if (!this.isHumanTurn) return;
    const row = (rowOf(this.cursor) + dr + 8) % 8;
    const column = (columnOf(this.cursor) + dc + 8) % 8;
    this.cursor = indexOf(row, column);
    this.status.value = this.turnStatus(this.current);
  }

  input(event: InputEvent): void {
    if (this.disposed) return;
    if (event.type === 'pointer') {
      const inButton =
        event.x >= RESTART_BUTTON.x &&
        event.x < RESTART_BUTTON.x + RESTART_BUTTON.width &&
        event.y >= RESTART_BUTTON.y &&
        event.y < RESTART_BUTTON.y + RESTART_BUTTON.height;
      if (event.phase === 'down' && inButton) {
        this.restartRound();
        return;
      }
      if (event.phase === 'down') {
        const cell = this.cellAt(event.x, event.y);
        if (cell !== null && this.isHumanTurn) {
          this.cursor = cell;
          this.tryHumanMove(cell);
        }
      } else if (event.phase === 'move' && this.isHumanTurn) {
        const cell = this.cellAt(event.x, event.y);
        if (cell !== null) this.cursor = cell;
      }
      return;
    }
    if (event.type !== 'action' || event.phase !== 'down') return;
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
        this.tryHumanMove(this.cursor);
        break;
      case 'secondary':
        if (this.isHumanTurn) this.cursor = this.firstLegal(this.current);
        break;
    }
  }

  update(dt: number): void {
    if (this.disposed || this.outcome.value) return;
    this.elapsed += dt;
    switch (this.phase) {
      case 'animating':
        this.phaseTime += dt;
        if (this.phaseTime >= this.animDuration || this.reducedMotion) this.finishAnimation();
        break;
      case 'passing':
        this.phaseTime += dt;
        if (this.phaseTime >= this.passDuration) {
          this.current = this.pendingPlayer;
          this.beginTurn();
        }
        break;
      case 'ai-wait':
        this.phaseTime += dt;
        if (this.phaseTime >= this.aiWaitDuration) {
          this.phase = 'ai-search';
          this.stepAi();
        }
        break;
      case 'ai-search':
        this.stepAi();
        break;
      default:
        break;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.aiGenerator = null;
  }

  render(r: Renderer): void {
    // Cache only the motion preference for starting the next animation; drawing itself changes no game state.
    this.reducedMotion = r.reducedMotion;
    const theme = r.theme;
    const counts = countDiscs(this.board);
    const ended = this.phase === 'ended';
    const winner: Player | null = ended
      ? counts[0] === counts[1]
        ? null
        : counts[0] > counts[1]
          ? 0
          : 1
      : null;

    r.clear(theme.background);

    r.text('Reversi', 4, 26, 20, theme.text, { align: 'left', weight: 'bold' });
    r.text(MODE_LABELS[this.mode], VIEW_WIDTH - 4, 27, 12, theme.textMuted, { align: 'right' });

    // Score cards: a miniature of each disc (colour plus symbol), its owner and its live count.
    const cardY = 48;
    const cardHeight = 56;
    const cardWidth = 172;
    const cardXs: readonly number[] = [4, 184];
    ([0, 1] as const).forEach((player) => {
      const x = cardXs[player];
      const isWinner = winner === player;
      const isActive = !ended && this.current === player;
      const border = isWinner ? theme.success : isActive ? theme.accent : theme.border;
      r.rect(x, cardY, cardWidth, cardHeight, theme.raised, { radius: 12 });
      r.rect(x, cardY, cardWidth, cardHeight, border, {
        radius: 12,
        stroke: isWinner || isActive ? 3 : 1,
      });
      drawDisc(r, x + 27, cardY + cardHeight / 2, 15, player);
      r.text(this.playerLabel(player), x + 50, cardY + 22, 13, theme.text, {
        align: 'left',
        weight: 'bold',
      });
      r.text(this.discLabel(player), x + 50, cardY + 40, 10, theme.textMuted, { align: 'left' });
      r.text(String(counts[player]), x + cardWidth - 16, cardY + 29, 22, theme.text, {
        align: 'right',
        weight: 'bold',
      });
    });

    // Status line, wrapped to two lines.
    const statusLines = wrapText(r, this.status.value, 14, 320, 2);
    const emphasis = ended || this.phase === 'passing';
    statusLines.forEach((line, i) => {
      const y = BOARD_TOP - 24 - (statusLines.length - 1) * 9 + i * 18;
      r.text(line, VIEW_WIDTH / 2, y, 14, theme.text, {
        align: 'center',
        weight: emphasis ? 'bold' : 'normal',
      });
    });

    // Board squares in two quiet tones, then the grid.
    const quiet = mix(theme.surface, theme.raised, 0.45);
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 8; column++) {
        const fill = (row + column) % 2 === 0 ? theme.raised : quiet;
        r.rect(
          BOARD_LEFT + column * CELL_SIZE,
          BOARD_TOP + row * CELL_SIZE,
          CELL_SIZE,
          CELL_SIZE,
          fill,
        );
      }
    }
    for (let i = 1; i < 8; i++) {
      const along = i * CELL_SIZE;
      r.line(BOARD_LEFT + along, BOARD_TOP, BOARD_LEFT + along, BOARD_TOP + BOARD_SIZE, 1, theme.border);
      r.line(BOARD_LEFT, BOARD_TOP + along, BOARD_LEFT + BOARD_SIZE, BOARD_TOP + along, 1, theme.border);
    }
    r.rect(BOARD_LEFT, BOARD_TOP, BOARD_SIZE, BOARD_SIZE, theme.borderStrong, { stroke: 2 });

    // Legal-move hints on a human turn: a dot, and a ghost disc under the cursor.
    const humanTurn = this.isHumanTurn;
    const legal = new Map<number, number>();
    if (humanTurn) {
      for (const move of legalMoves(this.board, this.current)) legal.set(move.index, move.flips.length);
    }
    const pulse = r.reducedMotion ? 4 : 4 + 1.2 * Math.sin(this.elapsed * 4);
    for (const index of legal.keys()) {
      const centre = cellCenter(index);
      if (index === this.cursor) {
        drawDisc(r, centre.x, centre.y, 17, this.current, 1, 0.4);
        r.circle(centre.x, centre.y, 20, withAlpha(theme.accent, 0.9), { stroke: 2 });
      } else {
        r.circle(centre.x, centre.y, pulse, theme.accent);
      }
    }

    // Discs, with the flip animation while it runs (the settled position under reduced motion).
    for (let index = 0; index < 64; index++) {
      const cell: Cell = this.board[index];
      if (cell === null) continue;
      const centre = cellCenter(index);
      let displayPlayer: Player = cell;
      let scaleX = 1;
      let radius = 17;
      if (this.phase === 'animating' && !r.reducedMotion) {
        if (index === this.animPlaced) {
          const progress = Math.min(1, this.phaseTime / 0.22);
          radius = 17 * (0.65 + 0.35 * progress + 0.08 * Math.sin(Math.PI * progress));
        } else {
          const flipPosition = this.animFlips.indexOf(index);
          if (flipPosition >= 0) {
            const local = Math.min(
              1,
              Math.max(0, (this.phaseTime - flipPosition * this.animStep) / 0.26),
            );
            scaleX = Math.abs(Math.cos(Math.PI * local));
            if (local < 0.5) displayPlayer = opponent(this.animMover);
          }
        }
      }
      drawDisc(r, centre.x, centre.y, radius, displayPlayer, scaleX);
    }

    // The square just played, and the keyboard/touch cursor on a human turn.
    if (this.lastMove !== null && this.board[this.lastMove] !== null) {
      const centre = cellCenter(this.lastMove);
      r.circle(centre.x, centre.y, 20, withAlpha(theme.accent, 0.75), { stroke: 2 });
    }
    if (humanTurn) {
      const centre = cellCenter(this.cursor);
      r.rect(centre.x - CELL_SIZE / 2 + 3, centre.y - CELL_SIZE / 2 + 3, CELL_SIZE - 6, CELL_SIZE - 6, theme.accent, {
        radius: 8,
        stroke: 3,
      });
    }

    r.text('Touchez une case marquée pour placer un disque.', VIEW_WIDTH / 2, 512, 12, theme.textMuted, {
      align: 'center',
    });
    r.text('Clavier : flèches et Entrée pour jouer.', VIEW_WIDTH / 2, 531, 12, theme.textMuted, {
      align: 'center',
    });

    // Restart button: always available, at least 44 units tall.
    r.rect(RESTART_BUTTON.x, RESTART_BUTTON.y, RESTART_BUTTON.width, RESTART_BUTTON.height, ended ? theme.accent : theme.raised, {
      radius: 12,
    });
    r.rect(RESTART_BUTTON.x, RESTART_BUTTON.y, RESTART_BUTTON.width, RESTART_BUTTON.height, ended ? theme.accent : theme.borderStrong, {
      radius: 12,
      stroke: 1.5,
    });
    r.text('Nouvelle partie', VIEW_WIDTH / 2, RESTART_BUTTON.y + RESTART_BUTTON.height / 2, 16, ended ? theme.accentText : theme.text, {
      align: 'center',
      weight: 'bold',
    });
  }
}

const gameModule: GameModule = {
  meta,
  create: (ctx: GameContext): GameInstance => new ReversiGame(ctx),
};

export default gameModule;
