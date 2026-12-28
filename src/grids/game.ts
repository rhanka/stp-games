/**
 * One grid of the family, from its opening to its last cell: touch, keys, undo, hint, path, both views. What the cells are, how they are
 * drawn and which deductions they allow come from the game: see `GridGame`.
 */
import { type GridEntry, profileStore } from '../core/storage';
import { computed, signal } from '@preact/signals';
import type { Action, Chapter, GameContext, GameCover, GameInstance, GameMeta, GameModule, GameShape, GameView, InputEvent, Outcome, Rect, TutorialStep } from '../core/contract';
import type { Words } from '../core/words';
import { Framed } from '../gl/framed';
import type { Renderer } from '../gl/types';
import { SceneRenderer } from '../gl3d/renderer';
import type { Renderer3D } from '../gl3d/types';
import { bit, hintFor, type Hint, isOne, type Level, LEVELS, masksOf, type Puzzle, type Rule, valueOf } from './logic';
import { type Board, cellAt, clearOf, holds, type Layout, layoutFor, stoneOf, UPRIGHT, VIEW } from './layout';
import { drawBrushes, drawButtons, drawHint, drawPath, drawShade, hintWidth, type Stone } from './panel';
import { createProgress, dateOf, dayNumber, GIFT, gridOfDay, type Progress } from './progress';
import { createSolidView, type Solid, type SolidView } from './solid';
import { shortDay, texts } from './texts';

/** What a view reads. The same object from one frame to the next. */
export interface Sheet<P extends Puzzle> {
  readonly puzzle: P;
  readonly board: Board;
  /** For each cell: its value, or -1, and what it was before. */
  readonly values: Int8Array;
  readonly before: Int8Array;
  /** One bit for each value that was ruled out there. */
  readonly without: Uint16Array;
  /** Seconds since the cell changed; long ago at the start, and with reduced motion. */
  readonly since: Float32Array;
  /** For each part, seconds since it became right, or -1. */
  readonly right: Float32Array;
  /** What cannot stay so. */
  readonly wrong: Fault | null;
  readonly hint: Hint | null;
  /** The cell under the finger or the keys, or -1. */
  readonly cursor: number;
  /** Seconds since the last cell was found, or -1. */
  readonly finish: number;
  readonly gifts: number;
  /** The last grid finished on this path. */
  readonly trophy: P | null;
  /** Seconds of the round, for what moves by itself. It stands still with reduced motion. */
  readonly time: number;
}

/** What breaks a rule for all to see. */
export interface Fault { readonly cells?: readonly number[]; readonly parts?: readonly number[]; readonly text: string }

export interface GridTexts {
  readonly title: string;
  readonly summary: string;
  readonly learning: string;
  readonly rules: readonly Words[];
  /** Names of the brushes, from the value 0. */
  readonly brushes: readonly string[];
  /** Status at the start of a grid. */
  readonly start: Words;
  /** When a part is right, and the last words of a grid. */
  readonly right: string;
  /** What to say when a hint points out an incorrect entry. */
  readonly mistake?: string;
  /** What to say for the value of one remaining cell when no deduction applies, from 0. */
  readonly left?: readonly string[];
  readonly won: (name: string) => string;
  /** What comes in the scene, one after the other. */
  readonly gifts: readonly string[];
}

export interface GridGame<P extends Puzzle> {
  readonly id: GridEntry;
  readonly texts: GridTexts;
  readonly meta: Pick<GameMeta, 'energy' | 'educational'>;
  readonly tutorial: TutorialStep[];
  readonly cover: GameCover;
  /** Grids of each level, as text; those of the days when they are others. */
  readonly grids: Readonly<Record<Level, readonly string[]>>;
  readonly days?: Readonly<Record<Level, readonly string[]>>;
  /** How many ways a grid of the days can be turned. */
  readonly ways: number;
  read(text: string, level: Level, way: number): P;
  board(puzzle: P): Board;
  /** How many values a cell can have, and whether 0 is only a mark, "not here", that the player may leave out. */
  values(puzzle: P): number;
  readonly marks?: boolean;
  /** A slide only writes marks, whatever the brush: where no line ever has two values side by side. */
  readonly slidesMarks?: boolean;
  /** Show the deduction and let the player write it, with no automatic move. */
  readonly explainOnly?: boolean;
  readonly rules: readonly Rule<P>[];
  /** Lines, zones, tries: whatever becomes right by itself. */
  parts(puzzle: P): number;
  isRight(puzzle: P, values: ArrayLike<number>, part: number): boolean;
  fault(puzzle: P, values: ArrayLike<number>): Fault | null;
  /** Its name, once it is finished. */
  name?(puzzle: P): string;
  /** The 2D sheet, on the whole view. */
  flat(r: Renderer, sheet: Sheet<P>): void;
  /** The sign of a value on its brush. */
  brush(r: Renderer, value: number, x: number, y: number, size: number, sheet: Sheet<P>): void;
  readonly solid: Solid<P>;
  /** Numbers stand at the left of the first row: on a screen held flat, the message of the page stays clear of them. */
  readonly leads?: boolean;
  /** What a finished grid leaves on its stone. */
  picture?(r: Renderer, puzzle: P, x: number, y: number, size: number): void;
  /** What is in a cell and what its lines ask, in words: said when the keys go there, for a player who does not see the grid. `without`: what was ruled out there, a bit for each value. */
  cell?(puzzle: P, values: ArrayLike<number>, at: number, without: number): string;
  /** Grids of the path in one round, for the levels whose grids are short. */
  readonly series?: Readonly<Partial<Record<Level, number>>>;
  /** Seconds of the end, before the result. */
  readonly ending?: number;
}

