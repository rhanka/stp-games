/** Animations. They follow the events of the round and never change it: a player can go on while tiles still move. */
import type { Frame } from './board';
import type { Slot } from './layouts';
import type { Board, Pair, RoundEvent } from './rules';

/** Place of a tile, in half tiles and layers, as a `Slot` but with fractions. */
export interface Spot { x: number; y: number; z: number }

interface Glide { from: Slot; start: number; seconds: number; arc: number }

/** A tile that has left the board and still flies to its twin. */
export interface Leaving { tile: number; from: Spot; to: Spot; start: number }

export const LEAVE_TIME = 0.48;
const MEET = 0.22 / LEAVE_TIME; // 220 ms before the twins touch
/** Seconds before the twins touch. */
export const MEET_TIME = LEAVE_TIME * MEET;
const SHRINK = 0.3 / LEAVE_TIME; // shrinks between 300 ms and 480 ms
const CLACK_END = 0.3 / LEAVE_TIME;
const GLIDE_TIME = 0.6;
const RETURN_TIME = 0.35;
const DROP_TIME = 0.35;
const DROP_DELAY = 0.09; // for each layer
const SHAKE_TIME = 0.32;
/** Seconds during which the tiles that block another one are marked. */
const MARK_TIME = 1.6;
const RING_TIME = 0.5;
const LIFT = 0.38;
const LIFT_TIME = 0.11;
const BANK_ANGLE = 0.14;

const mixNumber = (a: number, b: number, t: number) => a + (b - a) * t;
const share = (time: number, start: number, seconds: number) => Math.min(1, Math.max(0, (time - start) / seconds));
const ease = (t: number) => 1 - (1 - t) ** 3;
const glideEase = (t: number) => t * t * (3 - 2 * t);

export class Motion {
  time = 0;
  leaving: Leaving[] = [];
  /** Tap that met nothing, in logical units. */
  ring: { x: number; y: number; start: number } | null = null;
  private readonly glides = new Map<number, Glide>();
  private shaken: { tile: number; start: number } | null = null;
  private marked: { tiles: readonly number[]; start: number } | null = null;
  private lifted = { tile: -1, start: 0 };
  private end = 0;
  private readonly board: Board;
  private readonly frame: Frame;

  /** The tiles drop into place, layer after layer. */
  constructor(board: Board, frame: Frame) {
    this.board = board;
    this.frame = frame;
    board.slotOf.forEach((slot, tile) => {
      const at = board.layout.slots[slot];
      this.glide(tile, { ...at, z: at.z + 4 }, DROP_TIME, 0, at.z * DROP_DELAY);
    });
  }

  /** True when nothing flies any more. */
  get settled(): boolean {
    return this.time >= this.end;
  }

  step(dt: number): void {
    this.time += dt;
    if (this.leaving.length > 0) this.leaving = this.leaving.filter(({ start }) => this.time < start + LEAVE_TIME);
    for (const [tile, { start, seconds }] of this.glides) if (this.time >= start + seconds) this.glides.delete(tile);
    if (this.ring && this.time >= this.ring.start + RING_TIME) this.ring = null;
    if (this.marked && this.time >= this.marked.start + MARK_TIME) this.marked = null;
  }

  /** Puts every tile in its place at once, so that a finger plays what it sees. A pair that leaves still flies. */
  land(): void {
    this.glides.clear();
  }

  follow(event: RoundEvent, at: { x: number; y: number } | null): void {
    const { slots } = this.board.layout;
    const { time } = this;
    if (event.type !== 'blocked') this.marked = null;
    if (event.type === 'picked') this.lifted = { tile: event.tile, start: time };
    else if (event.type === 'blocked') {
      this.shaken = { tile: event.tile, start: time };
      this.marked = { tiles: event.by, start: time };
    } else if (event.type === 'removed') this.leave(event.pair, slots[event.slots[0]], slots[event.slots[1]]);
    else if (event.type === 'returned') {
      this.leaving = this.leaving.filter(({ tile }) => !event.pair.includes(tile));
      for (const tile of event.pair) {
        const slot = slots[this.board.slotOf[tile]];
        this.glide(tile, { ...slot, z: slot.z + 3 }, RETURN_TIME, 0);
      }
    } else if (event.type === 'moved') {
      this.board.slotOf.forEach((slot, tile) => {
        const from = event.from[tile];
        // Each tile flies at its own height, so that two faces never cross in the same plane.
        if (slot >= 0 && from >= 0 && slot !== from) this.glide(tile, slots[from], GLIDE_TIME, 1 + ((tile * 0.618) % 1) * 3);
      });
    } else if (event.type === 'refused' && at) this.ring = { ...at, start: time };
  }

