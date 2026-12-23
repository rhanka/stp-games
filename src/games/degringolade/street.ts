/**
 * The street, one way down. A place in it is `s`, metres down its middle line, `d`, metres to the right of it, and `y`, metres above
 * the road. The rules only know `s`, `d`, `y` and the bend at `s`; `placeAt` gives the point of the world, for the drawing.
 */
import { clamp, sign } from './maths';

/** From the middle line to the kerb, then the rough strip up to the hay. */
export const HALF = 5.5;
export const VERGE = 1;

interface Straight { name: string; length: number; slope: number }
/** Degrees, positive to the right, and radius of the middle line. */
interface Bend { name: string; turn: number; radius: number; slope: number }

/** Slopes in %. */
const PARTS: readonly (Straight | Bend)[] = [
  { name: 'Place du Haut', length: 64, slope: -5 },
  { name: 'Virage du puits', turn: 42, radius: 42, slope: -8 },
  { name: 'Rue des Escabeaux', length: 34, slope: -10 },
  { name: 'Coude du tailleur', turn: -96, radius: 20, slope: -8 },
  { name: 'Marches', length: 58, slope: -10 },
  { name: 'Première épingle', turn: 158, radius: 18, slope: -7 },
  { name: 'Entre-deux', length: 46, slope: -10 },
  { name: 'Deuxième épingle', turn: -158, radius: 18, slope: -7 },
  { name: 'Rue du Marché', length: 170, slope: -11 },
  { name: 'Tournant des melons', turn: 60, radius: 32, slope: -9 },
  { name: 'Halle', length: 70, slope: -10 },
  { name: 'Four', turn: -84, radius: 19, slope: -8 },
  { name: 'Pétrin', turn: 88, radius: 18, slope: -8 },
  { name: 'Vitrine', turn: -84, radius: 19, slope: -8 },
  { name: 'Palier du piano', length: 60, slope: -8 },
  { name: 'Grande Pente', length: 210, slope: -15 },
  { name: 'Virage des draps', turn: 118, radius: 23, slope: -9 },
  { name: 'Rue des Draps', length: 80, slope: -10 },
  { name: 'Coude du linge', turn: 92, radius: 20, slope: -8 },
  { name: 'Ruelle', length: 50, slope: -10 },
  { name: 'Dernière épingle', turn: -150, radius: 18, slope: -7 },
  { name: 'Descente du port', length: 84, slope: -9 },
  { name: 'Virage des filets', turn: 70, radius: 26, slope: -6 },
  { name: 'Jetée', length: 96, slope: -3 },
];

export type GadgetId = 'meule' | 'matelas' | 'mousse' | 'parapluie' | 'gant';

export interface Cell {
  /** 1 / radius of the bend, positive to the right. */
  bend: number;
  /** Metres up for each metre down the street: negative. */
  slope: number;
  part: string;
}

export interface Ramp { readonly s: number; readonly tan: number; readonly up: number }
/** Three things held out on three lanes: what is shown is what is taken. */
export interface Stall { readonly s: number; readonly lanes: readonly number[]; readonly shows: readonly GadgetId[] }

export interface Street {
  readonly length: number;
  readonly from: Readonly<Record<string, number>>;
  readonly ramps: readonly Ramp[];
  readonly stalls: readonly Stall[];
  readonly crates: readonly { readonly s: number; readonly d: number }[];
  /** Where the piano waits, and the place of the first car that wakes it. */
  readonly piano: { readonly rest: number; readonly wakes: number };
  at(s: number): Readonly<Cell>;
  /** Of the middle line, one point for each cell: x, height, z and heading, 0 towards -z and positive to the right. */
  readonly line: Readonly<Record<'x' | 'y' | 'z' | 'heading', Float64Array>>;
}

/** Metres of one cell. */
export const CELL = 0.5;
/** Cells on both sides over which a bend and a slope come in: seven metres in all. */
const EASE = 7;

