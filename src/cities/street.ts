/** What stands along a road, and how a theme draws it: a brick is a function that gets a stretch of the road and writes faces. */
import { chance, dim, type Mason, type Paint, type V } from './mason';
import type { Language, Theme } from './theme';

/** Light in the air, or a pool of light on the ground: the city shows them as `halo`. */
export interface Glow { readonly at: V; readonly size: number; readonly paint: Paint; readonly strength: number; readonly flat?: boolean }

/** 3: next to the eye. 2: the street around. 1: further on. 0: far away. */
export type Detail = 0 | 1 | 2 | 3;

/** A stretch of road and what is needed to build beside it. */
export interface Site {
  /** On a starting grid, split a large object into consecutive smaller jobs. */
  defer?(tasks: (() => void)[]): void;
  readonly m: Mason;
  readonly theme: Theme;
  readonly language: Language;
  readonly detail: Detail;
  /** From one metre of the lap to another. */
  readonly from: number;
  readonly to: number;
  readonly glows: Glow[];
  /** The point at `s` metres of the lap, `d` metres to the right of its line, `y` metres over the road. */
  at(s: number, d: number, y: number): V;
  /** The way of the race there, on the ground. */
  way(s: number): V;
  half(s: number): number;
  /** Metres from the line to the barrier, on this side (-1 or 1). */
  edge(s: number, side: number): number;
  /** The road shows what shines, upside down. */
  readonly wet: boolean;
  /** Our road and its barriers, or the sides alone. */
  readonly road: boolean;
  /** Metres of ground on this side of the line, up to where another street begins. */
  room(s: number, side: number): number;
  /** No road here: the game draws it, or nobody drives there. */
  bare(s: number): boolean;
}

export type Lamp = (site: Site, s: number, side: -1 | 1) => void;
export type Barrier = (site: Site, from: number, to: number, side: -1 | 1) => void;
/** Someone at this place. `back` is a unit vector on the ground, against the race: towards who comes. */
export type Person = (site: Site, at: V, back: V, seed: number) => void;
export type Extra = (site: Site) => void;

const STEP = 6;
/** Every `gap` metres of the lap, in this stretch. */
export function every({ from, to }: Site, gap: number, draw: (s: number, i: number) => void, shift = 0): void {
  for (let i = Math.ceil((from - shift) / gap); i * gap + shift < to; i++) draw(i * gap + shift, i);
}

/** The ground, the road when it is dry, its marks and its barriers. A wet road is made apart, since it is translucent. */
export function ground(site: Site): void {
  const { m, theme: { road, barrier }, detail, from, to, at, edge, bare, room, wet } = site;
  const up: V = [0, 1, 0];
  const over = wet ? 0.02 : 0.03;
  for (let s = from; s < to; s += STEP) {
    const end = Math.min(to, s + STEP);
    m.base = at(s, 0, 0);
    const strip = (paint: Paint, d0: number, d1: number, e0: number, e1: number, y: number) => m.face(paint, up, at(s, d0, y), at(s, d1, y), at(end, e1, y), at(end, e0, y));
    m.use(road.pavement[1]);
    for (const side of [-1, 1]) {
      const [a, b] = [side * edge(s, side), side * edge(end, side)];
      const [p, q] = [side * Math.max(Math.abs(a), room(s, side)), side * Math.max(Math.abs(b), room(end, side))];
      strip(road.pavement[0], a, p, b, q, 0.12);
    }
    if (!site.road || bare(s)) continue;
    for (const side of [-1, 1] as const) barrier(site, s, end, side);
    if (!wet) {
      m.use(road.wet === null ? road.coat[1] : 'satin'); // a wet road, on a device that cannot afford it
      strip(road.coat[0], -edge(s, -1), edge(s, 1), -edge(end, -1), edge(end, 1), 0);
    }
    if (road.setts && detail > 1) stones(site, s, end);
    m.use(wet ? 'enamel' : 'matte', wet ? road.glow : 0);
    marks(site, s, end, over);
  }
}

/** The line in the middle, and the edges of the road. */
export function marks({ m, theme: { road: { line, kerbs } }, detail, at, half }: Site, s: number, end: number, over = 0.03): void {
  const up: V = [0, 1, 0];
  if (line && Math.round(s / STEP) % 2 === 0) m.face(line, up, at(s, -0.07, over), at(s, 0.07, over), at(end, 0.07, over), at(end, -0.07, over));
  if (kerbs) {
    const parts = detail > 1 ? 4 : 2;
    for (const side of [-1, 1]) for (let i = 0; i < parts; i++) {
      const [p, q] = [s + ((end - s) * i) / parts, s + ((end - s) * (i + 1)) / parts];
      const [a, b] = [half(p) * side, half(q) * side];
      m.face(kerbs[i % 2], up, at(p, a - side * 0.8, over), at(p, a, over), at(q, b, over), at(q, b - side * 0.8, over));
    }
  } else if (line && detail > 0) for (const side of [-1, 1]) {
    const [a, b, middle] = [half(s) * side, half((s + end) / 2) * side, (s + end) / 2];
    m.face(line, up, at(s, a - side * 0.75, over), at(s, a, over), at(middle, b, over), at(middle, b - side * 0.75, over));
  }
}

/** Courses of stones: a tone for each course, and some stones apart. */
function stones({ m, theme: { road }, detail, at, half }: Site, from: number, to: number): void {
  const deep = detail > 2 ? 0.75 : 1.5;
  const up: V = [0, 1, 0];
  m.use('matte');
  for (let s = from, i = Math.round(from / deep); s < to - 0.01; s += deep, i++) {
    const [end, wide] = [Math.min(to, s + deep), half(s)];
    const tone = (...seeds: number[]) => dim(road.coat[0], 0.92 + chance(i, ...seeds) * 0.16);
    m.face(tone(1), up, at(s + 0.04, -wide, 0.015), at(s + 0.04, wide, 0.015), at(end, wide, 0.015), at(end, -wide, 0.015));
    const gap = detail > 2 ? 1.5 : 3;
    for (let k = 0, d = -wide + chance(i, 2) * gap; d < wide - 0.8; k++, d += gap) {
      m.face(tone(k, 3), up, at(s + 0.04, d, 0.025), at(s + 0.04, d + 0.8, 0.025), at(end, d + 0.8, 0.025), at(end, d, 0.025));
    }
  }
}

/** The public, behind the barrier: two rows near the eye, one further. */
export function crowd(site: Site, here: (s: number, side: number) => boolean = () => true): void {
  const { theme: { crowd: { density }, person }, detail, at, edge, way } = site;
  if (detail === 0) return;
  for (const side of [-1, 1]) for (let row = 0; row < (detail === 3 ? 2 : 1); row++) every(site, detail > 1 ? 1.1 : 2.6, (s, i) => {
    // By groups, as people stand.
    if (!here(s, side) || chance(i, side, row) > density * (0.3 + 0.7 * Math.sin(s / 9 + side) ** 2)) return;
    const [x, , z] = way(s);
    person(site, at(s, side * (edge(s, side) + 1 + row * 0.75 + chance(i, side, row, 2) * 0.35), 0.12), [-x, 0, -z], i * 4 + row * 2 + side);
  }, chance(row, side) * 0.8);
}

export function lamps(site: Site, here: (s: number, side: number) => boolean = () => true): void {
  every(site, 18, (s, i) => {
    const side = i % 2 ? 1 : -1;
    if (here(s, side)) site.theme.lamp(site, s, side);
  });
}
