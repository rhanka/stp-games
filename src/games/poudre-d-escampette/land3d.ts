/** The mountain in pieces of 48 m: snow, trees, and what stands on the run. Each piece is one model, made a few rows at a time. */
import type { Model } from '../../gl3d/renderer';
import type { Renderer3D } from '../../gl3d/types';
import { Sculptor } from './sculptor';
import { APRON, PIECE, type Slope, type Thing } from './slope';

const ROWS = 32;
const CELL = PIECE / ROWS;
/** Metres outside the run, then shares of its half width. */
const OUTSIDE = [135, 88, 58, 40, 28, 20, 14, 9.5, 6, 3.4, 1.7, 0.5];
const INSIDE = 12;
const COLUMNS = OUTSIDE.length * 2 + INSIDE;
/** Pieces that are drawn: one behind the skier, and as many as the haze lets through. */
export const AHEAD = 8;
export const SLOTS = AHEAD + 2;

const offsetOf = (column: number, half: number): number => {
  const { length } = OUTSIDE;
  if (column < length) return -half - OUTSIDE[column];
  if (column > length + INSIDE) return half + OUTSIDE[COLUMNS - column];
  return half * (((column - length) * 2) / INSIDE - 1);
};

/** The groomer leaves lanes, never quite the same white. */
const LANES = [0xf3f8fe, 0xeaf1fa, 0xf1f6fd, 0xe6eef9, 0xf3f8fe, 0xecf3fb, 0xe8f0fa];
const SNOW = { powder: 0xf8fbff, ice: 0x9fd2ec, deep: 0x8cc4e4, road: 0x59606c, rock: 0x7d8698 };
const PINE = { dark: 0x17544f, light: 0x2b7a62, snow: 0xf4f9ff, trunk: 0x6a4a3a };

/** What makes a piece, some rows or things at a time. */
class Maker {
  readonly sculptor = new Sculptor(6000);
  k = Number.NaN;
  private at = 0;
  constructor(private readonly slope: Slope) {}

  start(k: number) {
    this.k = k;
    this.at = 0;
    this.sculptor.clear();
  }

  get done() {
    return this.at > ROWS + this.slope.piece(this.k).things.length;
  }

  work(count: number) {
    const { slope, sculptor, k } = this;
    const { things } = slope.piece(k);
    for (; count > 0 && !this.done; count--, this.at++) {
      if (this.at <= ROWS) this.row(this.at);
      else drawThing(sculptor, slope, things[this.at - ROWS - 1]);
      if (this.at === ROWS) drawWorks(sculptor, slope, k);
    }
  }

  private row(j: number) {
    const { slope, sculptor, k } = this;
    const s = k * PIECE + j * CELL;
    const at = s + 0.01; // on the side of this piece, where two of them differ
    const half = slope.half(s);
    const middle = slope.centre(s);
    const first = sculptor.vertices;
    sculptor.at(0, 0, 0);
    for (let i = 0; i <= COLUMNS; i++) {
      const x = middle + offsetOf(i, half);
      const y = slope.soil(x, j === ROWS ? s : at);
      const nx = (slope.soil(x - 0.8, s) - slope.soil(x + 0.8, s)) / 1.6;
      const nz = -(slope.soil(x, s - 0.8) - slope.soil(x, s + 0.8)) / 1.6;
      // Of the square after this point.
      const next = middle + offsetOf(Math.min(COLUMNS, i + 1), half);
      const kind = slope.snow((x + next) / 2, s + CELL / 2);
      const steep = nx * nx + nz * nz > 1.6;
      const color = kind === 'road' ? SNOW.road : steep ? SNOW.rock : kind === 'ice' ? ((i + (j >> 2)) % 3 ? SNOW.ice : SNOW.deep)
        : kind === 'powder' ? SNOW.powder : LANES[(i + COLUMNS - OUTSIDE.length) % LANES.length];
      sculptor.paint(color, kind === 'ice' ? 'enamel' : kind === 'road' || steep ? 'stone' : 'felt');
      sculptor.vertex(x, y, -s, nx, 1, nz);
      if (i === 0 || j === 0) continue;
      const c = first + i - 1;
      const a = c - COLUMNS - 1;
      // Both triangles end with the point that has the colour of the square.
      sculptor.triangle(c + 1, c, a);
      sculptor.triangle(a + 1, c + 1, a);
    }
  }
}

