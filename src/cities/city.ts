/**
 * A place, read by a theme, along the track of a game. The circuit is cut in pieces of some tens of metres: each one is a model in the detail that
 * its distance asks for, made a little in each frame before it is needed, and shown by one call when the eye can see it.
 */
import { type Mesh, type Model, type Renderer3D, soup } from './engine';
import { added, facade, type Front, plain, roof } from './house';
import { chance, dim, Mason, mix, pick, type V } from './mason';
import { type Path, wrap } from './path';
import { type Place, piecesOf } from './place';
import { crowd, type Detail, type Glow, ground, lamps, type Site } from './street';
import type { Language, Theme } from './theme';

/** Where the eye is, what it looks at as a unit vector on the ground, and the tangent of half of its width. */
export interface Sight { readonly x: number; readonly z: number; readonly lookX: number; readonly lookZ: number; readonly wide: number }

export interface CityOptions {
  /** Metres from the line to the barrier, on the left (-1) or on the right (1). Default: 0.6 more than half of the road. */
  readonly edge?: (s: number, side: number) => number;
  /** Our road, with its marks and its barriers. Without it, only the sides: the game has its own road. Default: true. */
  readonly road?: boolean;
  /** No road here: the game draws it, or nobody drives there. */
  readonly bare?: (s: number) => boolean;
  readonly language?: Language;
}

/** What the scenery may cost in one frame, in triangles. The rest of the 100,000 of a frame is for the game. */
export const SHARE = { high: 65_000, medium: 40_000, low: 20_000, plain: 20_000 } as const;
/** Up to how many metres from the eye a piece has the details 3, 2 and 1. */
const REACH = { high: [44, 105, 230], medium: [0, 62, 190], low: [0, 0, 85], plain: [0, 0, 85] } as const;
/** Models that are kept: the ones around the eye, and those that come next. */
const SLOTS = 40;
/** Milliseconds of a frame for the models that come next, in the race and before its start. */
const WORK = { race: 2, warm: 12 };
/** Pieces in one frame: with the monuments, the horizon and the wet road, 25 calls. */
const PIECES = 21;
const GLOWS_TO = 190;
/** Triangles kept for the lights in the air and the wet road. */
const LIGHTS = 1700;
/** And, in a theme with things that go with the eye, what they cost. */
export const AIR = { high: 84, medium: 84, low: 42, plain: 522 } as const;
/** And, in that theme, for the detailed karts: at the medium drawing, their whole scene is close to its own limit. */
const KARTS = { high: 0, medium: 1200, low: 0, plain: 0 } as const;

interface Made { readonly key: number; readonly model: Model; readonly glows: readonly Glow[]; readonly slot: number; used: number }
interface Draft { readonly key: number; readonly site: Site; readonly tasks: (() => void)[] }

export class City {
  readonly count: number;
  private readonly fronts: Front[][];
  private readonly middles: V[];
  /** For each step of the lap, on the left then on the right, the metres of ground up to where another street begins. */
  private readonly room: Uint8Array;
  private readonly made = new Map<number, Made>();
  /** Triangles of every model that was made once: it stays when the model goes. */
  private readonly sizes = new Map<number, number>();
  private readonly free = Array.from({ length: SLOTS }, (_, i) => i);
  private readonly wanted: number[] = [];
  private wetRoad: Mesh | null | undefined;
  private draft: Draft | null = null;
  /** Models that had to be made at once, in the frame that shows them. */
  hurried = 0;
  private frame = 0;
  /** Without a page, in a test, nobody waits: every model is made when it is asked for, so that one place has one picture. */
  private readonly exact = typeof requestAnimationFrame === 'undefined';
  private wet: boolean;

  // The offline street checker and browser capture also import this class.
  readonly place: Place;
  readonly theme: Theme;
  readonly path: Path;
  private readonly options: CityOptions;

