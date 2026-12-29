/** One round of any game of the family: input, turns, computer, hint, taking back, messages. */
import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameShape, GameView, InputEvent, Outcome, Rect, Renderer, Renderer3D } from '../core/contract';
import type { BoardEvent } from '../gl3d/board/events';
import { createPlayback, travelTime } from '../gl3d/board/playback';
import { isSettled } from '../gl3d/board/seat';
import { soundsOf } from '../gl3d/board/sounds';
import { DISC } from './pieces';
import { type Strength, Thinker } from './search';
import { texts } from './texts';
import type { BoardGame, End, LevelName, Position, Rival, Side, SideTexts, Step } from './types';
import { type ButtonName, type Place, type Scene, buttonAt, centreOf, drawAround, drawFlat, layoutOf, outlineOf, placeOf } from './view';
import { createView3D } from './view3d';

/** The computer never answers at once, so that the player sees the turn change. */
const LEAST_THINKING = 0.35;
/** With something to read first, it leaves the time to do so. */
const READING = 2.5;
/** Positions examined in one fixed step of 1/60 s. */
export const NODES_PER_STEP = 600;
/** Positions examined for a hint, at most: less than a second at 60 steps a second, about two on a tablet that is slower. */
const HINT_NODES = 30_000;
const END_HOLD = 1;
/** Seconds until a place that goes away has left: a round does not end before. */
const LEAVING = 2;
/** The place that the computer sinks waits for its piece to land. */
const SINKS_AFTER = 0.5;
/** Half of the smallest comfortable touch target, in logical units. */
const REACH = 24;
/** Beyond the outer cells, a touch still counts for them this far. */
const OUTSIDE = 34;
const NONE: readonly number[] = [];

const wayOf = (steps: readonly Step[]) => steps.map(({ cell }) => cell).join('-');
const moveOf = (position: Position, text: string) => position.moves().find((move) => wayOf(position.steps(move)) === text);

/** A round from the moves of `text`: the cells of each move joined by '-', the moves apart by spaces. */
export function replay<P extends Position>(position: P, text: string): number[] {
  return text.split(' ').filter(Boolean).map((cells) => {
    const move = moveOf(position, cells);
    if (move === undefined) throw new Error(`No move ${cells} in ${text}`);
    position.play(move);
    return move;
  });
}

interface Choice { readonly move: number; readonly steps: readonly Step[] }

/** How strong the computer is on this side. */
export const strengthOf = ({ levels }: Pick<BoardGame, 'levels'>, level: LevelName, side: Side): Strength => {
  const strength = levels[level];
  return 'depth' in strength ? strength : strength[side];
};

export class BoardRound implements GameInstance {
  readonly status = signal('');
  /** A refusal is said in full to the screen readers, and shortly on the paper. */
  readonly written = signal(false);
  readonly hint = signal('');
  readonly score = signal<number | null>(null);
  readonly outcome = signal<Outcome | null>(null);
  readonly turn = signal<Side>(0);
  readonly robot: Side | undefined;
  readonly view: GameView;

  private readonly rival: Rival | undefined;
  private readonly position: Position;
  private readonly history: number[] = [];
  /** The same moves, each one as the cells of its gestures. */
  private readonly said: string[] = [];
  /** The pieces as the player sees them: those of the position, with the gestures of a move that is not over. */
  private shown: number[];
  /** For places that go away: as for `TileLook`. A little below 0 while the piece of the computer is still on its way. */
  private gone: number[] = [];
  private choices: readonly Choice[] = [];
  private done: Step[] = [];
  /** Who started the last round against the computer: the other one starts the next, unless the option says who. */
  readonly progress;
  /** The moves so far, as `replay` reads them: a round that is left can go on later. */
  readonly saves = signal('');
  private end: End | null = null;
  private waited = 0;
  /** Seconds since a piece was taken. */
  private glad = Infinity;

  private thinker: { search: Thinker; time: number; hint: boolean } | null = null;
  private hinted: readonly Step[] = [];
  private notice = '';
  /** The last refusal, with the name of the place. */
  private refusal = '';
  private refusals = 0;
  /** What is said of a kept round that could not be read to its end, until the first gesture. */
  private repaired = '';
  /** What the side of the player has to do, until the first gesture. */
  private goal = '';
  private last: readonly number[] = NONE;

