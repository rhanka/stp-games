/** One round: input, turn flow, computer player and messages. */
import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameView, InputEvent, Outcome, Renderer, Renderer3D } from '../../core/contract';
import type { BoardEvent, BoardListener } from '../../gl3d/board/events';
import { travelTime } from '../../gl3d/board/playback';
import { soundsOf } from '../../gl3d/board/sounds';
import { LEVELS, type Level, NODES_PER_STEP, Search } from './ai';
import {
  type Move, type Result, type Side, type State,
  BLACK, EMPTY, WHITE, applyMove, countPieces, destination, initialState, isCapture, isKing, legalMoves, notation,
  pieceAfter, resultOf, rowOf, sideOf,
} from './rules';
import {
  type PlayerBar, type Scene, type Target, centreOf, drawDragged, drawFlat, drawOver, onBackButton, sideName, squareAt,
} from './view';
import { type Table, type View3D, cellOf, createView3D } from './view3d';

const PLAIN_STEP = 0.2;
const CAPTURE_STEP = 0.26;
/** Pause between two jumps of the computer. */
const JUMP_PAUSE = 0.15;
/** Time during which all the captured pieces stay visible before leaving the board together. */
const CAPTURE_HOLD = 0.3;
const END_HOLD = 0.8;
const MARK_TIME = 0.15;
/** The computer never answers instantly, so that the player sees the turn change. */
const MIN_THINKING = 0.2;
const DRAG_THRESHOLD = 10;

const DRAW_REASONS: Record<Extract<Result, { winner: null }>['reason'], string> = {
  repetition: 'la même position est apparue trois fois',
  kings: '25 coups chacun sans prise ni pion avancé',
  endgame: 'il reste trop peu de pièces pour gagner',
};

const pieces = (count: number): string => `${count} pièce${count > 1 ? 's' : ''}`;

type Press =
  | { kind: 'button' }
  /** It may still become a turn of the 3D view: nothing answers before the finger is lifted. */
  | { kind: 'open'; square: number | null }
  | { kind: 'square'; square: number; startX: number; startY: number; x: number; y: number; fresh: boolean; dragging: boolean };

export class DamesGame implements GameInstance, Table {
  readonly status = signal('');
  readonly score = signal<number | null>(null);
  readonly outcome = signal<Outcome | null>(null);
  readonly turn = signal<0 | 1>(0);
  readonly robot: 0 | 1 | undefined;

  readonly view: GameView;
  /** Told of everything that happens: the 3D view, a sound, a test. */
  readonly listeners = new Set<BoardListener>();

  /** Current position, once the last whole move is played. */
  state: State;
  /** Legal moves of `state`. */
  legal: Move[] = [];

  private readonly random: () => number;
  /** Side of the computer, or null with two players. */
  private readonly computer: Side | null;
  private readonly level: Level;
  /** With two players: Black gets the board for their turn. */
  private readonly turnsBoard: boolean;
  private flipped: boolean;
  private readonly solid: View3D;
  /** Told by the last frame. */
  private reducedMotion = false;
  private moves = 0;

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
  /** One-off remark shown instead of the usual status, until the next choice. */
  private notice = '';
  /** Square that the remark is about, marked as long as the remark is shown. */
  private mark: { square: number; progress: number } | null = null;
  /** Move that the computer has just played, recalled during the turn of the player. */
  private answer = '';

