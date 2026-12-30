/**
 * A game of tiles: levels one after the other, a level of the day, a finger or the arrows, undo without end, a hint worked out from the position as it is, and the
 * proof that a position is lost. A game gives its boards, its rules, its texts and its two views. docs/TILES.md
 */
import { profileStore, type TileEntry } from '../core/storage';
import { computed, signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, InputEvent, Outcome, SoundEffect } from '../core/contract';
import { createTouch } from '../core/touch';
import type { Renderer } from '../gl/types';
import { pickGround } from '../gl3d/picking';
import { SceneRenderer } from '../gl3d/renderer';
import type { Renderer3D } from '../gl3d/types';
import { type Eye, flatEye, solidEye } from './eye';
import { type Box, BUTTONS, type ButtonId, cardBoxes, type Grid, inside, layoutOf, mapOf, PER_CHAPTER, type Room, roomsOf, upright, VIEW, WIDE } from './layout';
import { type Board, createSearch, type Dir, DIRS, DX, DY, readBoard, type Rules, type Search, turnBoard } from './rules';
import { createStore } from './store';
import { texts as shared } from './texts';
import { drawCard, drawHead, drawKeys, drawMap, drawPointer } from './ui';

/** One thing that happens on the board, shown before the next one. */
export interface Step {
  readonly to: string;
  /** Seconds. */
  readonly time: number;
  /** A move for the player: it is counted, and undo comes back before it. */
  readonly counts: boolean;
  readonly dir?: Dir;
  readonly sound?: SoundEffect;
}

/** All that a view draws. The engine writes it, the views read it. */
export interface Shown {
  pull?: { cell: number; offset: number };
  bump?: { cell: number; time: number };
  from: string;
  to: string;
  /** From 0 to 1 between both. */
  t: number;
  /** The way of the last step, for a figure that looks where it goes. */
  dir: Dir;
  /** The tile chosen by a tap or by the keys, or -1. */
  chosen: number;
  /** From 0 to 1 once the level is done, else -1. */
  joy: number;
  /** Seconds since the level began, for what always moves. */
  time: number;
  /** The way is lost, and the player knows it. */
  lost: boolean;
}

/** The rules with what the finger needs. */
export interface PlayRules extends Rules {
  /** Direct manipulation. Distances are in tiles, before rounding. A single
   * step lands immediately, with optional visual settling after release. */
  pull?(state: string, cell: number, dx: number, dy: number): {
    offset: number; blocked: boolean; step: Step | null; destination: number;
  } | null;
  /** A swipe or an arrow, or null when nothing moves. `cell`: the tile where the finger began, -1 with the keys. */
  swipe?(state: string, dir: Dir, cell: number): Step | null;
  /** A tap on a tile, with the one chosen before it: what happens, or another tile to choose (-1 for none). */
  tap(state: string, cell: number, chosen: number): { steps: readonly Step[] } | { chosen: number } | null;
  /** After a move, the tile that stays chosen: what has just moved and can go on. */
  follow?(state: string): number;
  /** What is seen of a move: the walk, then the push. */
  steps(state: string, to: string): readonly Step[];
  /** The hint for this move: from one tile to another. */
  pointer(state: string, to: string): readonly [from: number, to: number];
  /** What is on a tile, in a word or two, for a game where the keys go from tile to tile. */
  nameOf?(state: string, cell: number, chosen: number): string;
}

export interface View {
  /** Around the tiles, in tiles: the edge of the tray. */
  readonly rim: number;
  /** Of the highest things, in tiles. */
  readonly high: number;
  /** Radians above the horizon. */
  readonly pitch?: number;
  /** Optional round-local effects. Every new position from undo or restart resets them. */
  reset?(shown: Shown): void;
  update?(shown: Shown): void;
  /** One tile is one metre, the middle of the board is the origin, and its top is at the height 0. */
  draw3d(r3: Renderer3D, shown: Shown, begin: (look: Parameters<Renderer3D['begin']>[1]) => void): void;
  draw2d(r: Renderer, shown: Shown, grid: Grid): void;
  /** The place behind the board, in 2D. `rooms`: free places beside it on a flat screen; null upright, where the place goes `BEYOND` above and below the box. */
  ground2d(r: Renderer, shown: Shown, rooms: readonly Room[] | null): void;
}