  private aimed: number | null = null;
  /** The place that was refused, marked until the next gesture. It is not where the keyboard is. */
  private refused: number | null = null;
  private focused: ButtonName | null = null;
  private pressed: { button: ButtonName | null; x: number; y: number; chose: boolean } | null = null;
  private reducedMotion = false;

  private readonly look;
  private shaped: Place;
  private readonly solid;
  private readonly playback;
  private readonly hear;
  private readonly touch = { x: 0, y: 0 };

  constructor(private readonly game: BoardGame, private readonly ctx: GameContext) {
    const { mode, debut, vue } = ctx.options;
    this.progress = signal(ctx.progress ?? '');
    const starts = debut === 'tour' ? (ctx.progress === 'toi' ? 'ordinateur' : 'toi') : debut;
    this.robot = mode === 'duo' ? undefined : starts === 'ordinateur' ? 0 : 1;
    this.rival = this.robot === undefined ? undefined : { level: ctx.options.niveau as LevelName, side: this.robot };
    this.position = game.start(this.rival);
    // For the tutorial: moves, then after `|` the first gestures of the next one.
    const [moves = '', begun = ''] = ctx.prepared?.split('|') ?? [];
    const kept = moves.split(' ').filter(Boolean);
    for (const text of kept) {
      // A round kept by an earlier release goes on from the last move that is still allowed.
      const move = moveOf(this.position, text);
      if (move === undefined || this.position.end()) break;
      this.position.play(move);
      this.history.push(move);
      this.said.push(text);
    }
    if (this.said.length < kept.length) this.repaired = this.said.length > 0 ? texts.earlier : texts.damaged;
    else if (this.robot !== undefined && !ctx.prepared) this.goal = game.texts.sides?.goals[this.robot === 0 ? 1 : 0] ?? '';
    this.saves.value = this.said.join(' ');
    this.shown = [...Array.from(this.position.board)];
    this.settleTiles(Infinity);
    this.look = game.piece ?? DISC;
    this.shaped = placeOf(game.size);
    this.playback = createPlayback(this.shown, game.size.columns, { jump: 0.9 });
    this.hear = ctx.sound && soundsOf(ctx.sound, game.size.columns, (distance) => (this.reducedMotion ? 0 : travelTime(distance)));
    this.solid = createView3D(game, this.look, this.shaped, () => this.scene());
    const { camera } = this.solid;
    if (vue === '2d') camera.show('2d', true);
    this.view = {
      shown: camera.shown,
      moved: camera.moved,
      // A change of view or two fingers never play a move.
      turn: (event) => {
        if (event.phase === 'down') this.letGo();
        camera.turn(event);
      },
      show: (view) => {
        this.letGo();
        camera.show(view, true);
      },
    };
    this.startTurn();
    for (const cell of begun.split('-').filter(Boolean)) this.choose(Number(cell));
  }

  // Rules --------------------------------------------------------------------------------------------------------

  private startTurn(): void {
    const { position } = this;
    this.done = [];
    this.hinted = [];
    this.turn.value = position.turn;
    this.end = position.end();
    this.waited = 0;
    this.choices = this.end ? [] : position.moves().map((move) => ({ move, steps: position.steps(move) }));
    this.thinker = null;
    if (!this.end && position.turn === this.robot) this.think(false);
    // A finger that is still down was there for the turn before.
    this.letGo();
    this.tell();
  }

  private think(hint: boolean): void {
    const copy = this.game.start(this.rival);
    // The search changes its position, and the views read this one.
    for (const move of this.history) copy.play(move);
    const level = strengthOf(this.game, hint ? 'difficile' : (this.ctx.options.niveau as LevelName), this.position.turn);
    const strength = hint ? { ...level, spread: 0, slip: 0, nodes: Math.min(level.nodes, HINT_NODES) } : level;
    const known = this.done.length === 0 ? (this.game.opening?.(copy, this.ctx.random) ?? null) : null;
    const among = known !== null ? [known] : this.done.length > 0 ? this.matching().map(({ move }) => move) : undefined;
    this.thinker = { search: new Thinker(copy, strength, this.ctx.random, among), time: 0, hint };
  }

  /** The moves that begin with what is done. */
  private matching(): readonly Choice[] {
    return this.choices.filter(({ steps }) => this.done.every((step, i) => steps[i].cell === step.cell));
  }

