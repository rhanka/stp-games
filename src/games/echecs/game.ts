/** One round of chess: input, timing and sentences. The rules are in rules.ts, the drawing in view.ts. */
import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, InputEvent, Outcome, Renderer } from '../../core/contract';
import {
  PROMOTION_PANEL, TAKE_BACK_BUTTON,
  inside, promotionTile, squareAt,
} from './layout';
import {
  BLACK, PROMOTIONS, WHITE, Match, moveTo, squareFrom,
  type Move, type PlayedMove, type Side,
} from './rules';
import { Search, type Level } from './search';
import { describeEnding, describeMove, describeSelection, promotionNames, sideName } from './texts';
import { drawScene, type Scene } from './view';

/** Seconds. */
const MOVE_TIME = 0.2;
const END_TIME = 0.9;
/** The computer answers between these two numbers of steps (1/60 s each), so always within 300 ms. */
const MIN_THINKING_STEPS = 14;
export const MAX_THINKING_STEPS = 17;
/** Positions visited per step: under 1 ms on a desktop computer, a few milliseconds on a phone. */
export const POSITIONS_PER_STEP = 3000;
/** A finger that moves further than this drags the piece. */
const DRAG_DISTANCE = 7;

interface Press {
  x: number;
  y: number;
  /** Square of the player's own piece under the finger, or -1. */
  piece: number;
  wasSelected: boolean;
}

export class ChessGame implements GameInstance, Scene {
  readonly status = signal('');
  readonly score = signal<number | null>(null);
  readonly outcome = signal<Outcome | null>(null);

  readonly match: Match;
  bottom: Side;
  selected = -1;
  targets: Move[] = [];
  focus: { square: number; onButton: boolean } | null = null;
  hover = -1;
  drag: { square: number; x: number; y: number } | null = null;
  animation: { played: PlayedMove; progress: number } | null = null;
  promotion: { moves: Move[]; index: number } | null = null;

  /** Side of the only human player, or null when two players share the device. */
  private readonly human: Side | null;
  private readonly level: Level;
  private readonly turnsBoard: boolean;
  private readonly random: () => number;
  private lastFocus: number;
  private press: Press | null = null;
  private search: Search | null = null;
  private thinkingSteps = 0;
  private endTime = 0;

  constructor(ctx: GameContext, fen?: string) {
    const { mode, niveau, camp, plateau } = ctx.options;
    this.match = new Match(fen);
    this.random = () => ctx.random();
    this.level = niveau as Level;
    if (mode === 'duo') this.human = null;
    else if (camp === 'hasard') this.human = ctx.random() < 0.5 ? WHITE : BLACK;
    else this.human = camp === 'noirs' ? BLACK : WHITE;
    this.turnsBoard = this.human === null && plateau === 'tourne';
    this.bottom = this.human ?? (this.turnsBoard ? this.match.turn : WHITE);
    this.lastFocus = squareFrom(this.bottom === WHITE ? 'e2' : 'e7');
    this.announce();
    this.startThinking();
  }

  playerName(side: Side): string {
    if (this.human === null) return sideName(side);
    return side === this.human ? 'Toi' : `Ordinateur (${this.level})`;
  }

  get canTakeBack(): boolean {
    const { history, ending } = this.match;
    return !ending && history.some(({ piece }) => this.human === null || Math.sign(piece) === this.human);
  }

  // Input ------------------------------------------------------------------------------------------------------------

  input(event: InputEvent): void {
    if (this.match.ending) return;
    if (event.type === 'action') {
      if (event.phase === 'down') this.handleAction(event.action);
    } else if (event.type === 'pointer') {
      this.handlePointer(event.phase, event.x, event.y);
    }
    // Swipes are ignored: the same gesture already drags a piece.
  }

  private get canPlay(): boolean {
    // A board about to turn round must not receive a move aimed at its previous layout.
    if (this.animation && this.turnsBoard) return false;
    return !this.match.ending && (this.human === null || this.match.turn === this.human);
  }

  private isOwnPiece(square: number): boolean {
    return square >= 0 && this.match.position.board[square] * this.match.turn > 0;
  }