  constructor(ctx: GameContext, state: State = initialState()) {
    this.random = ctx.random;
    const { level, opponent, plateau, vue } = ctx.options;
    this.level = level in LEVELS ? (level as Level) : 'facile';
    const human: Side = ctx.options.side === 'noirs' ? BLACK : WHITE;
    this.computer = opponent === 'duo' ? null : human === WHITE ? BLACK : WHITE;
    this.robot = this.computer === null ? undefined : this.computer === WHITE ? 0 : 1;
    this.turnsBoard = this.computer === null && plateau === 'tourne';
    this.flipped = this.turnsBoard ? state.turn === BLACK : this.computer === WHITE;
    this.cursor = this.flipped ? 17 : 32;
    this.state = state;
    this.startTurn();
    const solid = createView3D(this);
    this.solid = solid;
    if (vue !== '3d') solid.camera.show('2d', true);
    this.view = {
      shown: solid.camera.shown,
      moved: solid.camera.moved,
      turn: (event) => {
        // What the finger held goes home. A change of view or two fingers never play a move.
        if (event.phase === 'down') this.pressed = null;
        solid.camera.turn(event);
      },
      show: (view) => {
        this.pressed = null;
        solid.camera.show(view, true);
      },
    };
    this.listeners.add((events) => solid.show(events));
    if (ctx.sound) this.listeners.add(soundsOf(ctx.sound, 10, (distance) => (this.reducedMotion ? 0 : this.in3D ? travelTime(distance) : PLAIN_STEP)));
  }

  input(event: InputEvent): void {
    if (this.outcome.value) return;
    if (this.solid.input(event, this.isKept, this.isOffButton)) {
      this.pressed = null;
      return;
    }
    if (event.type === 'action' && event.phase === 'down') this.onAction(event.action);
    else if (event.type === 'pointer') this.onPointer(event.phase, event.x, event.y);
  }

  update(dt: number): void {
    if (this.outcome.value) return;
    if (this.reducedMotion) this.solid.settle();
    this.solid.update(dt, this.reducedMotion);
    if (this.mark) this.mark.progress = Math.min(1, this.mark.progress + dt / MARK_TIME);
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
    if (this.result) this.finish(this.result);
    else if (this.settling) this.commit();
    else if (this.state.turn === this.computer) this.playComputer(dt);
  }

  /** While the view changes, the 2D board appears over the scene. */
  render(r: Renderer): void {
    this.reducedMotion = r.reducedMotion;
    const scene = this.scene();
    const { ink } = this.solid.camera;
    this.solid.drawOver(r);
    if (ink > 0) {
      if (ink < 1) r.opacity(ink);
      drawFlat(r, scene);
      if (ink < 1) r.opacity(1);
    }
    drawOver(r, scene, 1 - ink);
    if (ink === 1) drawDragged(r, scene);
  }

  render3d(r3: Renderer3D): void {
    this.reducedMotion = r3.reducedMotion;
    this.solid.draw(r3);
  }

  get held(): boolean {
    return this.pressed !== null;
  }

  get showsHelp(): boolean {
    return this.moves <= (this.computer === WHITE ? 1 : 0);
  }

  private get in3D(): boolean {
    return this.solid.camera.shown.peek() !== '2d';
  }

  /** Everything that a view shows now. */
  scene(): Scene {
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
    return {
      board,
      flipped: this.flipped,
      mustCapture: ready && this.selected === null && this.required() > 0 ? this.sources() : [],
      selected: slide ? null : at,
      targets: ready ? this.targets() : [],
      taken: this.trail.length > 0 ? (this.candidates()[0]?.captured.slice(0, this.trail.length) ?? []) : [],
      trail: this.trail.length > 0 && this.selected !== null ? [this.selected, ...this.trail.slice(0, -1)] : [],
      lastMove: this.lastMove,
      cursor: this.cursorShown && ready ? this.cursor : null,
      mark: this.mark,
      moving: slide && { from: slide.from, to: slide.to, progress: slide.duration > 0 ? Math.min(1, slide.time / slide.duration) : 1 },
      dragged: drag && at !== null ? { square: at, x: drag.x, y: drag.y } : null,
      canGoBack: ready && this.selected !== null,
      top: this.bar(this.flipped ? WHITE : BLACK),
      bottom: this.bar(this.flipped ? BLACK : WHITE),
    };
  }

  dispose(): void {
    this.search = null;
    this.pressed = null;
    this.listeners.clear();
  }

  /** Where a square is in logical units, as displayed: its middle, or in 3D the head of its piece. */
  centre(square: number): { x: number; y: number } {
    return this.in3D ? this.solid.centre(square) : centreOf(square, this.flipped);
  }