  /** What can be done now, by cell. */
  private next(at = this.done.length): Map<number, Step> {
    return new Map(this.matching().flatMap(({ steps }) => (steps.length > at ? [[steps[at].cell, steps[at]] as const] : [])));
  }

  /** The only piece that can move, before it is chosen: where it goes can be touched at once. */
  private alone(): Step | null {
    if (this.done.length > 0) return null;
    const [first, ...others] = this.next().values();
    return first?.does === 'lift' && others.length === 0 ? first : null;
  }

  private get ready(): boolean {
    return !this.end && this.position.turn !== this.robot;
  }

  /** A tap on a cell, or the main key. True when it did something. */
  private choose(cell: number): boolean {
    if (!this.ready) return false;
    const before = this.notice;
    this.notice = '';
    this.read();
    this.refused = null;
    // The hop was the one of the hint: the place to sink stays marked.
    this.hinted = this.hinted.some((step) => step.does === 'land' && step.cell === cell) ? this.hinted.filter(({ does }) => does === 'sink') : [];
    this.thinker = null;
    let step = this.next().get(cell);
    const alone = step ? null : this.alone();
    if (alone && this.next(1).has(cell)) {
      this.done = [alone];
      step = this.next().get(cell);
    }
    const [first] = this.done;
    if (!step && this.done.length === 1 && first.does === 'lift') {
      // Another piece instead, or none.
      this.done = [];
      if (cell === first.cell) {
        this.tell();
        return true;
      }
      step = this.next().get(cell);
      if (!step) this.done = [first];
    }
    if (!step) {
      const { columns } = this.game.size;
      this.notice = texts.notAt(Math.floor(cell / columns) + 1, (cell % columns) + 1);
      // A screen reader says only what changes: the same place refused again has one more space.
      if (this.notice === before) this.notice += ' ';
      this.refusal = this.notice;
      this.refusals++;
      this.refused = cell;
      this.send([{ type: 'refused', at: cell }]);
      this.tell();
      return false;
    }
    this.playback.settle();
    const events = this.make(step);
    const move = this.matching().find(({ steps }) => steps.length === this.done.length);
    if (move) this.commit(move, events);
    else {
      this.send(events);
      // Such as 'then-take', for the tutorial.
      this.ctx.did?.(`then-${[...this.next().values()][0].does}`);
      this.tell();
    }
    return true;
  }

  /** Makes one gesture on the pieces that are shown. */
  private make(step: Step): BoardEvent[] {
    const { shown } = this;
    const { does, cell } = step;
    const from = this.done.at(-1)?.cell ?? -1;
    this.done.push(step);
    if (does === 'place') {
      shown[cell] = this.position.turn + 1;
      return [{ type: 'placed', piece: shown[cell], at: cell }];
    }
    if (does === 'land') {
      const { columns } = this.game.size;
      const far = Math.max(Math.abs((cell % columns) - (from % columns)), Math.abs(Math.floor(cell / columns) - Math.floor(from / columns)));
      const piece = shown[from];
      shown[from] = 0;
      const { over } = step;
      // Read and clear `over` before writing `cell`, so landing on the taken piece reports it instead of the mover.
      const caught: BoardEvent | null = over === undefined ? null : { type: 'captured', piece: shown[over], at: over };
      if (over !== undefined) {
        shown[over] = 0;
        this.glad = 0;
      }
      shown[cell] = piece;
      const moved: BoardEvent = { type: 'moved', piece, from, to: cell, jumps: far > 1 };
      return caught ? [caught, moved] : [moved];
    }
    if (does === 'swap') {
      const piece = shown[cell];
      shown[cell] = this.position.turn + 1;
      return [{ type: 'turned', piece, into: shown[cell], at: cell }];
    }
    if (does === 'sink') {
      this.gone[cell] = this.position.turn === this.robot ? -SINKS_AFTER : Number.MIN_VALUE;
      return [{ type: 'captured', piece: 0, at: cell }];
    }
    if (does === 'take') {
      const piece = shown[cell];
      shown[cell] = 0;
      return [{ type: 'captured', piece, at: cell }];
    }
    return [];
  }

