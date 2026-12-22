/** One round: input, turn flow, computer player and messages. */
import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, InputEvent, Outcome, Renderer } from '../../core/contract';
import { type Level, NODES_PER_STEP, Search } from './ai';
import {
  type Move, type Result, type Side, type State,
  BLACK, EMPTY, WHITE, applyMove, countPieces, destination, initialState, isCapture, isKing, legalMoves, notation,
  resultOf, rowOf, sideOf,
} from './rules';
import { type PlayerBar, type Target, centreOf, drawScene, onBackButton, sideName, squareAt } from './view';

const PLAIN_STEP = 0.2;
const CAPTURE_STEP = 0.26;
/** Pause between two jumps of the computer. */
const JUMP_PAUSE = 0.15;
/** Time during which all the captured pieces stay visible before leaving the board together. */
const CAPTURE_HOLD = 0.3;
const END_HOLD = 0.8;
/** The computer never answers instantly, so that the player sees the turn change. */
const MIN_THINKING = 0.2;
const DRAG_THRESHOLD = 10;

const DRAW_REASONS: Record<Extract<Result, { winner: null }>['reason'], string> = {
  repetition: 'la même position est revenue trois fois',
  kings: '25 coups de dames chacun sans prise',
  endgame: 'il reste trop peu de pièces pour gagner',
};

const pieces = (count: number): string => `${count} pièce${count > 1 ? 's' : ''}`;

type Press =
  | { kind: 'button' }
  | { kind: 'square'; square: number; startX: number; startY: number; x: number; y: number; fresh: boolean; dragging: boolean };

export class DamesGame implements GameInstance {
  readonly status = signal('');
  readonly score = signal<number | null>(null);
  readonly outcome = signal<Outcome | null>(null);

  /** Current position, once the last whole move is played. */
  state: State;
  /** Legal moves of `state`. */
  legal: Move[] = [];

  private readonly random: () => number;
  /** Side of the computer, or null with two players. */
  private readonly computer: Side | null;
  private readonly level: Level;
  private readonly flipped: boolean;

  private result: Result | null = null;
  private selected: number | null = null;
  /** Landing squares already reached by the move in progress. */
  private trail: number[] = [];
  private lastMove: { from: number; to: number } | null = null;

  private slide: { from: number; to: number; time: number; duration: number } | null = null;
  private wait = 0;
  /** The capture is complete and its pieces are about to leave the board. */
  private settling = false;

  private search: Search | null = null;
  private thinking = 0;
  private plan: Move | null = null;

  private cursor: number;
  private cursorShown = false;
  private pressed: Press | null = null;
  /** One-off remark shown before the usual status, until the next choice. */
  private notice = '';

  constructor(ctx: GameContext, state: State = initialState()) {
    this.random = ctx.random;
    const opponent = ctx.options.opponent;
    this.level = opponent === 'confirme' ? 'confirme' : 'facile';
    const human: Side = ctx.options.side === 'noirs' ? BLACK : WHITE;
    this.computer = opponent === 'duo' ? null : human === WHITE ? BLACK : WHITE;
    this.flipped = this.computer === WHITE;
    this.cursor = this.flipped ? 17 : 32;
    this.state = state;
    this.startTurn();
  }

  input(event: InputEvent): void {
    if (this.outcome.value) return;
    if (event.type === 'action' && event.phase === 'down') this.onAction(event.action);
    else if (event.type === 'pointer') this.onPointer(event.phase, event.x, event.y);
  }

  update(dt: number): void {
    if (this.outcome.value) return;
    if (this.slide) {
      this.slide.time += dt;
      if (this.slide.time < this.slide.duration) return;
      this.slide = null;
      this.land();
      return;
    }
    if (this.wait > 0) {
      this.wait = Math.max(0, this.wait - dt);
      if (this.wait > 0) return;
    }
    if (this.result) this.outcome.value = this.describeOutcome(this.result);
    else if (this.settling) this.commit();
    else if (this.state.turn === this.computer) this.playComputer(dt);
  }