  private tell(events: readonly BoardEvent[]): void {
    for (const listener of this.listeners) listener(events);
  }

  /** Where a touch does something now. In 3D, such a square answers before the others. */
  private readonly isUseful = (square: number): boolean =>
    this.isTarget(square) || (this.trail.length > 0 ? square === this.position() : sideOf(this.state.board[square]) === this.state.turn);

  /** A drag that starts here means something else than a turn of the view: any piece of the player, or a marked square. */
  private readonly isKept = (square: number): boolean => {
    const own = this.computer === null ? this.state.turn : -this.computer;
    return sideOf(this.state.board[square]) === own || square === this.position() || (this.ready() && this.isTarget(square));
  };

  private readonly isOffButton = (x: number, y: number): boolean => !onBackButton(x, y);

  private squareUnder(x: number, y: number, dragging = false): number | null {
    return this.in3D ? this.solid.squareAt(x, y, this.isUseful, dragging) : squareAt(x, y, this.flipped);
  }

  /** The player goes on: in 3D, where a move takes longer to show, what they have just played goes straight to its end. */
  private hurry(): void {
    if (!this.in3D || this.result || this.state.turn === this.computer) return;
    if (this.slide) {
      this.slide = null;
      this.land();
    }
    if (this.settling) {
      this.wait = 0;
      this.commit();
    }
    this.solid.settle();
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
      if (this.cursorShown) {
        this.activate(this.cursor);
        return;
      }
      this.cursorShown = true;
      this.describeCursor();
      return;
    }
    const { columns, rows } = this.solid.step(action === 'right' ? 1 : action === 'left' ? -1 : 0, action === 'down' ? 1 : action === 'up' ? -1 : 0);
    // Five dark squares in a row: along it, or to the next one.
    let next = this.cursor + columns + 5 * rows;
    if (rows === 0 && rowOf(next) !== rowOf(this.cursor)) next = this.cursor;
    if (next >= 0 && next < 50) this.cursor = next;
    this.cursorShown = true;
    this.describeCursor();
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
      if (pressed.kind === 'open') this.answerOpen(pressed.square);
      else this.release(pressed, x, y);
    }
  }

  private press(x: number, y: number): Press | null {
    this.cursorShown = false;
    if (onBackButton(x, y)) return { kind: 'button' };
    if (this.in3D && this.solid.isOpen(x, y, this.isKept)) return { kind: 'open', square: this.squareUnder(x, y) };
    this.hurry();
    const square = this.ready() ? this.squareUnder(x, y) : null;
    if (square === null) return null;
    this.cursor = square;
    // Selecting on press shows the possible squares at once, and lets the same gesture go on as a drag.
    // While no piece is selected, any other square answers on press too, whatever the gesture becomes.
    const fresh = this.selected === null
      || (this.trail.length === 0 && square !== this.selected && this.sources().includes(square));
    if (fresh) this.activate(square);
    this.refresh();
    return { kind: 'square', square, startX: x, startY: y, x, y, fresh, dragging: false };
  }

  /** A tap on an empty square of the 3D board. */
  private answerOpen(square: number | null): void {
    if (square === null || !this.ready()) return;
    this.cursor = square;
    this.activate(square);
  }

  private release(pressed: Exclude<Press, { kind: 'open' }>, x: number, y: number): void {
    if (pressed.kind === 'button') {
      if (onBackButton(x, y)) this.goBack();
      return;
    }
    if (!this.ready()) return;
    const far = Math.hypot(x - pressed.startX, y - pressed.startY) > DRAG_THRESHOLD;
    const square = far ? this.squareUnder(x, y, pressed.dragging) : pressed.square;
    if (square === null) return;
    if (far && pressed.square === this.position()) {
      if (square === pressed.square) return;
      this.clearNotice();
      if (this.isTarget(square)) this.step(square, true);
      else this.explain(square);
      this.refresh();
    } else if (!pressed.fresh && (square === pressed.square || this.isTarget(square))) {
      // A finger that slips inside a square is still a tap, and one that slides to a marked square chooses it.
      this.activate(square);
    }
  }

  private isTarget(square: number): boolean {
    return this.targets().some((target) => target.square === square);
  }

  /** Tap on a square, or main key on the cursor. */
  private activate(square: number): void {
    this.clearNotice();
    if (this.isTarget(square)) {
      this.step(square, false);
    } else if (this.trail.length === 0 && this.sources().includes(square)) {
      this.selected = square === this.selected ? null : square;
      if (this.selected !== null) this.guideCursor();
    } else {
      this.explain(square);
    }
    this.refresh();
  }

  private clearNotice(): void {
    this.notice = '';
    this.mark = null;
  }

  /** Marks a square where nothing can be done, and says why or what to do instead. */
  private explain(square: number): void {
    const required = this.required();
    this.mark = { square, progress: 0 };
    this.tell([{ type: 'refused', at: cellOf(square) }]);
    if (this.trail.length > 0) {
      this.notice = 'La prise n’est pas finie.';
    } else if (sideOf(this.state.board[square]) === this.state.turn) {
      this.notice = required > 0 ? 'Joue une pièce encadrée.' : 'Cette pièce est bloquée.';
    } else if (this.selected !== null) {
      this.notice = 'Cette case n’est pas permise.';
    } else if (required > 0) {
      this.notice = 'Joue une pièce encadrée.';
    } else {
      const colour = this.state.turn === WHITE ? 'blanche' : 'noire';
      this.notice = this.computer === null ? `Joue une pièce ${colour}.` : `Joue une de tes pièces ${colour}s.`;
    }
  }

  /** Takes back the last jump of an unfinished capture, or the choice of the piece. */
  private goBack(): void {
    if (!this.ready() || this.selected === null) return;
    this.clearNotice();
    const left = this.position()!;
    if (this.trail.length > 0) {
      this.trail.pop();
      const piece = this.state.board[this.selected];
      this.tell([{ type: 'undone' }, { type: 'moved', piece, from: cellOf(left), to: cellOf(this.position()!), jumps: true }]);
    } else {
      this.selected = null;
    }
    this.refresh();
  }

  private step(to: number, instant: boolean): void {
    const from = this.position();
    if (from === null || this.selected === null) return;
    const captures = this.required() > 0;
    const flat = captures ? CAPTURE_STEP : PLAIN_STEP;
    const duration = instant ? 0 : this.in3D && !this.reducedMotion ? travelTime(Math.abs(rowOf(to) - rowOf(from))) : flat;
    this.trail.push(to);
    this.slide = { from, to, time: 0, duration };
    const moved = { type: 'moved', piece: this.state.board[this.selected], from: cellOf(from), to: cellOf(to), jumps: captures } as const;
    this.tell([instant ? { ...moved, dropped: cellOf(to) } : moved]);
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
    this.clearNotice();
    this.answer = this.plan ? notation(move) : '';
    const { board } = this.state;
    this.state = applyMove(this.state, move);
    this.moves++;
    const events: BoardEvent[] = move.captured.map((square) => ({ type: 'captured', piece: board[square], at: cellOf(square) }));
    const piece = board[move.from];
    const into = pieceAfter(piece, destination(move));
    if (into !== piece) events.push({ type: 'promoted', at: cellOf(destination(move)), piece, into });
    this.lastMove = { from: move.from, to: destination(move) };
    this.selected = null;
    this.trail = [];
    this.plan = null;
    this.settling = false;
    this.startTurn();
    if (this.result) events.push({ type: 'ended', reason: this.result.reason, fallen: -1 });
    if (events.length > 0) this.tell(events);
  }

  private startTurn(): void {
    // A finger that is still down was there for the turn before: nothing until it is down again.
    this.pressed = null;
    this.legal = legalMoves(this.state);
    this.result = resultOf(this.state, this.legal);
    this.turn.value = this.state.turn === WHITE ? 0 : 1;
    if (this.result) this.wait = END_HOLD;
    else if (this.turnsBoard && this.flipped !== (this.state.turn === BLACK)) {
      this.flipped = !this.flipped;
      this.cursor = 49 - this.cursor; // at the same place on the screen
    }
    this.guideCursor();
    this.refresh();
  }

  private finish(result: Result): void {
    if (this.solid.busy && !this.reducedMotion) return;
    // Nothing moves any more after the outcome.
    this.solid.camera.endChange();
    this.outcome.value = this.describeOutcome(result);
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

  /** The status holds one message at a time, of 38 characters at most: one line at 360 px wide. */
  private refresh(): void {
    this.status.value = this.notice || this.describeTurn();
  }

  private describeTurn(): string {
    const { turn } = this.state;
    if (this.result) return `${this.verdict(this.result)}.`;
    if (turn === this.computer) return 'L’ordinateur réfléchit…';
    const required = this.required();
    if (this.selected !== null) {
      const targets = this.targets();
      // The keyboard cursor has just moved to the only choice: say where.
      const choose = this.cursorShown && targets.length === 1 ? `valide la case ${targets[0].square + 1}.` : 'choisis la case.';
      if (required === 0) return choose[0].toUpperCase() + choose.slice(1);
      return `Prise ${Math.min(this.trail.length + 1, required)} sur ${required} : ${choose}`;
    }
    if (this.answer) return `Ordinateur : ${this.answer}. ${required > 0 ? `Prends ${pieces(required)}.` : 'À toi de jouer.'}`;
    const who = this.computer === null ? `Aux ${sideName(turn)}` : 'À toi';
    return required > 0 ? `${who} : prends ${pieces(required)}.` : `${who} de jouer.`;
  }

  /** Replaces the status with the square under the keyboard cursor. */
  private describeCursor(): void {
    if (!this.ready()) return;
    this.clearNotice();
    const cell = this.position() === this.cursor && this.selected !== null
      ? this.state.board[this.selected]
      : this.cursor === this.selected ? EMPTY : this.state.board[this.cursor];
    const colour = cell > 0 ? 'blanc' : 'noir';
    const content = cell === EMPTY ? 'vide' : isKing(cell) ? `dame ${cell > 0 ? 'blanche' : 'noire'}` : `pion ${colour}`;
    const playable = this.isTarget(this.cursor) || (this.selected === null && this.sources().includes(this.cursor));
    this.status.value = `Case ${this.cursor + 1} : ${content}${playable ? ', jouable' : ''}.`;
  }

  private verdict({ winner }: Result): string {
    if (winner === null) return 'Partie nulle';
    if (this.computer === null) return `Les ${sideName(winner)} gagnent`;
    return winner === this.computer ? 'L’ordinateur gagne' : 'Tu gagnes';
  }

  private describeOutcome(result: Result): Outcome {
    const verdict = this.verdict(result);
    if (result.winner === null) return { result: 'draw', message: `${verdict} : ${DRAW_REASONS[result.reason]}.` };
    const loser: Side = result.winner === WHITE ? BLACK : WHITE;
    if (this.computer === null) {
      const why = result.reason === 'captured' ? 'n’ont plus de pièce' : 'ne peuvent plus jouer';
      return { result: 'finished', message: `${verdict} : les ${sideName(loser)} ${why}.` };
    }
    if (loser === this.computer) {
      const why = result.reason === 'captured' ? 'n’a plus de pièce' : 'ne peut plus jouer';
      return { result: 'won', message: `${verdict} : l’ordinateur ${why}.` };
    }
    const why = result.reason === 'captured' ? 'tu n’as plus de pièce' : 'tu ne peux plus jouer';
    return { result: 'lost', message: `${verdict} : ${why}.` };
  }

  private bar(side: Side): PlayerBar {
    const { men, kings } = countPieces(this.state.board, side === WHITE ? BLACK : WHITE);
    return { side, captures: 20 - men - kings };
  }
}