  private commit({ move, steps }: Choice, events: BoardEvent[]): void {
    const { position } = this;
    // The computer has answered: it is up to the player now.
    if (position.turn === this.robot) this.repaired = '';
    else for (const what of ['move', ...(this.game.achieves?.(position, move) ?? [])]) this.ctx.did?.(what);
    position.play(move);
    this.history.push(move);
    this.said.push(wayOf(steps));
    this.saves.value = this.said.join(' ');
    this.last = steps.filter(({ does }) => does !== 'lift' && does !== 'take' && does !== 'sink').slice(-1).map(({ cell }) => cell);
    const left = this.settleBoard();
    if (steps.some(({ does }) => does === 'take' || does === 'sink') || left.some(({ type }) => type === 'captured')) this.glad = 0;
    this.send([...events, ...left]);
    this.startTurn();
  }

  /** What the rules changed beyond the gestures: pieces that leave, enter or become others. */
  private settleBoard(): BoardEvent[] {
    const events = this.shown.flatMap((piece, at): BoardEvent[] => {
      const into = this.position.board[at];
      if (into === piece) return [];
      return [into === 0 ? { type: 'captured', piece, at } : piece === 0 ? { type: 'placed', piece: into, at } : { type: 'promoted', piece, into, at }];
    });
    this.shown = Array.from(this.position.board);
    this.settleTiles(Number.MIN_VALUE);
    return events;
  }

  /** The places that are there now. `gone`: for one that has left without a gesture. */
  private settleTiles(gone: number): void {
    const { tiles } = this.game;
    if (tiles) this.gone = this.shown.map((_, cell) => (tiles.stands(this.position, cell) ? 0 : this.gone[cell] || gone));
  }

  private get canUndo(): boolean {
    if (this.end) return false;
    // Against the computer, there must be a move of the player.
    return this.done.length > 0 || this.history.length > (this.robot === 0 ? 1 : 0);
  }

  private undo(): void {
    if (!this.canUndo) return;
    const { position } = this;
    const events: BoardEvent[] = [{ type: 'undone' }];
    const back = (steps: readonly Step[]) => {
      const way = steps.filter(({ does }) => does === 'lift' || does === 'land');
      if (way.length < 2) return;
      const [from, to] = [way.at(-1)!.cell, way[0].cell];
      // Read each time: a turn of the computer is two moves, and the first one changes the pieces that are shown.
      const { shown } = this;
      const piece = shown[from];
      shown[from] = 0;
      shown[to] = piece;
      events.push({ type: 'moved', piece, from, to, jumps: true });
    };
    if (this.done.length > 0) back(this.done);
    else {
      do {
        const move = this.history.pop()!;
        this.said.pop();
        position.undo();
        back(position.steps(move));
        events.push(...this.settleBoard());
      } while (position.turn === this.robot);
      this.last = NONE;
    }
    events.push(...this.settleBoard());
    // Nothing is left: a space, for an empty text would leave the former moves on the device.
    this.saves.value = this.said.join(' ') || ' ';
    this.notice = '';
    this.read();
    this.glad = Infinity;
    this.send(events);
    this.startTurn();
  }

  private send(events: readonly BoardEvent[]): void {
    this.playback.push(events);
    this.hear?.(events);
  }

  // Messages -----------------------------------------------------------------------------------------------------

  /** The first gesture: what was said at the start has been read. */
  private read(): void {
    this.repaired = '';
    this.goal = '';
  }

  private tell(): void {
    const message = this.message();
    // The page shows the short sentence alone. A touch closes the paper, and only a sentence that is not the same opens it again: one refusal in two has one more space.
    this.written.value = message === this.refusal;
    this.hint.value = this.written.value ? texts.notHere + ' '.repeat(this.refusals % 2) : '';
    this.status.value = message;
  }

  private message(): string {
    const { end, position } = this;
    if (end) return `${this.verdict(end)}.`;
    if (this.repaired || this.goal) return this.repaired || this.goal;
    if (this.thinker) return this.thinker.hint ? texts.searching : texts.thinking;
    if (this.notice) return this.notice;
    const what = this.game.ask(position, this.done);
    return this.robot === undefined ? texts.sideTurn(this.sides.names[position.turn], what) : texts.yourTurn(what);
  }

  private get sides(): Pick<SideTexts, 'names' | 'wins'> {
    return this.game.texts.sides ?? texts.sides;
  }

  private verdict({ winner }: End): string {
    if (winner === null) return texts.draw;
    if (this.robot === undefined) return this.sides.wins[winner];
    return winner === this.robot ? texts.computerWins : texts.youWin;
  }

