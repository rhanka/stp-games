import type { Sheet } from '../../grids/game';
import { boardOf } from '../../grids/layout';
import type { Hint } from '../../grids/logic';
import { flow, neighbour, opposite, sides } from '../../lines/flow';
import { type Garden, read } from './rules';
import { solve } from './solve';

export type Patch = Garden & NonNullable<ReturnType<typeof solve>>;
export const boardFor = (g: Garden) => boardOf(g.columns, g.rows, 0.09, 0.09);
export const quarter = Math.PI / 2;
export const span = 0.18;
export const flower = (mask: number) => mask !== 0 && !(mask & (mask - 1));

/** Angles still to travel are signed and never wrapped. The ports are already in their final position. */
export class Water implements Sheet<Patch> {
  readonly puzzle: Patch;
  readonly board;
  private readonly buds: number[];
  readonly values: Int8Array;
  readonly before: Int8Array;
  readonly without: Uint16Array;
  readonly since: Float32Array;
  readonly right = new Float32Array();
  readonly gifts = 0;
  readonly trophy = null;
  readonly wrong = null;
  hint: Hint | null = null;
  cursor = -1;
  finish = -1;
  time = 0;
  readonly angle: number[];
  readonly inlet: number[];
  network: ReturnType<typeof flow>;
  knock = -1;
  shake = 0;

  constructor(text: string) {
    const garden = read(text);
    this.puzzle = { ...garden, ...solve(garden)! };
    this.buds = garden.initial.flatMap((m, i) => flower(m) && i !== garden.source ? [i] : []);
    this.board = boardFor(garden);
    this.values = Int8Array.from(garden.initial);
    this.before = this.values.slice();
    this.without = new Uint16Array(this.values.length);
    this.angle = garden.initial.map(() => 0);
    this.inlet = this.angle.slice();
    this.since = new Float32Array(this.values.length).fill(10);
    this.network = flow(garden.columns, garden.initial, garden.source);
  }

  /** Keep the front of a wave already on its way. A cut dries the whole branch immediately. */
  connect(ports: number[], at = -1, direction = 1) {
    this.before.set(this.values);
    this.values.set(ports);
    if (at >= 0) this.angle[at] -= direction * quarter;
    const { columns, source } = this.puzzle;
    const old = this.network;
    const next = this.network = flow(columns, ports, source);
    for (const i of next.order) {
      if (i === source || at < 0) continue;
      const side = sides.find((s) => {
        const to = neighbour(columns, ports.length, i, s);
        return (ports[i] & s) && (ports[to] & opposite(s)) && next.distance[to] === next.distance[i] - 1;
      })!;
      this.inlet[i] = side;
      const parent = neighbour(columns, ports.length, i, side);
      if (old.distance[i] < 0 || this.since[i] < 0) this.since[i] = Math.min(0, this.since[parent] - span);
    }
  }

  advance(dt: number, calm: boolean, sound: (at: number) => void) {
    if (!calm) this.time += dt;
    this.shake = calm ? 0 : Math.max(0, this.shake - dt);
    this.angle.forEach((a, i) => {
      this.angle[i] = calm ? 0 : Math.sign(a) * Math.max(0, Math.abs(a) - dt * Math.max(11, Math.abs(a) * 10));
    });
    for (const i of this.network.order) {
      const age = this.since[i];
      this.since[i] = calm ? 10 : Math.min(10, age + dt);
      if (age < span / 2 && this.since[i] >= span / 2) sound(i);
    }
  }

  tally(calm: boolean) {
    let full = 0;
    for (const at of this.buds) if (this.network.distance[at] >= 0 && (calm || this.since[at] > span / 2)) full++;
    return `${full}/${this.buds.length}`;
  }

  pose(i: number, calm: boolean) {
    const age = calm ? 10 : this.since[i];
    const wet = this.network.distance[i] >= 0;
    const fill = wet ? Math.min(1, Math.max(0, age / span)) : 0;
    const open = wet ? Math.min(1, Math.max(0, (age - span / 2) * 4)) : 0;
    const wobble = this.knock === i ? Math.sin(this.shake * 55) * this.shake * 0.25 : 0;
    return { fill, open, angle: calm ? 0 : this.angle[i] + wobble, time: calm ? 0 : this.time };
  }
}

/** Fraction of a half pipe reached from its outside edge, or from the hub. */
export const reach = (fill: number, incoming: boolean) => incoming ? Math.min(1, 2 * fill) : Math.max(0, 2 * fill - 1);