/** Seconds: a finger that stays writes the other mark. */
const LONG_PRESS = 0.42;
const LONG_AGO = 100;
const ENDING = 1.9;
/** With reduced motion, the last picture is there at once: the time to see it. */
const CALM_ENDING = 1;
const DAYS = 7;

export type Zone = 'board' | 'brush' | 'button' | 'hint' | 'path';
export interface Stroke { from: number; last: number; line: 'row' | 'column' | null; time: number; done: boolean }
export interface Moment { values: Int8Array; without: Uint16Array }
interface Place { party: string; level: Level; grid: number; day: number; text: string; way: number }

const today = { now: () => new Date() };
/** For the tests: another day. */
export const setClock = (now: () => Date) => void (today.now = now);

/** `turns.ts` changes how its cells are filled. */
export class GridRound<P extends Puzzle> implements GameInstance {
  readonly status = signal('');
  readonly score = signal<number | null>(null);
  readonly outcome = signal<Outcome | null>(null);
  readonly chapter = signal<Chapter>({ name: '', count: '' });
  private readonly shownHint = signal<Hint | null>(null);
  /** The status says what the keys have reached, which the scene shows already. */
  private readonly named = signal(false);
  /** What is wrong stays written while the keys go around. */
  readonly hint = signal('');
  readonly written = computed(() => this.shownHint.value !== null || this.named.value);
  readonly view: GameView;

  private readonly journey: Progress;
  private readonly keeps: boolean;
  private spot!: Place;
  protected puzzle!: P;
  protected board!: Board;
  protected count = 2;
  protected readonly solid: SolidView<P>;
  private layout: Layout = UPRIGHT;
  /** Draws in the units of the upright box. */
  private readonly framed = new Framed();
  protected sheet!: { -readonly [K in keyof Sheet<P>]: Sheet<P>[K] };
  protected history: Moment[] = [];
  protected before: Moment | null = null;
  protected helped = false;
  private stroke: Stroke | null = null;
  protected brush = 0;
  /** With more than two values: a touch rules the value of the brush out, instead of writing it. */
  protected excludes = false;
  protected zone: Zone = 'board';
  private focus = 0;
  /** Drawn only once a key was used. */
  protected keys = false;
  private pressed = -1;
  private stones: readonly Stone[] = [];
  private pictures: (P | null)[] = [];
  private calm = false;
  private closed = false;
  private message = '';
  /** Grids still to come in this round, and the gift that one of them has brought. */
  private rest = 0;
  private gift = '';

  protected readonly game: GridGame<P>;
  protected readonly ctx: GameContext;

  constructor(game: GridGame<P>, ctx: GameContext) {
    this.game = game;
    this.ctx = ctx;
    // A picture of the catalogue and a test have no sound; a tutorial has steps. None of them is a round of the player.
    this.keeps = ctx.sound !== undefined && ctx.did === undefined && ctx.prepared === undefined;
    this.journey = createProgress(game.id, this.keeps ? profileStore : null, () => today.now().getTime());
    const [text, values] = ctx.prepared?.split('|') ?? [];
    this.spot = text ? { ...this.firstPlace(), text } : this.firstPlace();
    this.setUp();
    this.rest = this.series;
    if (values) this.write([...values].map((sign) => (sign === '.' ? -1 : parseInt(sign, 36))));
    this.solid = createSolidView(game.solid, this.board);
    if (ctx.options.vue === '2d') this.solid.camera.show('2d', true);
    const { camera } = this.solid;
    this.view = {
      shown: camera.shown,
      moved: camera.moved,
      turn: (event) => {
        if (event.phase === 'down') this.giveUp();
        camera.turn(event);
      },
      show: (view) => {
        this.giveUp();
        camera.show(view, true);
      },
    };
    const kept = this.keeps ? this.journey.left(this.key) : null;
    if (kept?.values.length === this.sheet.values.length && kept.without.length === kept.values.length) {
      this.write(kept.values, kept.without);
      this.helped = kept.helped;
    }
    this.save();
  }

  // Which grid -------------------------------------------------------------------------------------------------------

  private get level(): Level {
    const { niveau } = this.ctx.options;
    return LEVELS.find((level) => level === niveau) ?? 'facile';
  }

  private firstPlace(): Place {
    const { level, journey: progress, game } = this;
    if (this.ctx.options.partie === 'jour') return this.placeOfDay(dayNumber(today.now()));
    const count = game.grids[level].length;
    const last = progress.lastGrid(`${level}/`);
    const grid = last !== null && last < count ? last : progress.done(level) < count ? progress.next(level, count) : Math.floor(this.ctx.random() * count);
    return this.placeOnPath(grid);
  }

