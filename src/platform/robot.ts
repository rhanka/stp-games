import { type Level, TILE } from './level';
import { type Input, copyState, createState, FEEL, type Feel, type State } from './state';
import { step } from './step';

/** Inputs, and for how many steps each. */
export type Run = readonly (readonly [Input, number])[];

export interface RobotOptions {
  readonly feel?: Feel;
  readonly from?: State;
  /** The step of the game, when it adds its own rules to those of the level. What it adds is kept in `state.own`. */
  readonly step?: (state: State, input: Input) => void;
  /** What else makes two states different, for the rules of the game. */
  readonly key?: (state: State) => number | string;
  /** Seconds after which all that moves is again where it was, or nearly: the robot then tells moments apart. By default, the longest turn of the level. */
  readonly turn?: number;
  /** Stops at the first way to the exit. Else it goes everywhere. */
  readonly first?: boolean;
  readonly most?: number;
}

export interface Report {
  readonly won: boolean;
  /** The quickest way that it found. */
  readonly run: Run; readonly steps: number;
  /** Marks that it could touch, by their number. */
  readonly reached: readonly boolean[];
  /** Places where it could stay without any way to the exit, nor to a fall that brings it back. Only when it goes everywhere. */
  readonly locked: readonly { readonly x: number; readonly y: number }[];
  readonly states: number;
  /** It stopped before it had seen everything. */
  readonly cut: boolean;
}

interface Node { readonly state: State; readonly parent: Node | null; readonly run: Run; readonly into: Node[]; home: boolean }

const LONGEST = 200;
/** Tiles beside a thing that moves where the moment counts. */
const NEAR = 4;
/** What it tries from each place: a little way, jumps of three lengths, there and back in the air, and to wait. */
const MOVES: readonly Run[] = [
  ...[1, -1].flatMap((x): Run[] => [
    [[{ x }, 5]], [[{ x }, 14]],
    ...[2, 9, 26].map((held): Run => [[{ x, jump: true }, held], [{ x }, LONGEST]]),
    [[{ x: 0, jump: true }, 14], [{ x, jump: true }, 12], [{ x }, LONGEST]],
    [[{ x, jump: true }, 20], [{ x: 0 }, LONGEST]],
    [[{ x, jump: true }, 26], [{ x: -x }, LONGEST]],
    [[{ x }, 6], [{ x, jump: true }, 26], [{ x }, LONGEST]],
  ]),
  [[{ x: 0, jump: true }, 26], [{ x: 0 }, LONGEST]],
  [[{ x: 0 }, 10]],
];
const CLIMBS: readonly Run[] = [[[{ x: 0, up: true }, 12]], [[{ x: 0, down: true }, 12]], [[{ x: 0, down: true, jump: true }, 2], [{ x: 0 }, LONGEST]]];

const restsOn = ({ hero, down, won }: State) => won || down > 0 || hero.ground || (hero.mode !== 'free' && hero.mode !== 'pull');