  constructor(place: Place, theme: Theme, path: Path, options: CityOptions = {}) {
    this.place = place;
    this.theme = theme;
    this.path = path;
    this.options = options;
    this.count = piecesOf(path.length);
    if (this.count !== place.sees.length) throw new Error(`The track of ${place.id} has ${this.count} pieces, and its data ${place.sees.length}: the circuit is not the one of the place`);
    this.wet = theme.road.wet !== null;
    this.middles = Array.from({ length: this.count }, (_, i) => this.at(((i + 0.5) * path.length) / this.count, 0, 0));
    this.fronts = this.middles.map(() => []);
    this.room = new Uint8Array((Math.ceil(path.length / 6) + 1) * 2);
    place.plots.forEach(({ high, ring, sides, year }, id) => sides.forEach((kind, i) => {
      if (kind === 0) return;
      const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [x, z] = [(a[0] + b[0]) / 2 + (b[1] - a[1]) / long, (a[1] + b[1]) / 2 - (b[0] - a[0]) / long];
      const { s, far } = this.nearest(x, z);
      const along = Math.sign((b[0] - a[0]) * path.wayX[s] + (b[1] - a[1]) * path.wayZ[s]) || 1;
      // The side round the corner that who comes sees first: how far it goes in behind this one, and along it.
      const [corner, next] = (along > 0 ? [i, i + ring.length - 1] : [i + 1, i + 2]).map((k) => k % ring.length);
      const [p, q] = [ring[corner], ring[next]];
      const [dx, dz] = [((b[0] - a[0]) / long) * along, ((b[1] - a[1]) / long) * along];
      const [deep, slip] = [((p[0] - q[0]) * dz - (p[1] - q[1]) * dx) * along, (q[0] - p[0]) * dx + (q[1] - p[1]) * dz];
      const end = sides[along > 0 ? next : corner] === 2 || slip > deep * 0.3 ? 0 : Math.max(0, Math.min(7, deep - 1.5));
      this.fronts[this.pieceAt(s)].push({ id, high, a, b, low: path.high[s], near: kind === 2 && far < path.half[s] + 15, along, plain: kind === 1, old: year > theme.year, end });
    }));
  }

  private at = (s: number, d: number, y: number): V => {
    const { length, x, z, high, wayX, wayZ } = this.path;
    const place = wrap(length, s);
    const i = Math.floor(place) % length;
    const j = (i + 1) % length;
    const share = place - Math.floor(place);
    const read = (table: ArrayLike<number>) => table[i] + (table[j] - table[i]) * share;
    const [wx, wz] = [read(wayX), read(wayZ)];
    // The end of a ramp is a step of the game, and no slope.
    const step = high[j] - high[i];
    return [read(x) - wz * d, high[i] + (step < -0.9 ? 0 : step * share) + y, read(z) + wx * d];
  };
  private way = (s: number): V => {
    const i = Math.floor(wrap(this.path.length, s)) % this.path.length;
    return [this.path.wayX[i], 0, this.path.wayZ[i]];
  };
  private half = (s: number): number => this.path.half[Math.floor(wrap(this.path.length, s)) % this.path.length];
  private edge = (s: number, side: number): number => this.options.edge?.(s, side) ?? this.half(s) + 0.6;

  private pieceAt(s: number): number {
    return Math.floor((wrap(this.path.length, s) * this.count) / this.path.length) % this.count;
  }

  private nearest(x: number, z: number): { s: number; far: number } {
    const { path } = this;
    let [best, s] = [Infinity, 0];
    for (let i = 0; i < path.length; i += 2) {
      const far = (path.x[i] - x) ** 2 + (path.z[i] - z) ** 2;
      if (far < best) [best, s] = [far, i];
    }
    return { s, far: Math.sqrt(best) };
  }

  /** The ground of a street stops where another part of the circuit is nearer: two of them never lie one over the other. */
  private findRoom = (s: number, side: number): number => {
    // Same six-metre samples, computed with their district, never a
    // whole lap of nearest-point searches in the constructor.
    const i = Math.round(wrap(this.path.length, s) / 6);
    const slot = i * 2 + Number(side > 0);
    if (this.room[slot]) return this.room[slot];
    let reach = 8;
    while (reach < 70) {
      const next = reach + 5;
      const [x, , z] = this.at(i * 6, side > 0 ? next : -next, 0);
      if (this.nearest(x, z).far < next - 1.2) break;
      reach = next;
    }
    return this.room[slot] = reach;
  };