function build(): Street {
  const cells: Cell[] = [];
  const from: Record<string, number> = {};
  for (const part of PARTS) {
    from[part.name] = cells.length * CELL;
    const [metres, bend] = 'turn' in part
      ? [Math.abs(part.turn) * (Math.PI / 180) * part.radius, sign(part.turn) / part.radius]
      : [part.length, 0];
    for (let i = Math.round(metres / CELL); i > 0; i--) cells.push({ bend, slope: part.slope / 100, part: part.name });
  }
  const last = cells.length - 1;
  const soften = (key: 'bend' | 'slope') => cells.map((_, i) => {
    let sum = 0;
    for (let near = -EASE; near <= EASE; near++) sum += cells[clamp(i + near, 0, last)][key];
    return sum / (2 * EASE + 1);
  });
  const [bends, slopes] = [soften('bend'), soften('slope')];
  cells.forEach((cell, i) => Object.assign(cell, { bend: bends[i], slope: slopes[i] }));

  // The line is drawn from the softened bends, those of the rules: what a car feels is what one sees.
  const line = { x: new Float64Array(last + 2), y: new Float64Array(last + 2), z: new Float64Array(last + 2), heading: new Float64Array(last + 2) };
  cells.forEach(({ bend, slope }, i) => {
    const middle = line.heading[i] + (bend * CELL) / 2;
    line.x[i + 1] = line.x[i] + Math.sin(middle) * CELL;
    line.y[i + 1] = line.y[i] + slope * CELL;
    line.z[i + 1] = line.z[i] - Math.cos(middle) * CELL;
    line.heading[i + 1] = line.heading[i] + bend * CELL;
  });

  const place = (name: string, more: number) => from[name] + more;
  const stall = (name: string, more: number, ...shows: GadgetId[]): Stall => ({ s: place(name, more), lanes: [-3.4, 0, 3.4], shows });
  const crate = (name: string, more: number, d: number) => ({ s: place(name, more), d });
  return {
    length: cells.length * CELL,
    from,
    line,
    at: (s) => cells[clamp(Math.floor(s / CELL), 0, last)],
    ramps: [
      { s: place('Rue du Marché', 66), tan: 0.2, up: 2.4 },
      { s: place('Grande Pente', 96), tan: 0.24, up: 3.2 },
      { s: place('Descente du port', 34), tan: 0.2, up: 2.6 },
    ],
    stalls: [
      stall('Virage du puits', 6, 'matelas', 'meule', 'gant'),
      stall('Marches', 16, 'meule', 'parapluie', 'mousse'),
      stall('Rue du Marché', 14, 'gant', 'matelas', 'meule'),
      stall('Halle', 10, 'mousse', 'meule', 'parapluie'),
      stall('Palier du piano', 14, 'parapluie', 'gant', 'matelas'),
      stall('Rue des Draps', 10, 'meule', 'mousse', 'gant'),
      stall('Descente du port', 8, 'gant', 'meule', 'matelas'),
    ],
    crates: [
      crate('Rue du Marché', 40, -3.6), crate('Rue du Marché', 42, 3.4), crate('Rue du Marché', 104, 0.4), crate('Rue du Marché', 124, -3.4),
      crate('Halle', 40, 3.2), crate('Halle', 46, -1), crate('Grande Pente', 40, 3.2), crate('Grande Pente', 150, -2.8),
      crate('Rue des Draps', 48, 0), crate('Jetée', 20, 3), crate('Jetée', 44, -3),
    ],
    piano: { rest: place('Palier du piano', 34), wakes: place('Palier du piano', 58) },
  };
}

/** La Rue Qui Penche. The same for everybody and for every race: it is not a part of the state. */
export const STREET = build();

export interface Place { x: number; y: number; z: number; heading: number; /** Radians, negative downhill. */ pitch: number }

/** The point of the world at `s`, `d` and `y`. The street goes straight on before its start and after its end. */
export function placeAt(out: Place, s: number, d = 0, y = 0, street = STREET): Place {
  const { x, y: height, z, heading } = street.line;
  const cell = clamp(s / CELL, 0, x.length - 1.001);
  const i = Math.floor(cell);
  const t = cell - i;
  const angle = heading[i] + (heading[i + 1] - heading[i]) * t;
  const [across, along] = [Math.cos(angle), Math.sin(angle)];
  const beyond = s - cell * CELL;
  const slope = street.at(s).slope;
  out.x = x[i] + (x[i + 1] - x[i]) * t + d * across + beyond * along;
  out.y = height[i] + (height[i + 1] - height[i]) * t + y + beyond * slope;
  out.z = z[i] + (z[i + 1] - z[i]) * t + d * along - beyond * across;
  out.heading = angle;
  out.pitch = Math.atan(slope);
  return out;
}