  /** Where a tile of the board is now. With `still`, where it ends up. */
  pose(tile: number, selected: boolean, hinted: boolean, still: boolean, out: Spot): Spot {
    const slot = this.board.layout.slots[this.board.slotOf[tile]];
    out.x = slot.x;
    out.y = slot.y;
    out.z = slot.z;
    if (selected) out.z += LIFT * (still || this.lifted.tile !== tile ? 1 : ease(share(this.time, this.lifted.start, LIFT_TIME)));
    if (still) return out;
    if (hinted) out.z += 0.22 * Math.abs(Math.sin(this.time * 3.6));
    const glide = this.glides.get(tile);
    if (glide) {
      const t = glideEase(share(this.time, glide.start, glide.seconds));
      out.x = mixNumber(glide.from.x, out.x, t);
      out.y = mixNumber(glide.from.y, out.y, t);
      out.z = mixNumber(glide.from.z, out.z, t) + glide.arc * Math.sin(Math.PI * t);
    }
    if (this.shaken?.tile === tile) {
      const t = share(this.time, this.shaken.start, SHAKE_TIME);
      out.x += Math.sin(t * Math.PI * 4) * 0.12 * (1 - t);
    }
    return out;
  }

  moves(tile: number): boolean {
    return this.glides.has(tile);
  }

  /** True while a tile is shown as the reason why another one is blocked. */
  isMarked(tile: number): boolean {
    return this.marked !== null && this.marked.tiles.includes(tile);
  }

  /** Place of a leaving tile, and its size from 1 to 0. */
  flight({ from, to, start }: Leaving, out: Spot): number {
    const t = (this.time - start) / LEAVE_TIME;
    const way = ease(share(t, 0, MEET));
    out.x = mixNumber(from.x, to.x, way);
    out.y = mixNumber(from.y, to.y, way);
    out.z = mixNumber(from.z, to.z, way) + (t < MEET ? 0.35 * Math.sin(Math.PI * way) : 0.3 * share(t, MEET, 1 - MEET));
    return 1 - glideEase(share(t, SHRINK, 1 - SHRINK));
  }

  /** Sideways bank angle (radians) toward the matching twin; snaps level on contact. */
  bank({ from, to, start }: Leaving): number {
    const t = (this.time - start) / LEAVE_TIME;
    if (t <= 0 || t >= MEET) return 0;
    return -Math.sign(to.x - from.x) * BANK_ANGLE * Math.sin(Math.PI * (t / MEET));
  }

  /** Glow pulse when the matched pair clacks together (220 ms to 300 ms). */
  clack({ start }: Leaving): number {
    const t = (this.time - start) / LEAVE_TIME;
    return t >= MEET && t <= CLACK_END ? 0.24 : 0;
  }

  /** From 0 to 1 while the sparkles of a pair spread, otherwise 0. */
  sparkle({ start }: Leaving): number {
    return share((this.time - start) / LEAVE_TIME, MEET, 1 - MEET);
  }

  private glide(tile: number, from: Slot, seconds: number, arc: number, delay = 0): void {
    this.glides.set(tile, { from, start: this.time + delay, seconds, arc });
    this.end = Math.max(this.end, this.time + delay + seconds);
  }

  /** The twins meet halfway on the screen, above everything else, side by side. */
  private leave([a, b]: Pair, first: Slot, second: Slot): void {
    const { slots } = this.board.layout;
    const { liftX, liftY, depth } = this.frame;
    const z = slots.reduce((top, slot) => Math.max(top, slot.z), 0) + 1.6;
    const rise = z - (first.z + second.z) / 2;
    const x = (first.x + second.x) / 2 - rise * liftX * 2;
    const y = (first.y + second.y) / 2 + (rise * liftY * 2) / depth;
    const side = first.x <= second.x ? -1 : 1;
    const { time: start } = this;
    this.leaving.push({ tile: a, from: first, to: { x: x + side, y, z }, start }, { tile: b, from: second, to: { x: x - side, y, z }, start });
    this.end = Math.max(this.end, start + LEAVE_TIME);
  }
}