  private placeOnPath(grid: number): Place {
    const { level } = this;
    return { party: 'chemin', level, grid, day: 0, text: this.game.grids[level][grid], way: 0 };
  }

  /** The day stays the one of the opening, on purpose: a grid started before midnight counts for the day that is written over it. */
  private placeOfDay(day: number): Place {
    const { level, game } = this;
    const grids = (game.days ?? game.grids)[level];
    const { grid, way } = gridOfDay(day, grids.length, game.ways);
    return { party: 'jour', level, grid, day, text: grids[grid], way };
  }

  private get key(): string {
    const { party, level, grid, day } = this.spot;
    return party === 'jour' ? `${level}:${day}` : `${level}/${grid}`;
  }

  /** The place as it is, with nothing written yet. */
  protected setUp(): void {
    const { game, spot: place } = this;
    const puzzle = game.read(place.text, place.level, place.way);
    this.puzzle = puzzle;
    this.board = game.board(puzzle);
    this.count = game.values(puzzle);
    const cells = puzzle.columns * puzzle.rows;
    const parts = game.parts(puzzle);
    this.sheet = {
      puzzle, board: this.board,
      values: Int8Array.from({ length: cells }, (_, at) => (puzzle.given?.[at] ? puzzle.solution[at] : -1)),
      before: new Int8Array(cells).fill(-1), without: new Uint16Array(cells), since: new Float32Array(cells).fill(LONG_AGO),
      right: new Float32Array(parts).fill(-1),
      wrong: null, hint: null, cursor: this.keys ? 0 : -1, finish: -1, gifts: this.journey.gifts, trophy: this.trophy(), time: 0,
    };
    this.history = [];
    this.helped = false;
    this.stroke = null;
    this.brush = game.marks ? 1 : 0;
    this.excludes = false;
    this.message = '';
    this.readParts(false);
    this.chapter.value = place.party === 'jour'
      ? { name: texts.dayName, count: shortDay(dateOf(place.day)) }
      : { name: texts.pathName[place.level], count: `${place.grid + 1}/${game.grids[place.level].length}` };
    this.say(this.startText());
  }

  private trophy(): P | null {
    const { game, level, journey: progress } = this;
    for (let grid = game.grids[level].length - 1; grid >= 0; grid--) if (progress.mark(level, grid)) return this.puzzleOf(this.placeOnPath(grid));
    return null;
  }

  private startText(): string {
    const { start } = this.game.texts;
    return typeof start === 'string' ? start : start[this.keys ? 1 : 0];
  }

  private open(place: Place): void {
    this.spot = place;
    this.setUp();
    this.save();
    this.say(texts.opened(place.party === 'jour' ? shortDay(dateOf(place.day)) : String(place.grid + 1)));
  }

  private save(): void {
    if (!this.keeps || this.sheet.finish >= 0) return;
    const { values, without } = this.sheet;
    this.journey.leave({ grid: this.key, values: [...values], without: [...without], helped: this.helped, at: today.now().getTime() });
  }

  // Writing ----------------------------------------------------------------------------------------------------------

  private write(values: ArrayLike<number>, without?: ArrayLike<number>): void {
    this.sheet.values.set(values);
    if (without) this.sheet.without.set(without);
    this.readParts(false);
  }

  private moment(): Moment {
    return { values: this.sheet.values.slice(), without: this.sheet.without.slice() };
  }

  protected set(at: number, value: number, without: number): boolean {
    const { sheet, puzzle } = this;
    if (puzzle.given?.[at] || (sheet.values[at] === value && sheet.without[at] === without)) return false;
    sheet.before[at] = sheet.values[at];
    if (sheet.values[at] !== value) sheet.since[at] = 0;
    sheet.values[at] = value;
    sheet.without[at] = without;
    return true;
  }

  /** What the brush would make of a cell that is `from` now; `other`: the mark of a long press, or of the second key. */
  private brushed(value: number, without: number, other: boolean): [value: number, without: number] {
    const { brush } = this;
    if (this.game.marks) {
      const next = other ? 1 - brush : brush;
      return [value === next ? -1 : next, 0];
    }
    if (other === this.excludes || this.count === 2) {
      const next = other && this.count === 2 ? 1 - brush : brush;
      return [value === next ? -1 : next, 0];
    }
    return [-1, (value >= 0 ? 0 : without) ^ bit(brush)];
  }

  /** One gesture on one cell. */
  protected touchCell(at: number, other: boolean): void {
    this.begin();
    const { values, without } = this.sheet;
    // Two marks: a second tap writes the other one, and a third one takes it off, without a look at the brushes.
    const again = !other && this.brushCount === 2 && values[at] >= 0;
    const [value, ruled] = again ? [values[at] === this.brush ? 1 - this.brush : -1, 0] : this.brushed(values[at], without[at], other);
    const changed = this.set(at, value, ruled);
    this.commit(changed);
    if (changed) this.ctx.did?.(value < 0 ? (ruled ? 'mark' : 'clear') : this.game.marks && value === 0 ? 'mark' : 'place');
  }

  protected begin(): void {
    this.closePanel();
    this.before = this.moment();
  }