export interface TileGame {
  readonly meta: Omit<GameMeta, 'id' | 'view' | 'wide' | 'around' | 'options' | 'players' | 'hands' | 'energy'> & Partial<Pick<GameMeta, 'energy'>> & { id: TileEntry };
  /** The boards, then the moves for three stars: `text|moves`. The path goes from the first one to the last one. */
  readonly levels: readonly string[];
  readonly days: readonly string[];
  /** The names of the four chapters, and what the player counts: "Poussées". */
  readonly chapters: readonly string[];
  readonly counted: string;
  /** The aim of a level, and what helps in the first ones. */
  readonly aim: string;
  readonly advice: readonly string[];
  rulesOf(board: Board): PlayRules;
  viewOf(board: Board, rules: PlayRules): View;
  /** The keys choose a tile, in place of a way to go. */
  readonly cursor?: boolean;
  /** Tiles that a day may not turn: a board with an up and a down. */
  readonly fixed?: boolean;
  /** A small reward of the map: one for each stage of three levels. */
  reward(r: Renderer, x: number, y: number, size: number, won: boolean): void;
  readonly cover?: GameModule['cover'];
  /** How far a finger goes for one more step without leaving the screen. */
  readonly stride?: number;
}

/** Levels in one round. */
export const STAGE = 3;
/**
 * Positions looked at in one step of 1/60 s. A count and not a time: two rounds of one seed stay the same. With 260, on a processor slowed six times and the
 * longest board of Les caisses au quai (6350 positions, 4 January 2027), the second after a move fell from 43 images to between 2 and 13, with one of 402 ms.
 * With 60, none lasts more than 100 ms, and the hint of that board, the longest to come, is there after about 1.6 s.
 */
const PER_STEP = 60;
const JOY = 1.5;
const SURE = 20;

/** Two at most when the player was helped. */
export const starsFor = (count: number, best: number, helped: boolean): number =>
  Math.min(helped ? 2 : 3, count <= best ? 3 : count <= Math.ceil(best * 1.4) + 1 ? 2 : 1);

const today = () => new Date().toLocaleDateString('sv');
/** The same board for everybody on one day; the list comes back turned another way. */
export function levelOfDay(days: readonly string[], day: string, fixed = false): { board: Board; best: number } {
  const number = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const { board, best } = readLevel(days[((number % days.length) + days.length) % days.length]);
  const round = Math.floor(number / days.length);
  // A quarter would change the shape of the tray.
  return { board: fixed ? board : turnBoard(board, round % 2 === 0 ? 0 : 2, Math.floor(round / 2) % 2 === 1), best };
}
/** `board|moves`, and for a lesson the position after a first move: `board|moves|position`. */
export function readLevel(text: string): { board: Board; best: number; after?: string } {
  const [board, best, after] = text.split('|');
  return { board: readBoard(board), best: Number(best), after };
}

const flatShape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };
type Focus = ButtonId | 'next' | 'retry' | null;