  private finish(end: End): Outcome {
    const { winner, reason } = end;
    const result = winner === null ? 'draw' : this.robot === undefined ? 'finished' : winner === this.robot ? 'lost' : 'won';
    return { result, message: texts.because(this.verdict(end), this.game.texts.reasons[reason]) };
  }

  // Input --------------------------------------------------------------------------------------------------------

  private letGo(): void {
    if (this.pressed) this.aimed = null;
    this.refused = null;
    this.pressed = null;
  }

  private buttonAt(x: number, y: number): ButtonName | null {
    return buttonAt(this.shaped.buttons, x, y);
  }

  private get in3D(): boolean {
    return this.solid.camera.shown.peek() !== '2d';
  }

  /** The cell meant by a touch: the nearest one where something can be done, or else the one under the finger. */
  private cellAt(x: number, y: number): { cell: number; useful: boolean } | null {
    const { touch, game, shaped: { layout } } = this;
    if (!this.in3D) [touch.x, touch.y] = [x, y];
    else if (!this.solid.flatten(x, y, touch)) return null;
    const { columns, rows } = game.size;
    const nearer = (at: number, from: number, count: number) => {
      const inside = Math.min(from + (count - 1) * layout.cell, Math.max(from, at));
      return Math.abs(at - inside) <= OUTSIDE ? inside : at;
    };
    [touch.x, touch.y] = [nearer(touch.x, layout.x, columns), nearer(touch.y, layout.y, rows)];
    const next = this.alone() ? new Map([...this.next(), ...this.next(1)]) : this.next();
    const lifts = this.done.length === 1 && this.done[0].does === 'lift' ? new Set(this.choices.map(({ steps }) => steps[0].cell)) : null;
    let found: { cell: number; useful: boolean } | null = null;
    let shortest = Infinity;
    for (let cell = 0; cell < this.shown.length; cell++) {
      if (game.isCell && !game.isCell(cell)) continue;
      const at = centreOf(game.size, layout, cell);
      const away = Math.hypot(at.x - touch.x, at.y - touch.y);
      const useful = next.has(cell) || (lifts?.has(cell) ?? false);
      // Just outside a useful cell, a touch still counts for it.
      const rank = away - (useful ? layout.cell * 0.3 : 0);
      if (away > Math.max(REACH, layout.cell * 0.6) || rank >= shortest) continue;
      shortest = rank;
      found = { cell, useful };
    }
    return found;
  }

  private readonly isFree = (x: number, y: number): boolean =>
    !this.buttonAt(x, y) && !(this.ready && this.cellAt(x, y)?.useful);

  input(event: InputEvent): void {
    if (this.outcome.value) return;
    if (this.solid.input(event, this.isFree)) {
      this.letGo();
      return;
    }
    if ((this.repaired || this.goal) && (event.type === 'pointer' ? event.phase === 'down' : event.type === 'action' && event.phase === 'down')) {
      this.read();
      this.tell();
    }
    if (event.type === 'pointer') this.point(event.phase, event.x, event.y);
    else if (event.type === 'action' && event.phase === 'down') this.act(event.action);
  }