  /** Ends a gesture that has changed something, or nothing. */
  protected commit(changed: boolean): void {
    const { before } = this;
    this.before = null;
    if (!changed || !before) return;
    this.history.push(before);
    this.sound('tap');
    this.message = '';
    this.readParts(true);
    this.save();
  }

  /** What is right now, what is wrong, and whether the grid is finished. */
  protected readParts(told: boolean): void {
    const { game, puzzle, sheet } = this;
    let fresh = false;
    for (let part = 0; part < sheet.right.length; part++) {
      const right = game.isRight(puzzle, sheet.values, part);
      if (!right) sheet.right[part] = -1;
      else if (sheet.right[part] < 0) {
        sheet.right[part] = told ? 0 : LONG_AGO;
        fresh = true;
      }
    }
    sheet.wrong = game.fault(puzzle, sheet.values);
    if (!told) return;
    if (this.isDone()) {
      this.win();
      return;
    }
    if (sheet.wrong) {
      this.say(sheet.wrong.text);
      this.sound('error');
    } else if (fresh) {
      this.say(game.texts.right);
      this.sound('pop');
      this.ctx.did?.('right');
    } else if (this.isFull()) this.say(texts.notYet);
    else if (!this.sayCell()) this.say(this.startText());
  }

  protected isDone(): boolean {
    const { puzzle: { solution }, sheet: { values }, game } = this;
    for (let at = 0; at < solution.length; at++) if (values[at] !== solution[at] && !(game.marks && solution[at] === 0 && values[at] < 1)) return false;
    return true;
  }

  protected isFull(): boolean {
    const { puzzle: { solution }, sheet: { values }, game } = this;
    let [written, asked] = [0, 0];
    for (let at = 0; at < solution.length; at++) {
      if (game.marks ? values[at] === 1 : values[at] >= 0) written++;
      if (!game.marks || solution[at] === 1) asked++;
    }
    return written >= asked;
  }

  private win(): void {
    const { game, spot: place, journey: progress, sheet, helped, puzzle } = this;
    const { gifts } = progress;
    if (place.party === 'jour') progress.finishDay(`${place.level}:${place.day}`, !helped);
    else progress.finish(place.level, place.grid, !helped);
    sheet.finish = 0;
    sheet.cursor = -1;
    sheet.right.forEach((time, part) => { if (time < 0) sheet.right[part] = 0; });
    const won = game.texts.won(game.name?.(puzzle) ?? '');
    const gift = progress.gifts > gifts ? game.texts.gifts[progress.gifts - 1] : undefined;
    this.say(won);
    if (gift) this.gift = ` ${gift}`;
    this.message = won + this.gift;
    this.sound('capture');
    this.ctx.did?.('won');
  }

  /** How many grids come after the one that is open, in a round that starts with it. */
  private get series(): number {
    return this.keeps && !this.days ? (this.game.series?.[this.level] ?? 1) - 1 : 0;
  }

  /** The next grid of the round, once the picture of the last one was seen. False when there is none. */
  private goOn(): boolean {
    const { level, journey: progress, game, spot: { grid } } = this;
    if (this.rest === 0) return false;
    this.rest--;
    const next = progress.next(level, game.grids[level].length, grid);
    if (progress.mark(level, next)) return false;
    this.open(this.placeOnPath(next));
    this.sound('card');
    return true;
  }

  protected undo(): void {
    this.closePanel();
    const last = this.history.pop();
    if (!last) {
      this.say(texts.nothing);
      return;
    }
    for (let at = 0; at < last.values.length; at++) this.set(at, last.values[at], last.without[at]);
    this.readParts(false);
    this.sound('move');
    this.say(this.sheet.wrong?.text ?? texts.undone);
    this.save();
    this.ctx.did?.('undo');
  }

  // Hint -------------------------------------------------------------------------------------------------------------

  private askHint(): void {
    const { game, puzzle, sheet, count } = this;
    const { solution } = puzzle;
    const whole = (1 << count) - 1;
    const mistakes: { at: number; mask: number }[] = [];
    solution.forEach((value, at) => {
      if (!this.inHand(at)) return;
      if ((sheet.values[at] >= 0 && sheet.values[at] !== value) || sheet.without[at] & bit(value)) mistakes.push({ at, mask: whole });
    });
    // The player has ruled out everything but one.
    const only = game.marks || count === 2 ? -1 : sheet.values.findIndex((value, at) => value < 0 && isOne(whole & ~sheet.without[at]));
    // Every other deduction is worth a word: once none is left, what is still to be written is seen at a glance.
    const left = solution.flatMap((value, at) => (sheet.values[at] !== value && this.inHand(at) ? [{ at, mask: bit(value) }] : []));
    const first = left[0];
    const single = first ? game.texts.left?.[solution[first.at]] : undefined;
    const found: Hint = mistakes.length > 0
      ? { rule: 'mistake', cells: mistakes, why: mistakes.map(({ at }) => at), text: game.texts.mistake ?? texts.mistake }
      : only >= 0 ? { rule: 'only', cells: [{ at: only, mask: whole & ~sheet.without[only] }], text: texts.only }
      : hintFor(puzzle, game.rules, masksOf(puzzle, count, sheet.values, sheet.without))
        ?? (first && single ? { rule: 'left', cells: [first], text: single } : { rule: 'left', cells: left, text: texts.left });
    if (!found.cells.length) return;
    this.helped = true;
    this.showHint(this.shorter(found));
    this.zone = 'hint';
    this.focus = 0;
    this.say(found.text);
    this.sound('card');
    this.ctx.did?.('hint');
  }