export function createTileGame(game: TileGame): GameModule {
  const { levels } = game;
  const store = createStore(game.meta.id, profileStore);

  function create(ctx: GameContext): GameInstance {
    const isTutorial = ctx.did !== undefined || ctx.prepared !== undefined;
    const isDay = !isTutorial && ctx.options.partie === 'jour';
    const isPath = !isTutorial && !isDay;
    const isSolid = ctx.options.vue === '3d';

    // The level.
    let level = 0;
    let best = 1;
    let rules!: PlayRules;
    let view!: View;
    let eye!: Eye;
    let layout = layoutOf(flatShape);
    let rooms: readonly Room[] | null = null;
    let history: string[] = [];
    let state = '';
    let count = 0;
    let helped = false;
    let queue: Step[] = [];
    let settling = 0;
    /** Swipes that came during a step. */
    let waiting: (readonly [dir: Dir, cell: number])[] = [];
    let search: Search | null = null;
    /** The answer from the present position, as far as it is known: a player who follows it needs no other search. */
    let answer: readonly string[] = [];
    let wants = false;
    let pointed: string | null = null;
    /** The arrow of that move, worked out once. */
    let arrow: readonly [number, number] = [0, 0];
    let isWon = false;
    let gained = 0;
    // The round: some levels, then its end.
    let played = 0;
    let stars = 0;
    // The pages over the board.
    let map: { chapter: number; at: number } | null = null;
    let card = false;
    let focus: Focus = null;
    let pressed: string | null = null;

    const s: Shown = { from: '', to: '', t: 1, dir: 2, chosen: -1, joy: -1, time: 0, lost: false };
    const line = signal<readonly [string, string]>([game.aim, '']);
    const keys = signal('');
    const status = computed(() => keys.value || line.value[0]);
    /** What the scene already shows: the number of moves, the tile under the keys. Only the screen readers need it in words. */
    const seen = { count: signal(''), aim: signal('') };
    const written = computed(() => status.value === seen.count.value || status.value === seen.aim.value);
    const hint = computed(() => (keys.value ? '' : line.value[1]));
    const outcome = signal<Outcome | null>(null);
    const chapter = signal<Chapter>({ name: game.meta.title, count: '' });
    const say = (first: string, second = '') => {
      if (line.value[0] !== first || line.value[1] !== second) line.value = [first, second];
      keys.value = '';
    };

    const placeOf = (cell: number) => [Math.floor(cell / boardNow.width) + 1, (cell % boardNow.width) + 1] as const;
    const sayCount = () => {
      seen.count.value = shared.counted(game.counted, count);
      say(seen.count.value, count > best ? '' : shared.best(best));
    };
    const sayAim = () => {
      const what = rules.nameOf?.(state, aim, s.chosen);
      if (what) keys.value = seen.aim.value = shared.aimed(...placeOf(aim), what);
    };

    const starsNow = () => (isWon ? gained : starsFor(count, best, helped));
    const known = () => store.stars();
    /** The levels that are done, and the three that follow the last of them: nobody stays behind one level. */
    const isOpen = (index: number, all = known()) => index < levels.length && (index <= 2 || all.slice(index - 3, levels.length).some((one) => one > 0));

    const place = () => {
      const { width, height } = boardNow;
      eye = isSolid ? solidEye(layout, width, height, view) : flatEye(layout, width, height, view);
      if (isSolid) return;
      const [x, y, right, , , foot] = eye.outlineOf();
      rooms = roomsOf(layout, { x, y, width: right - x, height: foot - y });
    };
    let boardNow: Board = readBoard('.');
    const open = (board: Board, par: number) => {
      boardNow = board;
      aim = -1;
      isAimed = false;
      best = par;
      rules = game.rulesOf(board);
      view = game.viewOf(board, rules);
      place();
      history = [];
      count = 0;
      helped = false;
      begin(rules.start);
    };
    /** Everything that a position starts again. */
    const begin = (next: string) => {
      s.bump = s.pull = undefined;
      settling = 0;
      state = next;
      s.from = s.to = next;
      s.t = 1;
      s.joy = -1;
      s.lost = false;
      s.chosen = -1;
      queue = [];
      waiting = [];
      answer = [];
      wants = false;
      pointed = null;
      touched = -1;
      isWon = card = false;
      focus = null;
      view.reset?.(s);
      look();
    };
    /** Looks for the way from here, a little at each step: for a hint, and to say when there is none. */
    const look = () => {
      search = rules.isDone(state) || answer.length > 0 ? null : createSearch(rules, state);
    };
    const startLevel = (index: number) => {
      level = index;
      const { board, best: par } = readLevel(levels[index]);
      open(board, par);
      chapter.value = { name: shared.level, count: `${index + 1}/${levels.length}` };
      say(game.aim, game.advice[index] ?? shared.best(par));
    };
    const keep = () => {
      if (!isPath) return;
      store.save(count === 0 || isWon ? null : { level, state, history, count, helped });
    };

    const point = () => {
      const next = answer[0];
      if (!next) return;
      pointed = next;
      wants = false;
      helped = true;
      arrow = rules.pointer(state, next);
      const [from, to] = arrow;
      const [dx, dy] = [(to % boardNow.width) - (from % boardNow.width), Math.floor(to / boardNow.width) - Math.floor(from / boardNow.width)];
      say(shared.shown(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0, ...placeOf(from)), shared.helped);
      ctx.did?.('hint');
    };
    const askHint = () => {
      // First the move on its way: it may be the one that wins, or that loses.
      if (queue.length > 0 || s.t < 1) finish();
      if (isWon || s.lost) return s.lost ? say(shared.lost, shared.stuck) : undefined;
      // Asked again: the arrow is followed.
      if (pointed) return play(rules.steps(state, pointed));
      if (answer.length > 0) return point();
      wants = true;
      say(shared.searching);
    };
    const undo = () => {
      if (isWon) return;
      finish(false);
      const last = history.pop();
      if (last === undefined) {
        // The walk before the first move comes back too.
        if (state === rules.start && count === 0) return say(shared.nothing);
        begin(rules.start);
        // The first moves of a long level, or of a damaged one, are not in the history.
        count = 0;
      } else {
        count--;
        begin(last);
      }
      ctx.sound?.('flip');
      ctx.did?.('undo');
      sayCount();
      keep();
    };
    const again = () => {
      if (history.length === 0 && state === rules.start) return;
      count = 0;
      history = [];
      begin(rules.start);
      ctx.sound?.('flip');
      sayCount();
      keep();
    };

    const win = () => {
      isWon = true;
      gained = starsFor(count, best, helped);
      s.joy = 0;
      s.chosen = -1;
      pointed = null;
      ctx.sound?.('pop');
      say(shared.solved[gained - 1], helped ? shared.helped : '');
      ctx.did?.('done');
      if (isPath) store.win(level, gained);
      else if (isDay) store.winDay(today(), gained);
      keep();
    };
    /** The end of the joy: another level, or the end of the round. */
    const settle = () => {
      if (isTutorial) return;
      stars += gained;
      played++;
      if (isDay) outcome.value = { result: 'won', message: shared.dayDone(gained) };
      else if (played === STAGE) outcome.value = { result: 'won', message: shared.stage(stars, 3 * STAGE) };
      else {
        card = true;
        focus = 'next';
      }
    };
    /** After this one: the next level that has no star yet, else the next one. */
    const following = () => {
      const all = known();
      for (let i = level + 1; i < levels.length; i++) if (!all[i]) return i;
      const first = levels.findIndex((_, i) => !all[i]);
      return first >= 0 ? first : (level + 1) % levels.length;
    };

    // The steps.
    const nameOf = (one: string) => rules.key?.(one) ?? one;
    const land = (step: Step) => {
      if (step.counts) {
        history.push(state);
        count++;
      }
      // A walk changes the position without changing what can be done.
      const isMove = step.counts || nameOf(state) !== nameOf(step.to);
      state = step.to;
      if (isMove) {
        pointed = null;
        // The answer still holds in the middle of the move that it wants.
        if (answer[0] === state) answer = answer.slice(1);
        else if (queue.at(-1)?.to !== answer[0]) answer = [];
        look();
        keep();
        if (wants) wants = answer.length === 0;
        if (rules.isDone(state)) win();
        else if (rules.isLost?.(state)) lose();
        else sayCount();
      }
    };
    const lose = () => {
      if (s.lost) return;
      s.lost = true;
      wants = false;
      pointed = null;
      search = null;
      ctx.sound?.('warn');
      say(shared.lost, shared.stuck);
    };
    const show = (step: Step) => {
      s.from = state;
      s.to = step.to;
      s.t = 0;
      if (step.dir !== undefined) s.dir = step.dir;
      if (step.sound) ctx.sound?.(step.sound);
    };
    const play = (steps: readonly Step[]) => {
      if (steps.length === 0) return;
      s.chosen = -1;
      queue = [...steps];
      show(queue[0]);
      if (rules.pull) {
        // The next touch needs the final state now. Only the last step settles.
        while (queue.length) {
          const step = queue.shift()!;
          land(step);
          if (!queue.length || isWon || s.lost) {
            queue = [];
            settling = step.time;
            if (!settling) s.t = 1;
            break;
          }
          show(queue[0]);
        }
      }
      ctx.did?.(steps.some(({ counts }) => counts) ? 'move' : 'walk');
    };
    /** Ends what is on its way at once. `all`: with the steps that follow. */
    const finish = (all = true) => {
      while (queue.length > 0) {
        land(queue[0]);
        queue = all && !isWon ? queue.slice(1) : [];
      }
      s.from = s.to = state;
      s.t = 1;
      waiting = [];
    };
    const swipe = (dir: Dir, cell = -1) => {
      if (isWon || s.lost && !rules.swipe) return;
      if (queue.length > 0) {
        if (waiting.length < 2) waiting.push([dir, cell]);
        return;
      }
      const step = rules.swipe?.(state, dir, cell);
      if (step) play([step]);
      else {
        s.dir = dir;
        ctx.sound?.('bump');
      }
    };
    const tapCell = (cell: number, byFinger = false) => {
      if (isWon) return;
      if (queue.length > 0) finish();
      const result = rules.tap(state, cell, s.chosen);
      if (!result) {
        // Nothing there, and nothing chosen before: the tile is framed and the advice of the level comes back, rather than no answer.
        if (byFinger && game.cursor && s.chosen < 0) touched = cell;
        if (game.cursor && isPath && !s.lost && !pointed && !wants && s.chosen < 0) say(game.advice[level] ?? game.aim, game.aim);
        return;
      }
      if ('steps' in result) return play(result.steps);
      s.chosen = result.chosen;
      if (result.chosen >= 0) {
        ctx.sound?.('pickup');
        ctx.did?.('choose');
      }
    };

    // The map.
    const openMap = () => {
      if (!isPath) return;
      map = { chapter: Math.floor(level / PER_CHAPTER), at: level };
      focus = null;
      keys.value = shared.mapLevel(level + 1, known()[level] ?? 0);
    };
    const closeMap = () => {
      map = null;
      keys.value = '';
    };
    const chapters = Math.ceil(levels.length / PER_CHAPTER);
    const turnMap = (by: number) => {
      if (!map) return;
      const next = Math.max(0, Math.min(chapters - 1, map.chapter + by));
      map = { chapter: next, at: next * PER_CHAPTER };
    };
    const enter = (index: number) => {
      if (index >= levels.length) return;
      if (!isOpen(index)) {
        ctx.sound?.('error');
        keys.value = shared.closed;
        return;
      }
      closeMap();
      startLevel(index);
      keep();
    };

    const press = (id: string) => {
      if (id === 'undo') undo();
      else if (id === 'hint') askHint();
      else if (id === 'again') again();
      else if (id === 'map') openMap();
      else if (id === 'next') startLevel(following());
      else if (id === 'retry') startLevel(level), (played = Math.max(0, played - 1)), (stars -= gained);
      else if (id === 'before') turnMap(-1);
      else if (id === 'after') turnMap(1);
      else if (id === 'back') closeMap();
      else if (id.startsWith('level:')) enter(Number(id.slice(6)));
    };
    const shownButtons = () => BUTTONS.filter((id) => id !== 'map' || isPath);
    /** What can be touched now, by name. */
    const hit = (x: number, y: number): string | null => {
      if (map) {
        const boxes = mapOf(layout);
        for (const id of ['before', 'back', 'after'] as const) if (inside(boxes[id], x, y, 3) && !(id === 'before' && map.chapter === 0) && !(id === 'after' && map.chapter === chapters - 1)) return id;
        const at = boxes.levels.findIndex((box) => inside(box, x, y, 3));
        return at >= 0 && map.chapter * PER_CHAPTER + at < levels.length ? `level:${map.chapter * PER_CHAPTER + at}` : null;
      }
      if (card) return (['retry', 'next'] as const).find((id) => inside(cardBoxes(layout)[id], x, y, 4)) ?? null;
      if (isWon) return null;
      return shownButtons().find((id) => inside(layout.buttons[id], x, y, 3)) ?? null;
    };
    const touch = createTouch<string>(hit);

    let drag: { x: number; y: number; moved: boolean; cell: number } | null = null;
    const bump = (cell: number) => {
      s.bump = { cell, time: s.time };
      ctx.sound?.('wood');
    };
    const plane = (x: number, y: number) => {
      if (!eye.camera) {
        const size = eye.around(0).width;
        return [x / size, y / size];
      }
      const p: [number, number, number] = [0, 0, 0];
      if (!pickGround(eye.camera, Math.max(0, Math.min(layout.width, x)), Math.max(0, Math.min(layout.height, y)), p, 0.25)) return null;
      return [p[0], p[2]];
    };
    let blocked = false;
    const pull = (x: number, y: number, release: boolean) => {
      if (!drag || !rules.pull || isWon) return;
      const origin = plane(drag.x, drag.y);
      // At a different depth the same screen x maps to another column.
      // Measure across the original row so a vertical pull has zero dx.
      const across = plane(x, drag.y);
      const along = plane(drag.x, y);
      if (!origin || !across || !along) {
        drag.moved = true;
        return;
      }
      const result = rules.pull(state, drag.cell, across[0] - origin[0], along[1] - origin[1]);
      drag.moved ||= Math.hypot(x - drag.x, y - drag.y) >= 9;
      if (!result) return;
      if (result.blocked && !blocked) bump(drag.cell);
      blocked = result.blocked;
      s.pull = { cell: drag.cell, offset: result.offset };
      if (release && result.step) {
        drag.moved = true;
        play([{ ...result.step, time: 0 }]);
      }
    };
    const slide = (x: number, y: number) => {
      if (!drag || !rules.swipe) return;
      const [dx, dy] = [x - drag.x, y - drag.y];
      if (Math.max(Math.abs(dx), Math.abs(dy)) < (drag.moved ? game.stride ?? 40 : SURE)) return;
      // Where a finger pulls one thing among others, one pull is one move.
      if (drag.moved && game.cursor) return;
      drag = { ...drag, x, y, moved: true };
      swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0, drag.cell);
    };
    const WAY = { up: 0, right: 1, down: 2, left: 3 } as const;
    const labelOf = (id: Focus) => (id ? shared.buttons[id] : '');
    const focusOn = (id: Focus) => {
      focus = id;
      keys.value = id ? shared.chosen(labelOf(id)) : '';
    };
    const key = (action: keyof typeof WAY | 'primary' | 'secondary') => {
      if (map) {
        const way = action in WAY ? WAY[action as keyof typeof WAY] : null;
        if (way !== null) {
          const at = map.at + DX[way] + 5 * DY[way];
          if (at < 0 || at >= levels.length) return;
          map = { chapter: Math.floor(at / PER_CHAPTER), at };
          keys.value = shared.mapLevel(at + 1, known()[at] ?? 0);
        } else if (action === 'primary') enter(map.at);
        else closeMap();
        return;
      }
      if (card) {
        if (action === 'left' || action === 'right') focusOn(focus === 'next' ? 'retry' : 'next');
        else if (action === 'primary') press(focus ?? 'next');
        return;
      }
      if (isWon) return;
      if (action === 'secondary') {
        if (focus) return focusOn(null);
        if (s.chosen >= 0 && !game.cursor) return void (s.chosen = -1);
        return undo();
      }
      const list = shownButtons();
      if (focus) {
        if (action === 'primary') return press(focus);
        if (action === 'left' || action === 'right') return focusOn(list[(list.indexOf(focus as ButtonId) + (action === 'left' ? -1 : 1) + list.length) % list.length]);
        return focusOn(null);
      }
      if (action === 'primary') {
        if (game.cursor && aim >= 0) {
          tapCell(aim);
          // A move says how many there are; a choice says what is chosen.
          if (queue.length === 0) sayAim();
          return;
        }
        return focusOn('hint');
      }
      if (!game.cursor) return swipe(WAY[action]);
      if (rules.pull && s.chosen >= 0) {
        const dir = WAY[action];
        const result = rules.pull(state, s.chosen, DX[dir], DY[dir]);
        if (!result?.step) return bump(s.chosen);
        play([result.step]);
        if (!isWon) {
          aim = s.chosen = result.destination;
          isAimed = true;
        }
        return;
      }
      const { width, height } = boardNow;
      if (aim < 0) aim = Math.floor(height / 2) * width + Math.floor(width / 2);
      else {
        const [x, y] = [(aim % width) + DX[WAY[action]], Math.floor(aim / width) + DY[WAY[action]]];
        if (y >= height) return focusOn('hint');
        if (x >= 0 && y >= 0 && x < width) aim = y * width + x;
      }
      isAimed = true;
      sayAim();
    };
    /** The tile under the arrow keys, for a game where they choose. */
    let aim = -1;
    let isAimed = false;
    /** The empty tile under the last touch: framed until the next input, and never the tile of the arrow keys. */
    let touched = -1;

    const input = (event: InputEvent) => {
      if (outcome.value || event.type === 'swipe') return;
      if (event.type === 'action' || event.phase === 'down') touched = -1;
      if (event.type === 'action') {
        if (rules.pull && event.phase === 'down') {
          drag = null;
          s.pull = undefined;
          pressed = null;
          touch.cancel();
        }
        if (event.phase === 'down') key(event.action);
        return;
      }
      const { phase, x, y } = event;
      if (phase === 'down') {
        if (rules.pull) {
          blocked = false;
          s.pull = undefined;
          s.t = 1;
          settling = 0;
        }
        focus = card ? focus : null;
        isAimed = false;
        if (keys.value && !map) keys.value = '';
        touch.down(x, y);
        drag = touch.target === null && !map && !card ? { x, y, moved: false, cell: eye.pick(x, y) } : null;
        pull(x, y, false);
      } else if (phase === 'move') {
        touch.move(x, y);
        pull(x, y, false);
        slide(x, y);
      } else if (phase === 'cancel') {
        touch.cancel();
        s.pull = undefined;
        drag = null;
      } else {
        const id = touch.up(x, y);
        pull(x, y, true);
        s.pull = undefined;
        slide(x, y);
        if (id && !drag) press(id);
        else if (drag && !drag.moved && Math.hypot(x - drag.x, y - drag.y) < SURE) {
          const cell = eye.pick(x, y);
          if (cell >= 0) tapCell(cell, true);
          else s.chosen = -1;
        }
        drag = null;
      }
      pressed = drag ? null : touch.target;
    };

    const update = (dt: number) => {
      if (outcome.value) return;
      s.time += dt;
      if (settling > 0) s.t = Math.min(1, s.t + dt / settling);
      if (map || card) return;
      if (queue.length > 0) {
        s.t += dt / queue[0].time;
        if (s.t >= 1) {
          const over = s.t - 1;
          const [step] = queue;
          land(step);
          queue = isWon ? [] : queue.slice(1);
          if (queue.length > 0) {
            show(queue[0]);
            s.t = Math.min(0.9, (over * step.time) / queue[0].time);
          } else {
            s.from = s.to = state;
            s.t = 1;
            const next = waiting.shift();
            if (next && !isWon) swipe(...next);
            else if (!isWon) s.chosen = rules.follow?.(state) ?? -1;
          }
        }
      }
      if (search) {
        const found = search.step(PER_STEP);
        if (found === 'found') {
          answer = search.answer();
          search = null;
        } else if (found === 'none') lose();
      }
      if (wants && answer.length > 0 && queue.length === 0) point();
      if (s.joy >= 0 && s.joy < 1) {
        s.joy = Math.min(1, s.joy + dt / JOY);
        if (s.joy === 1) settle();
      }
      view.update?.(s);
    };

    // The start.
    if (isTutorial) {
      const { board, best: par, after } = readLevel(ctx.prepared ?? levels[0]);
      open(board, par);
      if (after) {
        begin(after);
        history = [rules.start];
        count = 1;
      }
      say(game.aim);
    } else if (isDay) {
      const day = levelOfDay(game.days, today(), game.fixed);
      open(day.board, day.best);
      chapter.value = { name: shared.day, count: '' };
      say(game.aim, shared.best(day.best));
    } else {
      const saved = store.saved((index, text) => index < levels.length && game.rulesOf(readLevel(levels[index]).board).isState(text));
      const all = known();
      const first = levels.findIndex((_, i) => !all[i]);
      startLevel(saved ? saved.level : first >= 0 ? first : 0);
      if (saved) {
        begin(saved.state);
        ({ count, helped } = saved);
        history = [...saved.history];
        say(shared.saved, game.aim);
      }
    }

    const boxOf = (target: Box): Box | null => {
      const button = BUTTONS.find((id) => upright.buttons[id].x === target.x && upright.buttons[id].y === target.y);
      return button ? layout.buttons[button] : null;
    };
    return {
      status, hint, written, outcome, input, update,
      score: signal(null),
      chapter: isTutorial ? undefined : chapter,
      render(r) {
        if (!isSolid) {
          view.ground2d(r, s, rooms);
          view.draw2d(r, s, (eye as ReturnType<typeof flatEye>).grid);
        }
        if (map) {
          drawMap(r, { ...mapOf(layout), size: layout.size, all: known(), map, last: chapters - 1, count: levels.length, chapters: game.chapters, isOpen: (index) => isOpen(index), pressed, now: level, reward: game.reward, stage: STAGE });
          return;
        }
        if (pointed && queue.length === 0) drawPointer(r, eye, arrow, s.time);
        if (isAimed && aim >= 0) eye.outline(r, aim);
        else if (touched >= 0 && queue.length === 0 && !pointed && !wants && !isWon && !s.lost) eye.outline(r, touched);
        drawHead(r, layout, { counted: game.counted, count, best, stars: starsNow() });
        if (card) drawCard(r, layout.card, layout.size, cardBoxes(layout), shared.solved[gained - 1], gained, focus, pressed);
        else if (!isWon) {
          drawKeys(r, layout, shownButtons(), {
            focus, pressed,
            flat: (id) => (id === 'undo' || id === 'again') && history.length === 0 && state === rules.start,
            strong: (id) => (s.lost ? id === 'undo' : id === 'hint'),
          });
        }
      },
      render3d: isSolid ? (r3) => view.draw3d(r3, s, (look) => r3.begin(eye.camera!, look)) : undefined,
      target3d(target) {
        const button = boxOf(target);
        if (button) return button;
        const cell = flatEye(upright, boardNow.width, boardNow.height, view).pick(target.x + target.width / 2, target.y + target.height / 2);
        return cell >= 0 ? eye.around(cell) : target;
      },
      fit(shape) {
        layout = layoutOf(shape);
        place();
      },
      field: () => eye.outlineOf(),
      dispose() {
        touch.cancel();
        keep();
      },
    };
  }

  const options: GameMeta['options'] = [
    { id: 'partie', label: shared.modes.label, choices: [{ value: 'chemin', label: shared.modes.path }, { value: 'jour', label: shared.modes.day }], default: 'chemin' },
    { id: 'vue', label: shared.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ];
  return {
    scene: SceneRenderer,
    meta: { energy: 'calm', ...game.meta, players: 1, hands: 'one', view: VIEW, wide: WIDE, around: true, options },
    create,
    cover: game.cover,
  };
}
export { DIRS };
