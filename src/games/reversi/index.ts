import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, GameView, InputEvent, Outcome } from '../../core/contract';
import type { Renderer } from '../../gl/types';
import type { BoardEvent } from '../../gl3d/board/events';
import { ENTERING } from '../../gl3d/board/playback';
import { isSettled } from '../../gl3d/board/seat';
import { soundsOf } from '../../gl3d/board/sounds';
import { SceneRenderer } from '../../gl3d/renderer';
import type { Renderer3D } from '../../gl3d/types';
import { planMove } from './ai';
import type { AiLevel } from './ai';
import {
  applyMove,
  columnOf,
  countDiscs,
  SIZE,
  indexOf,
  initialBoard,
  legalMoves,
  opponent,
  resolveTurn,
  rowOf,
} from './rules';
import type { Board, LegalMove, Player } from './rules';
import { BOARD_LEFT, BOARD_TOP, CELL_SIZE, SIGNS, type Scene, type Turning, VIEW_HEIGHT, VIEW_WIDTH, cellCenter, drawFlat } from './view';
import { type View3D, createView3D, pieceOf } from './view3d';

type Phase = 'play' | 'animating' | 'passing' | 'ai-wait' | 'ai-search' | 'ended';

/** Seconds the pass message stays up: reading time does not shrink under reduced motion. */
const PASS_SECONDS = 1.8;
/** Seconds a flip message stays up under reduced motion, where the animation itself is instant. */
const REDUCED_FLIP_HOLD_SECONDS = 1.2;
/** Search slices per update: a few yields of work per frame, never a whole search at once. */
export const AI_SLICES_PER_UPDATE = 8;
/** Brief beat before the computer search starts; the search itself is sliced and lands well inside 300 ms. */
const AI_WAIT_SECONDS = 0.06;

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
    'En 3D, fais glisser la table pour tourner autour du plateau. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ],
  players: '1-2' as const,
  hands: 'one',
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
    {
      id: 'vue',
      label: 'Vue',
      choices: [
        { value: '2d', label: '2D' },
        { value: '3d', label: '3D' },
      ],
      default: '3d',
    },
  ],
};

