/**
 * The models of Petit Saut: how they are written, compiled once, then drawn without allocation.
 *
 * Everything drawn here is ours. What we keep away from, so that nobody mistakes this game for another one:
 * - no hen, chick, frog or duck as a hero, and no hero, name, costume, sound or sentence taken from an existing game;
 * - no motorway with its lines of cars, no train, no level crossing with its red lights, no eagle that comes for a slow player;
 * - no slanted view of a road seen from the side: our camera stands right behind the hero, and the rows stay level;
 * - no coin, no machine that gives a hero by chance, no price;
 * - no known dinosaur, snowman, octopus or hedgehog from a film, a toy or a game: ours are drawn from the animal, with our colours;
 * - no monster of a film: no ape on a tower, no lizard with a ray or a roar, no burning town. Our giants are four animals of their
 *   world, glad to be big. What they touch is a toy without a driver: it bounces and stands up again, nothing breaks, nobody runs;
 * - no engine on the back, no weapon, no coins in lines: our flight hangs under a kite, among lanterns;
 * - no flash, no countdown that calls a child back: a small goal waits as long as one likes;
 * - no colours, letters or layouts of rows copied from a picture of another game.
 * Hopping from row to row between things that move is an old and free mechanic; the drawings on top of it are not.
 *
 * Models look along +x, y is up, and one metre is one column. Each one exists twice, in the same place and with the same
 * outline: soft parts for the look "Doux", cubes from a text grid for the look "Gros pixels". The flat view uses the cubes too.
 */
import type { Color } from '../../../gl/types';
import type { Mesh } from '../../../gl3d/shapes';
import type { MutableVec3, Renderer3D } from '../../../gl3d/types';

/** Colours by letter, as 0xrrggbb. */
export type Paint = Readonly<Record<string, number>>;

/** `x`, `y`, `z` is always the centre. */
export type Part =
  | readonly [kind: 'box', color: string, x: number, y: number, z: number, width: number, height: number, depth: number, radius?: number]
  /** Three radii. */
  | readonly [kind: 'ball', color: string, x: number, y: number, z: number, rx: number, ry: number, rz: number]
  | readonly [kind: 'can', color: string, x: number, y: number, z: number, radius: number, height: number, axis?: 'x' | 'y' | 'z']
  /** A cone. `tilt` leans the tip from the vertical towards +x, then `turn` turns it around the vertical. */
  | readonly [kind: 'tip', color: string, x: number, y: number, z: number, radius: number, height: number, tilt?: number, turn?: number];

const KINDS = ['box', 'ball', 'can', 'tip'] as const;
const AXES = ['y', 'x', 'z'] as const;
const STRIDE = 8;

export interface Model {
  readonly kinds: Uint8Array;
  readonly numbers: Float32Array;
  readonly letters: readonly string[];
  /** Filled by `paint`, one colour for each part. */
  readonly colors: Color[];
}

/** Turns parts into flat arrays. `mirrored` exchanges both sides of the model. */
export function compile(parts: readonly Part[], pivot: readonly [number, number, number] = [0, 0, 0], mirrored = false): Model {
  const kinds = new Uint8Array(parts.length);
  const numbers = new Float32Array(parts.length * STRIDE);
  const side = mirrored ? -1 : 1;
  parts.forEach((part, i) => {
    const [kind, , x, y, z, a, b, c = 0, d = 0] = part;
    kinds[i] = KINDS.indexOf(kind);
    numbers.set([x - pivot[0], y - pivot[1], (z - pivot[2]) * side, a, b], i * STRIDE);
    if (kind === 'can') numbers[i * STRIDE + 5] = AXES.indexOf((c || 'y') as 'x');
    else numbers.set([c as number, kind === 'tip' ? d * side : d], i * STRIDE + 5);
  });
  return { kinds, numbers, letters: parts.map(([, color]) => color), colors: [] };
}

/** Gives its colours to a model, once for each theme. */
export function paint(model: Model, colorOf: (letter: string) => Color): void {
  model.letters.forEach((letter, i) => {
    model.colors[i] = colorOf(letter);
  });
}

/** Triangles of a box, a ball, a cylinder and a cone, then of a box with rounded edges: see gl3d/geometry.ts. */
const TRIANGLES = [12, 196, 60, 30] as const;
const ROUNDED = 108;

export function weightOf({ kinds, numbers }: Model): number {
  let sum = 0;
  for (let i = 0; i < kinds.length; i++) sum += kinds[i] === 0 && numbers[i * STRIDE + 6] > 0 ? ROUNDED : TRIANGLES[kinds[i]];
  return sum;
}

/** A box without its lower face. Its size is written before each use, and nothing may keep it: `parts` and `rounds` stay empty. */
export const openBox = (() => {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [2, 1], [2, -1]]) {
    const from = vertices.length / 6;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const corner = [0, 0, 0, 0, 0, 0];
      corner[axis] = sign / 2;
      corner[axis + 3] = sign;
      corner[(axis + 1) % 3] = (u * sign) / 2;
      corner[(axis + 2) % 3] = v / 2;
      vertices.push(...corner);
    }
    indices.push(from, from + 1, from + 2, from, from + 2, from + 3);
  }
  const size: MutableVec3 = [1, 1, 1];
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), size, centre: [0, 0, 0], rounds: [], parts: [] } satisfies Mesh;
})();

/**
 * `upright`: in big pixels, the boxes go without their lower face, one sixth of their triangles. Only for what stands or slides under the camera and never
 * leans: nobody can see that face then.
 */
export function drawModel(r3: Renderer3D, { kinds, numbers, colors }: Model, upright = false): void {
  for (let i = 0, n = 0; i < kinds.length; i++, n += STRIDE) {
    const x = numbers[n];
    const y = numbers[n + 1];
    const z = numbers[n + 2];
    const a = numbers[n + 3];
    const b = numbers[n + 4];
    const c = numbers[n + 5];
    const color = colors[i];
    if (kinds[i] === 0 && upright) {
      openBox.size[0] = a;
      openBox.size[1] = b;
      openBox.size[2] = c;
      r3.mesh(openBox, x, y, z, color);
      continue;
    }
    if (kinds[i] === 0) {
      r3.box(x, y, z, a, b, c, color, numbers[n + 6]);
      continue;
    }
    if (kinds[i] === 2 && c === 0) {
      r3.cylinder(x, y, z, a, b, color);
      continue;
    }
    r3.push();
    r3.translate(x, y, z);
    if (kinds[i] === 1) {
      r3.scale(a, b, c);
      r3.sphere(0, 0, 0, 1, color);
    } else if (kinds[i] === 2) {
      if (c === 1) r3.rotateZ(Math.PI / 2);
      else r3.rotateX(Math.PI / 2);
      r3.cylinder(0, 0, 0, a, b, color);
    } else {
      r3.rotateY(numbers[n + 6]);
      r3.rotateZ(-c);
      r3.cone(0, 0, 0, a, b, color);
    }
    r3.pop();
  }
}

/** Size of the ground under a model and its height, for its shadow. */
export interface Footprint {
  width: number;
  height: number;
  depth: number;
}

const rgb = (hex: number): Color => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, 1];

/** Reads a colour of a paint. An unknown letter is a mistake of the drawing: it fails at once. */
export function readPaint(paints: readonly Paint[], letter: string): Color {
  for (const known of paints) if (letter in known) return rgb(known[letter]);
  throw new Error(`Unknown colour "${letter}"`);
}
