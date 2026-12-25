/** Runs a lesson: which position, what is said and lit, which buttons. The board belongs to the game, the truth to facts.ts, the words to stories/school.ts. */
import type { Renderer } from '../../gl/types';
import type { Basis, Moment, Ref, Teachable, Told } from '../../core/teacher';
import { type Fact, type Goal, type Kind, fact, judge, material, moved, piece, place, reachOf, solve, targetsOf } from './facts';
import { LESSONS, LESSON_IDS, type LessonId, type Step } from './lessons';
import { BLACK, isCastle, moveFrom, moveTo, squareFrom, squareName, type Match, type Move } from './rules';
import { factText, pieceName, texts } from './stories/school';
import { drawArrow, drawLesson, drawLight } from './schoolView';
import type { Store } from './store';
import { lessonNames } from './sentences';
import type { Lesson } from './view';

export interface SchoolBoard {
  readonly match: Match;
  /** Shows another position, at once. */
  set(fen: string): void;
  /** Shows a move of the lesson. */
  show(move: Move): void;
  /** Takes the last move back. */
  undo(): void;
  /** The other side plays its best answer, then `replied` is called. */
  reply(): void;
  /** Starts the calculation of the best move, for a goal that is too far for the rules alone. Each call goes on for one frame: 0 until it is known. */
  seek(): () => Move;
  /** The pupil has had enough. */
  leave(message: string): void;
}

/** 'look': something is shown. 'try': the pupil plays. 'wait': the other side does. */
export type Phase = 'look' | 'try' | 'wait' | 'wrong' | 'right' | 'end';
type Act = 'next' | 'again' | 'hint' | 'retry' | 'restart' | 'lesson' | 'finish';
export interface SchoolButton { readonly label: string; readonly act: Act; readonly strong: boolean }

/** Seconds before a move of the lesson is played: the position is seen first. */
const BEFORE_MOVE = 0.7;
const MATE: Goal = { do: 'mate', moves: 1 };
/** Moves of the pupil in an exercise. */
export const movesOf = (goal: Goal): number => (goal.do === 'mate' ? goal.moves : goal.do === 'fork' ? 2 : 1);

export class School implements Teachable<Kind>, Lesson {
  readonly drawLight = drawLight;
  readonly drawArrow = drawArrow;
  phase: Phase = 'look';
  text = '';
  /** What cannot be done, until the next touch. */
  aside = '';
  lit: readonly number[] = [];
  arrow: { readonly from: number; readonly to: number } | null = null;
  id: LessonId;

  private at = 0;
  private left = 0;
  private before = 0;
  private told: Told = 0;
  private mistake: Fact | null = null;
  /** No help and no mistake since the exercise began. */
  private unaided = true;
  private readonly tally = { found: 0, count: 0 };
  private waited = 0;
  private toShow: Move = 0;
  private idea: { key: string; move: Move; aims: readonly Ref[]; basis: Basis } | null = null;
  /** A help that waits for the calculation. */
  private seeking: { readonly look: () => Move; readonly key: string; readonly told: Told; readonly quiet: boolean } | null = null;

  private readonly board: SchoolBoard;
  private readonly store: Store;

  constructor(board: SchoolBoard, store: Store, chosen: string | undefined) {
    this.board = board;
    this.store = store;
    this.id = LESSON_IDS.find((id) => id === chosen) ?? store.next();
  }

  /** To call once the board is ready. */
  open(id = this.id): void {
    this.id = id;
    this.tally.found = this.tally.count = 0;
    this.enter(this.store.lesson(id).at);
  }

  get step(): Step {
    return LESSONS[this.id][this.at];
  }
  get chapter() {
    return { name: lessonNames[this.id], count: `${this.at + 1}/${LESSONS[this.id].length}` };
  }
  /** On the left, then on the right. */
  get buttons(): readonly (SchoolButton | null)[] {
    const button = (label: string, act: Act, strong = false): SchoolButton => ({ label, act, strong });
    switch (this.phase) {
      case 'look': return [this.toShow || this.arrow || !this.board.match.last ? null : button(texts.again, 'again'), button(texts.goOn, 'next', true)];
      case 'right': return [null, button(texts.goOn, 'next', true)];
      case 'wrong': return [null, this.mistake?.kind === 'late' ? button(texts.restart, 'restart', true) : button(texts.retry, 'retry', true)];
      case 'end': return this.after ? [button(texts.finish, 'finish'), button(texts.nextLesson, 'lesson', true)] : [null, button(texts.finish, 'finish', true)];
      default: return [this.told < 3 ? button(texts.hints[this.told], 'hint') : null, this.board.match.last ? button(texts.restart, 'restart') : null];
    }
  }
  /** For the screen readers: what is lit is said too. */
  get spoken(): string {
    const { lit, arrow } = this;
    return this.text + (lit.length ? texts.lit([...lit].sort((a, b) => a - b).map(squareName)) : '') + (arrow ? texts.arrow(refOf(arrow)) : '');
  }

