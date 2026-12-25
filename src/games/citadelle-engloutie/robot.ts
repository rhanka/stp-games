/** Only for tests: from every place where the diver can stand, hang or swim, tries what a hand can ask, with the real rules. */
import { copyState, type Input, type State } from '../../platform';
import { type Dive, diverOf, isDrowned, stepDive, wheelNear } from './dive';

export type Move = readonly (readonly [Input & { readonly use?: boolean }, number])[];
const WAIT: Input = { x: 0 };
const MOVES: readonly Move[] = [
  ...[1, -1].flatMap((x): Move[] => [
    [[{ x: x * 0.5 }, 24]], [[{ x: x * 0.5 }, 90]], [[{ x }, 12]], [[{ x }, 40]],
    [[{ x: x * 0.5, jump: true }, 1], [{ x: x * 0.5 }, 30]],
    [[{ x }, 28], [{ x, jump: true }, 1], [{ x }, 40]],
    [[{ x }, 12], [{ x: 0 }, 30]],
    [[{ x, down: true }, 40]],
  ]),
  [[{ x: 0, up: true }, 40]], [[{ x: 0, down: true }, 40]], [[{ x: 0, jump: true }, 1], [WAIT, 40]], [[WAIT, 60]], [[{ x: 0, use: true }, 1], [WAIT, 240]],
];
const RESTS = ['stand', 'hang', 'swim', 'low'];

/** She waits for the next moment of the tide that counts as another place. */
const PATIENCE = 'patience';
interface Way { readonly from: Node; readonly by: Move | typeof PATIENCE; readonly took: number }
/** A place that was reached, with the state of the first time; `left`: steps from there to the way out, and `next`, what to do for it. */
export interface Node { readonly state: State; readonly parent: Node | null; readonly move: Move; readonly into: Way[]; left: number; next: Move | typeof PATIENCE | null }

export interface Found {
  readonly won: boolean; readonly seconds: number; readonly run: Move; readonly reached: ReadonlySet<number>; readonly locked: readonly string[]; readonly states: number; readonly hurts: ReadonlySet<string>;
  /** All the places, and those that she reached at `until`, where the search has stopped. */
  readonly nodes: ReadonlyMap<string, Node>; readonly passed: readonly State[];
  /** Plays the way that was found from this very state, in this dive, a look at the place after each gesture: the steps to the way out, Infinity when she does not get there. */
  replay(dive: Dive, state: State): number;
}
/** The same place at another hour. */
export function atStep(from: State, steps: number): State {
  const state = copyState(from);
  diverOf(state).seen += steps - state.steps;
  state.steps = steps;
  return state;
}

/**
 * `clock`: the tide moves, so that moments ten seconds apart are not the same. `coarse`: 2 takes places a metre and twenty seconds apart as the same. Without `uses` it never touches a wheel.
 * `starts`: from all these states and not from that of the dive. `until`: the step where it stops.
 */
export function explore(dive: Dive, { uses = true, clock = false, start = 0, most = 40_000, coarse = 1, starts = [dive.state] as readonly State[], until = Infinity } = {}): Found {
  const moves = uses ? MOVES : MOVES.filter((move) => !move.some(([input]) => input.use));
  // A sea that comes back for ever: the same moment of the next tide is the same place.
  const round = dive.tide?.round ? 60 * (dive.tide.ebb + dive.tide.slack + dive.tide.flood) : 0;
  const slot = 600 * coarse;
  const timeOf = ({ steps }: State) => (round ? steps % round : steps);
  /** Up to the next slot, or a place where she only waits would never be seen later than once. */
  const patience = (state: State): Move => [[WAIT, Math.min(slot - (timeOf(state) % slot), round ? round - timeOf(state) : Infinity)]];
  const keyOf = (state: State) => { const { x, y, act, broken, face } = diverOf(state); return [Math.round((x * 2) / coarse), Math.round((y * 2) / coarse), act, face, broken, state.steps >= until ? 'passed' : clock ? Math.floor(timeOf(state) / slot) : 0, state.won, ...state.taken.map((taken, i) => (dive.level.marks[i].name === 'piece' && taken ? 1 : 0)), ...state.own.map((one) => Math.round(one / (5 * coarse)))].join(); };
  const queue: Node[][] = [];
  const nodes = new Map<string, Node>();
  const [reached, hurts] = [new Set<number>(), new Set<string>()];
  /** One gesture in the real rules, then she comes to rest. */
  const perform = (where: Dive, state: State, move: Move): Move => {
    const done: (readonly [Input, number])[] = [];
    const act = (input: Input & { readonly use?: boolean }) => {
      stepDive(where, state, input, input.use);
      for (const { index, type } of state.events) { if (index !== undefined) reached.add(index); if (type === 'down') hurts.add(`${Math.round(state.hero.x)},${Math.round(state.hero.y)}`); }
    };
    for (const [input, count] of move) { let i = 0; for (; i < count && !state.won; i++) act(input); done.push([input, i]); }
    let more = 0;
    while (!state.won && !RESTS.includes(diverOf(state).act) && more < 300) { act(WAIT); more++; }
    done.push([WAIT, more]);
    state.events = [];
    return done;
  };
  const add = (key: string, node: Node) => { nodes.set(key, node); if (!node.state.won && node.state.steps < until) (queue[node.state.steps - start] ??= []).push(node); };
  for (const state of starts) if (!nodes.has(keyOf(state))) add(keyOf(state), { state: copyState(state), parent: null, move: [], into: [], left: Infinity, next: null });
  let best: Node | null = null;
  for (let at = 0; at < queue.length && !(clock && isDrowned(dive, { ...dive.state, steps: at + start })); at++) for (const node of queue[at] ?? []) for (const by of clock ? [...moves, PATIENCE] as const : moves) {
    const move = by === PATIENCE ? patience(node.state) : by;
    if (move[0][0].use && wheelNear(dive, node.state) < 0) continue;
    const state = copyState(node.state);
    const done = perform(dive, state, move);
    const key = keyOf(state);
    let next = nodes.get(key);
    if (!next) {
      if (nodes.size >= most) throw new Error('too many places');
      add(key, (next = { state, parent: node, move: done, into: [], left: Infinity, next: null }));
      if (state.won && (!best || state.steps < best.state.steps)) best = next;
    }
    next.into.push({ from: node, by, took: state.steps - node.state.steps });
  }
  // Back from the ways out, the nearest first.
  const back: Node[][] = [[]];
  for (const node of nodes.values()) if (node.state.won || node.state.steps >= until) { node.left = 0; back[0].push(node); }
  for (let left = 0; left < back.length; left++) for (const node of back[left] ?? []) if (node.left === left) for (const { from, by, took } of node.into) if (left + took < from.left) { from.left = left + took; from.next = by; (back[from.left] ??= []).push(from); }
  const run: (readonly [Input, number])[] = [];
  for (let node = best; node; node = node.parent) run.unshift(...node.move);
  return {
    won: !!best, seconds: (best?.state.steps ?? 0) / 60, run, reached, hurts, states: nodes.size, nodes,
    passed: [...nodes.values()].filter(({ state }) => !state.won && state.steps >= until).map(({ state }) => state),
    locked: [...nodes.entries()].filter(([, node]) => node.left === Infinity).map(([key]) => key),
    replay(where, from) {
      const state = copyState(from);
      for (let gestures = 0; gestures < 60; gestures++) {
        const next = nodes.get(keyOf(state))?.next;
        if (!next) return Infinity;
        perform(where, state, next === PATIENCE ? patience(state) : next);
        if (state.won) return state.steps - from.steps;
      }
      return Infinity;
    },
  };
}
