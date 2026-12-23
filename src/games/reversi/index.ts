import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { worded, type Words } from '../../core/words';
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

type Phase = 'play' | 'animating' | 'passing' | 'ai-wait' | 'ai-search' | 'ended';

export const VIEW_WIDTH = 360;
export const VIEW_HEIGHT = 500;

/** Seconds the pass message stays up: reading time does not shrink under reduced motion. */
const PASS_SECONDS = 1.8;
/** Seconds a flip message stays up under reduced motion, where the animation itself is instant. */
const REDUCED_FLIP_HOLD_SECONDS = 1.2;
/** Search slices per update: a few yields of work per frame, never a whole search at once. */
export const AI_SLICES_PER_UPDATE = 8;
/** Brief beat before the computer search starts; the search itself is sliced and lands well inside 300 ms. */
const AI_WAIT_SECONDS = 0.06;

/**
 * Board geometry in logical units: 45-unit cells spanning the whole width.
 * The view is short enough that the shell scales it by width at 360 px across,
 * so a cell renders at about 42 CSS px: the most 8 columns can reach there.
 */
export const BOARD_LEFT = 0;
export const BOARD_TOP = 80;
export const CELL_SIZE = 45;
export const BOARD_SIZE = CELL_SIZE * 8;

export function cellCenter(index: number): { x: number; y: number } {
  return {
    x: BOARD_LEFT + columnOf(index) * CELL_SIZE + CELL_SIZE / 2,
    y: BOARD_TOP + rowOf(index) * CELL_SIZE + CELL_SIZE / 2,
  };
}

