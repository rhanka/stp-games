export interface Island { x: number; y: number; need: number; edges: number[] }
export interface Edge { a: number; b: number; crosses: number[] }
export interface MapOfSea { width: number; height: number; islands: Island[]; edges: Edge[] }
export type Counts = readonly number[];

/** Reading order gives each pair just one edge and a stable place in the save. */
export function read(text: string): MapOfSea {
  const rows = text.split('/');
  const width = rows[0].length;
  const islands: Island[] = [];
  const edges: Edge[] = [];
  const last = new Map<number, number>();
  rows.forEach((row, y) => {
    if (row.length !== width || !/^[.1-8]+$/.test(row)) throw Error(text);
    let left: number | undefined;
    [...row].forEach((sign, x) => {
      if (sign === '.') return;
      const b = islands.length;
      islands.push({ x, y, need: Number(sign), edges: [] });
      for (const a of [left, last.get(x)]) {
        if (a === undefined) continue;
        for (const i of [a, b]) islands[i].edges.push(edges.length);
        edges.push({ a, b, crosses: [] });
      }
      left = b;
      last.set(x, b);
    });
  });
  if (islands.length < 2) throw Error(text);
  edges.forEach((h, i) => {
    const l = islands[h.a], r = islands[h.b];
    if (l.y !== r.y) return;
    edges.forEach((v, j) => {
      const t = islands[v.a], b = islands[v.b];
      if (l.x < t.x && t.x < r.x && t.y < l.y && l.y < b.y) {
        h.crosses.push(j);
        v.crosses.push(i);
      }
    });
  });
  return { width, height: rows.length, islands, edges };
}

export const other = ({ a, b }: Edge, i: number) => a === i ? b : a;
export const link = (map: MapOfSea, a: number, b: number) =>
  map.islands[a]?.edges.find(e => other(map.edges[e], a) === b) ?? -1;
export const empty = (map: MapOfSea) => map.edges.map(() => 0);
export const total = (island: Island, values: Counts) => island.edges.reduce((sum, e) => sum + values[e], 0);

export function cycle(map: MapOfSea, values: Counts, a: number, b: number): number[] | 'blocked' | 'crossing' {
  const e = link(map, a, b);
  if (e < 0) return 'blocked';
  if (map.edges[e].crosses.some(j => values[j])) return 'crossing';
  const next = values.slice();
  next[e] = (next[e] + 1) % 3;
  return next;
}

export function valid(map: MapOfSea, values: Counts) {
  return values.length === map.edges.length && map.edges.every(({ crosses }, e) =>
    [0, 1, 2].includes(values[e]) && (!values[e] || !crosses.some(j => values[j])));
}

export function groups(map: MapOfSea, values: Counts): number[][] {
  const unseen = new Set(map.islands.keys());
  const all: number[][] = [];
  for (const start of unseen) {
    unseen.delete(start);
    const group = [start];
    for (const i of group) for (const e of map.islands[i].edges) {
      const j = other(map.edges[e], i);
      if (values[e] && unseen.delete(j)) group.push(j);
    }
    all.push(group);
  }
  return all;
}

export function isolated(map: MapOfSea, values: Counts) {
  return groups(map, values).filter(g => g.length < map.islands.length &&
    g.every(i => total(map.islands[i], values) === map.islands[i].need)).flat();
}

export function won(map: MapOfSea, values: Counts) {
  return valid(map, values) && map.islands.every(i => total(i, values) === i.need) && groups(map, values).length === 1;
}