  /** Whether the player can still write in a cell. */
  protected inHand(_at: number): boolean {
    return true;
  }
  protected shorter(hint: Hint): Hint {
    return hint;
  }

  private showHint(hint: Hint | null): void {
    this.sheet.hint = hint;
    this.shownHint.value = hint;
  }

  private followHint(): void {
    const { hint } = this.sheet;
    if (!hint) return;
    this.begin();
    const whole = (1 << this.count) - 1;
    let changed = false;
    for (const { at, mask } of hint.cells) changed = this.set(at, isOne(mask) ? valueOf(mask) : -1, isOne(mask) ? 0 : whole & ~mask) || changed;
    this.commit(changed);
    this.ctx.did?.('follow');
  }

  protected closePanel(): void {
    if (this.zone === 'hint' || this.zone === 'path') {
      this.zone = 'board';
      this.focus = 0;
      if (this.sheet.cursor < 0 && this.keys) this.sheet.cursor = 0;
    }
    this.showHint(null);
    this.pressed = -1;
  }

  // Path -------------------------------------------------------------------------------------------------------------

  private get days(): boolean {
    return this.spot.party === 'jour';
  }

  private showPath(): void {
    this.giveUp();
    this.closePanel();
    const { game, journey: progress, level, spot: place } = this;
    if (this.days) {
      const now = dayNumber(today.now());
      this.stones = Array.from({ length: DAYS }, (_, i) => {
        const day = now - DAYS + 1 + i;
        return { name: shortDay(dateOf(day)), mark: progress.day(`${level}:${day}`), open: true, here: day === place.day };
      });
    } else {
      this.stones = game.grids[level].map((_, grid) => ({ name: String(grid + 1), mark: progress.mark(level, grid), open: progress.isOpen(level, grid), here: grid === place.grid }));
    }
    this.pictures = game.picture ? this.stones.map(({ mark }, i) => (mark ? this.puzzleOf(this.placeOfStone(i)) : null)) : [];
    this.zone = 'path';
    this.focus = Math.max(0, this.stones.findIndex(({ here }) => here));
    this.sound('card');
    const title = this.days ? texts.daysName : texts.pathName[level];
    if (this.keys) this.sayNamed(`${title}. ${this.pathLine()} ${this.stoneName(this.focus)}`);
    else this.say(title);
    this.ctx.did?.('path');
  }

  private placeOfStone(index: number): Place {
    return this.days ? this.placeOfDay(dayNumber(today.now()) - DAYS + 1 + index) : this.placeOnPath(index);
  }
  private puzzleOf({ text, level, way }: Place): P {
    return this.game.read(text, level, way);
  }

  private chooseStone(index: number): void {
    if (index === this.stones.length) {
      this.closePanel();
      return;
    }
    if (!this.stones[index]?.open) {
      this.say(texts.closed);
      this.sound('error');
      return;
    }
    this.closePanel();
    this.open(this.placeOfStone(index));
    // The round starts again from there.
    this.rest = this.series;
    this.sound('card');
  }

  private pathLine(): string {
    const { gifts } = this.game.texts;
    if (this.journey.gifts >= gifts.length) return texts.allGifts;
    return texts.gift(GIFT - (this.journey.onPath % GIFT));
  }

  // Input ------------------------------------------------------------------------------------------------------------

  protected say(text: string): void {
    this.named.value = false;
    this.hint.value = '';
    this.status.value = text;
  }
  /** Where the keys are. */
  protected sayCell(): boolean {
    const { game, keys, zone, puzzle, sheet: { cursor, values, without } } = this;
    if (!game.cell || !keys || zone !== 'board' || cursor < 0) return false;
    this.sayNamed(game.cell(puzzle, values, cursor, without[cursor]));
    return true;
  }
  /** For who does not see the scene, which shows it already: what is wrong stays in sight. */
  protected sayNamed(text: string): void {
    const { hint, wrong } = this.sheet;
    this.say(text);
    if (!hint) this.hint.value = wrong?.text ?? '';
    this.named.value = true;
  }
  private stoneName(index: number): string {
    const stone = this.stones[index];
    return stone ? texts.stone(stone.name, stone.open, stone.mark, stone.here) : texts.close;
  }
  /** The brush, the button or the stone under the keys, and what is chosen. */
  private sayControl(): void {
    const { zone, focus, keys, game, excludes } = this;
    if (!keys) return;
    if (zone === 'path') this.sayNamed(this.stoneName(focus));
    else if (zone === 'button') this.sayNamed([texts.undo, texts.hint, this.days ? texts.days : texts.path][focus]);
    else if (zone === 'hint') this.sayNamed(this.game.explainOnly ? texts.close : [texts.doIt, texts.close][focus]);
    else if (zone === 'brush') {
      const cross = this.brushCount > 2 ? texts.cross(excludes) : '';
      const value = this.brushAt(focus);
      if (cross && focus === this.count) this.sayNamed(cross);
      else {
        const name = game.texts.brushes[value];
        this.sayNamed(value === this.chosen ? `${texts.chosen(name)}${excludes ? ` ${cross}` : ''}` : `${name}.`);
      }
    }
  }
  protected sound(effect: Parameters<NonNullable<GameContext['sound']>>[0]): void {
    this.ctx.sound?.(effect);
  }