/** Plays a level with its real rules, from every place that it finds: whether it can be finished, what can be reached, and where one is locked. */
export function explore(level: Level, options: RobotOptions = {}): Report {
  const { feel = FEEL, first = false, most = 60_000, key: own } = options;
  const advance = options.step ?? ((state: State, input: Input) => step(level, state, input, feel));
  const timed = [...(level.movers ?? []), ...(level.ropes ?? []), ...(level.throwers ?? []), ...(level.winds ?? []), ...(level.gates ?? [])].map(({ every = 0 }) => every);
  const turn = Math.round((options.turn ?? Math.max(0, ...timed)) * 60);
  const slice = Math.max(6, turn / 10);
  // The moment counts only where something moves: the columns that it can reach, and those from which one can jump there.
  const near = new Uint8Array(level.width);
  const mark = (from: number, to: number) => near.fill(1, Math.max(0, Math.floor(from - NEAR)), Math.max(0, Math.ceil(to + NEAR)));
  for (const { x, w, path = [], turn: radius = 0 } of level.movers ?? []) { const far = [0, ...path.map(([dx]) => dx)]; mark(x + Math.min(...far) - Math.abs(radius), x + Math.max(...far) + Math.abs(radius) + w); }
  for (const { x, length } of level.ropes ?? []) mark(x - length, x + length);
  for (const { x, w, every } of [...(level.winds ?? []), ...(level.gates ?? [])]) if (every) mark(x, x + w);
  if (level.throwers?.length) near.fill(1);
  const keyOf = (state: State) => {
    const { hero, steps } = state;
    const fast = Math.abs(hero.vx) > feel.run * 0.6 ? Math.sign(hero.vx) : 0;
    return `${Math.round(hero.x * 2)},${Math.round(hero.y * 2)},${fast},${hero.mode},${hero.rider},${turn > 0 && near[Math.floor(hero.x)] ? Math.floor((steps % turn) / slice) : 0},${own?.(state) ?? ''}`;
  };
  const nodes = new Map<string, Node>();
  const reached = level.marks.map(() => false);
  const act = (state: State, input: Input) => { advance(state, input); for (const { index } of state.events) if (index !== undefined) reached[index] = true; };
  // By the time that it takes: the first way to the exit is the quickest. One list for each number of steps.
  const queue: Node[][] = [];
  const add = (node: Node) => void (queue[node.state.steps] ??= []).push(node);
  const start = options.from ? copyState(options.from) : createState(level, feel);
  const root: Node = { state: start, parent: null, run: [], into: [], home: false };
  nodes.set(keyOf(start), root);
  add(root);
  let best: Node | null = null;
  const climbs = level.tiles.some((tile) => tile & (TILE.ladder | TILE.ledge));
  let cut = false;
  search: for (let at = 0; at < queue.length; at++) for (const node of queue[at] ?? []) {
    const { hero } = node.state;
    for (const move of climbs || hero.mode !== 'free' ? [...MOVES, ...CLIMBS] : MOVES) {
      const state = copyState(node.state);
      const run: [Input, number][] = [];
      play: for (const [input, length] of move) {
        let count = 0;
        const last = length === LONGEST;
        while (count < length) {
          act(state, input);
          count++;
          if (state.won || state.down > 0 || (last && restsOn(state))) { run.push([input, count]); break play; }
        }
        run.push([input, count]);
      }
      // A step to the side can end in the air: the fall belongs to it.
      if (!restsOn(state)) {
        const [input] = move[move.length - 1];
        let count = 0;
        while (!restsOn(state) && count < LONGEST) { act(state, { x: input.x }); count++; }
        run.push([{ x: input.x }, count]);
      }
      if (state.down > 0) { node.home = true; continue; }
      if (!restsOn(state)) continue;
      state.events = [];
      const key = keyOf(state);
      let next = nodes.get(key);
      if (!next) {
        if (nodes.size >= most) { cut = true; continue; }
        next = { state, parent: node, run, into: [], home: state.won };
        nodes.set(key, next);
        if (state.won) { best ??= next; if (state.steps < best.state.steps) best = next; if (first) break search; } else add(next);
      }
      next.into.push(node);
    }
  }
  const run: (readonly [Input, number])[] = [];
  for (let node = best; node; node = node.parent) run.unshift(...node.run);
  const locked: { x: number; y: number }[] = [];
  if (!first) {
    const open = [...nodes.values()].filter(({ home }) => home);
    const free = new Set(open);
    for (let node = open.pop(); node; node = open.pop()) for (const from of node.into) if (!free.has(from)) { free.add(from); open.push(from); }
    for (const node of nodes.values()) if (!free.has(node)) locked.push({ x: node.state.hero.x, y: node.state.hero.y });
  }
  return { won: best !== null, run, steps: best?.state.steps ?? 0, reached, locked, states: nodes.size, cut };
}

/** Plays inputs again. */
export function replay(level: Level, run: Run, options: Pick<RobotOptions, 'feel' | 'from' | 'step'> = {}): State {
  const { feel = FEEL } = options;
  const state = options.from ? copyState(options.from) : createState(level, feel);
  const advance = options.step ?? ((one: State, input: Input) => step(level, one, input, feel));
  for (const [input, count] of run) for (let i = 0; i < count; i++) advance(state, input);
  return state;
}