  render(r: Renderer): void {
    const ready = this.ready();
    const at = this.position();
    const board = [...this.state.board];
    if (this.selected !== null && at !== null) {
      const cell = board[this.selected];
      board[this.selected] = EMPTY;
      board[at] = cell;
    }
    const drag = this.pressed?.kind === 'square' && this.pressed.dragging && ready ? this.pressed : null;
    const slide = this.slide;
    drawScene(r, {
      board,
      flipped: this.flipped,
      mustCapture: ready && this.selected === null && this.required() > 0 ? this.sources() : [],
      selected: slide ? null : at,
      targets: ready ? this.targets() : [],
      taken: this.trail.length > 0 ? (this.candidates()[0]?.captured.slice(0, this.trail.length) ?? []) : [],
      lastMove: this.lastMove,
      cursor: this.cursorShown && ready ? this.cursor : null,
      moving: slide && { from: slide.from, to: slide.to, progress: slide.duration > 0 ? Math.min(1, slide.time / slide.duration) : 1 },
      dragged: drag && at !== null ? { square: at, x: drag.x, y: drag.y } : null,
      canGoBack: ready && this.selected !== null,
      top: this.bar(this.flipped ? WHITE : BLACK),
      bottom: this.bar(this.flipped ? BLACK : WHITE),
    });
  }

  dispose(): void {
    this.search = null;
    this.pressed = null;
  }

  /** Centre of a square in logical units, as displayed. */
  centre(square: number): { x: number; y: number } {
    return centreOf(square, this.flipped);
  }

  /** True when a player, not the computer, can act now. */
  ready(): boolean {
    return !this.result && !this.slide && this.wait === 0 && !this.settling && this.state.turn !== this.computer;
  }

  /** Squares that the selected piece can reach in one step. */
  targets(): Target[] {
    const step = this.trail.length;
    const found = new Map<number, Target>();
    for (const move of this.candidates()) {
      if (step < move.path.length) found.set(move.path[step], { square: move.path[step], victim: move.captured[step] ?? null });
    }
    return [...found.values()];
  }

  /** Pieces allowed to move. When a capture exists, only those taking the most pieces. */
  sources(): number[] {
    return [...new Set(this.legal.map((move) => move.from))];
  }

  /** Number of pieces that the current move must capture. */
  private required(): number {
    return this.legal[0]?.captured.length ?? 0;
  }

  /** Legal moves that match the selected piece and the steps already made. */
  private candidates(): Move[] {
    if (this.plan) return [this.plan];
    if (this.selected === null) return [];
    return this.legal.filter((move) => move.from === this.selected && this.trail.every((square, i) => move.path[i] === square));
  }

  /** Where the selected piece stands now. */
  private position(): number | null {
    return this.trail.length > 0 ? this.trail[this.trail.length - 1] : this.selected;
  }

  private onAction(action: Action): void {
    if (action === 'secondary') {
      this.goBack();
      return;
    }
    if (action === 'primary') {
      if (!this.ready()) return;
      if (this.cursorShown) this.activate(this.cursor);
      this.cursorShown = true;
      this.refresh();
      return;
    }
    const turnRound = this.flipped ? -1 : 1;
    let next = this.cursor;
    if (action === 'up' || action === 'down') {
      next += (action === 'up' ? -5 : 5) * turnRound;
    } else {
      next += (action === 'left' ? -1 : 1) * turnRound;
      if (rowOf(next) !== rowOf(this.cursor)) next = this.cursor;
    }
    if (next >= 0 && next < 50) this.cursor = next;
    this.cursorShown = true;
    this.refresh();
  }