  /** The cell that is marked when there is neither a finger nor a key. */
  protected get idle(): number {
    return -1;
  }
  /** The value that a touch on a cell writes, or -1. */
  protected get chosen(): number {
    return this.brush;
  }
  private get brushCount(): number {
    return this.game.marks || this.count === 2 ? 2 : this.count + 1;
  }
  /** Of the two marks, the one that is asked comes first. */
  private brushAt(index: number): number {
    return this.game.marks ? 1 - index : index;
  }

  /** Forgets a gesture that has not ended: what it had written goes away. */
  private giveUp(): void {
    const { stroke, before, sheet } = this;
    this.stroke = null;
    this.pressed = -1;
    if (!this.keys) sheet.cursor = this.idle;
    if (!stroke || !before) return;
    this.before = null;
    for (let at = 0; at < before.values.length; at++) this.set(at, before.values[at], before.without[at]);
  }

  /** What a control under the finger is, in the zone that is shown. */
  private controlAt(x: number, y: number): { zone: Zone; index: number } | null {
    const { layout } = this;
    if (this.zone === 'path') {
      x -= layout.path.left;
      if (holds(layout.path.close, x, y)) return { zone: 'path', index: this.stones.length };
      const index = this.stones.findIndex((_, i) => holds(stoneOf(layout.path, i), x, y));
      return { zone: 'path', index };
    }
    if (this.sheet.hint) {
      const index = layout.panelButtons.findIndex((box, i) => (!this.game.explainOnly || i === 0) && holds(box, x, y));
      return index >= 0 || holds(layout.panel, x, y) ? { zone: 'hint', index } : null;
    }
    const brush = layout.brushes(this.brushCount).findIndex((box) => holds(box, x, y));
    if (brush >= 0) return { zone: 'brush', index: brush };
    const button = layout.buttons.findIndex((box) => holds(box, x, y));
    return button >= 0 ? { zone: 'button', index: button } : null;
  }

  protected act(zone: Zone, index: number): void {
    if (index < 0) return;
    if (zone === 'path') this.chooseStone(index);
    else if (zone === 'hint') {
      if (index === 0 && !this.game.explainOnly) this.followHint();
      else this.closePanel();
    } else if (zone === 'button') [() => this.undo(), () => this.askHint(), () => this.showPath()][index]?.();
    else if (zone === 'brush') {
      if (!this.game.marks && index === this.count) this.excludes = !this.excludes;
      else this.brush = this.brushAt(index);
      this.sound('tap');
      this.sayControl();
      this.ctx.did?.('brush');
    }
  }

  protected readonly seen = { x: 0, y: 0 };
  /** The cell under a place of the screen, in the view that is shown. */
  protected cellUnder(x: number, y: number): number {
    const { seen } = this;
    if (this.solid.camera.shown.peek() === '2d') [seen.x, seen.y] = [(x - this.layout.sheet.left) / this.layout.sheet.zoom, (y - this.layout.sheet.top) / this.layout.sheet.zoom];
    else if (!this.solid.flatten(x, y, seen)) return -1;
    return cellAt(this.board, seen.x, seen.y);
  }

  private readonly isFree = (x: number, y: number): boolean => this.sheet.finish >= 0 || (this.zone !== 'path' && !this.controlAt(x, y) && this.cellUnder(x, y) < 0);

  input(event: InputEvent): void {
    if (this.closed || this.outcome.peek()) return;
    if (event.type === 'pointer') this.keys = false;
    if (this.solid.camera.input(event, this.isFree)) {
      this.giveUp();
      return;
    }
    if (this.sheet.finish >= 0) return;
    if (event.type === 'pointer') this.point(event.phase, event.x, event.y);
    else if (event.type === 'action' && event.phase === 'down') this.press(event.action);
  }

  private control: { zone: Zone; index: number } | null = null;

