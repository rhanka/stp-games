/** One round of chess: input, timing and sentences. The rules are in rules.ts, the drawing in view.ts. */
import { type Signal, signal } from '@preact/signals';
import type { Action, Chapter, GameContext, GameInstance, GameView, InputEvent, Outcome, Renderer, Renderer3D } from '../../core/contract';
import type { BoardEvent, BoardListener } from '../../gl3d/board/events';
import { travelTime } from '../../gl3d/board/playback';
import { soundsOf } from '../../gl3d/board/sounds';
import { eventsOfMove, eventsOfTakeBack } from './events';
import {
  LESSON_BUTTONS, PROMOTION_PANEL, TAKE_BACK_BUTTON,
  inside, promotionAt, squareAt,
} from './layout';
import { readRound, writeRound } from './kept';
import {
  BLACK, KING, PROMOTIONS, ROOK, WHITE, Match, castlingRook, isCastle, moveTo, squareFrom,
  type Move, type PlayedMove, type Side,
} from './rules';
import type { CreateSchool } from './parts/apprendre';
import type { School } from './school';
import { RUNGS, Search, type Level } from './search';
import {
  describeCastling, describeEnding, describeHint, describeRefusal, describeSelection, describeTurn, pieceName,
} from './sentences';
import { texts } from './texts';
import { drawDrag, drawFlat, drawOver, type Scene } from './view';
import { createView3D, type Skin, type View3D } from './view3d';

/** Seconds. */
const MOVE_TIME = 0.2;
const END_TIME = 0.9;
const MARK_TIME = 0.15;
/** The computer answers between these two numbers of steps (1/60 s each), so always within 300 ms. */
const MIN_THINKING_STEPS = 14;
export const MAX_THINKING_STEPS = 17;
/** Positions visited per step: under 1 ms on a desktop computer, a few milliseconds on a phone. */
export const POSITIONS_PER_STEP = 3000;
/** Steps that a lesson takes for the help of a long mate, a third of a second: a mate with two rooks needs no more. */
const HELP_STEPS = 20;
/** A finger that moves further than this drags the piece. */
const DRAG_DISTANCE = 7;

interface Press {
  x: number;
  y: number;
  /** Square of the player's own piece under the finger, or -1. */
  piece: number;
  /** Button of the scene under it, or -1. */
  button: number;
  wasSelected: boolean;
  /** The selected king can castle with this rook: a tap does it, sliding away takes the rook instead. */
  castles: boolean;
  /** It may still become a turn of the 3D view: nothing answers before the finger is lifted. */
  open: boolean;
  /** It began before the board was given to the other player: nothing until it is down again. */
  late: boolean;
}

export class ChessGame implements GameInstance, Scene {
  readonly status = signal('');
  readonly score = signal<number | null>(null);
  readonly outcome = signal<Outcome | null>(null);
  readonly turn = signal<0 | 1>(0);
  /** The round so far, from its first move on: kept.ts. A lesson has its own store. */
  readonly saves = signal('');
  readonly tokens: Skin['tokens'];
  readonly robot: 0 | 1 | undefined;

  readonly match: Match;
  bottom: Side;
  selected = -1;
  targets: Move[] = [];
  focus: { square: number; onButton: boolean; /** Which one, in a lesson. */ button?: number } | null = null;
  hover = -1;
  drag: { square: number; x: number; y: number } | null = null;
  animation: { played: PlayedMove; progress: number } | null = null;
  /** Square touched where nothing can start. Its mark stays as long as the sentence that says what to do. */
  mark: { square: number; progress: number } | null = null;
  /** `index` is the marked choice, or -1 when neither the keyboard nor a finger is on one. */
  promotion: { moves: Move[]; index: number } | null = null;
  /** Told of everything that happens: the 3D view, a sound, a test. */
  readonly listeners = new Set<BoardListener>();
  readonly view: GameView;
  /** In the mode that teaches. The lesson then has the place of the buttons and of the message. */
  readonly school: School | null;
  readonly chapter?: Signal<Chapter>;
  /** What a lesson says is written over the board, as long as it lasts. */
  readonly written?: Signal<boolean>;

  /** Side of the only human player, or null when two players share the device. */
  private readonly human: Side | null;
  private level: Level;
  private readonly turnsBoard: boolean;
  private readonly random: () => number;
  private lastFocus: number;
  private press: Press | null = null;
  /** Told by the last frame. Only the clock of the game depends on it, never the rules. */
  private reducedMotion = false;
  private search: Search | null = null;
  private thinkingSteps = 0;
  private endTime = 0;
  private readonly solid: View3D;