  private point(phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void {
    if (phase === 'cancel') {
      this.letGo();
      return;
    }
    if (phase === 'down') {
      this.focused = null;
      this.aimed = null;
      this.refused = null;
      const button = this.buttonAt(x, y);
      this.pressed = { button, x, y, chose: false };
      const under = button ? null : this.cellAt(x, y);
      if (!under?.useful) return;
      // The piece is chosen at once: the same finger can go on to where it goes.
      const first = this.done[0]?.cell !== under.cell && this.next().get(under.cell)?.does === 'lift';
      if (first || (this.done[0]?.does === 'lift' && !this.next().has(under.cell) && this.done[0].cell !== under.cell)) {
        this.choose(under.cell);
        if (this.pressed) this.pressed.chose = true;
      } else this.aimed = under.cell;
      return;
    }
    const { pressed } = this;
    if (!pressed) return;
    const under = pressed.button ? null : this.cellAt(x, y);
    if (phase === 'move') {
      if (!pressed.button) this.aimed = this.ready && under?.useful && under.cell !== this.done[0]?.cell ? under.cell : null;
      return;
    }
    this.pressed = null;
    this.aimed = null;
    if (pressed.button) {
      if (this.buttonAt(x, y) === pressed.button) this.push(pressed.button);
      return;
    }
    if (!under || (pressed.chose && under.cell === this.done[0]?.cell)) return;
    // A drag that ends where nothing can be done leaves the piece chosen.
    if (pressed.chose && !under.useful) return;
    this.choose(under.cell);
  }

  private push(button: ButtonName): void {
    if (button === 'undo') this.undo();
    else if (this.ready && !this.thinker) {
      this.notice = '';
      this.think(true);
      this.tell();
    }
  }

  private act(action: Action): void {
    this.refused = null;
    if (action === 'secondary') this.undo();
    else if (action === 'primary') {
      if (this.focused) this.push(this.focused);
      else if (this.aimed === null) this.aimed = this.firstCell();
      else {
        const { aimed } = this;
        this.choose(aimed);
        this.aimed = aimed;
      }
    } else {
      this.move(action === 'right' ? 1 : action === 'left' ? -1 : 0, action === 'down' ? 1 : action === 'up' ? -1 : 0);
    }
  }

  /** Where the keyboard begins: the place nearest to the middle where something can be done. */
  private firstCell(): number {
    const { columns, rows } = this.game.size;
    const away = (cell: number) => Math.hypot((cell % columns) - (columns - 1) / 2, Math.floor(cell / columns) - (rows - 1) / 2);
    const cells = this.next().size ? [...this.next().keys()] : [...this.shown.keys()].filter((cell) => this.game.isCell?.(cell) ?? true);
    return cells.reduce((a, b) => (away(b) < away(a) ? b : a));
  }

  /** An arrow goes to the nearest cell on that side of the screen, and from the front of the board to the buttons. */
  private move(across: number, down: number): void {
    if (this.focused) {
      if (down < 0) this.focused = null;
      else if (across) this.focused = this.shaped.buttons[across < 0 ? 0 : 1].name;
      if (!this.focused) this.aimed ??= this.firstCell();
      return;
    }
    if (this.aimed === null) {
      this.aimed = this.firstCell();
      return;
    }
    const { columns } = this.game.size;
    const step = this.solid.step(across, down);
    let nearest: number | null = null;
    let shortest = Infinity;
    for (let cell = 0; cell < this.shown.length; cell++) {
      if (this.game.isCell && !this.game.isCell(cell)) continue;
      const [right, near] = [(cell % columns) - (this.aimed % columns), Math.floor(cell / columns) - Math.floor(this.aimed / columns)];
      const along = right * step.columns + near * step.rows;
      const aside = Math.abs(right * step.rows) + Math.abs(near * step.columns);
      if (along <= 0 || aside > along) continue;
      const far = along + 3 * aside;
      if (far < shortest) [shortest, nearest] = [far, cell];
    }
    if (nearest !== null) this.aimed = nearest;
    else if (down > 0) {
      this.focused = 'undo';
      this.aimed = null;
    }
  }

  // Time and drawing ---------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (this.outcome.value) return;
    if (this.reducedMotion) this.playback.settle();
    else this.playback.update(dt);
    this.solid.update(dt, this.reducedMotion);
    this.glad += dt;
    for (let cell = 0; cell < this.gone.length; cell++) if (this.gone[cell] !== 0) this.gone[cell] = this.gone[cell] + dt || Number.MIN_VALUE;
    if (this.end) {
      this.waited += dt;
      const leaving = !this.reducedMotion && this.gone.some((gone) => gone !== 0 && gone < LEAVING);
      if (this.waited >= END_HOLD && !leaving && !this.playback.busy && isSettled(this.solid.camera, this.waited - END_HOLD)) {
        // A round that is left does not count.
        if (this.robot !== undefined) this.progress.value = this.robot === 0 ? 'ordinateur' : 'toi';
        this.outcome.value = this.finish(this.end);
      }
      return;
    }
    const { thinker } = this;
    if (!thinker) return;
    thinker.time += dt;
    if (!thinker.search.run(NODES_PER_STEP)) return;
    const choice = this.choices.find(({ move }) => move === thinker.search.choice)!;
    if (thinker.hint) {
      this.thinker = null;
      this.hinted = choice.steps.slice(this.done.length);
      this.notice = this.game.why?.(this.position, choice.move) || texts.hint;
      this.ctx.did?.('hint');
      this.tell();
    } else if (thinker.time >= (this.repaired || this.goal ? READING : LEAST_THINKING) && !this.playback.busy) {
      this.commit(choice, choice.steps.flatMap((step) => this.make(step)));
    }
  }

