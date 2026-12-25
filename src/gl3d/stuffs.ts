/**
 * What real things are made of: a colour, a surface of `materials.ts`, and how much one piece differs from the next. Data only, for every game
 * with real objects. Colours are those of the thing in white light: the light of the place changes them.
 */
import { hex } from '../gl/color';
import type { Color } from '../gl/types';
import type { Material } from './materials';
import type { Renderer3D } from './types';

export interface Stuff {
  readonly color: Color;
  readonly material: Material;
  /** Two pieces of the same wood never have quite the same tone: from 0, all alike. */
  readonly vary?: number;
}

export const STUFFS = {
  boxwood: { color: hex(0xe0b273), material: 'turned', vary: 0.05 },
  ebony: { color: hex(0x30221c), material: 'turned', vary: 0.12 },
  maple: { color: hex(0xccb18e), material: 'polish', vary: 0.07 },
  walnut: { color: hex(0x643e27), material: 'polish', vary: 0.12 },
  mahogany: { color: hex(0x55281a), material: 'polish', vary: 0.06 },
  brass: { color: hex(0xc9a052), material: 'brass' },
  felt: { color: hex(0x24513a), material: 'felt' },
  baize: { color: hex(0x1f4937), material: 'felt' },
  slate: { color: hex(0x3d444a), material: 'stone' },
  linen: { color: hex(0xcfc4ae), material: 'cloth' },
} as const satisfies Record<string, Stuff>;

/** The tone of piece number `index` of this stuff, always the same: the multiples of the golden ratio less one, without their whole part, are spread evenly. 0.31 only says where they begin. */
export function toneOf({ color, vary = 0 }: Stuff, index: number): Color {
  const tone = 1 + vary * (2 * ((index * 0.618034 + 0.31) % 1) - 1);
  return [Math.min(1, color[0] * tone), Math.min(1, color[1] * tone), Math.min(1, color[2] * tone), color[3]];
}

const tones = new Map<Stuff, Color[]>();
/** What is drawn next in this group is made of it, one of `STUFFS`; `index` also moves the grain. Each tone is made once: a frame allocates nothing. */
export function made(r3: Renderer3D, stuff: Stuff, index = 0): Color {
  r3.material(stuff.material, index);
  let own = tones.get(stuff);
  if (!own) tones.set(stuff, (own = []));
  return (own[index] ??= toneOf(stuff, index));
}
