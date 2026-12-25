/**
 * A place, read by a theme, along the track of a game. The circuit is cut in pieces of some tens of metres: each one is a model in the detail that
 * its distance asks for, made a little in each frame before it is needed, and shown by one call when the eye can see it.
 */
import { type Mesh, type Model, type Renderer3D, soup } from './engine';
import { added, facade, type Front, plain, roof } from './house';
import { chance, dim, Mason, pick, type V } from './mason';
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
/** Models that are kept: the ones around the eye, and those that come next. One more has a slot only for a frame that can give none back. */
const SLOTS = 40;
/** Milliseconds of a frame for the models that come next, in the race and before its start. */
const WORK = { race: 2, warm: 12 };
/** Calls in one frame: the pieces have what the monuments, the horizon, the wet road and the lights leave. */
const CALLS = 25;
const PIECES = 21;
const GLOWS_TO = 190;
/** Triangles kept for the lights in the air and the wet road. */
const LIGHTS = 1700;
/** Frames that a piece keeps a lighter model once it took it: it does not go from one to the other and back while others are made. */
const HOLD = 30;

interface Made { readonly key: number; readonly model: Model; readonly glows: readonly Glow[]; readonly slot: number; readonly born: number; used: number }
interface Draft { readonly key: number; readonly site: Site; readonly tasks: (() => void)[] }
/** A piece that the eye sees. `bare`: its road and its ground alone, when nothing more fits in our share of the frame. */
interface Seen { readonly piece: number; detail: Detail; readonly away: number; bare?: boolean }

export class City {
  readonly count: number;
  private readonly fronts: Front[][];
  private readonly middles: V[];
  /** For each step of the lap, on the left then on the right, the metres of ground up to where another street begins. */
  private readonly room: Float32Array;
  private readonly made = new Map<number, Made>();
  /** Triangles of every model that was made once: it stays when the model goes. */
  private readonly sizes = new Map<number, number>();
  /** Slots that were ever given, and those that nobody has now. */
  private slots = 0;
  private readonly free: number[] = [];
  private readonly wanted: number[] = [];
  /** The model that last stood for each piece, and the frame when a lighter one took its place. */
  private readonly stood = new Map<number, { key: number; lighter: number }>();
  private wetRoad: Mesh | null | undefined;
  private draft: Draft | null = null;
  /** Models that had to be made at once, in the frame that shows them: whole ones, and bare ones, which are one small task. */
  hurried = 0;
  hurriedBare = 0;
  private frame = 0;
  /** Without a page, in a test, nobody waits: every model is made when it is asked for, so that one place has one picture. */
  private readonly exact = typeof requestAnimationFrame === 'undefined';
  private wet: boolean;