  constructor(ctx: GameContext, fen?: string) {
    const { mode, niveau, camp, plateau, vue, camera, lecon } = ctx.options;
    this.match = new Match(fen);
    this.random = () => ctx.random();
    this.level = Number(niveau);
    if (mode === 'apprendre') this.human = WHITE;
    else if (mode === 'duo') this.human = null;
    else if (camp === 'hasard') this.human = ctx.random() < 0.5 ? WHITE : BLACK;
    else this.human = camp === 'noirs' ? BLACK : WHITE;
    // Before anything looks at the position.
    const kept = ctx.prepared && mode !== 'apprendre' ? readRound(this.match, ctx.prepared, mode === 'duo') : undefined;
    if (kept !== undefined && kept !== 'other') this.human = kept;
    this.robot = this.human === null ? undefined : this.human === WHITE ? 1 : 0;
    this.turnsBoard = this.human === null && plateau === 'tourne';
    this.bottom = this.human ?? (this.turnsBoard ? this.match.turn : WHITE);
    this.lastFocus = squareFrom(this.bottom === WHITE ? 'e2' : 'e7');
    const skin = ctx.skin as Skin | undefined;
    this.tokens = skin?.tokens;
    const solid = createView3D(this, camera !== 'haut', skin);
    this.solid = solid;
    if (vue !== '3d') solid.camera.show('2d', true);
    this.view = {
      shown: solid.camera.shown,
      moved: solid.camera.moved,
      turn: (event) => {
        // What the finger held goes home. A change of view or two fingers never play a move.
        if (event.phase === 'down') this.forgetTouch();
        solid.camera.turn(event);
      },
      show: (view) => {
        this.forgetTouch();
        solid.camera.show(view, true);
      },
    };
    this.listeners.add((events) => solid.show(events));
    if (ctx.sound) this.listeners.add(soundsOf(ctx.sound, 8, (distance) => (this.reducedMotion ? 0 : this.in3D ? travelTime(distance) : MOVE_TIME)));
    this.school = mode === 'apprendre' ? this.createSchool(ctx.part as CreateSchool, lecon) : null;
    if (this.school) {
      this.level = RUNGS;
      this.written = signal(true);
      this.school.open();
      this.chapter = signal(this.school.chapter);
    }
    this.announce();
    // What cannot be read stays on the device until the first move of the new round.
    if (ctx.prepared && mode !== 'apprendre' && kept === undefined) this.status.value = texts.damaged;
    this.startThinking();
  }

  private createSchool(create: CreateSchool, lesson: string): School {
    const { match } = this;
    return create({
      match,
      set: (fen) => {
        match.restart(fen);
        this.search = null;
        this.animation = null;
        this.clearSelection();
        this.solid.restart();
      },
      show: (move) => this.play(move),
      undo: () => this.takeBack(),
      reply: () => this.startThinking(),
      seek: () => {
        const search = new Search(match, this.level, () => 0);
        let steps = 0;
        return () => (search.run(POSITIONS_PER_STEP) || ++steps >= HELP_STEPS ? search.best : 0);
      },
      leave: (message) => {
        this.solid.camera.endChange();
        this.outcome.value = { result: 'finished', message };
      },
    }, lesson);
  }

  get canTakeBack(): boolean {
    const { history, ending } = this.match;
    return !ending && history.some(({ piece }) => this.human === null || Math.sign(piece) === this.human);
  }

  get showsHelp(): boolean {
    return !this.school && this.match.history.length <= (this.human === BLACK ? 1 : 0);
  }

  private get in3D(): boolean {
    return this.solid.camera.shown.peek() !== '2d';
  }

  get held(): boolean {
    return this.press !== null;
  }

  // Input ------------------------------------------------------------------------------------------------------------

  input(event: InputEvent): void {
    // The board turns even while the end of the round is shown.
    if (this.solid.input(event, this.isKept, this.isOffButtons)) {
      this.forgetTouch();
      return;
    }
    if (this.match.ending && !this.school) return;
    if (this.outcome.peek()) return;
    if (event.type === 'action') {
      if (event.phase === 'down') this.handleAction(event.action);
    } else if (event.type === 'pointer') {
      this.handlePointer(event.phase, event.x, event.y);
    }
    // Swipes are ignored: the same gesture already drags a piece.
  }