  private point(phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void {
    const { sheet } = this;
    if (phase === 'down') {
      this.giveUp();
      this.control = this.controlAt(x, y);
      if (this.control) {
        this.pressed = this.control.index;
        return;
      }
      const at = this.cellUnder(x, y);
      if (at < 0) return;
      sheet.cursor = at;
      this.stroke = { from: at, last: at, line: null, time: 0, done: false };
      return;
    }
    if (this.control) {
      const now = phase === 'cancel' ? null : this.controlAt(x, y);
      const { zone, index } = this.control;
      const on = now?.zone === zone && now.index === index;
      this.pressed = on && phase === 'move' ? index : -1;
      if (phase === 'move') return;
      this.control = null;
      if (on) this.act(zone, index);
      return;
    }
    const { stroke } = this;
    if (!stroke) return;
    if (phase === 'cancel') {
      this.giveUp();
      return;
    }
    if (!stroke.done) this.slide(stroke, x, y);
    if (phase !== 'up') return;
    this.stroke = null;
    if (!stroke.done) {
      if (stroke.line) {
        // A slide can return to its starting state before the finger lifts.
        const { before } = this;
        const changed = before !== null && sheet.values.some((value, i) =>
          value !== before.values[i] || sheet.without[i] !== before.without[i]);
        this.commit(changed);
        if (changed) this.ctx.did?.('paint');
      } else this.touchCell(stroke.from, false);
    }
    sheet.cursor = this.idle;
  }

  /** The finger follows one line of the grid, however it shakes: what it has passed is painted, and comes off when it goes back. */
  protected slide(stroke: Stroke, x: number, y: number): void {
    const { sheet, puzzle: { columns } } = this;
    let at = this.cellUnder(x, y);
    if (at < 0 && !stroke.line) return;
    const { from } = stroke;
    if (!stroke.line) {
      if (at === from) return;
      const [across, down] = [Math.abs((at % columns) - (from % columns)), Math.abs(Math.floor(at / columns) - Math.floor(from / columns))];
      stroke.line = across >= down ? 'row' : 'column';
      this.begin();
    }
    if (at < 0) at = stroke.last;
    at = stroke.line === 'row' ? from - (from % columns) + (at % columns) : at - (at % columns) + (from % columns);
    if (at === stroke.last || !this.before) return;
    stroke.last = at;
    sheet.cursor = at;
    const { values, without } = this.before;
    const step = stroke.line === 'row' ? 1 : columns;
    const [low, high] = [Math.min(from, at), Math.max(from, at)];
    const open = this.game.slidesMarks && values[from] !== 0 ? -1 : values[from];
    const [value, ruled] = this.game.slidesMarks ? [open < 0 ? 0 : -1, 0] : this.brushed(open, without[from], false);
    for (let cell = 0; cell < values.length; cell++) {
      const inside = cell >= low && cell <= high && (cell - low) % step === 0 && values[cell] === open && without[cell] === without[from];
      this.set(cell, inside ? value : values[cell], inside ? ruled : without[cell]);
    }
  }

  private press(action: Action): void {
    const { sheet } = this;
    this.giveUp();
    if (!this.keys) {
      this.keys = true;
      if (this.zone === 'board' && sheet.cursor < 0) sheet.cursor = 0;
      else if (this.zone !== 'board') this.focus = Math.max(0, this.focus);
    }
    const [across, down] = [action === 'right' ? 1 : action === 'left' ? -1 : 0, action === 'down' ? 1 : action === 'up' ? -1 : 0];
    if (this.zone === 'board') {
      this.pressBoard(action, across, down);
      return;
    }
    if (action === 'primary') {
      this.act(this.zone, this.focus);
      return;
    }
    if (action === 'secondary') {
      if (this.zone === 'hint' || this.zone === 'path') this.closePanel();
      else this.goTo('board', 0);
      return;
    }
    if (this.zone === 'path') {
      const last = this.stones.length;
      const next = this.focus === last ? last - 1 - (down < 0 ? 0 : 1) : this.focus + across + down * this.layout.path.columns;
      this.focus = next < 0 ? this.focus : Math.min(last, next);
      this.sayControl();
      return;
    }
    const count = this.zone === 'brush' ? this.brushCount : this.zone === 'button' ? 3 : this.game.explainOnly ? 1 : 2;
    this.focus = Math.min(count - 1, Math.max(0, this.focus + across));
    if (this.zone === 'brush' && down > 0) this.goTo('button', Math.min(2, this.focus));
    else if (this.zone === 'button' && down < 0) this.goTo('brush', this.focus);
    else if (this.zone === 'brush' && down < 0) this.goTo('board', 0);
    else this.sayControl();
  }

  protected pressBoard(action: Action, across: number, down: number): void {
    const { sheet, puzzle: { columns, rows } } = this;
    if (action === 'primary' || action === 'secondary') {
      this.touchCell(sheet.cursor, action === 'secondary');
      return;
    }
    const step = this.solid.step(across, down);
    const [column, row] = [(sheet.cursor % columns) + step.columns, Math.floor(sheet.cursor / columns) + step.rows];
    if (column >= 0 && column < columns && row >= 0 && row < rows) {
      sheet.cursor = row * columns + column;
      this.sayCell();
    } else if (down > 0) this.goTo('brush', this.game.marks ? 1 - this.brush : this.brush);
  }

  protected goTo(zone: 'board' | 'brush' | 'button', focus: number): void {
    this.zone = zone;
    this.focus = Math.min(focus, zone === 'brush' ? this.brushCount - 1 : focus);
    if (zone !== 'board') {
      this.sayControl();
      return;
    }
    if (this.sheet.cursor < 0) this.sheet.cursor = 0;
    if (!this.sayCell()) this.say(this.sheet.wrong?.text ?? this.startText());
  }

  // Time and pictures ------------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (this.closed || this.outcome.peek()) return;
    const { sheet, stroke, calm } = this;
    // Nothing moves under a finger that is on a cell.
    if (!stroke) this.solid.camera.update(dt, calm);
    if (!calm) sheet.time += dt;
    for (let at = 0; at < sheet.since.length; at++) sheet.since[at] = calm ? LONG_AGO : Math.min(LONG_AGO, sheet.since[at] + dt);
    for (let part = 0; part < sheet.right.length; part++) if (sheet.right[part] >= 0) sheet.right[part] = calm ? LONG_AGO : Math.min(LONG_AGO, sheet.right[part] + dt);
    if (sheet.finish >= 0) {
      sheet.finish += dt;
      const { still, shown } = this.solid.camera;
      if (sheet.finish >= (calm ? CALM_ENDING : this.game.ending ?? ENDING) && (still || shown.peek() === '2d') && !this.goOn()) this.outcome.value = { result: 'won', message: this.message };
      return;
    }
    if (!stroke || stroke.done || stroke.line) return;
    stroke.time += dt;
    if (stroke.time < LONG_PRESS) return;
    stroke.done = true;
    this.touchCell(stroke.from, true);
    this.ctx.did?.('long');
  }