  private isTarget(square: number): boolean {
    return this.targets.some((move) => moveTo(move) === square);
  }

  private squareUnder(x: number, y: number): number {
    return squareAt(x, y, this.bottom, (square) => this.isTarget(square) || this.isOwnPiece(square));
  }

  private handlePointer(phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void {
    if (phase === 'down') {
      this.focus = null;
      this.press = { x, y, piece: -1, wasSelected: false };
      if (this.promotion || !this.canPlay || inside(TAKE_BACK_BUTTON, x, y)) return;
      this.animation = null;
      const square = this.squareUnder(x, y);
      this.hover = square;
      if (this.isOwnPiece(square)) {
        this.press.piece = square;
        this.press.wasSelected = this.selected === square;
        if (!this.press.wasSelected) this.select(square);
      }
      return;
    }
    const { press } = this;
    if (!press) return; // hovering mouse
    if (phase === 'move') {
      if (this.promotion || !this.canPlay) return;
      if (press.piece >= 0 && press.piece === this.selected) {
        const far = Math.hypot(x - press.x, y - press.y) > DRAG_DISTANCE;
        if (this.drag || far) this.drag = { square: press.piece, x, y };
      }
      this.hover = this.squareUnder(x, y);
      return;
    }
    const dragged = this.drag !== null;
    this.press = null;
    this.drag = null;
    this.hover = -1;
    if (phase === 'up') this.release(press, x, y, dragged);
  }

  private release(press: Press, x: number, y: number, dragged: boolean): void {
    if (this.promotion) {
      const index = PROMOTIONS.findIndex((_, i) => inside(promotionTile(i), x, y) && inside(promotionTile(i), press.x, press.y));
      if (index >= 0) this.choosePromotion(index);
      else if (!inside(PROMOTION_PANEL, x, y) && !inside(PROMOTION_PANEL, press.x, press.y)) this.deselect();
      return;
    }
    if (!dragged && inside(TAKE_BACK_BUTTON, x, y) && inside(TAKE_BACK_BUTTON, press.x, press.y)) {
      this.takeBack();
      return;
    }
    if (!this.canPlay || inside(TAKE_BACK_BUTTON, press.x, press.y)) return;
    const square = this.squareUnder(x, y);
    if (this.isTarget(square)) this.playTo(square, dragged);
    else if (dragged) return; // the piece goes back and stays selected
    else if (this.isOwnPiece(square)) {
      if (square !== this.selected) this.select(square);
      else if (press.wasSelected) this.deselect();
    } else this.deselect();
  }

  private handleAction(action: Action): void {
    if (this.drag) return;
    if (!this.focus) {
      // The first key only shows the cursor, so that nothing is played from an unseen place.
      this.focus = { square: this.lastFocus, onButton: false };
      return;
    }
    if (this.promotion) {
      this.handlePromotionAction(action, this.promotion);
      return;
    }
    const { focus } = this;
    if (action === 'primary') {
      if (focus.onButton) this.takeBack();
      else this.activate(focus.square);
    } else if (action === 'secondary') {
      this.deselect();
    } else if (focus.onButton) {
      if (action === 'up') focus.onButton = false;
    } else {
      const shown = this.bottom === WHITE ? focus.square : 63 - focus.square;
      const row = (shown >> 3) + (action === 'down' ? 1 : action === 'up' ? -1 : 0);
      const col = (shown & 7) + (action === 'right' ? 1 : action === 'left' ? -1 : 0);
      if (row > 7) focus.onButton = true;
      else if (row >= 0 && col >= 0 && col < 8) focus.square = this.bottom === WHITE ? row * 8 + col : 63 - row * 8 - col;
      this.lastFocus = focus.square;
    }
  }

  private handlePromotionAction(action: Action, promotion: { index: number }): void {
    const count = PROMOTIONS.length;
    if (action === 'primary') {
      this.choosePromotion(promotion.index);
    } else if (action === 'secondary') {
      this.deselect();
    } else {
      promotion.index = (promotion.index + (action === 'right' || action === 'down' ? 1 : count - 1)) % count;
      this.status.value = `Promotion : ${promotionNames[promotion.index]}.`;
    }
  }

  private activate(square: number): void {
    if (!this.canPlay) return;
    this.animation = null;
    if (this.isTarget(square)) this.playTo(square, false);
    else if (square !== this.selected && this.isOwnPiece(square)) this.select(square);
    else this.deselect();
  }

  private select(square: number): void {
    const { match } = this;
    this.selected = square;
    this.targets = match.movesFrom(square);
    const count = new Set(this.targets.map(moveTo)).size;
    this.status.value = describeSelection(match.position.board[square], square, count, match.check);
  }

  private deselect(): void {
    if (this.selected < 0) return;
    this.clearSelection();
    this.announce();
  }

  private clearSelection(): void {
    this.selected = -1;
    this.targets = [];
    this.promotion = null;
    this.drag = null;
    this.hover = -1;
  }

  // Moves ------------------------------------------------------------------------------------------------------------

  private playTo(square: number, dragged: boolean): void {
    const moves = this.targets.filter((move) => moveTo(move) === square);
    if (moves.length > 1) {
      this.promotion = { moves, index: 0 };
      this.status.value = 'Promotion : choisis Dame, Tour, Fou ou Cavalier.';
      return;
    }
    this.play(moves[0], !dragged);
  }

  private choosePromotion(index: number): void {
    // The four moves are generated in the order of PROMOTIONS.
    if (this.promotion) this.play(this.promotion.moves[index], true);
  }

  private play(move: Move, animated: boolean): void {
    if (!this.match.play(move)) return;
    this.clearSelection();
    this.animation = animated ? { played: this.match.last!, progress: 0 } : null;
    if (!animated) this.turnBoard();
    this.announce();
    this.startThinking();
  }

  private takeBack(): void {
    if (!this.canTakeBack) return;
    this.search = null;
    this.animation = null;
    this.clearSelection();
    do this.match.takeBack();
    while (this.human !== null && this.match.turn !== this.human);
    this.turnBoard();
    this.announce('Coup repris. ');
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

  private announce(prefix = ''): void {
    const { match, human } = this;
    if (match.ending) {
      this.status.value = describeEnding(match.ending, match.turn, human);
      return;
    }
    let text = prefix;
    const { last } = match;
    if (last && !prefix) {
      const mover = Math.sign(last.piece) as Side;
      const who = human === null ? sideName(mover) : mover === human ? 'Toi' : 'Ordinateur';
      text = `${who} : ${describeMove(last)}. `;
    }
    if (match.check) text += 'Échec ! ';
    if (human === null) text += `Aux ${sideName(match.turn)} de jouer.`;
    else if (match.turn === human) text += last ? 'À toi de jouer.' : `À toi de jouer avec les ${sideName(human)}.`;
    else text += 'L’ordinateur réfléchit.';
    this.status.value = text;
  }

  // Loop -------------------------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (this.animation) {
      this.animation.progress += dt / MOVE_TIME;
      if (this.animation.progress >= 1) {
        this.animation = null;
        this.turnBoard();
      }
    }
    if (this.match.ending) {
      this.endTime += dt;
      if (this.endTime >= END_TIME) this.finish();
    } else if (this.search) {
      this.think(this.search);
    }
  }

  private think(search: Search): void {
    this.thinkingSteps++;
    search.run(POSITIONS_PER_STEP);
    if (this.thinkingSteps >= MAX_THINKING_STEPS || (search.done && this.thinkingSteps >= MIN_THINKING_STEPS)) {
      this.search = null;
      this.play(search.best, true);
    }
  }

  private finish(): void {
    const { ending, turn } = this.match;
    if (!ending || this.outcome.value) return;
    const message = describeEnding(ending, turn, this.human);
    if (ending !== 'checkmate') this.outcome.value = { result: 'draw', message };
    else if (this.human === null) this.outcome.value = { result: 'finished', message };
    else this.outcome.value = { result: turn === this.human ? 'lost' : 'won', message };
  }

  render(r: Renderer): void {
    drawScene(r, this);
  }

  dispose(): void {
    this.search = null;
    this.press = null;
  }
}