  private get canPlay(): boolean {
    // A board about to turn round must not receive a move aimed at its previous layout. The 3D view shows the move for
    // longer, but it answers with the square that is seen: it does not wait more than the 2D one.
    if (this.animation && this.animation.progress < 1 && this.turnsBoard) return false;
    if (this.school && this.school.phase !== 'try') return false;
    return !this.match.ending && (this.human === null || this.match.turn === this.human);
  }

  private isOwnPiece(square: number): boolean {
    return square >= 0 && this.match.position.board[square] * this.match.turn > 0;
  }

  private isTarget(square: number): boolean {
    return this.targets.some((move) => moveTo(move) === square);
  }

  /** Castling of the selected king with the rook on this square. */
  private castlingWith(square: number): Move | undefined {
    return this.targets.find((move) => castlingRook(move)?.from === square);
  }

  /** The king is selected, and this square holds a rook of its side. */
  private joinsKingAndRook(square: number): boolean {
    const { board } = this.match.position;
    const { turn } = this.match;
    return this.selected >= 0 && square >= 0 && board[this.selected] === KING * turn && board[square] === ROOK * turn;
  }

  /** A drag that starts here means something else than a turn of the view: any piece of the player, or a marked square. */
  private readonly isKept = (square: number): boolean =>
    this.isTarget(square) || this.match.position.board[square] * (this.human ?? this.match.turn) > 0;

  private readonly isOffButtons = (x: number, y: number): boolean => !this.promotion && this.buttonAt(x, y) < 0;

  /** A button of the scene at this point, or -1. */
  private buttonAt(x: number, y: number): number {
    return this.school ? LESSON_BUTTONS.findIndex((box, index) => this.school!.buttons[index] && inside(box, x, y)) : inside(TAKE_BACK_BUTTON, x, y) ? 0 : -1;
  }

  private pressButton(index: number): void {
    if (!this.school) {
      this.takeBack();
      return;
    }
    this.cutAnimation();
    this.clearSelection();
    this.school.press(index);
    this.follow();
  }

  /** After anything that a lesson has changed. The keyboard goes where the pupil needs it next. */
  private follow(): void {
    const { school, focus } = this;
    if (!school) return;
    this.chapter!.value = school.chapter;
    if (focus) {
      if (school.phase === 'try' || school.phase === 'wait') focus.onButton = false;
      else [focus.onButton, focus.button] = [true, 1];
    }
    this.announce();
  }

  /** The finger turns the view, or lost its touch: a piece in hand goes back, and stays selected. */
  private forgetTouch(): void {
    this.press = null;
    this.drag = null;
    this.hover = -1;
    if (this.promotion && !this.focus) this.promotion.index = -1;
  }

  private squareUnder(x: number, y: number, dragging = false): number {
    const isUseful = (square: number) => this.isTarget(square) || this.isOwnPiece(square);
    return this.in3D ? this.solid.squareAt(x, y, isUseful, dragging) : squareAt(x, y, this.bottom, isUseful);
  }

  /**
   * The square of a touch that goes on. In 3D, a near square can answer for a piece, and the squares where it goes show up as
   * soon as it is chosen, perhaps under the finger: until that finger is lifted, it means the piece, and plays nothing.
   */
  private squareHeld(press: Press, x: number, y: number): number {
    const chooses = this.in3D && !this.drag && press.piece >= 0 && press.piece === this.selected && !press.wasSelected;
    return chooses ? press.piece : this.squareUnder(x, y, this.drag !== null);
  }