  target3d(target: Rect): Rect | null {
    // Under the grid, a target is a brush or a button: the same one, wherever the box puts it.
    if (target.y < UPRIGHT.brushes(1)[0].y - 4) return this.solid.seenRect(target);
    const [x, y] = [target.x + target.width / 2, target.y + target.height / 2];
    const { layout, brushCount } = this;
    const [brush, button] = [UPRIGHT.brushes(brushCount), UPRIGHT.buttons].map((boxes) => boxes.findIndex((box) => holds(box, x, y)));
    return brush >= 0 ? layout.brushes(brushCount)[brush] : button >= 0 ? layout.buttons[button] : target;
  }

  render(r: Renderer): void {
    this.calm = r.reducedMotion;
    const { sheet, game, solid, zone, focus, keys, layout } = this;
    const { ink } = solid.camera;
    if (ink < 1) {
      if (ink > 0) r.opacity(1 - ink);
      solid.drawOver(r, this.sheet);
    }
    if (ink > 0) {
      r.opacity(ink);
      game.flat(layout.wide ? this.framed.on(r, layout.sheet) : r, sheet);
    }
    r.opacity(1);
    if (sheet.finish >= 0) return;
    const at = (own: Zone) => (keys && zone === own ? focus : -1);
    const down = (own: Zone) => (this.control?.zone === own ? this.pressed : -1);
    if (zone === 'path') {
      drawShade(r);
      const page = layout.wide ? this.framed.on(r, { ...VIEW, left: layout.path.left, top: 0, zoom: 1 }) : r;
      drawPath(page, this.days ? texts.daysName : texts.pathName[this.level], this.pathLine(), this.stones, at('path'), down('path'), layout.path,
        game.picture && ((i, x, y, size) => { if (this.pictures[i]) game.picture!(page, this.pictures[i], x, y, size); }));
      return;
    }
    if (sheet.hint) {
      drawHint(r, layout, sheet.hint.text, hintWidth(layout), at('hint'), down('hint'), game.explainOnly);
      return;
    }
    drawBrushes(r, layout.brushes(this.brushCount), layout.letter, this.brushCount === 2 ? game.texts.brushes : null, (index) => this.brushAt(index), {
      chosen: game.marks ? 1 - this.brush : this.chosen, excludes: this.excludes, focus: at('brush'), pressed: down('brush'),
    }, (value, x, y, size) => game.brush(r, value, x, y, size, sheet));
    drawButtons(r, layout, this.history.length > 0, this.days, at('button'), down('button'));
  }

  render3d(r3: Renderer3D): void {
    this.calm = r3.reducedMotion;
    this.solid.draw(r3, this.sheet);
  }

  fit(shape: GameShape): void {
    this.giveUp();
    const { marks, texts: { brushes } } = this.game;
    const words = marks ? [...brushes].reverse() : brushes;
    const layout = layoutFor(shape, this.brushCount === 2 ? words : [], this.brushCount);
    this.layout = this.game.leads ? clearOf(layout, shape, this.board) : layout;
    this.solid.fit(this.layout);
  }

  field(): readonly number[] {
    return this.solid.outline();
  }

  dispose(): void {
    if (this.closed) return;
    this.save();
    this.closed = true;
  }
}

/** Everything that the shell asks for, from what one game says. */
export function gridGame<P extends Puzzle>(game: GridGame<P>, create = (ctx: GameContext): GameInstance => new GridRound(game, ctx)): GameModule {
  const { texts: own } = game;
  return {
    meta: {
      id: game.id, title: own.title, summary: own.summary, learning: own.learning, rules: [...own.rules],
      players: 1, hands: 'one', view: VIEW, wide: { height: VIEW.height }, categories: ['grilles'], energy: 'calm', ...game.meta,
      options: [
        { id: 'partie', label: texts.party.label, choices: [{ value: 'chemin', label: texts.party.path }, { value: 'jour', label: texts.party.day }], default: 'chemin' },
        { id: 'niveau', label: texts.level.label, choices: LEVELS.map((level) => ({ value: level, label: texts.level[level] })), default: 'facile' },
        { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
      ],
      tutorial: game.tutorial,
    },
    create,
    cover: game.cover,
    scene: SceneRenderer,
  };
}
