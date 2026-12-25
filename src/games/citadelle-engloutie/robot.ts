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

export interface Found { readonly won: boolean; readonly seconds: number; readonly run: Move; readonly reached: ReadonlySet<number>; readonly locked: readonly string[]; /** The first step when a place has no way out any more; Infinity when all of them have one. */ readonly stuck: number; readonly states: number; readonly hurts: ReadonlySet<string> }

/** `coarse`: 2 takes places a metre and twenty seconds apart as the same, for a search over a whole tide. Without `uses` it never touches a wheel. `clock`: the tide moves, so that moments ten seconds apart are not the same. */
export function explore(dive: Dive, { uses = true, clock = false, start = 0, most = 40_000, coarse = 1 } = {}): Found {
  const moves = uses ? MOVES : MOVES.filter((move) => !move.some(([input]) => input.use));
  interface Node { readonly state: State; readonly parent: Node | null; readonly move: Move; readonly into: Node[]; open: boolean }
  // A sea that comes back for ever: the same moment of the next tide is the same place.
  const round = dive.tide?.round ? 60 * (dive.tide.ebb + dive.tide.slack + dive.tide.flood) : 0;
  const slot = 600 * coarse;
  const timeOf = ({ steps }: State) => (round ? steps % round : steps);
  /** Up to the next slot, or a place where she only waits would never be seen later than once. */
  const patience = (state: State): Move => [[WAIT, Math.min(slot - (timeOf(state) % slot), round ? round - timeOf(state) : Infinity)]];
  const keyOf = (state: State) => { const { x, y, act, broken, face } = diverOf(state); return [Math.round((x * 2) / coarse), Math.round((y * 2) / coarse), act, face, broken, clock ? Math.floor(timeOf(state) / slot) : 0, state.won, ...state.taken.map((taken, i) => (dive.level.marks[i].name === 'piece' && taken ? 1 : 0)), ...state.own.map((one) => Math.round(one / (5 * coarse)))].join(); };
  const queue: Node[][] = [];
  const nodes = new Map<string, Node>();
  const [reached, hurts] = [new Set<number>(), new Set<string>()];
  const add = (node: Node) => { nodes.set(keyOf(node.state), node); if (!node.state.won) (queue[node.state.steps - start] ??= []).push(node); };
  add({ state: copyState(dive.state), parent: null, move: [], into: [], open: false });
  let best: Node | null = null;
  for (let at = 0; at < queue.length && !(clock && isDrowned(dive, { ...dive.state, steps: at })); at++) for (const node of queue[at] ?? []) for (const move of clock ? [...moves, patience(node.state)] : moves) {
    if (move[0][0].use && wheelNear(dive, node.state) < 0) continue;
    const state = copyState(node.state);
    const done: (readonly [Input, number])[] = [];
    const act = (input: Input & { readonly use?: boolean }) => {
      stepDive(dive, state, input, input.use);
      for (const { index, type } of state.events) { if (index !== undefined) reached.add(index); if (type === 'down') hurts.add(`${Math.round(state.hero.x)},${Math.round(state.hero.y)}`); }
    };
    for (const [input, count] of move) { let i = 0; for (; i < count && !state.won; i++) act(input); done.push([input, i]); }
    let more = 0;
    while (!state.won && !RESTS.includes(diverOf(state).act) && more < 300) { act(WAIT); more++; }
    done.push([WAIT, more]);
    state.events = [];
    const known = nodes.get(keyOf(state));
    if (known) { known.into.push(node); continue; }
    if (nodes.size >= most) throw new Error('too many places');
    const next: Node = { state, parent: node, move: done, into: [node], open: state.won };
    add(next);
    if (state.won && (!best || state.steps < best.state.steps)) best = next;
  }
  const open = [...nodes.values()].filter((node) => node.open);
  for (let node = open.pop(); node; node = open.pop()) for (const from of node.into) if (!from.open) { from.open = true; open.push(from); }
  const run: (readonly [Input, number])[] = [];
  for (let node = best; node; node = node.parent) run.unshift(...node.move);
  const stuck = Math.min(...[...nodes.values()].filter((node) => !node.open).map(({ state }) => state.steps));
  return { won: !!best, stuck, seconds: (best?.state.steps ?? 0) / 60, run, reached, hurts, states: nodes.size, locked: [...nodes.entries()].filter(([, node]) => !node.open).map(([key]) => key) };
}