  private scene(): Scene {
    const { position, done, end } = this;
    const next = this.ready ? this.next() : new Map<number, Step>();
    const cells = (does: Step['does']) => [...next.values()].filter((step) => step.does === does).map(({ cell }) => cell);
    const lands = this.ready && this.alone() ? [...this.next(1).keys()] : cells('land');
    const aimedStep = this.aimed === null ? undefined : next.get(this.aimed);
    return {
      pieces: this.reducedMotion ? this.playback.settled : this.playback.pieces,
      names: this.robot === undefined ? this.sides.names : this.robot === 1 ? [texts.you, texts.computer] : [texts.computer, texts.you],
      plates: [this.game.plate(position, 0, done), this.game.plate(position, 1, done)],
      lit: end ? end.winner : position.turn,
      won: end !== null,
      last: this.last,
      decided: end?.cells ?? NONE,
      targets: lands.length > 0 ? lands : this.game.shows?.(position) ? cells('place') : NONE,
      victims: [
        ...cells('take'),
        ...[...next.values()].filter((step) => step.does === 'land' && step.over === step.cell).map(({ cell }) => cell),
        ...this.hinted.filter(({ does }) => does === 'sink').map(({ cell }) => cell),
      ],
      chosen: done.length === 1 && done[0].does === 'lift' ? done[0].cell : null,
      aimed: this.ready ? this.aimed ?? this.refused : null,
      held: aimedStep?.does === 'place' ? position.turn + 1 : 0,
      hinted: this.hinted.length > 0 ? this.hinted.filter(({ does }) => does !== 'sink').map(({ cell }) => cell) : cells('swap'),
      glad: this.glad,
      gone: this.gone,
      button: { focused: this.focused, pressed: this.pressed?.button ?? null, undo: this.canUndo, hint: this.ready && !this.thinker },
    };
  }

  /** While the view changes, the 2D board appears over the scene. */
  render(r: Renderer): void {
    ({ reducedMotion: this.reducedMotion } = r);
    const { ink } = this.solid.camera;
    const scene = this.scene();
    if (ink > 0) {
      if (ink < 1) r.opacity(ink);
      drawFlat(r, this.game, this.look, this.shaped.layout, scene, ink);
      if (ink < 1) r.opacity(1);
    }
    drawAround(r, this.shaped, scene, this.look);
    this.solid.drawOver(r, this.history.length === 0);
  }

  render3d(r3: Renderer3D): void {
    ({ reducedMotion: this.reducedMotion } = r3);
    this.solid.draw(r3);
  }

  target3d(target: Rect): Rect | null {
    // A tutorial target is a square of the old box (`areaOf`): carry it to the layout now shown, then see it in 3D.
    const { size } = this.game;
    const old = layoutOf(size);
    const { layout } = this.shaped;
    const centreX = target.x + target.width / 2;
    const centreY = target.y + target.height / 2;
    const onBoard =
      centreX >= old.x - old.cell / 2 &&
      centreX <= old.x + old.cell * (size.columns - 1) + old.cell / 2 &&
      centreY >= old.y - old.cell / 2 &&
      centreY <= old.y + old.cell * (size.rows - 1) + old.cell / 2;
    if (!onBoard) return target;
    const scale = layout.cell / old.cell;
    const mapped = {
      x: layout.x + (target.x - old.x) * scale,
      y: layout.y + (target.y - old.y) * scale,
      width: target.width * scale,
      height: target.height * scale,
    };
    return this.in3D ? this.solid.seen(mapped) : mapped;
  }

  /** The whole of a screen held flat, or the box of a phone. What was aimed at is somewhere else now. */
  fit(shape: GameShape): void {
    this.letGo();
    this.shaped = placeOf(this.game.size, shape);
    this.solid.fit(this.shaped, this.outcome.value !== null);
  }

  field(): readonly number[] {
    return this.in3D ? this.solid.outline() : outlineOf(this.game.size, this.shaped.layout);
  }

  /** Where a cell is seen now, for the tests. */
  centre(cell: number): { x: number; y: number } {
    return this.in3D ? this.solid.centre(cell) : centreOf(this.game.size, this.shaped.layout, cell);
  }

  dispose(): void {
    this.thinker = null;
  }
}