  /** The key of a model: the piece, the detail, and whether the road is wet. */
  private draftOf(key: number): Draft {
    const [piece, detail] = [key >> 3, (key & 3) as Detail];
    const wet = (key & 4) !== 0;
    const { path, count, theme, options } = this;
    const [from, to] = [Math.round((piece * path.length) / count), Math.round(((piece + 1) * path.length) / count)];
    const m = new Mason();
    const site: Site = {
      m, theme, detail, from, to, wet, language: options.language ?? 'fr', glows: [], at: this.at, way: this.way, half: this.half, edge: this.edge,
      road: options.road ?? true, bare: options.bare ?? (() => false),
      room: this.findRoom,
    };
    const level = wet && detail > 0 ? this.middles[piece][1] : null;
    const shine = (draw: () => void) => () => {
      m.mirror = level;
      draw();
      m.mirror = null;
    };
    const tasks: (() => void)[] = this.place.build?.(site) ?? [() => ground(site), shine(() => lamps(site)), () => crowd(site)];
    for (const extra of theme.extras) tasks.push(() => extra(site));
    const crowned = new Set<number>();
    for (const front of [...this.fronts[piece]].sort((a, b) => Math.hypot(b.a[0] - b.b[0], b.a[1] - b.b[1]) - Math.hypot(a.a[0] - a.b[0], a.a[1] - a.b[1]))) {
      tasks.push(front.plain ? () => plain(site, front) : shine(() => facade(site, front)));
      if (front.plain) continue;
      tasks.push(() => roof(site, front));
      if (!theme.house.added || !front.near || crowned.has(front.id) || Math.hypot(front.a[0] - front.b[0], front.a[1] - front.b[1]) < 9) continue;
      crowned.add(front.id);
      tasks.push(() => added(site, front));
    }
    return { key, site, tasks: tasks.reverse() };
  }

  /** The two others: monuments, then the town far away. */
  private monument(index: number, detail: Detail, wet: boolean): Draft {
    const { landmarks, monuments } = this.place;
    const draft = this.draftOf(0);
    const { name, x, y, z, from } = landmarks[index];
    const site: Site = { ...draft.site, detail };
    return { key: this.monumentKey(index, detail, wet), site, tasks: [() => {
      site.m.mirror = wet ? this.middles[from[from.length >> 1]][1] : null;
      monuments[name](site, [x, y, z]);
      site.m.mirror = null;
    }] };
  }
  private monumentKey = (index: number, detail: Detail, wet: boolean): number => ((this.count + index) << 3) + (wet ? 4 : 0) + detail;

  private farKey = (): number => ((this.count + this.place.landmarks.length) << 3) + (this.wet ? 4 : 0);

  private keep({ key, site }: Draft): Made {
    let slot = this.free.pop();
    if (slot === undefined) {
      let oldest: Made | undefined;
      for (const made of this.made.values()) if (!oldest || made.used < oldest.used) oldest = made;
      this.made.delete(oldest!.key);
      slot = oldest!.slot;
    }
    const made: Made = { key, model: site.m.model(), glows: site.glows, slot, used: this.frame };
    this.made.set(key, made);
    this.sizes.set(key, site.m.triangles);
    return made;
  }

  /** The model of a piece, at once: for the tests and the tools. */
  build(piece: number, detail: Detail, wet = this.wet): { model: Model; glows: readonly Glow[] } {
    const draft = this.draftOf((piece << 3) + (wet ? 4 : 0) + detail);
    for (const task of draft.tasks.reverse()) task();
    return { model: draft.site.m.model(), glows: draft.site.glows };
  }

  private make(draft: Draft): Made {
    for (const task of draft.tasks.reverse()) task();
    return this.keep(draft);
  }

  /** Everything that the last frame asked for is made, and so is what comes next. */
  get ready(): boolean {
    return !this.draft && this.wanted.every((key) => this.made.has(key));
  }

  /** Goes on with the models that are asked for, until the time is over. */
  private work(until: number): void {
    do {
      if (!this.draft) {
        const key = this.wanted.find((one) => !this.made.has(one));
        if (key === undefined) return;
        this.draft = this.draftOf(key);
      }
      this.draft.tasks.pop()?.();
      if (this.draft.tasks.length > 0) continue;
      this.keep(this.draft);
      this.draft = null;
    } while (performance.now() < until);
  }