  private onPointer(phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void {
    const pressed = this.pressed;
    if (phase === 'cancel') {
      this.pressed = null;
    } else if (phase === 'down') {
      this.pressed = this.press(x, y);
    } else if (phase === 'move') {
      if (pressed?.kind !== 'square') return;
      pressed.x = x;
      pressed.y = y;
      const moved = Math.hypot(x - pressed.startX, y - pressed.startY) > DRAG_THRESHOLD;
      if (moved && this.ready() && pressed.square === this.position()) pressed.dragging = true;
    } else if (pressed) {
      this.pressed = null;
      this.release(pressed, x, y);
    }
  }

  private press(x: number, y: number): Press | null {
    this.cursorShown = false;
    if (onBackButton(x, y)) return { kind: 'button' };
    const square = this.ready() ? squareAt(x, y, this.flipped) : null;
    if (square === null) return null;
    this.cursor = square;
    // Selecting on press shows the possible squares at once, and lets the same gesture go on as a drag.
    const fresh = this.trail.length === 0 && square !== this.selected && this.sources().includes(square);
    if (fresh) this.activate(square);
    this.refresh();
    return { kind: 'square', square, startX: x, startY: y, x, y, fresh, dragging: false };
  }

  private release(pressed: Press, x: number, y: number): void {
    if (pressed.kind === 'button') {
      if (onBackButton(x, y)) this.goBack();
      return;
    }
    if (!this.ready()) return;
    const square = squareAt(x, y, this.flipped);
    const far = Math.hypot(x - pressed.startX, y - pressed.startY) > DRAG_THRESHOLD;
    if (pressed.square === this.position() && far) {
      if (square === null || square === pressed.square) return;
      this.notice = '';
      if (this.targets().some((target) => target.square === square)) this.step(square, true);
      else this.explain(square);
      this.refresh();
    } else if (!far && !pressed.fresh) {
      this.activate(pressed.square);
    }
  }

  /** Tap on a square, or main key on the cursor. */
  private activate(square: number): void {
    this.notice = '';
    if (this.targets().some((target) => target.square === square)) {
      this.step(square, false);
    } else if (this.trail.length === 0 && this.sources().includes(square)) {
      this.selected = square === this.selected ? null : square;
      if (this.selected !== null) this.guideCursor();
    } else {
      this.explain(square);
    }
    this.refresh();
  }

  /** Says why nothing happens on this square. */
  private explain(square: number): void {
    const required = this.required();
    if (this.trail.length > 0) {
      this.notice = 'La prise n’est pas finie.';
    } else if (sideOf(this.state.board[square]) === this.state.turn) {
      this.notice = required > 0 ? 'Jouez une pièce encadrée.' : 'Cette pièce est bloquée.';
    } else if (this.selected !== null) {
      this.notice = 'Cette case n’est pas permise.';
    }
  }

  /** Takes back the last jump of an unfinished capture, or the choice of the piece. */
  private goBack(): void {
    if (!this.ready() || this.selected === null) return;
    this.notice = '';
    if (this.trail.length > 0) this.trail.pop();
    else this.selected = null;
    this.refresh();
  }

  private step(to: number, instant: boolean): void {
    const from = this.position();
    if (from === null) return;
    const duration = instant ? 0 : this.required() > 0 ? CAPTURE_STEP : PLAIN_STEP;
    this.trail.push(to);
    this.slide = { from, to, time: 0, duration };
  }

  private land(): void {
    const [move] = this.candidates();
    if (this.trail.length < move.path.length) {
      if (this.plan) this.wait = JUMP_PAUSE;
      this.guideCursor();
      this.refresh();
    } else if (isCapture(move)) {
      this.settling = true;
      this.wait = CAPTURE_HOLD;
    } else {
      this.commit();
    }
  }

  private commit(): void {
    const [move] = this.candidates();
    this.notice = this.plan ? `L’ordinateur a joué ${notation(move)}.` : '';
    this.state = applyMove(this.state, move);
    this.lastMove = { from: move.from, to: destination(move) };
    this.selected = null;
    this.trail = [];
    this.plan = null;
    this.settling = false;
    this.startTurn();
  }

  private startTurn(): void {
    this.legal = legalMoves(this.state);
    this.result = resultOf(this.state, this.legal);
    if (this.result) this.wait = END_HOLD;
    this.guideCursor();
    this.refresh();
  }

  private playComputer(dt: number): void {
    if (this.plan) {
      this.step(this.plan.path[this.trail.length], false);
      return;
    }
    if (!this.search) {
      this.search = new Search(this.state, this.level, this.random);
      this.thinking = 0;
    }
    this.thinking += dt;
    if (!this.search.run(NODES_PER_STEP) || this.thinking < MIN_THINKING) return;
    this.plan = this.search.choice;
    this.search = null;
    this.selected = this.plan.from;
    this.step(this.plan.path[0], false);
  }

  /** With the keyboard, goes straight to the only possible choice. */
  private guideCursor(): void {
    if (!this.cursorShown || this.result || this.state.turn === this.computer) return;
    const choices = this.selected === null ? this.sources() : this.targets().map((target) => target.square);
    if (choices.length === 1) this.cursor = choices[0];
  }

  private refresh(): void {
    const parts = [this.notice, this.describeTurn()];
    if (this.cursorShown && this.ready()) parts.push(this.describeCursor());
    this.status.value = parts.filter(Boolean).join(' ');
  }

  private describeTurn(): string {
    const { turn } = this.state;
    if (this.result) return this.describeOutcome(this.result).message;
    if (turn === this.computer) return 'L’ordinateur réfléchit…';
    const required = this.required();
    if (this.selected !== null) {
      if (required === 0) return 'Choisissez une case marquée.';
      return `Prise ${Math.min(this.trail.length + 1, required)} sur ${required} : choisissez une case marquée.`;
    }
    const who = this.computer === null ? `Aux ${sideName(turn)} de jouer.` : 'À vous de jouer.';
    return required > 0 ? `${who} Prise obligatoire : ${pieces(required)}.` : who;
  }

  private describeCursor(): string {
    const cell = this.position() === this.cursor && this.selected !== null
      ? this.state.board[this.selected]
      : this.cursor === this.selected ? EMPTY : this.state.board[this.cursor];
    const colour = cell > 0 ? 'blanc' : 'noir';
    const content = cell === EMPTY ? 'vide' : isKing(cell) ? `dame ${cell > 0 ? 'blanche' : 'noire'}` : `pion ${colour}`;
    return `Case ${this.cursor + 1} : ${content}.`;
  }

  private describeOutcome(result: Result): Outcome {
    if (result.winner === null) return { result: 'draw', message: `Partie nulle : ${DRAW_REASONS[result.reason]}.` };
    const loser: Side = result.winner === WHITE ? BLACK : WHITE;
    if (this.computer === null) {
      const why = result.reason === 'captured' ? 'n’ont plus de pièce' : 'ne peuvent plus jouer';
      return { result: 'finished', message: `Les ${sideName(result.winner)} gagnent : les ${sideName(loser)} ${why}.` };
    }
    if (loser === this.computer) {
      const why = result.reason === 'captured' ? 'n’a plus de pièce' : 'ne peut plus jouer';
      return { result: 'won', message: `Vous gagnez : l’ordinateur ${why}.` };
    }
    const why = result.reason === 'captured' ? 'vous n’avez plus de pièce' : 'vous ne pouvez plus jouer';
    return { result: 'lost', message: `L’ordinateur gagne : ${why}.` };
  }

  private bar(side: Side): PlayerBar {
    const { men, kings } = countPieces(this.state.board, side === WHITE ? BLACK : WHITE);
    const colour = sideName(side);
    const name = this.computer === null
      ? colour[0].toUpperCase() + colour.slice(1)
      : `${side === this.computer ? 'Ordinateur' : 'Vous'} (${colour})`;
    return { name, side, captures: 20 - men - kings, active: !this.result && this.state.turn === side };
  }
}