  drawOver(r: Renderer, focused: number): void {
    drawLesson(r, this, focused);
  }
  /** For the screen readers: where the keys have gone. */
  spokenAt({ square, onButton, button = 0 }: { square: number; onButton: boolean; button?: number }): string {
    const { position } = this.board.match;
    if (onButton) return texts.button(this.buttons[button]?.label ?? '');
    return texts.square(squareName(square), position.board[square] ? piece(position, square) : null, this.lit.includes(square));
  }

  private get after(): LessonId | undefined {
    return LESSON_IDS[LESSON_IDS.indexOf(this.id) + 1];
  }

  private enter(at: number): void {
    this.at = at;
    this.seeking = null;
    const { step, board } = this;
    board.set(step.fen);
    this.say(texts.steps[step.say]);
    this.mistake = null;
    this.toShow = 0;
    if (step.part === 'watch') {
      this.phase = 'look';
      this.waited = 0;
      this.toShow = step.move ? moveOf(board.match, step.move) : 0;
      if (!step.move) this.light(step.lit);
      return;
    }
    this.phase = 'try';
    this.unaided = step.part === 'alone';
    this.begin(step.goal);
    if (step.part === 'together') this.help(2, true);
  }

  private begin(goal: Goal): void {
    this.left = movesOf(goal);
    this.before = material(this.board.match.position);
    this.told = 0;
  }

  private say(text: string, lit: readonly number[] = [], arrow: School['arrow'] = null): void {
    [this.text, this.lit, this.arrow, this.aside] = [text, lit, arrow, ''];
  }

  private light(what = ''): void {
    const { match } = this.board;
    const { position } = match;
    const [word, square] = what.split(' ');
    if (word === 'reach') this.lit = reachOf(match, squareFrom(square));
    else if (word === 'guard') this.lit = around(match, false);
    else if (word === 'forks') this.lit = targetsOf(position, moveTo(match.last!.move));
    else this.lit = what ? what.split(' ').map(squareFrom) : [];
    this.text = this.text.replace('{n}', String(this.lit.length));
  }

  /** Once a frame. True when it has just shown something. */
  update(dt: number): boolean {
    if (this.seeking) return this.seek(this.seeking);
    if (!this.toShow || (this.waited += dt) < BEFORE_MOVE) return false;
    const move = this.toShow;
    this.toShow = 0;
    this.board.show(move);
    this.light(this.step.lit);
    return true;
  }

  press(index: number): void {
    const button = this.buttons[index];
    if (button) this[button.act]();
  }

  private next(): void {
    if (this.toShow) this.update(BEFORE_MOVE);
    const steps = LESSONS[this.id];
    this.store.keep(this.id, this.at + 1);
    if (this.at + 1 < steps.length) this.enter(this.at + 1);
    else {
      this.phase = 'end';
      const { found, count } = this.tally;
      this.say(count ? texts.unaided(found, count) : texts.over);
    }
  }
  private again(): void {
    this.enter(this.at);
  }
  private lesson(): void {
    this.open(this.after);
  }
  private finish(): void {
    this.board.leave(texts.over);
  }
  private restart(): void {
    this.enter(this.at);
    this.unaided = false;
  }
  private retry(): void {
    this.board.undo();
    this.mistake = null;
    this.phase = 'try';
    this.say(texts.steps[this.step.say]);
    if (this.told > 1) this.help(this.told, true);
  }
  private hint(): void {
    if (this.seeking) return;
    this.unaided = false;
    this.help((this.told + 1) as Told);
  }

  /** `quiet`: only the lights, the sentence stays that of the exercise. */
  private help(told: Told, quiet = false): void {
    const { step } = this;
    const idea = this.think();
    if (step.part === 'watch') return;
    if (idea === 'far') {
      this.seeking = { look: this.board.seek(), key: this.key, told, quiet };
      return;
    }
    if (!idea) {
      // Every move was looked at.
      this.told = 3;
      this.say(texts.lost);
      return;
    }
    this.told = told;
    const from = moveFrom(idea.move);
    const { aims } = idea;
    const say = (text: string, lit: readonly number[], arrow: School['arrow'] = null) => this.say(quiet ? this.text : text, lit, arrow);
    // The fork is made: what is left is to take.
    const text = factText(this.nextIdea!, step.goal.do === 'fork' && this.board.match.last ? 'take' : step.goal.do);
    if (told === 1) say(text, [from]);
    else if (told === 2) say(text, [...(quiet ? [from] : []), ...squaresOf(aims)]);
    else say(text, [], { from, to: moveTo(idea.move) });
  }

  /** What is worth a look for this goal: from the rules, never the answer itself. */
  private idealSquares(goal: Goal, aims: readonly Ref[]): Ref[] {
    const { match } = this.board;
    const { position, legal } = match;
    if (aims.length) return [...aims];
    if (goal.do === 'fork' || goal.do === 'take') return [...new Set(legal.map(moveTo))].filter((square) => position.board[square]).map((square) => piece(position, square));
    if (goal.do === 'mate') return around(match, true).map(place);
    return [piece(position, position.kingSquare(goal.do === 'check' ? BLACK : match.turn))];
  }