  /** The pieces that this eye sees, with their detail. */
  private look(sight: Sight, piece: number, level: keyof typeof REACH): { piece: number; detail: Detail; away: number }[] {
    const [near, around, far] = REACH[level];
    const seen: { piece: number; detail: Detail; away: number }[] = [];
    for (const other of this.place.sees[piece]) {
      const [x, , z] = this.middles[other];
      const [dx, dz] = [x - sight.x, z - sight.z];
      const deep = dx * sight.lookX + dz * sight.lookZ;
      if (deep < -26 || Math.abs(dx * sight.lookZ - dz * sight.lookX) > Math.max(0, deep) * sight.wide + 48) continue;
      const away = Math.hypot(dx, dz);
      seen.push({ piece: other, detail: away < near ? 3 : away < around ? 2 : away < far ? 1 : 0, away });
    }
    // Over our share of the frame, the furthest ones lose a detail first.
    const wet = this.wet ? 4 : 0;
    const cost = ({ piece: one, detail }: typeof seen[number]) => {
      const key = (one << 3) + wet + detail;
      if (this.exact && !this.sizes.has(key)) this.make(this.draftOf(key));
      return this.sizes.get(key) ?? 0;
    };
    seen.sort((a, b) => (b.piece === piece ? -1 : b.away) - (a.piece === piece ? -1 : a.away));
    const { landmarks } = this.place;
    const sizeOf = (key: number) => this.sizes.get(key) ?? 0;
    if (this.exact && !this.sizes.has(this.farKey())) this.make({ ...this.draftOf(0), key: this.farKey(), ...this.farTown() });
    const others = landmarks.reduce((sum, { from, x, z, detailedTo = 150 }, i) => {
      if (!from.includes(piece)) return sum;
      const detail = level === 'high' && Math.hypot(x - sight.x, z - sight.z) < detailedTo ? 2 : 1;
      const key = this.monumentKey(i, detail, this.wet);
      if (this.exact && !this.sizes.has(key)) this.make(this.monument(i, detail, this.wet));
      return sum + sizeOf(key);
    }, sizeOf(this.farKey()));
    let total = LIGHTS + (this.place.reserve ?? 0) + (this.theme.air ? AIR[level] + KARTS[level] : 0) + others + seen.reduce((sum, one) => sum + cost(one), 0);
    for (let round = 0; round < 3; round++) for (const one of seen) {
      if (total <= SHARE[level]) break;
      if (one.detail < 1 || (round < 2 && one.detail < 2)) continue;
      total -= cost(one);
      one.detail--;
      total += cost(one);
    }
    // Nothing left to lose, or too many calls in an open country: the furthest ones go.
    while ((total > SHARE[level] || seen.length > (this.place.most ?? PIECES)) && seen.length > 1) total -= cost(seen.shift()!);
    return seen;
  }

  /** What the eye sees of the city when it is at `s` metres of the lap. With `warm`, more is made ready in each frame: when nobody races yet. */
  draw(r3: Renderer3D, sight: Sight, s: number, warm: boolean, until = 0): boolean | void {
    const { place, path, theme, wanted, made } = this;
    const { level } = r3;
    this.frame++;
    this.wet = theme.road.wet !== null && (level === 'high' || level === 'medium');
    const wet = this.wet ? 4 : 0;
    wanted.length = 0;
    const piece = this.pieceAt(s);
    let prepared = true;
    const show = (key: number, make: () => Draft) => {
      let known = made.get(key);
      // A deadline means prepare only. Recheck the whole selection after
      // measuring new triangle costs, before submitting any of it to GL.
      if (until) {
        if (!known) {
          prepared = false;
          if (performance.now() < until) {
            if (this.draft?.key !== key) {
              const draft = this.draft = make();
              draft.site.defer = jobs => draft.tasks.push(...jobs.reverse());
            }
            this.work(until);
          }
        }
        return;
      }
      if (!known) {
        this.hurried++;
        known = this.make(make());
      }
      known.used = this.frame;
      const { model, slot, glows } = known;
      r3.still(`${place.id}-${slot}`, () => model, () => {}, `${theme.id}-${key}`);
      for (const { at, size, paint, strength, flat } of glows) {
        const far = Math.hypot(at[0] - sight.x, at[2] - sight.z);
        if (far < GLOWS_TO || size > 40) r3.halo(at[0], at[1], at[2], size, [paint[0], paint[1], paint[2], strength * (size > 40 ? 1 : Math.min(1, (GLOWS_TO - far) / 50))], flat);
      }
    };
    for (const { piece: other, detail } of this.look(sight, piece, level)) {
      const key = (other << 3) + wet + detail;
      if (!until) wanted.push(key);
      // While the right one is made, the nearest that is ready.
      // For the initial grid, prepare the same cheaper fallback that the
      // first live frame will use. A replacement needs its final tier.
      const ready = this.exact || (until && !warm) ? key : [0, -1, 1, -2, 2, -3, 3].map((step) => key + step).find((one) => one >> 2 === key >> 2 && made.has(one));
      show(ready ?? key - detail, () => this.draftOf(ready ?? key - detail));
    }
    const station = wrap(path.length, s);
    place.landmarks.forEach(({ from, x, z, spans, detailedTo = 150 }, i) => {
      if (!from.includes(piece) || (spans && !spans.some(([a, b]) => station >= a && station <= b))) return;
      const detail = level === 'high' && Math.hypot(x - sight.x, z - sight.z) < detailedTo ? 2 : 1;
      show(this.monumentKey(i, detail, this.wet), () => this.monument(i, detail, this.wet));
    });
    show(this.farKey(), () => ({ ...this.draftOf(0), key: this.farKey(), ...this.farTown() }));
    if (until) return prepared;
    theme.air?.(r3, sight);
    if (this.wet && this.options.road !== false) this.drawWetRoad(r3);
    if (this.exact) return;
    // Then what the next piece will ask for.
    const next = (piece + 1) % this.count;
    const [x, , z] = this.middles[next];
    const [lookX, , lookZ] = this.way(((next + 0.5) * path.length) / this.count);
    for (const { piece: other, detail } of this.look({ x, z, lookX, lookZ, wide: sight.wide }, next, level)) wanted.push((other << 3) + wet + detail);
    this.work(performance.now() + (warm ? WORK.warm : WORK.race));
  }

