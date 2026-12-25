/** Only for tests: from every place where the diver can stand, hang or swim, tries what a hand can ask, with the real rules. */
import { copyState, type Input, type State, tileAt } from '../../platform';
import { isWall } from '../../platform/body';
import type { Act, Weight } from '../../platform/weight';
import { breath, CYCLE } from './breath';
import { createDive, type Dive, diverOf, isDrowned, stepDive, wheelNear } from './dive';

export type Move = readonly (readonly [Input & { readonly use?: boolean }, number])[];
const WAIT: Input = { x: 0 };
export const MOVES: readonly Move[] = [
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

/**
 * How fast she may go, in tiles a second: [to a side, up]. Nothing in these rooms carries her to a side: neither the water, which only lifts her, nor the slabs, which do not move. A room with a
 * floor that moves has to add the speed of that floor here.
 */
export function limitOf(act: Act, weight: Weight): readonly [side: number, up: number] {
  switch (act) {
    // Her own legs, a jump included: its speed is that of the run before it, and it rises by its own strength.
    case 'stand': case 'air': case 'land': case 'knee': return [weight.run, Math.sqrt(2 * weight.gravity * Math.max(weight.high, weight.leap))];
    case 'roll': return [(weight.rolls * 60) / weight.roll, 0];
    case 'low': return [weight.crawl, 0];
    // The water lifts her at 3 at most.
    case 'swim': return [weight.swim, 3];
    // On bent legs, or by the hands, she is led along a short way that is known: to an edge less than a tile away, or up three tiles in a third of a second. 0.25 tile in a step at most.
    case 'bend': case 'catch': case 'hang': case 'pull': case 'lower': case 'out': case 'step': return [15, 15];
    // After a blow, back to the last safe place.
    case 'hurt': return [Infinity, Infinity];
  }
}
/** What is wrong with the way out of the water that has just begun: an edge out of reach of the arms, or stone between it and her; null when nothing is. */
function badExit({ level, weight }: Dive, state: State): string | null {
  const { x, fromY, toY } = diverOf(state);
  const rows = Array.from({ length: Math.round(toY) + 2 - Math.floor(fromY) }, (_, i) => Math.floor(fromY) + i);
  const stone = rows.find((row) => isWall(tileAt(level, Math.floor(x), row)));
  return toY - fromY > weight.reach + weight.grip ? `out of the water from ${fromY.toFixed(2)} to an edge at ${toY}` : stone !== undefined ? `out of the water through the stone at ${x.toFixed(2)},${stone}` : null;
}
/** What is too fast in the step that has just been played, from where she was before it; null when nothing is. A way that needs it goes through a fault of the rules, and proves nothing. */
export function tooFast(dive: Dive, before: { readonly act: Act; readonly x: number; readonly y: number }, state: State): string | null {
  const { weight } = dive;
  const { act, x, y, vx } = diverOf(state);
  if (act === 'out' && before.act !== 'out') { const wrong = badExit(dive, state); if (wrong) return wrong; }
  // A step can begin in one act and end in another.
  const [[side, up], [side2, up2]] = [limitOf(before.act, weight), limitOf(act, weight)];
  const [across, rise] = [Math.abs(x - before.x) * 60, (y - before.y) * 60];
  // On the way up, a jump whose head meets the corner of a stone passes beside it: 0.2 tile at most, in one step, and no speed is left of it (`air` in src/platform/weight.ts).
  const corner = before.act === 'air' && rise > 0 ? 0.2 * 60 : 0;
  return across > Math.max(side, side2) * 1.01 + corner + 0.01 || Math.abs(vx) > Math.max(side, side2) * 1.01 || rise > Math.max(up, up2) * 1.01 + 0.01 ? `${before.act}, then ${act}: last edge ${diverOf(state).lip.toFixed(2)}, speed ${vx.toFixed(1)}, ${across.toFixed(1)} to a side and ${rise.toFixed(1)} up, at ${before.x.toFixed(2)},${before.y.toFixed(2)}` : null;
}

/** She waits for the next moment of the tide that counts as another place. */
const PATIENCE = 'patience';
interface Way { readonly from: Node; readonly by: Move | typeof PATIENCE; readonly took: number }
/** A place that was reached, with the state of the first time; `left`: steps from there to the way out, and `next`, what to do for it. */
export interface Node { readonly state: State; /** That was given to the search. */ readonly given?: State; readonly parent: Node | null; readonly move: Move; readonly into: Way[]; left: number; next: Move | typeof PATIENCE | null }

export interface Found {
  readonly won: boolean; readonly seconds: number; readonly run: Move; /** The one of `starts` where `run` begins. */ readonly origin: State | null; readonly reached: ReadonlySet<number>; readonly locked: readonly string[]; readonly states: number; readonly hurts: ReadonlySet<string>;
  /** All the places, and those that she reached at `until`, where the search has stopped. */
  readonly nodes: ReadonlyMap<string, Node>; readonly passed: readonly State[];
  /** Plays on from this very state, in this dive, first by the ways that were found, then by a search of its own: the steps to the way out, Infinity when she does not get there. `known`: the very states that are proved, with their steps to the way out. It stops at one of them, and adds its own. */
  replay(dive: Dive, state: State, known?: Map<string, number>): number;
  /**
   * The same from each place that was reached, at its hour: the places where she does not get there, the steps of the longest way, and how many were played. A place whose gesture has led to
   * the very state of another one that is proved is proved with it; all the others are played, one by one. `share`: a test plays those of one number out of so many, the other tests
   * play the rest. `tell`: how far it is, every two hundred places.
   */
  prove(dive: Dive, play?: (state: State, known: Map<string, number>) => number, share?: readonly [number: number, of: number], tell?: (far: string) => void): Promise<{ readonly lost: readonly string[]; readonly longest: number; readonly played: number }>;
}

/** All the gestures that lead to a place, and the state where they begin. */
export function wayTo(last: Node | null): readonly [Move, State | null] {
  const run: Move[number][] = [];
  let origin: State | null = null;
  for (let node = last; node; node = node.parent) { run.unshift(...node.move); origin = node.given ?? null; }
  return [run, origin];
}
/** `r12 Rj1 n30`: to the right with care for 12 steps, one step of a jump at a run to the right, nothing for 30. L and l: to the left; u, d: up and down; x: the wheel. */
export function written(run: Move): string {
  const all: [string, number][] = [];
  for (const [{ x, jump, up, down, use }, count] of run) {
    const word = (x > 0.6 ? 'R' : x > 0 ? 'r' : x < -0.6 ? 'L' : x < 0 ? 'l' : 'n') + (jump ? 'j' : '') + (up ? 'u' : '') + (down ? 'd' : '') + (use ? 'x' : '');
    if (count && all.at(-1)?.[0] === word) all.at(-1)![1] += count;
    else if (count) all.push([word, count]);
  }
  return all.map(([word, count]) => word + count).join(' ');
}
const PULLS: Readonly<Record<string, number>> = { R: 1, r: 0.5, n: 0, l: -0.5, L: -1 };
export const readWay = (text: string): Move => text.split(' ').map((one) => {
  const [, word, count] = /^([RrLln][judx]*)(\d+)$/.exec(one)!;
  return [{ x: PULLS[word[0]], jump: word.includes('j'), up: word.includes('u'), down: word.includes('d'), use: word.includes('x') }, Number(count)] as const;
});
/** Plays a written way in a new round of a room: the steps to the way out, or Infinity. */
export function follow(dive: Dive, way: string): number {
  for (const [input, count] of readWay(way)) for (let i = 0; i < count; i++) { stepDive(dive, dive.state, input, input.use); if (dive.state.won) return dive.state.steps; }
  return Infinity;
}
/** The places where a blow brings her back, among all those that were reached, where she is hurt again without having done anything, during `steps` steps. */
export function unsafe(dive: Dive, nodes: ReadonlyMap<string, Node>, steps: number): string[] {
  const places = new Map<string, State>();
  for (const { state } of nodes.values()) { const { safeX, safeY } = diverOf(state); places.set([dive.room.jets ? safeX : Math.round(safeX * 10), safeY].join(), state); }
  return [...places].filter(([, from]) => {
    // A dry search can reach a home after the real flood. Start a fresh tide there, even for a winning node.
    const state = dive.room.jets ? createDive(dive.room, 'vif').state : copyState(from);
    const diver = diverOf(state);
    if (dive.room.jets) { const { safeX, safeY } = diverOf(from); Object.assign(diver, { safeX, safeY }); }
    Object.assign(diver, { x: diver.safeX, y: diver.safeY, vx: 0, vy: 0, h: dive.weight.tall, peak: diver.safeY, slab: -1, broken: 0, act: 'stand', since: 0, ground: true, rider: -1, mode: 'free' });
    for (let i = 0; i < steps && !state.won; i++) { stepDive(dive, state, WAIT); if (state.events.some(({ type }) => type === 'down')) return true; }
    return false;
  }).map(([place]) => place);
}

/**
 * `clock`: the tide moves, so that moments `every` ten seconds apart are not the same. Without `uses` it never touches a wheel.
 * `first`: stops at the first way out that it meets, for a proof that needs one and not the nearest.
 * `homes`: the place where a blow brings her back counts too. Without it, two divers who are stung at the same place and brought back to two different ones are one for this search, and it does not
 * see that the second one is shut in: only the whole proof does, that plays each place from its very state (paces.ts). It makes many more places where the room is large.
 * `starts`: from all these states and not from that of the dive. `until`: the step where it stops. `settles`: she can also wait until the water of the basins has come to rest.
 */
export function explore(dive: Dive, { uses = true, clock = false, start = 0, most = 40_000, every = 10, starts = [dive.state] as readonly State[], until = Infinity, settles = false, homes = false, choices = undefined as ((state: State) => readonly Move[]) | undefined, first = false } = {}): Found {
  const moves = uses ? MOVES : MOVES.filter((move) => !move.some(([input]) => input.use));
  // A sea that comes back for ever: the same moment of the next tide is the same place.
  const round = dive.tide?.round ? 60 * (dive.tide.ebb + dive.tide.slack + dive.tide.flood) : 0;
  const slot = 60 * every;
  // In a jet room the absolute step determines the tide and every intake. Keep the whole body, including velocity and return.
  const jet = dive.room.jets?.[0];
  const timeOf = ({ steps }: State) => (round ? steps % round : steps);
  /** Up to the next slot, or a place where she only waits would never be seen later than once. Without a clock, ten seconds: the water that runs changes less in one than what tells two places apart. */
  const patience = (state: State): Move => {
    // At low sea, wait for the next change of the breath instead of waiting ten seconds for a basin.
    if (jet && !clock) {
      const phase = breath(state.steps, -Infinity, jet);
      let wait = 1;
      while (wait < CYCLE && breath(state.steps + wait, -Infinity, jet) === phase) wait++;
      return [[WAIT, wait]];
    }
    return [[WAIT, clock ? Math.min(slot - (timeOf(state) % slot), round ? round - timeOf(state) : Infinity, until - state.steps) : 600]];
  };
  const all = clock || settles ? [...moves, PATIENCE] as const : moves;
  const gesture = (by: Move | typeof PATIENCE, state: State): Move => (by === PATIENCE ? patience(state) : by);
  const keyOf = (state: State) => {
    if (jet) return JSON.stringify(state);
    const { x, y, act, broken, face, safeX, safeY } = diverOf(state); return ['', homes ? `${Math.round(safeX)}/${safeY}` : '', Math.round(x * 2), Math.round(y * 2), act, face, broken, state.steps >= until ? 'passed' : clock ? Math.floor(timeOf(state) / slot) : 0, state.won, ...state.taken.map((taken, i) => (dive.level.marks[i].name === 'piece' && taken ? 1 : 0)), ...state.own.map((one) => Math.round(one / 5))].join(); };
  const queue: Node[][] = [];
  const nodes = new Map<string, Node>();
  const [reached, hurts] = [new Set<number>(), new Set<string>()];
  /** One gesture in the real rules, then she comes to rest. */
  const perform = (where: Dive, state: State, move: Move): Move => {
    const done: (readonly [Input, number])[] = [];
    const act = (input: Input & { readonly use?: boolean }) => {
      const { act: name, x, y } = diverOf(state);
      stepDive(where, state, input, input.use);
      const fault = tooFast(where, { act: name, x, y }, state);
      if (fault) throw new Error(`too fast: ${fault}`);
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
  for (const state of starts) if (!nodes.has(keyOf(state))) add(keyOf(state), { state: copyState(state), given: state, parent: null, move: [], into: [], left: Infinity, next: null });
  let best: Node | null = null;
  for (let at = 0; at < queue.length && !(first && best) && !(clock && isDrowned(dive, { ...dive.state, steps: at + start })); at++) for (const node of queue[at] ?? []) for (const by of choices?.(node.state) ?? all) {
    const move = gesture(by, node.state);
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
  const [run, origin] = wayTo(best);
  /**
   * A state to the last number, for the moment of the tide where it is: two that have the same go on in the same way. What only grows at rest is not told apart over a hundred steps, more than
   * all that a rest is compared with, nor the last edge once it is too late to jump from it (src/platform/weight.ts).
   */
  const exactOf = (state: State): string => {
    if (jet) return keyOf(state);
    const { since, seen, lip, ...hero } = diverOf(state);
    return JSON.stringify([0, clock ? timeOf(state) : 0, RESTS.includes(hero.act) ? Math.min(since, 100) : since, state.steps - seen, hero.late > 0 ? lip : 0, hero, state.taken, state.own]);
  };
  const work = { met: 0, looked: 0, whole: 0 };
  const replay = (where: Dive, from: State, known?: Map<string, number>): number => {
    const state = copyState(from);
    const seen = new Set<string>();
    /** The very states of this way, with their hours. */
    const trail: (readonly [string, number])[] = [];
    /** What is known of the end is known of all that led to it. */
    const learn = (steps: number, left: number, more: typeof trail = []): number => {
      for (const [key, at] of [...trail, ...more]) known?.set(key, steps - at + left);
      return steps - from.steps + left;
    };
    /** The steps from this very state to the way out, when another way has gone through it. */
    const metAt = (now: State): number | undefined => (now.won ? 0 : known?.get(exactOf(now)));
    for (;;) {
      const left = metAt(state);
      if (left !== undefined) { if (!state.won) work.met++; return learn(state.steps, left); }
      if (known) trail.push([exactOf(state), state.steps]);
      const key = keyOf(state);
      const next = nodes.get(key)?.next;
      if (!next || seen.has(key)) break;
      seen.add(key);
      perform(where, state, gesture(next, state));
    }
    // It is not quite where the first one was, and the same gestures miss: a search of its own from this very state, that tries first what was near the way out.
    work.looked++;
    interface Try { readonly state: State; readonly far: number; readonly way: typeof trail }
    const open: Try[] = [{ state, far: 0, way: [] }];
    const tried = new Set([keyOf(state)]);
    for (let looks = 0; open.length && looks < 400; looks++) {
      const [{ state: now, way }] = open.splice(open.reduce((best, { far }, i) => (far < open[best].far ? i : best), 0), 1);
      for (const by of choices?.(now) ?? all) {
        const move = gesture(by, now);
        if (move[0][0].use && wheelNear(where, now) < 0) continue;
        const then = copyState(now);
        perform(where, then, move);
        const left = metAt(then);
        if (left !== undefined) return learn(then.steps, left, way);
        const after = keyOf(then);
        if (tried.has(after)) continue;
        tried.add(after);
        // What is near the way out counts more than the time that is spent, or all the ways to wait for the sea would be tried side by side. A place that the first search has not seen comes after those that it knows, and is tried too.
        open.push({ state: then, far: then.steps - state.steps + 3 * Math.min(nodes.get(after)?.left ?? Infinity, 6000), way: known ? [...way, [exactOf(then), then.steps]] : way });
      }
    }
    // Still nothing: all that can be done from this very state, without a choice.
    work.whole++;
    const whole = explore(where, { clock, every, settles, homes, choices, starts: [from], start: from.steps, most, first: true });
    if (!whole.won) return Infinity;
    trail.length = 0;
    const end = Math.round(whole.seconds * 60);
    for (let node: Node | null = [...whole.nodes.values()].find(({ state }) => state.won && state.steps === end)!.parent; node; node = node.parent) trail.push([exactOf(node.state), node.state.steps]);
    return learn(end, 0);
  };
  return {
    won: !!best, seconds: (best?.state.steps ?? 0) / 60, run, origin, reached, hurts, states: nodes.size, nodes,
    passed: [...nodes.values()].filter(({ state }) => !state.won && state.steps >= until).map(({ state }) => state),
    locked: [...nodes.entries()].filter(([, node]) => node.left === Infinity).map(([key]) => key),
    replay,
    async prove(where, play = (state, known) => replay(where, state, known), [mine, of] = [0, 1], tell) {
      const lefts = new Map<Node, number>();
      const lost: string[] = [];
      let [played, count] = [0, 0];
      const known = new Map<string, number>();
      // A place where others begin is proved in the part of one of them, and is played itself only when one of them is lost.
      const inner = new Set([...nodes.values()].map(({ parent }) => parent));
      const need = new Set<Node>();
      const total = Math.ceil([...nodes.values()].filter((one) => !one.state.won && !inner.has(one)).length / of);
      // The last ones first: what a place has led to comes after it.
      for (const [key, node] of [...nodes].reverse()) {
        let left = node.state.won ? 0 : lefts.get(node);
        if (left === undefined) {
          if (inner.has(node) ? !need.has(node) : count++ % of !== mine) continue;
          played++;
          // A pause too, or nothing of it would be written when the runner is stopped.
          if (tell && played % 200 === 0) { tell(`${played} of ${total} played, ${lost.length} without a way out, ${work.met} ended in a state that was proved, ${work.looked} searched, ${work.whole} from end to end,`); await new Promise((done) => { setTimeout(done, 5); }); }
          left = play(node.state, known);
          if (left === Infinity) { lost.push(key); if (node.parent) need.add(node.parent); continue; }
        }
        lefts.set(node, left);
        const { parent } = node;
        if (parent) lefts.set(parent, Math.min(lefts.get(parent) ?? Infinity, left + node.state.steps - parent.state.steps));
      }
      return { lost, longest: Math.max(0, ...lefts.values()), played };
    },
  };
}
