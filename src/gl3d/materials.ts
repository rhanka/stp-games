/** What things are made of, and the small texture that gives them their grain. */

export interface Surface {
  /** Strength of the clear coat, from 0 to 1, and how small its highlights are. */
  gloss: number;
  sharpness: number;
  /** 1: only reflections, in the colour of the thing. */
  metal?: number;
  /** Light on the edges of cloth and fur. */
  sheen?: number;
  /** Light that goes through, as in a leaf. */
  leaf?: number;
  /** Pattern of the grain, how strong it is, and how many times smaller than usual. */
  grain?: Grain;
  amount?: number;
  scale?: number;
}

/** In the order of the constants of the shader, from 1. */
export const GRAINS = ['wood', 'turned', 'felt', 'blotch', 'stone', 'fine', 'grass', 'water', 'straw'] as const;
export type Grain = (typeof GRAINS)[number];

/** Of a shape whose game chose nothing: a soft highlight on its edges, and no change of its colour elsewhere. */
export const DEFAULT_MATERIAL = 'satin';

const surfaces = {
  satin: { gloss: 0.3, sharpness: 48 },
  matte: { gloss: 0, sharpness: 1 },
  wood: { gloss: 0.1, sharpness: 40, grain: 'wood', amount: 0.3 },
  varnish: { gloss: 0.5, sharpness: 170, grain: 'wood', amount: 0.3 },
  turned: { gloss: 0.55, sharpness: 190, grain: 'turned', amount: 0.24 },
  ceramic: { gloss: 0.85, sharpness: 260 },
  enamel: { gloss: 0.6, sharpness: 160 },
  brass: { gloss: 1, sharpness: 120, metal: 1, grain: 'fine', amount: 0.08, scale: 2 },
  steel: { gloss: 1, sharpness: 220, metal: 1 },
  felt: { gloss: 0, sharpness: 1, sheen: 0.35, grain: 'felt', amount: 0.16 },
  cloth: { gloss: 0, sharpness: 1, sheen: 0.5, grain: 'felt', amount: 0.2 },
  leaf: { gloss: 0.1, sharpness: 24, leaf: 0.75, grain: 'blotch', amount: 0.32 },
  grass: { gloss: 0, sharpness: 1, leaf: 0.35, grain: 'grass', amount: 0.3 },
  stone: { gloss: 0.06, sharpness: 16, grain: 'stone', amount: 0.34 },
  earth: { gloss: 0, sharpness: 1, grain: 'stone', amount: 0.3, scale: 0.6 },
  water: { gloss: 0.9, sharpness: 220, grain: 'water', amount: 0.1 },
  skin: { gloss: 0.12, sharpness: 30, leaf: 0.25 },
  fur: { gloss: 0.05, sharpness: 20, sheen: 0.5, grain: 'fine', amount: 0.25 },
  straw: { gloss: 0, sharpness: 1, sheen: 0.3, grain: 'straw', amount: 0.34 },
  sail: { gloss: 0, sharpness: 1, sheen: 0.1, leaf: 0.95, grain: 'fine', amount: 0.14, scale: 0.6 },
  rubber: { gloss: 0.16, sharpness: 26 },
  glass: { gloss: 1, sharpness: 300 },
  // Good furniture: fine quiet veins under a varnish that shines softly.
  polish: { gloss: 0.3, sharpness: 48, grain: 'wood', amount: 0.2, scale: 2 },
} satisfies Record<string, Surface>;

export type Material = keyof typeof surfaces;
export const SURFACES: Readonly<Record<Material, Surface>> = surfaces;
export const MATERIALS = Object.keys(surfaces) as Material[];
/** Room for the materials in the vertex shader. */
export const MATERIAL_SLOTS = 24;
const indices = Object.fromEntries(MATERIALS.map((material, i) => [material, i])) as Record<Material, number>;
export const materialIndex = (material: Material): number => indices[material];

/** Two vectors for each material: gloss, sharpness, metal, sheen; leaf, kind of grain, amount, scale. */
export function surfaceTable(): Float32Array {
  const table = new Float32Array(MATERIAL_SLOTS * 8);
  MATERIALS.forEach((material, i) => {
    const { gloss, sharpness, metal = 0, sheen = 0, leaf = 0, grain, amount = 0, scale = 1 } = SURFACES[material];
    table.set([gloss, sharpness, metal, sheen, leaf, grain ? GRAINS.indexOf(grain) + 1 : 0, amount, scale], i * 8);
  });
  return table;
}

export const NOISE_SIZE = 256;

/**
 * A square texture that repeats without a seam, always the same. Red: broad spots; green: fine ones; blue: large soft blotches.
 * Each channel is 0.5 on average, so that a grain never changes the tone of a thing seen from afar.
 */
export function buildNoise(): Uint8Array {
  const pixels = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 3);
  // For each channel, the cells along a side of its octaves; each one weighs half of the one before.
  [[16, 32, 64], [64, 128, 256], [5, 10, 20]].forEach((octaves, channel) => {
    const values = new Float32Array(NOISE_SIZE * NOISE_SIZE);
    octaves.forEach((cells, octave) => addNoise(values, cells, 0.5 ** octave, channel * 31 + octave));
    let mean = 0;
    for (const value of values) mean += value / values.length;
    let square = 0;
    for (const value of values) square += (value - mean) ** 2 / values.length;
    const gain = 0.19 / Math.sqrt(square);
    values.forEach((value, i) => (pixels[i * 3 + channel] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + (value - mean) * gain)))));
  });
  return pixels;
}

/** Random values at the corners of a grid, with smooth passages between them. */
function addNoise(out: Float32Array, cells: number, weight: number, seed: number): void {
  const corners = Float32Array.from({ length: cells * cells }, (_, i) => {
    let hash = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(seed + 1, 0x85ebca6b);
    hash = Math.imul(hash ^ (hash >>> 15), 0xc2b2ae35);
    hash = Math.imul(hash ^ (hash >>> 13), 0x27d4eb2f);
    return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
  });
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < NOISE_SIZE; y++) {
    const atY = (y * cells) / NOISE_SIZE;
    const row = Math.floor(atY);
    const v = smooth(atY - row);
    const next = ((row + 1) % cells) * cells;
    for (let x = 0; x < NOISE_SIZE; x++) {
      const atX = (x * cells) / NOISE_SIZE;
      const column = Math.floor(atX);
      const u = smooth(atX - column);
      const right = (column + 1) % cells;
      const top = corners[row * cells + column] * (1 - u) + corners[row * cells + right] * u;
      const bottom = corners[next + column] * (1 - u) + corners[next + right] * u;
      out[y * NOISE_SIZE + x] += weight * (top * (1 - v) + bottom * v);
    }
  }
}