function drawPine(o: Sculptor, x: number, y: number, z: number, size: number, tone: number) {
  o.at(x, y - 0.3, z, tone * 6.28, size);
  o.paint(PINE.trunk, 'earth').ring(0.26, 0, 0.2, 1.6, 5);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const share = i / tiers;
    const wide = 2.05 * (1 - share * 0.72) * (1 + 0.1 * Math.sin(tone * 40 + i * 2));
    const low = 1 + i * 1.32;
    const tall = 2.1 - share * 0.5;
    const middle = 0.52;
    o.paint(i % 2 ? PINE.light : PINE.dark, 'leaf').ring(wide, low, wide * middle, low + tall * (1 - middle), 8, 0.3);
    o.paint(PINE.snow, 'felt').ring(wide * (middle + 0.14), low + tall * (1 - middle) - 0.12, 0, low + tall, 8, 0.24);
  }
}

function drawThing(o: Sculptor, slope: Slope, { kind, x, s, size, tone }: Thing) {
  const y = slope.soil(x, s);
  if (kind === 'pine') drawPine(o, x, y, -s, size, tone);
  else if (kind === 'rock') {
    o.at(x, y - 0.4, -s, tone * 6.28, size);
    o.paint(SNOW.rock, 'stone').ring(1.35, 0, 1.05, 0.9, 7, 0.2);
    o.paint(PINE.snow, 'felt').ring(1.12, 0.82, 0, 1.45, 7, 0.16);
  } else if (kind === 'post') {
    o.at(x, y, -s);
    o.paint(0x2b2f55).ring(0.05, -0.2, 0.05, 1.3, 5);
    o.paint(x > slope.centre(s) ? 0xff5a3c : 0x24b8c8, 'enamel').ring(0.13, 1.3, 0.13, 1.75, 6);
  }
}

/** The road, the bridge and the other works of a piece. */
function drawWorks(o: Sculptor, slope: Slope, k: number) {
  const { ramp } = slope.piece(k);
  if (!ramp) return;
  const steps = 6;
  // Boxes that overlap: a lip of packed snow with a bright edge.
  o.at(0, 0, 0);
  for (let i = 0; i < steps; i++) {
    const s = ramp.s + ((i + 0.5) * ramp.long) / steps;
    const [a, b] = [slope.ground(ramp.x, s - 0.6), slope.ground(ramp.x, s + 0.6)];
    const last = i === steps - 1;
    o.paint(last ? 0xff4f7b : i % 2 ? 0xdbe9fa : 0xcfe0f6, last ? 'enamel' : 'felt');
    o.box(ramp.x, (a + b) / 2 - 0.9, -s, ramp.half * 2, 1.8, ramp.long / steps + 0.12, -Math.atan2(b - a, 1.2));
  }
}

export interface Land {
  /** Draws what is seen from `s`, and goes on with the piece that comes next. */
  draw(r3: Renderer3D, s: number): void;
  /** Triangles of all the pieces. */
  readonly triangles: number;
}

export function createLand(slope: Slope): Land {
  const makers = Array.from({ length: SLOTS }, () => new Maker(slope));
  const names = makers.map((_, i) => `piece${i}`);
  const last = slope.length === Infinity ? Infinity : Math.ceil((slope.length + APRON * 5) / PIECE);
  let current: Maker;
  const take = (): Model => current.sculptor.model();
  const nothing = () => {};
  const makerOf = (k: number) => makers[((k % SLOTS) + SLOTS) % SLOTS];
  return {
    get triangles() {
      return makers.reduce((sum, { sculptor }) => sum + sculptor.count / 3, 0);
    },
    draw(r3, s) {
      const here = Math.floor(s / PIECE);
      for (let k = here - 1; k <= Math.min(last, here + AHEAD); k++) {
        const maker = makerOf(k);
        if (maker.k !== k) maker.start(k);
        // What comes into the view is far away: it has the time of a whole piece to be made.
        if (!maker.done) maker.work(k === here + AHEAD ? 3 : Infinity);
        if (!maker.done) continue;
        current = maker;
        r3.still(names[((k % SLOTS) + SLOTS) % SLOTS], take, nothing, k);
      }
    },
  };
}