  /** The wet road is translucent: it lies over all that shines upside down. One mesh for the whole lap: two faces for 6 metres. */
  private drawWetRoad(r3: Renderer3D): void {
    const { path, theme: { road }, options } = this;
    if (this.wetRoad === undefined) {
      const [points, normals, indices]: number[][] = [[], [], []];
      for (let s = 0; s < path.length; s += 6) {
        if (options.bare?.(s)) continue;
        const end = Math.min(path.length, s + 6);
        const first = points.length / 3;
        for (const [at, side] of [[s, -1], [s, 1], [end, 1], [end, -1]]) {
          points.push(...this.at(at, side * this.edge(at, side), 0));
          normals.push(0, 1, 0);
        }
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
      this.wetRoad = indices.length > 0 ? soup(points, normals, indices) : null;
    }
    if (!this.wetRoad) return;
    r3.push();
    r3.material(road.coat[1]);
    r3.mesh(this.wetRoad, 0, 0, 0, [...road.coat[0], road.wet ?? 1]);
    r3.pop();
  }

  /** Towers all around, behind the houses: a dark line, and some windows at night. */
  private farTown(): Pick<Draft, 'site' | 'tasks'> {
    const { site } = this.draftOf(0);
    const { m, theme } = site;
    return { site, tasks: [() => {
      const [x, z] = [0, 2].map((axis) => this.middles.reduce((sum, middle) => sum + middle[axis], 0) / this.count);
      theme.sky?.(m, [x, 0, z]);
      if (theme.clouds) for (let i = 0; i < 12; i++) for (let k = 0; k < 16; k++) {
        const angle = (i / 12) * Math.PI * 2 + chance(i, 1) * 0.4 + (chance(i, k, 2) - 0.5) * (0.24 + chance(i, 3) * 0.3);
        const [far, high] = [1050, 190 + chance(i, 4) * 260 + (chance(i, k, 5) - 0.4) * 46];
        site.glows.push({ at: [x + Math.sin(angle) * far, high, z - Math.cos(angle) * far], size: 60 + chance(i, k, 6) * 90, paint: theme.clouds.paint, strength: theme.clouds.strength });
      }
      if (this.place.far) return this.place.far(site);
      const COUNT = 64;
      for (let i = 0; i < COUNT; i++) {
        const angle = (i / COUNT) * Math.PI * 2;
        const [far, wide, high] = [640 + chance(i, 1) * 120, (theme.house.added ? 50 : 80) + chance(i, 2) * 30, (theme.house.added ? 60 : 26) + chance(i, 3) ** 2 * (theme.house.added ? 130 : 10)];
        const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
        const at = (u: number, y: number, near = 0): V => [x + sin * (far - near) + cos * u * wide, y, z - cos * (far - near) + sin * u * wide];
        const back: V = [-sin, 0, cos];
        m.base = at(0, 0);
        m.use('matte');
        const tone = dim(pick(theme.walls, chance(i, 4)), theme.night ? 0.5 : 0.85);
        // With a fog of its own, a theme lets them melt into it.
        m.face(theme.fog ? mix(tone, [theme.fog.color[0], theme.fog.color[1], theme.fog.color[2]], 0.7) : tone, back, at(-0.5, -4), at(0.5, -4), at(0.5, high), at(-0.5, high));
        if (theme.night) for (let k = 0; k < 5; k++) {
          const [u, y] = [chance(i, k, 5) * 0.8 - 0.45, high - 6 - chance(i, k, 6) * 40];
          m.use('enamel', 1);
          m.face(pick(theme.lit.paints, chance(i, k)), back, at(u, y, 1), at(u + 0.1, y, 1), at(u + 0.1, y + 3, 1), at(u, y + 3, 1));
        }
      }
    }] };
  }
}

export const createCity = (place: Place, theme: Theme, path: Path, options?: CityOptions): City => new City(place, theme, path, options);
export const drawCity = (r3: Renderer3D, city: City, sight: Sight, s: number, warm: boolean): void => { city.draw(r3, sight, s, warm); };