const meta: GameMeta = {
  id: 'reversi',
  title: 'Reversi',
  summary: "Place tes disques, retourne ceux de l'adversaire et termine avec le plus de disques.",
  learning: "Anticipation spatiale : prévoir les lignes, les coins et la mobilité de l'adversaire.",
  rules: [
    "Chaque joueur place un disque sur une case vide qui retourne au moins un disque adverse.",
    "Les disques sont retournés en ligne droite : horizontale, verticale ou diagonale.",
    "Si un joueur n'a aucun coup possible, il passe son tour.",
    "La partie se termine quand les deux joueurs sont bloqués : le plus de disques l'emporte.",
    ['', 'Au clavier : flèches pour viser, Entrée pour jouer, X pour aller au coup légal suivant.'],
  ],
  players: '1-2' as const,
  view: { width: VIEW_WIDTH, height: VIEW_HEIGHT },
  options: [
    {
      id: 'mode',
      label: 'Adversaire',
      choices: [
        { value: 'ordinateur', label: 'L’ordinateur' },
        { value: 'duo', label: 'À deux sur cet appareil' },
      ],
      default: 'ordinateur',
    },
    {
      id: 'niveau',
      label: 'Niveau de l’ordinateur',
      choices: [
        { value: 'facile', label: 'Facile' },
        { value: 'moyen', label: 'Moyen' },
        { value: 'difficile', label: 'Difficile' },
      ],
      default: 'facile',
      when: { option: 'mode', value: 'ordinateur' },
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

class ReversiGame implements GameInstance {
  readonly status = signal('À toi de jouer.');
  readonly score = signal<number | null>(2);
  readonly outcome = signal<Outcome | null>(null);

  private readonly ctx: GameContext;
  private readonly versusComputer: boolean;
  private readonly level: AiLevel;
  private board: Board = initialBoard();
  /** Who plays. */
  readonly turn = signal<Player>(0);
  readonly robot: 1 | undefined;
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
    this.versusComputer = ctx.options.mode !== 'duo';
    this.robot = this.versusComputer ? 1 : undefined;
    const rawLevel = ctx.options.niveau;
    this.level = rawLevel === 'moyen' || rawLevel === 'difficile' ? rawLevel : 'facile';
    this.restartRound();
  }

  private get current(): Player {
    return this.turn.peek();
  }

  private set current(player: Player) {
    this.turn.value = player;
  }

  private get isAiTurn(): boolean {
    return this.versusComputer && this.current === 1;
  }

  private get isHumanTurn(): boolean {
    return this.phase === 'play' && !this.isAiTurn;
  }

  private playerLabel(player: Player): string {
    if (!this.versusComputer) return `Joueur ${player + 1}`;
    return player === 0 ? 'Toi' : 'Ordinateur';
  }

  private discLabel(player: Player): string {
    // Names match the drawn symbols: a centre point, and a diamond.
    return player === 0 ? 'Point' : 'Losange';
  }

  private turnStatus(player: Player): string {
    if (!this.versusComputer) {
      return `Au tour du Joueur ${player + 1} · ${this.discLabel(player).toLowerCase()}.`;
    }
    return player === 0 ? 'À toi de jouer.' : "L'ordinateur réfléchit...";
  }

  private passStatus(passer: Player): string {
    if (!this.versusComputer) return `Joueur ${passer + 1} passe : aucun coup.`;
    return passer === 0 ? 'Tu passes : aucun coup.' : 'Ordinateur passe : aucun coup.';
  }

  private flipStatus(mover: Player, count: number): string {
    const noun = count === 1 ? 'disque' : 'disques';
    if (this.versusComputer && mover === 1) return `L'ordinateur retourne ${count} ${noun}.`;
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
      ? REDUCED_FLIP_HOLD_SECONDS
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
      // No single score in duo: the message already gives both counts, winner first or not.
      let outcomeScore: number | undefined = first;
      if (!this.versusComputer) {
        result = 'finished';
        outcomeScore = undefined;
        message =
          first === second
            ? `Match nul : ${first} partout.`
            : `Joueur ${first > second ? 1 : 2} gagne : ${first} à ${second}.`;
      } else if (first > second) {
        result = 'won';
        message = `Victoire : ${first} à ${second}.`;
      } else if (first < second) {
        result = 'lost';
        message = `Défaite : ${first} à ${second}.`;
      } else {
        result = 'draw';
        message = `Match nul : ${first} partout.`;
      }
      // Set only here, once the last flip animation has run its course.
      this.outcome.value =
        outcomeScore === undefined ? { result, message } : { result, score: outcomeScore, message };
      this.status.value = message;
      return;
    }
    if (resolution.kind === 'pass') {
      this.current = resolution.passer;
      this.pendingPlayer = resolution.player;
      this.phase = 'passing';
      this.phaseTime = 0;
      this.passDuration = PASS_SECONDS;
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
      this.aiWaitDuration = AI_WAIT_SECONDS;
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

  /**
   * A few slices of the computer search per update, so no frame stalls on the
   * search while the hardest level still answers inside its time budget.
   * The planned move is applied as soon as the plan completes.
   */
  private stepAi(): void {
    if (!this.aiGenerator) {
      this.aiGenerator = planMove(this.board, 1, this.level, this.ctx.random);
    }
    for (let slice = 0; slice < AI_SLICES_PER_UPDATE; slice++) {
      const step = this.aiGenerator.next();
      if (!step.done) continue;
      const move = step.value;
      this.aiGenerator = null;
      if (move && this.commitMove(1, move.index)) return;
      // No move could be planned: fall back to the ordinary turn resolution.
      this.finishAnimationFallback();
      return;
    }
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
      this.status.value = 'Coup illégal : case non marquée.';
    }
  }

  /**
   * Plays where the pointer is released. A release just beside a legal square
   * (a finger landing half a cell off its target) aims at that square instead.
   */
  private tryHumanMoveAt(x: number, y: number): void {
    if (!this.isHumanTurn) return;
    const cell = this.cellAt(x, y);
    if (cell === null) return;
    this.cursor = cell;
    const moves = legalMoves(this.board, this.current);
    if (moves.some((move) => move.index === cell)) {
      this.commitMove(this.current, cell);
      return;
    }
    let best: number | null = null;
    let bestDistance = CELL_SIZE;
    for (const move of moves) {
      const centre = cellCenter(move.index);
      const distance = Math.hypot(centre.x - x, centre.y - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = move.index;
      }
    }
    if (best !== null) {
      this.cursor = best;
      this.commitMove(this.current, best);
      return;
    }
    this.status.value = 'Coup illégal : case non marquée.';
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
      // No in-canvas restart: the shell owns restarting (pause menu, end panel),
      // and it stops forwarding input once the round has ended anyway.
      if (event.phase === 'down' || event.phase === 'move') {
        const cell = this.cellAt(event.x, event.y);
        if (cell !== null && this.isHumanTurn) this.cursor = cell;
      } else if (event.phase === 'up') {
        this.tryHumanMoveAt(event.x, event.y);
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
        if (this.isHumanTurn) {
          // Cycle through the legal moves instead of always returning to the first.
          const moves = legalMoves(this.board, this.current);
          const next = moves.find((move) => move.index > this.cursor);
          if (next) this.cursor = next.index;
          else if (moves.length > 0) this.cursor = moves[0].index;
        }
        break;
    }
  }

  update(dt: number): void {
    if (this.disposed || this.outcome.value) return;
    this.elapsed += dt;
    switch (this.phase) {
      case 'animating':
        this.phaseTime += dt;
        // Under reduced motion the board already draws settled; this wait only holds the message.
        if (this.phaseTime >= this.animDuration) this.finishAnimation();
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

    // The shell already shows the title and the status line above the canvas:
    // drawing them here again would only shrink the board.

    // Score cards: a miniature of each disc (colour plus symbol), its owner and its live count.
    const cardY = 8;
    const cardHeight = 56;
    const cardWidth = 172;
    const cardXs: readonly number[] = [0, 188];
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
      drawDisc(r, x + 27, cardY + cardHeight / 2, 16, player);
      r.text(this.playerLabel(player), x + 50, cardY + 21, 14, theme.text, {
        align: 'left',
        weight: 'bold',
      });
      r.text(`Disque ${this.discLabel(player).toLowerCase()}`, x + 50, cardY + 41, 12, theme.textMuted, {
        align: 'left',
      });
      r.text(String(counts[player]), x + cardWidth - 16, cardY + 29, 22, theme.text, {
        align: 'right',
        weight: 'bold',
      });
    });

    // Board squares in two tones far enough apart to read in the light theme, then the grid.
    const quiet = mix(theme.borderStrong, theme.raised, 0.45);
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
      r.line(BOARD_LEFT + along, BOARD_TOP, BOARD_LEFT + along, BOARD_TOP + BOARD_SIZE, 1.5, theme.borderStrong);
      r.line(BOARD_LEFT, BOARD_TOP + along, BOARD_LEFT + BOARD_SIZE, BOARD_TOP + along, 1.5, theme.borderStrong);
    }
    r.rect(BOARD_LEFT, BOARD_TOP, BOARD_SIZE, BOARD_SIZE, theme.borderStrong, { stroke: 2 });

    // Legal-move hints on a human turn: a dot, and a ghost disc under the cursor.
    const humanTurn = this.isHumanTurn;
    const legal = new Map<number, number>();
    if (humanTurn) {
      for (const move of legalMoves(this.board, this.current)) legal.set(move.index, move.flips.length);
    }
    const pulse = r.reducedMotion ? 4.5 : 4.5 + 1.2 * Math.sin(this.elapsed * 4);
    for (const index of legal.keys()) {
      const centre = cellCenter(index);
      if (index === this.cursor) {
        drawDisc(r, centre.x, centre.y, 18, this.current, 1, 0.4);
        r.circle(centre.x, centre.y, 21, withAlpha(theme.accent, 0.9), { stroke: 2 });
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
      let radius = 18;
      if (this.phase === 'animating' && !r.reducedMotion) {
        if (index === this.animPlaced) {
          const progress = Math.min(1, this.phaseTime / 0.22);
          radius = 18 * (0.65 + 0.35 * progress + 0.08 * Math.sin(Math.PI * progress));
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
      r.circle(centre.x, centre.y, 21, withAlpha(theme.accent, 0.75), { stroke: 2 });
    }
    if (humanTurn) {
      const centre = cellCenter(this.cursor);
      r.rect(centre.x - CELL_SIZE / 2 + 3, centre.y - CELL_SIZE / 2 + 3, CELL_SIZE - 6, CELL_SIZE - 6, theme.accent, {
        radius: 8,
        stroke: 3,
      });
    }

    const hintsY = BOARD_TOP + BOARD_SIZE + 20;
    r.text(worded(HELP), VIEW_WIDTH / 2, hintsY, 13, theme.textMuted, {
      align: 'center',
    });
  }
}

/** Under the board. */
const HELP: Words = ['Touche une case marquée pour jouer.', 'Flèches + Entrée · X : coup légal suivant.'];

const gameModule: GameModule = {
  meta,
  create: (ctx: GameContext): GameInstance => new ReversiGame(ctx),
};

export default gameModule;