  private handlePointer(phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void {
    if (phase === 'down') {
      this.focus = null;
      const button = this.buttonAt(x, y);
      this.press = { x, y, button, piece: -1, wasSelected: false, castles: false, open: false, late: false };
      this.markPromotion(x, y);
      if (this.promotion || button >= 0) return;
      if (!this.canPlay) {
        // With reduced motion nothing is seen moving, and the table has not turned: what is under the finger is what it touched.
        this.press.late = !(this.in3D && this.reducedMotion);
        return;
      }
      if (this.in3D && this.solid.isOpen(x, y, this.isKept)) {
        this.press.open = true;
        this.hover = this.squareUnder(x, y);
        return;
      }
      this.cutAnimation();
      this.clearMark();
      const square = this.squareUnder(x, y);
      this.hover = square;
      if (this.isOwnPiece(square)) {
        this.press.piece = square;
        this.press.wasSelected = this.selected === square;
        this.press.castles = this.castlingWith(square) !== undefined;
        if (!this.press.wasSelected && !this.press.castles) this.select(square);
      } else if (this.selected < 0) {
        this.showMark(square);
      }
      return;
    }
    const { press } = this;
    if (!press) return; // hovering mouse
    if (phase === 'move') {
      this.markPromotion(x, y);
      if (press.open || press.late) return;
      if (this.promotion || !this.canPlay) return;
      const far = Math.hypot(x - press.x, y - press.y) > DRAG_DISTANCE;
      if (press.castles && far && this.squareUnder(x, y) !== press.piece) {
        press.castles = false;
        this.select(press.piece);
      }
      if (press.piece >= 0 && press.piece === this.selected) {
        if (this.drag || far) this.drag = { square: press.piece, x, y };
      }
      this.hover = this.squareHeld(press, x, y);
      return;
    }
    const dragged = this.drag !== null;
    const square = phase === 'up' && !this.promotion && this.canPlay ? this.squareHeld(press, x, y) : -1;
    this.press = null;
    this.drag = null;
    this.hover = -1;
    if (this.promotion) this.promotion.index = -1;
    if (phase === 'up') this.release(press, x, y, square, dragged);
  }

  /** Marks the promotion choice under the finger: the choice is made on release. */
  private markPromotion(x: number, y: number): void {
    if (this.promotion) this.promotion.index = promotionAt(x, y);
  }

  private release(press: Press, x: number, y: number, square: number, dragged: boolean): void {
    if (press.late) return;
    if (press.button >= 0) {
      // Sliding off the button gives up, as with any button.
      if (this.buttonAt(x, y) === press.button) this.pressButton(press.button);
      return;
    }
    if (this.promotion) {
      const index = promotionAt(x, y);
      if (index >= 0) this.choosePromotion(index);
      else if (!inside(PROMOTION_PANEL, x, y) && !inside(PROMOTION_PANEL, press.x, press.y)) this.deselect();
      return;
    }
    if (!this.canPlay) return;
    if (press.open) {
      this.cutAnimation();
      this.clearMark();
      if (this.selected < 0) this.showMark(square);
      else this.deselect();
      return;
    }
    const castling = this.castlingWith(square);
    if (castling !== undefined) this.play(castling, dragged ? square : -1);
    else if (this.isTarget(square)) this.playTo(square, dragged);
    else if (dragged && !this.joinsKingAndRook(square)) return; // the piece goes back and stays selected
    else if (this.isOwnPiece(square)) {
      if (square !== this.selected) this.select(square);
      else if (press.wasSelected) this.deselect();
    } else this.deselect();
  }

  private handleAction(action: Action): void {
    if (this.drag) return;
    this.clearMark();
    if (action === 'secondary') {
      // Also the right mouse button, which needs no cursor.
      this.deselect();
      return;
    }
    if (!this.focus || this.promotion?.index === -1) {
      // The first key only shows the cursor, so that nothing is played from an unseen place.
      this.focus ??= { square: this.lastFocus, onButton: false };
      if (this.promotion) this.promotion.index = 0;
      else if (this.school) {
        this.follow();
        this.sayFocus();
      }
      return;
    }
    if (this.promotion) {
      this.handlePromotionAction(action, this.promotion);
      return;
    }
    const { focus } = this;
    if (action === 'primary') {
      if (focus.onButton) this.pressButton(focus.button ?? 0);
      else this.activate(focus.square);
    } else if (focus.onButton) {
      if (action === 'up') focus.onButton = false;
      else if (this.school && action !== 'down') focus.button = this.nextButton(focus.button ?? 1);
      this.sayFocus();
    } else {
      const { columns, rows } = this.solid.step(action === 'right' ? 1 : action === 'left' ? -1 : 0, action === 'down' ? 1 : action === 'up' ? -1 : 0);
      const row = (focus.square >> 3) + rows;
      const col = (focus.square & 7) + columns;
      if (row >= 0 && row < 8 && col >= 0 && col < 8) focus.square = row * 8 + col;
      else if (action === 'down') {
        focus.onButton = true; // the button is under the board, on the side of the player
        if (this.school) focus.button = this.nextButton(0);
      }
      this.lastFocus = focus.square;
      this.sayFocus();
    }
  }

  /** The other button of a lesson, or the only one that is there. */
  private nextButton(from: number): number {
    const { buttons } = this.school!;
    return buttons[1 - from] ? 1 - from : from;
  }

  /** In a lesson the message is written over the board: the status is free to say where the keys have gone. */
  private sayFocus(): void {
    const { school, focus } = this;
    if (school && focus) this.status.value = school.spokenAt(focus);
  }

  private handlePromotionAction(action: Action, promotion: { index: number }): void {
    const count = PROMOTIONS.length;
    if (action === 'primary') {
      this.choosePromotion(promotion.index);
    } else {
      promotion.index = (promotion.index + (action === 'right' || action === 'down' ? 1 : count - 1)) % count;
      this.status.value = texts.promotion(pieceName(PROMOTIONS[promotion.index]));
    }
  }

  private activate(square: number): void {
    if (!this.canPlay) return;
    this.cutAnimation();
    // The board may turn now: the cursor stays on the chosen square rather than at its place on the screen.
    if (this.focus) this.focus.square = square;
    this.lastFocus = square;
    const castling = this.castlingWith(square);
    if (castling !== undefined) this.play(castling);
    else if (this.isTarget(square)) this.playTo(square, false);
    else if (square !== this.selected && this.isOwnPiece(square)) this.select(square);
    else if (this.selected < 0) this.showMark(square);
    else this.deselect();
  }

  /** Answers a touch on an empty square or on a piece of the other side, while no piece is selected. */
  private showMark(square: number): void {
    if (square < 0 || (this.school && this.school.phase !== 'try')) return;
    this.mark = { square, progress: 0 };
    this.status.value = describeHint(this.match, this.human);
    if (this.school) this.school.aside = this.status.value;
    this.tell([{ type: 'refused', at: square }]);
  }

  private clearMark(): void {
    if (!this.mark) return;
    this.mark = null;
    this.announce();
  }

  private select(square: number): void {
    const { match } = this;
    const refusal = this.joinsKingAndRook(square) ? match.castlingRefusal(square) : null;
    this.mark = null;
    this.selected = square;
    this.targets = match.movesFrom(square);
    const count = new Set(this.targets.map(moveTo)).size;
    const rooks = this.targets.filter(isCastle).length;
    if (refusal) this.status.value = describeRefusal(refusal);
    else if (rooks) this.status.value = describeCastling(rooks);
    else this.status.value = describeSelection(match.position.board[square], square, count, match.check);
    if (this.school) this.school.aside = count ? '' : this.status.value;
  }

  private deselect(): void {
    if (this.selected < 0) return;
    this.clearSelection();
    this.announce();
  }

  private clearSelection(): void {
    this.mark = null;
    this.selected = -1;
    this.targets = [];
    this.promotion = null;
    this.drag = null;
    this.hover = -1;
  }

  // Moves ------------------------------------------------------------------------------------------------------------

  private tell(events: readonly BoardEvent[]): void {
    for (const listener of this.listeners) listener(events);
  }

  /** The player goes on: what is still moving goes straight to its place, and the board turns if it was about to. */
  private cutAnimation(): void {
    this.animation = null;
    this.solid.settle();
    this.turnBoard();
  }

  private playTo(square: number, dragged: boolean): void {
    const moves = this.targets.filter((move) => moveTo(move) === square);
    if (moves.length > 1) {
      this.promotion = { moves, index: this.focus ? 0 : -1 };
      this.status.value = texts.choosePromotion;
      return;
    }
    this.play(moves[0], dragged ? square : -1);
  }

  private choosePromotion(index: number): void {
    // The four moves are generated in the order of PROMOTIONS.
    if (this.promotion) this.play(this.promotion.moves[index]);
  }

  /** `dropped` is the square where a finger let the piece go, or -1. A king can be dropped on its rook. */
  private play(move: Move, dropped = -1): void {
    if (!this.match.play(move)) return;
    this.clearSelection();
    this.animation = dropped < 0 ? { played: this.match.last!, progress: 0 } : null;
    if (dropped >= 0) this.turnBoard();
    this.tell(eventsOfMove(this.match, dropped));
    if (this.school) {
      if (this.school.phase === 'try') this.school.played();
      else if (this.school.phase === 'wait') this.school.replied();
      this.follow();
      return;
    }
    this.announce();
    this.startThinking();
  }

  private takeBack(): void {
    if (!this.canTakeBack && !this.school) {
      this.mark = null;
      this.status.value = texts.nothingToTakeBack;
      return;
    }
    this.search = null;
    this.cutAnimation();
    this.clearSelection();
    do {
      const last = this.match.last!;
      this.match.takeBack();
      this.tell(eventsOfTakeBack(last));
    } while (this.human !== null && this.match.turn !== this.human);
    this.turnBoard();
    this.announce(true);
  }

  private turnBoard(): void {
    if (!this.turnsBoard || this.match.ending || this.bottom === this.match.turn) return;
    this.bottom = this.match.turn;
    // The cursor stays at the same place on the screen.
    this.lastFocus = 63 - this.lastFocus;
    if (this.focus) this.focus.square = 63 - this.focus.square;
  }

  private startThinking(): void {
    const { match } = this;
    if (this.human === null || match.ending || match.turn === this.human) return;
    this.search = new Search(match, this.level, this.random);
    this.thinkingSteps = 0;
  }

  private announce(tookBack = false): void {
    const { match, human } = this;
    const turn = match.turn === WHITE ? 0 : 1;
    // A finger that is still down was there for the turn before: nothing until it is down again.
    if (turn !== this.turn.peek()) this.forgetTouch();
    this.turn.value = turn;
    if (this.school) {
      this.school.aside = '';
      this.status.value = this.school.spoken;
      return;
    }
    if (match.history.length || this.saves.peek()) this.saves.value = writeRound(match, human);
    this.status.value = match.ending ? describeEnding(match.ending, match.turn, human) : describeTurn(match, human, tookBack);
  }

  // Loop -------------------------------------------------------------------------------------------------------------

  update(dt: number): void {
    const { reducedMotion } = this;
    // Nothing is seen moving: nothing to wait for either.
    if (reducedMotion) this.solid.settle();
    this.solid.update(dt, reducedMotion);
    if (this.mark) this.mark.progress = Math.min(1, this.mark.progress + dt / MARK_TIME);
    if (this.animation) {
      this.animation.progress = reducedMotion ? 1 : this.animation.progress + dt / MOVE_TIME;
      if (this.animation.progress >= 1 && !this.solid.busy) {
        this.animation = null;
        const { bottom } = this;
        this.turnBoard();
        // The finger is no longer over what it has touched. In 3D, the table waits for it to leave: it is still held, and does nothing.
        if (this.bottom !== bottom && !(this.in3D && reducedMotion)) {
          const { press } = this;
          this.forgetTouch();
          if (press && this.in3D) this.press = { ...press, late: true };
        }
      }
    }
    if (this.school) {
      if (this.search) this.think(this.search);
      else if (this.school.update(dt)) this.announce();
    } else if (this.match.ending) {
      this.endTime += dt;
      if (reducedMotion || (this.endTime >= END_TIME && !this.solid.busy)) this.finish();
    } else if (this.search) {
      this.think(this.search);
    }
  }

  private think(search: Search): void {
    this.thinkingSteps++;
    search.run(POSITIONS_PER_STEP);
    if (this.thinkingSteps >= MAX_THINKING_STEPS || (search.done && this.thinkingSteps >= MIN_THINKING_STEPS)) {
      this.search = null;
      this.play(search.best);
    }
  }

  private finish(): void {
    const { ending, turn } = this.match;
    if (!ending || this.outcome.value) return;
    // Nothing moves any more after the outcome.
    this.solid.camera.endChange();
    const message = describeEnding(ending, turn, this.human);
    if (ending !== 'checkmate') this.outcome.value = { result: 'draw', message };
    else if (this.human === null) this.outcome.value = { result: 'finished', message };
    else this.outcome.value = { result: turn === this.human ? 'lost' : 'won', message };
  }

  /** While the view changes, the 2D board appears over the scene. */
  render(r: Renderer): void {
    this.reducedMotion = r.reducedMotion;
    const { ink } = this.solid.camera;
    this.solid.drawOver(r);
    if (ink > 0) {
      if (ink < 1) r.opacity(ink);
      drawFlat(r, this);
      if (ink < 1) r.opacity(1);
    }
    drawOver(r, this, 1 - ink);
    if (ink === 1) drawDrag(r, this);
  }

  render3d(r3: Renderer3D): void {
    this.reducedMotion = r3.reducedMotion;
    this.solid.draw(r3);
  }

  dispose(): void {
    this.search = null;
    this.press = null;
    this.listeners.clear();
  }
}