  private get key(): string {
    return this.board.match.position.toFen();
  }
  private seek({ look, key, told, quiet }: NonNullable<School['seeking']>): boolean {
    // The pupil has played in the meantime.
    if (this.phase !== 'try' || this.key !== key) {
      this.seeking = null;
      return false;
    }
    const move = look();
    if (!move) return false;
    this.seeking = null;
    this.idea = { key, move, aims: this.idealSquares(MATE, []), basis: 'search' };
    this.help(told, quiet);
    return true;
  }

  /** The next move, worked out once for each position. 'far': only the calculation can tell. */
  private think() {
    const { step, board } = this;
    const { match } = board;
    if (step.part === 'watch' || match.turn === BLACK || match.ending) return null;
    const { key } = this;
    if (this.idea?.key === key) return this.idea;
    const { goal } = step;
    const close = solve(match, goal, this.left - 1, this.before);
    // A mate that is further than the rules can look at is found by the calculation.
    if (!close) return (this.idea = null);
    if (close.verdict.result === 'on' && goal.do === 'mate' && goal.moves > 2) return 'far';
    const aims = this.idealSquares(goal, goal.do === 'fork' ? close.verdict.fact.refs.slice(1) : []);
    this.idea = { key, move: close.move, aims, basis: goal.do === 'mate' ? 'proof' : 'rule' };
    return this.idea;
  }
  /** The next idea, no further than what has been told. */
  private get nextIdea(): Fact | null {
    const idea = this.phase === 'try' && this.told ? this.think() : null;
    if (!idea || idea === 'far') return null;
    const mover = piece(this.board.match.position, moveFrom(idea.move));
    const [kind, refs] = ([['where', [mover]], ['aim', [mover, ...idea.aims]], ['move', [moved(idea.move), mover]]] as const)[this.told - 1];
    return fact(kind, refs, undefined, idea.basis, this.told);
  }

  /** The pupil has played. */
  played(): void {
    const { step, board } = this;
    if (step.part === 'watch') return;
    this.left--;
    const { result, fact: seen } = judge(board.match, step.goal, this.left, this.before);
    const said = factText(seen, step.goal.do);
    if (result === 'on') {
      this.phase = 'wait';
      this.say(said, squaresOf(seen.refs));
      board.reply();
    } else if (result === 'done') {
      this.phase = 'right';
      this.mistake = null;
      this.say(said, seen.kind === 'mate' ? around(board.match, false) : []);
      if (step.part === 'alone') {
        this.tally.count++;
        if (this.unaided) this.tally.found++;
      }
    } else {
      this.phase = 'wrong';
      this.unaided = false;
      this.mistake = seen;
      this.left++;
      const reply = seen.refs.find(({ kind }) => kind === 'move');
      this.say(said, squaresOf(seen.refs.filter(({ kind }) => kind !== 'move')), reply && { from: squareFrom(reply.id), to: squareFrom(reply.id.slice(2)) });
    }
  }

  /** The other side has played: the pupil goes on. */
  replied(): void {
    const { match } = this.board;
    this.phase = 'try';
    this.told = 0;
    const move = match.last!.move;
    // Castling is a move of the king: nothing else to say of it here.
    this.say(isCastle(move) ? this.text : texts.replied(piece(match.position, moveTo(move)), this.left));
  }

  moment(): Moment<Kind> {
    const { step, board: { match }, told, mistake, phase } = this;
    const state = this.key;
    return {
      key: `${this.id}/${this.at}/${phase}/${told}/${state}`,
      state,
      recent: match.history.slice(-6).map(({ move, piece: mover }) => ({ move: moved(move), piece: pieceName(mover) })),
      turn: phase === 'try' ? 'pupil' : phase === 'wait' ? 'other' : 'none',
      lesson: { id: this.id, step: this.at + 1, of: LESSONS[this.id].length, goal: step.part === 'watch' ? 'watch' : step.goal.do, told },
      said: this.spoken,
      mistake,
      next: this.nextIdea,
    };
  }
}

const refOf = ({ from, to }: { from: number; to: number }): Ref => ({ kind: 'move', id: squareName(from) + squareName(to) });
const squaresOf = (refs: readonly Ref[]): number[] => refs.map(({ kind, id }) => squareFrom(kind === 'piece' ? id.slice(1) : id));
const moveOf = (match: Match, name: string): Move => match.legal.find((move) => moved(move).id === name)!;

/** The squares beside the black king: those that White holds, or those that are still open to it. */
function around(match: Match, open: boolean): number[] {
  const { position } = match;
  const king = position.kingSquare(BLACK);
  const squares: number[] = [];
  for (let square = 0; square < 64; square++) {
    if (square === king || Math.abs((square >> 3) - (king >> 3)) > 1 || Math.abs((square & 7) - (king & 7)) > 1 || position.board[square] < 0) continue;
    // The king itself would not stop a line that goes through it.
    position.board[king] = 0;
    if (position.isAttacked(square, 1) !== open) squares.push(square);
    position.board[king] = -6;
  }
  return squares;
}