const NONE: readonly LegalMove[] = [];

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
  private animDuration = 0;

  private pendingPlayer: Player = 0;
  private passDuration = 0;

  private aiGenerator: Generator<void, { index: number; flips: readonly number[] } | null> | null = null;
  private aiWaitDuration = 0;

  /** Of the player whose turn it is; read again when the board or the turn changes. */
  private legal: readonly LegalMove[] = NONE;
  private counts: readonly [number, number] = [2, 2];
  private turning: Turning | null = null;
  /** Of a round that is over, until the shell is told. */
  private ending: Outcome | null = null;
  /**
   * The finger that is down: its release will play. For two, one that was there before the turn has changed is `late`: nothing until it is down
   * again. Against the computer it is the same player: when it slides it aims, and it plays nothing until it is down again.
   */
  private finger: 'none' | 'plays' | 'aims' | 'late' = 'none';
  /** What the views read. The same object each time: a frame makes none. */
  private readonly shown: Scene;
  private readonly solid: View3D;
  /** Told at each move: the 3D view, the sound, or a test. */
  readonly listeners = new Set<(events: readonly BoardEvent[]) => void>();
  readonly view: GameView;
  /** The place of a touch on the 2D board; reused. */
  private readonly touch = { x: 0, y: 0 };

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.versusComputer = ctx.options.mode !== 'duo';
    this.robot = this.versusComputer ? 1 : undefined;
    const rawLevel = ctx.options.niveau;
    this.level = rawLevel === 'moyen' || rawLevel === 'difficile' ? rawLevel : 'facile';
    this.restartRound();
    this.shown = {
      board: this.board, counts: this.counts, turn: 0, winner: null, ended: false, legal: NONE, cursor: null, lastMove: null, turning: null, elapsed: 0,
      names: [this.playerLabel(0), this.playerLabel(1)],
    };
    const solid = createView3D(() => this.scene());
    this.solid = solid;
    if (ctx.options.vue === '2d') solid.camera.show('2d', true);
    this.listeners.add((events) => solid.show(events));
    // One sound for a disc and those that it turns, when it touches the cloth.
    const { sound } = ctx;
    if (sound) this.listeners.add(soundsOf((effect) => sound(effect, this.in3D && !this.reducedMotion ? ENTERING : 0), SIZE, () => 0));
    // A change of view or two fingers never play a move.
    this.view = {
      shown: solid.camera.shown,
      moved: solid.camera.moved,
      turn: (event) => {
        if (event.phase === 'down') this.finger = 'none';
        solid.camera.turn(event);
      },
      show: (view) => {
        this.finger = 'none';
        solid.camera.show(view, true);
      },
    };
  }

  private get in3D(): boolean {
    return this.solid.camera.shown.peek() !== '2d';
  }

  private scene(): Scene {
    const { shown, counts } = this;
    const plays = this.isHumanTurn;
    const ended = this.phase === 'ended';
    shown.board = this.board;
    shown.counts = counts;
    shown.turn = this.current;
    shown.ended = ended;
    shown.winner = !ended || counts[0] === counts[1] ? null : counts[0] > counts[1] ? 0 : 1;
    shown.legal = plays ? this.legal : NONE;
    shown.cursor = plays ? this.cursor : null;
    shown.lastMove = this.lastMove;
    shown.turning = this.phase === 'animating' ? this.turning : null;
    shown.elapsed = this.elapsed;
    return shown;
  }

  private get current(): Player {
    return this.turn.peek();
  }

  private set current(player: Player) {
    if (player !== this.current && this.finger !== 'none') this.finger = this.versusComputer ? 'aims' : 'late';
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

  private turnStatus(player: Player): string {
    if (!this.versusComputer) {
      return `Au tour du Joueur ${player + 1} · ${SIGNS[player].toLowerCase()}.`;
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

  private setBoard(board: Board): void {
    this.board = board;
    this.counts = countDiscs(board);
    this.score.value = this.counts[0];
  }

  private restartRound(): void {
    this.setBoard(initialBoard());
    this.current = 0;
    this.lastMove = null;
    this.outcome.value = null;
    this.legal = legalMoves(this.board, 0);
    this.cursor = this.legal[0].index;
    this.phase = 'play';
    this.phaseTime = 0;
    this.aiGenerator = null;
    this.status.value = this.turnStatus(0);
  }

  /** Applies a legal move at once, then animates the flips; the next turn is resolved when the animation ends. */
  private commitMove(mover: Player, index: number): boolean {
    const applied = applyMove(this.board, mover, index);
    if (!applied) return false;
    this.setBoard(applied.board);
    this.legal = NONE;
    this.lastMove = index;
    this.status.value = this.flipStatus(mover, applied.flips.length);
    this.animMover = mover;
    const placedRow = rowOf(index);
    const placedColumn = columnOf(index);
    const flips = [...applied.flips].sort((a, b) => {
      const distance = (value: number): number =>
        Math.max(Math.abs(rowOf(value) - placedRow), Math.abs(columnOf(value) - placedColumn));
      return distance(a) - distance(b) || a - b;
    });
    const step = flips.length > 1 ? Math.min(0.045, 0.24 / flips.length) : 0;
    this.turning = { placed: index, flips, mover, step, time: 0 };
    this.animDuration = this.reducedMotion
      ? REDUCED_FLIP_HOLD_SECONDS
      : 0.26 + step * (flips.length - 1) + 0.04;
    this.phase = 'animating';
    this.phaseTime = 0;
    const [piece, other] = [pieceOf(mover), pieceOf(opponent(mover))];
    const events: BoardEvent[] = [{ type: 'placed', piece, at: index }, ...flips.map((at): BoardEvent => ({ type: 'turned', at, piece: other, into: piece }))];
    for (const listener of this.listeners) listener(events);
    return true;
  }

  private finishAnimation(): void {
    const resolution = resolveTurn(this.board, opponent(this.animMover));
    if (resolution.kind === 'end') {
      this.phase = 'ended';
      this.phaseTime = 0;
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
      this.ending = outcomeScore === undefined ? { result, message } : { result, score: outcomeScore, message };
      this.status.value = message;
      this.giveOutcome();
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

  /** Only once the last disc lies and the camera is at its end: nothing moves any more after it. */
  private giveOutcome(): void {
    if (isSettled(this.solid.camera, this.phaseTime)) this.outcome.value = this.ending;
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
    this.legal = moves;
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
    const moves = this.legal;
    if (moves.some((move) => move.index === cell)) {
      this.commitMove(this.current, cell);
      return;
    }
    const best = this.nearestLegal(x, y);
    if (best !== null) {
      this.cursor = best;
      this.commitMove(this.current, best);
      return;
    }
    this.status.value = 'Coup illégal : case non marquée.';
  }

  /** The legal square whose middle is the nearest, up to the size of a square. */
  private nearestLegal(x: number, y: number): number | null {
    let best: number | null = null;
    let bestDistance = CELL_SIZE;
    for (const { index } of this.legal) {
      const centre = cellCenter(index);
      const distance = Math.hypot(centre.x - x, centre.y - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    }
    return best;
  }

  /** In 3D, a drag that starts where a touch would play nothing turns the board. */
  private readonly isFree = (x: number, y: number): boolean => {
    const { touch } = this;
    return !this.isHumanTurn || !this.solid.flatten(x, y, touch) || this.cellAt(touch.x, touch.y) === null || this.nearestLegal(touch.x, touch.y) === null;
  };

  private cellAt(x: number, y: number): number | null {
    const column = Math.floor((x - BOARD_LEFT) / CELL_SIZE);
    const row = Math.floor((y - BOARD_TOP) / CELL_SIZE);
    if (row < 0 || row >= 8 || column < 0 || column >= 8) return null;
    return indexOf(row, column);
  }

  /** An arrow goes to the next square on that side of the screen. */
  private moveCursor(across: number, down: number): void {
    if (!this.isHumanTurn) return;
    const { columns, rows } = this.solid.step(across, down);
    const row = (rowOf(this.cursor) + rows + 8) % 8;
    const column = (columnOf(this.cursor) + columns + 8) % 8;
    this.cursor = indexOf(row, column);
    this.status.value = this.turnStatus(this.current);
  }

  input(event: InputEvent): void {
    if (this.disposed) return;
    if (this.solid.input(event, this.isFree)) {
      this.finger = 'none';
      return;
    }
    if (event.type === 'pointer') {
      // A release plays only what this finger began: a turn or a change of view in between forgets it.
      const held = this.finger;
      const plays = event.phase === 'up' && held === 'plays';
      if (event.phase !== 'move') this.finger = event.phase === 'down' ? 'plays' : 'none';
      if (event.phase !== 'down' && held === 'late') return;
      // In 3D, a touch means the place of the board that is seen under it.
      const { touch } = this;
      if (!this.in3D) [touch.x, touch.y] = [event.x, event.y];
      else if (!this.solid.flatten(event.x, event.y, touch)) return;
      // No in-canvas restart: the shell owns restarting (pause menu, end panel),
      // and it stops forwarding input once the round has ended anyway.
      if (event.phase === 'down' || event.phase === 'move') {
        const cell = this.cellAt(touch.x, touch.y);
        if (cell !== null && this.isHumanTurn) this.cursor = cell;
      } else if (plays) {
        this.tryHumanMoveAt(touch.x, touch.y);
      }
      return;
    }
    if (event.type !== 'action' || event.phase !== 'down') return;
    switch (event.action) {
      case 'up':
        this.moveCursor(0, -1);
        break;
      case 'down':
        this.moveCursor(0, 1);
        break;
      case 'left':
        this.moveCursor(-1, 0);
        break;
      case 'right':
        this.moveCursor(1, 0);
        break;
      case 'primary':
        this.tryHumanMove(this.cursor);
        break;
      case 'secondary':
        if (this.isHumanTurn) {
          // Cycle through the legal moves instead of always returning to the first.
          const moves = this.legal;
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
    this.solid.update(dt, this.reducedMotion);
    switch (this.phase) {
      case 'animating':
        this.phaseTime += dt;
        if (this.turning) this.turning.time = this.phaseTime;
        // Under reduced motion the board already draws settled; this wait only holds the message. In 3D, the last disc has to lie down first.
        if (this.phaseTime < this.animDuration || this.solid.busy) break;
        // Seen in 2D only, they lie there sooner than in the scene.
        this.solid.settle();
        this.finishAnimation();
        break;
      case 'ended':
        this.phaseTime += dt;
        this.giveOutcome();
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

  /** While the view changes, the 2D board appears over the scene. */
  render(r: Renderer): void {
    // Cache only the motion preference for starting the next animation; drawing itself changes no game state.
    this.reducedMotion = r.reducedMotion;
    const { ink } = this.solid.camera;
    this.solid.drawOver(r);
    if (ink === 0) return;
    if (ink < 1) r.opacity(ink);
    drawFlat(r, this.scene());
    if (ink < 1) r.opacity(1);
  }

  render3d(r3: Renderer3D): void {
    this.reducedMotion = r3.reducedMotion;
    this.solid.draw(r3);
  }
}

const gameModule: GameModule = {
  meta,
  create: (ctx: GameContext): GameInstance => new ReversiGame(ctx),
  scene: SceneRenderer,
};

export default gameModule;
