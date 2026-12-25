/** Bottom first. An upper-case letter is covered. A + marks a tall jar,
 * a * an empty narrow neck, which remembers its first sand even when emptied. */
export interface State {
  jars: readonly string[];
  tall: number;
  neck: number;
  lock: string;
}
export interface Move { from: number; to: number }

export function read(level: string): State {
  const jars = level.split('/');
  const tall = jars.findIndex(one => one.startsWith('+'));
  const neck = jars.indexOf('*');
  return { jars: jars.map(one => one.replace(/[+*]/g, '')), tall, neck, lock: '' };
}

export const capacity = (s: State, i: number) => i === s.tall ? 5 : 4;
export const visible = (jar: string) => jar.replace(/[A-I]/g, '?');
export const kind = (letter: string) => 'abcdefghi?'.indexOf(letter);

export function quantity(s: State, from: number, to: number): number {
  const [a, b] = [s.jars[from], s.jars[to]];
  if (!a || b === undefined || from === to) return 0;
  const sand = a.at(-1)!;
  if ((b && b.at(-1) !== sand) || (to === s.neck && s.lock && s.lock !== sand)) return 0;
  let n = 0;
  while (n < capacity(s, to) - b.length && a.at(-1 - n) === sand) n++;
  return n;
}

export const uncover = (jar: string, n: number) => jar.slice(0, -n).replace(/[A-I]$/, letter => letter.toLowerCase());

export function pour(s: State, { from, to }: Move): State | null {
  const n = quantity(s, from, to);
  if (!n) return null;
  const jars = s.jars.slice();
  jars[to] += jars[from].slice(-n);
  jars[from] = uncover(jars[from], n);
  return { ...s, jars, lock: to === s.neck ? jars[to][0] : s.lock };
}

export function moves(s: State): Move[] {
  const list: Move[] = [];
  for (let from = 0; from < s.jars.length; from++) {
    for (let to = 0; to < s.jars.length; to++) if (quantity(s, from, to)) list.push({ from, to });
  }
  return list;
}

/** A pour removes at most one boundary, and never creates one. */
export function boundaries(s: State): number {
  let count = 0;
  for (const jar of s.jars) for (let i = 1; i < jar.length; i++) {
    if (jar[i].toLowerCase() !== jar[i - 1].toLowerCase()) count++;
  }
  return count;
}
export const won = (s: State) => !boundaries(s);

// Ordinary jars are interchangeable. A different lock means different moves.
export function key(s: State): string {
  return s.jars.map((jar, i) => i === s.neck ? '*' + s.lock + jar : i === s.tall ? '+' + jar : jar).sort().join('/');
}

interface Node { state: State; cost: number; parent?: Node; move?: Move }

export const HINT_LIMIT = 450;

/** A* in buckets of equal lower bound. Prefer the last child at equal cost,
 * so a long chain of pours that each remove a boundary is cheap to follow.
 * Each yield lets the round spread a hint over several frames. */
export function* search(state: State, limit = HINT_LIMIT): Generator<void, Move[] | null | undefined> {
  const queue: Node[][] = [];
  let bound = boundaries(state);
  queue[bound] = [{ state, cost: 0 }];
  const seen = new Map([[key(state), 0]]);
  while (bound < queue.length) {
    let node = queue[bound]?.pop();
    if (!node) {
      bound++;
      continue;
    }
    if (won(node.state)) {
      const path: Move[] = [];
      while (node?.move) {
        path.push(node.move);
        node = node.parent;
      }
      return path.reverse();
    }
    if (limit-- <= 0) return undefined;
    yield;
    const cost = node.cost + 1;
    for (const move of moves(node.state)) {
      const next = pour(node.state, move)!;
      const name = key(next);
      if ((seen.get(name) ?? Infinity) <= cost) continue;
      seen.set(name, cost);
      (queue[cost + boundaries(next)] ??= []).push({ state: next, cost, parent: node, move });
    }
  }
  return null;
}

export function solve(state: State, limit = 10000) {
  const pending = search(state, limit);
  for (;;) {
    const step = pending.next();
    if (step.done) return step.value;
  }
}