  constructor(readonly place: Place, readonly theme: Theme, readonly path: Path, private readonly options: CityOptions = {}) {
    this.count = piecesOf(path.length);
    if (this.count !== place.sees.length) throw new Error(`The track of ${place.id} has ${this.count} pieces, and its data ${place.sees.length}: the circuit is not the one of the place`);
    this.wet = theme.road.wet !== null;
    this.middles = Array.from({ length: this.count }, (_, i) => this.at(((i + 0.5) * path.length) / this.count, 0, 0));
    this.fronts = this.middles.map(() => []);
    this.room = this.findRoom();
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
  private findRoom(): Float32Array {
    const { path } = this;
    const steps = Math.ceil(path.length / 6) + 1;
    const room = new Float32Array(steps * 2);
    for (let i = 0; i < steps; i++) for (const side of [0, 1]) {
      let reach = 8;
      while (reach < 70) {
        const next = reach + 5;
        const [x, , z] = this.at(i * 6, (side ? 1 : -1) * next, 0);
        if (this.nearest(x, z).far < next - 1.2) break;
        reach = next;
      }
      room[i * 2 + side] = reach;
    }
    return room;
  }

  /** The key of a model: the piece, the detail, and whether the road is wet. The bare pieces come after the monuments and the town far away. */
  private keyOf({ piece, detail, bare }: Omit<Seen, 'away'>): number {
    return ((bare ? this.count + this.place.landmarks.length + 1 + piece : piece) << 3) + (this.wet ? 4 : 0) + (bare ? 0 : detail);
  }
  private isBare = (key: number): boolean => key >> 3 > this.count + this.place.landmarks.length;

  private draftOf(key: number): Draft {
    const bare = this.isBare(key);
    const [piece, detail] = [bare ? (key >> 3) - this.count - this.place.landmarks.length - 1 : key >> 3, (key & 3) as Detail];
    const wet = (key & 4) !== 0;
    const { path, count, theme, options } = this;
    const [from, to] = [Math.round((piece * path.length) / count), Math.round(((piece + 1) * path.length) / count)];
    const m = new Mason();
    const site: Site = {
      m, theme, detail, from, to, wet, language: options.language ?? 'fr', glows: [], at: this.at, way: this.way, half: this.half, edge: this.edge,
      road: options.road ?? true, bare: options.bare ?? (() => false),
      room: (s, side) => this.room[Math.round(wrap(path.length, s) / 6) * 2 + (side > 0 ? 1 : 0)],
    };
    const level = wet && detail > 0 ? this.middles[piece][1] : null;
    const shine = (draw: () => void) => () => {
      m.mirror = level;
      draw();
      m.mirror = null;
    };
    if (bare) return { key, site, tasks: [() => ground(site)] };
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

  /**
   * The model that can go for the one at this place of `wanted`: never one that was made in this frame, nor one that this frame or the last one shows; first the
   * oldest that nobody asks for, then the last one asked for after it. So two models never drive each other out in turn, and nothing that shows goes for another.
   */
  private spare(rank: number): Made | undefined {
    let [spare, last]: [Made | undefined, number] = [undefined, -1];
    for (const made of this.made.values()) {
      const at = this.wanted.indexOf(made.key);
      const place = at < 0 ? Infinity : at;
      if (made.born >= this.frame || made.used >= this.frame - 1 || place <= rank || place < last || (place === last && made.used >= spare!.used)) continue;
      [spare, last] = [made, place];
    }
    return spare;
  }

  private drop({ key, slot }: Made): void {
    this.made.delete(key);
    this.free.push(slot);
  }

  private keep({ key, site }: Draft, rank: number): Made {
    // When no model can go, this one has a slot more, and the next frame begins by giving it back.
    const spare = this.made.size < SLOTS ? undefined : this.spare(rank);
    if (spare) this.drop(spare);
    const made: Made = { key, model: site.m.model(), glows: site.glows, slot: this.free.pop() ?? this.slots++, born: this.frame, used: this.frame - 2 };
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
    return this.keep(draft, -1);
  }

  /** Everything that the last frame asked for is made, and so is what comes next. */
  get ready(): boolean {
    return !this.draft && this.wanted.every((key) => this.made.has(key));
  }

  /** Goes on with the models that are asked for, until the time is over. */
  private work(until: number): void {
    do {
      if (!this.draft) {
        const next = this.wanted.findIndex((one) => !this.made.has(one));
        if (next < 0 || (this.made.size >= SLOTS && !this.spare(next))) return;
        this.draft = this.draftOf(this.wanted[next]);
      }
      this.draft.tasks.pop()?.();
      if (this.draft.tasks.length > 0) continue;
      // One that nobody asks for any more takes the slot of another such one.
      const rank = this.wanted.indexOf(this.draft.key);
      this.keep(this.draft, rank < 0 ? Number.MAX_VALUE : rank);
      this.draft = null;
    } while (performance.now() < until);
  }

  /** The pieces that this eye sees, with their detail: the furthest first, and the one under the kart last. */
  private look(sight: Sight, piece: number, level: keyof typeof REACH): Seen[] {
    const [near, around, far] = REACH[level];
    const seen: Seen[] = [];
    for (const other of this.place.sees[piece]) {
      const [x, , z] = this.middles[other];
      const [dx, dz] = [x - sight.x, z - sight.z];
      const deep = dx * sight.lookX + dz * sight.lookZ;
      if (deep < -26 || Math.abs(dx * sight.lookZ - dz * sight.lookX) > Math.max(0, deep) * sight.wide + 48) continue;
      const away = Math.hypot(dx, dz);
      seen.push({ piece: other, detail: away < near ? 3 : away < around ? 2 : away < far ? 1 : 0, away });
    }
    // Over our share of the frame, the furthest ones lose a detail first.
    const cost = (one: Seen) => {
      const key = this.keyOf(one);
      if (this.exact && !this.sizes.has(key)) this.make(this.draftOf(key));
      return this.sizes.get(key) ?? 0;
    };
    seen.sort((a, b) => b.away - a.away);
    const { landmarks } = this.place;
    const sizeOf = (key: number) => this.sizes.get(key) ?? 0;
    const others = landmarks.reduce((sum, { from }, i) => sum + (from.includes(piece) ? Math.max(sizeOf(this.monumentKey(i, 1, this.wet)), sizeOf(this.monumentKey(i, 2, this.wet))) : 0), sizeOf(this.farKey()));
    let total = LIGHTS + others + seen.reduce((sum, one) => sum + cost(one), 0);
    for (let round = 0; round < 3; round++) for (const one of seen) {
      if (total <= SHARE[level]) break;
      if (one.detail < 1 || (round < 2 && one.detail < 2)) continue;
      total -= cost(one);
      one.detail--;
      total += cost(one);
    }
    // The piece under the kart comes last, so that it always stays whole: the eye is behind, and at first the piece before is nearer to it.
    const under = seen.findIndex((one) => one.piece === piece);
    if (under >= 0) seen.push(...seen.splice(under, 1));
    // Too many calls in an open country: the furthest ones go.
    const calls = CALLS - 2 - (this.wet && this.options.road !== false ? 1 : 0) - landmarks.filter(({ from }) => from.includes(piece)).length;
    while (seen.length > Math.max(1, Math.min(this.place.most ?? PIECES, calls))) total -= cost(seen.shift()!);
    // Nothing left to lose: the furthest ones keep only their road.
    for (const one of seen.slice(0, -1)) {
      if (total <= SHARE[level]) break;
      total -= cost(one);
      one.bare = true;
      total += cost(one);
    }
    return seen;
  }

  /** The model with this key, made at once if nobody made it before: it stays for this frame. */
  private take(key: number, make: () => Draft): Made {
    let known = this.made.get(key);
    if (!known) {
      if (this.isBare(key)) this.hurriedBare++;
      else this.hurried++;
      // The one that is on its way is finished, not made twice: a second one with the same key would lose the slot of the first for ever.
      const { draft } = this;
      const started = draft?.key === key;
      if (started) this.draft = null;
      known = this.make(started ? draft! : make());
    }
    known.used = this.frame;
    return known;
  }

  /**
   * What is shown of these pieces, the furthest first: the right model or, while it is made, the nearest that is ready. A model that waits for the right one
   * counts with its own weight. Over the `room` that is left, the furthest pieces take a lighter one that is ready; then one piece at most, the furthest that can,
   * has its plainest model made at once; then the furthest ones keep only their road, without a hole in it. When even that is over our
   * share with the lights that really show, `lit` for the others and `lights` for a model, the furthest ones go. The last one, under the kart, always stays.
   */
  private shown(seen: readonly Seen[], room: number, lit: number, lights: (model: Made) => number): Made[] {
    const plainest = (key: number) => this.take(key & ~3, () => this.draftOf(key & ~3));
    const ready = (key: number, steps: readonly number[]) => steps.map((step) => key + step).filter((one) => one >> 2 === key >> 2 && this.made.has(one));
    const weight = ({ key }: Made) => this.sizes.get(key)!;
    // What is not shown after all can give its slot back.
    const release = (model: Made) => { model.used = this.frame - 2; };
    const models = seen.map((one) => {
      const key = this.keyOf(one);
      const held = this.exact ? undefined : this.stood.get(one.piece);
      if (held && this.frame - held.lighter < HOLD && (held.key & 4) === (key & 4)) {
        const model = this.made.get(held.key);
        // Nobody knows yet what a model weighs that was never made: then the details tell which one is lighter.
        const size = this.sizes.get(key);
        const lighter = model && (size === undefined ? !one.bare && (held.key & 3) <= (key & 3) : weight(model) <= size);
        if (lighter) return this.take(held.key, () => this.draftOf(held.key));
      }
      const [best] = this.exact || one.bare ? [key] : ready(key, [0, -1, 1, -2, 2, -3, 3]);
      return best === undefined ? plainest(key) : this.take(best, () => this.draftOf(best));
    });
    let total = models.reduce((sum, model) => sum + weight(model), 0);
    const change = (i: number, other: Made) => {
      total += weight(other) - weight(models[i]);
      release(models[i]);
      other.used = this.frame;
      models[i] = other;
    };
    for (let round = 0; round < 3; round++) for (let i = 0; i < models.length && total > room; i++) {
      const lighter = ready(models[i].key, [-1, -2, -3]).map((key) => this.made.get(key)!).find((one) => weight(one) < weight(models[i]));
      if (lighter) change(i, lighter);
    }
    const late = total > room ? models.findIndex((one) => (one.key & 3) > 0 && !this.made.has(one.key & ~3) && (this.sizes.get(one.key & ~3) ?? 0) < weight(one)) : -1;
    if (late >= 0) {
      const plain = plainest(models[late].key);
      if (weight(plain) < weight(models[late])) change(late, plain);
      else release(plain);
    }
    for (let i = 0; i < models.length - 1 && total > room; i++) {
      const bare = this.keyOf({ ...seen[i], bare: true });
      if (models[i].key === bare) continue;
      const road = this.take(bare, () => this.draftOf(bare));
      if (weight(road) < weight(models[i])) change(i, road);
      else release(road);
    }
    if (total > room) {
      total += lit + models.reduce((sum, model) => sum + lights(model), 0);
      while (total > room + LIGHTS && models.length > 1) {
        const gone = models.shift()!;
        total -= weight(gone) + lights(gone);
        release(gone);
      }
    }
    models.forEach(({ key }, i) => {
      const { piece } = seen[seen.length - models.length + i];
      const last = this.stood.get(piece);
      if (!last) this.stood.set(piece, { key, lighter: -HOLD });
      else if (last.key !== key) {
        if (this.sizes.get(key)! < this.sizes.get(last.key)!) last.lighter = this.frame;
        last.key = key;
      }
    });
    return models;
  }

  /** What the eye sees of the city when it is at `s` metres of the lap. With `warm`, more is made ready in each frame: when nobody races yet. */
  draw(r3: Renderer3D, sight: Sight, s: number, warm: boolean): void {
    const { place, path, theme, wanted } = this;
    const { level } = r3;
    this.frame++;
    while (this.made.size > SLOTS) {
      const spare = this.spare(-1);
      if (!spare) break;
      this.drop(spare);
    }
    this.wet = theme.road.wet !== null && (level === 'high' || level === 'medium');
    wanted.length = 0;
    const piece = this.pieceAt(s);
    const shines = ({ at, size }: Glow) => size > 40 || Math.hypot(at[0] - sight.x, at[2] - sight.z) < GLOWS_TO;
    // A light in the air is two triangles.
    const lights = ({ glows }: Made) => glows.reduce((sum, glow) => sum + (shines(glow) ? 2 : 0), 0);
    const show = ({ key, model, slot, glows }: Made) => {
      r3.still(`${place.id}-${slot}`, () => model, () => {}, `${theme.id}-${key}`);
      for (const glow of glows) {
        const { at, size, paint, strength, flat } = glow;
        const far = Math.hypot(at[0] - sight.x, at[2] - sight.z);
        if (shines(glow)) r3.halo(at[0], at[1], at[2], size, [paint[0], paint[1], paint[2], strength * (size > 40 ? 1 : Math.min(1, (GLOWS_TO - far) / 50))], flat);
      }
    };
    // The monuments and the town far away always show: the pieces share what they leave.
    const always = place.landmarks.flatMap(({ from, x, z }, i) => {
      if (!from.includes(piece)) return [];
      const detail = level === 'high' && Math.hypot(x - sight.x, z - sight.z) < 150 ? 2 : 1;
      return [this.take(this.monumentKey(i, detail, this.wet), () => this.monument(i, detail, this.wet))];
    });
    always.push(this.take(this.farKey(), () => ({ ...this.draftOf(0), key: this.farKey(), ...this.farTown() })));
    const seen = this.look(sight, piece, level);
    for (const one of seen) wanted.push(this.keyOf(one));
    const wetRoad = this.wet && this.options.road !== false ? Math.ceil(path.length / 6) * 2 : 0;
    const lit = wetRoad + always.reduce((sum, model) => sum + lights(model), 0);
    for (const model of this.shown(seen, SHARE[level] - LIGHTS - always.reduce((sum, { key }) => sum + this.sizes.get(key)!, 0), lit, lights)) show(model);
    always.forEach(show);
    if (this.wet && this.options.road !== false) this.drawWetRoad(r3);
    if (this.exact) return;
    // Then what the next piece will ask for.
    const next = (piece + 1) % this.count;
    const [x, , z] = this.middles[next];
    const [lookX, , lookZ] = this.way(((next + 0.5) * path.length) / this.count);
    for (const one of this.look({ x, z, lookX, lookZ, wide: sight.wide }, next, level)) wanted.push(this.keyOf(one));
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
        m.face(dim(pick(theme.walls, chance(i, 4)), theme.night ? 0.5 : 0.85), back, at(-0.5, -4), at(0.5, -4), at(0.5, high), at(-0.5, high));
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
export const drawCity = (r3: Renderer3D, city: City, sight: Sight, s: number, warm: boolean): void => city.draw(r3, sight, s, warm);
