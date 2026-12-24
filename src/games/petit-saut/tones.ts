/**
 * The colours of a world for one theme, mixed once. A world has its own light, so its colours are its own: the theme gives
 * the texts and the buttons, and the dark theme lowers the light of the ground and of the sky.
 */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { vivify } from '../../gl/vivify';
import { type Paint, readPaint } from './art/model';
import type { SpeckColors } from './effects';
import { COMMON_PAINT } from './worlds/shared';
import type { Ground, WorldData } from './worlds/world';

const DUSK: Color = [0.1, 0.08, 0.2, 1];
/** The sky of the evening: a plum colour, where the dusk of the ground makes an orange sky grey. */
const NIGHT: Color = [0.16, 0.1, 0.36, 1];
const rgb = (hex: number): Color => readPaint([{ c: hex }], 'c');

export interface GroundTones {
  base: Color;
  other: Color;
  side: Color;
  otherSide: Color;
  mark: Color;
  /** Its face towards the viewer, in the flat view. */
  front: Color;
  pattern: Ground['pattern'];
}

export interface Tones {
  sky: Color;
  /** What the far rows fade into during a veiled chapter. */
  veil: Color;
  shadow: Color;
  /** The same colour without its transparency: what a face turned away goes to. */
  shade: Color;
  /** The meadow as the light of the scene shows it: what lies under the buttons, in 3D. */
  foot: Color;
  glow: Color;
  /** What the lamps are made of where the ground is too pale for the glow. */
  beam: { rim: Color; body: Color } | null;
  bank: Color;
  bankSide: Color;
  air: Color;
  specks: SpeckColors;
  ground: Record<'meadow' | 'path' | 'stream' | 'special', GroundTones>;
  /** Colour of a letter in the drawings of this world, or of a hero with its own paint. */
  colorOf(letter: string): Color;
  heroColor(paint: Paint): (letter: string) => Color;
}

/** What burns: only on the ground, where one must not stay. */
export const HEAT = rgb(0xff4a1c);
/** The middle of a spot of light. */
export const CLOUD = rgb(0xfffdf4);

/** What the big pixels add to the colours of a world: each face is one plain colour, so it can be a strong one. */
const VIVID = 0.3;

export function createTones(data: WorldData, theme: Theme, cubes = false): Tones {
  const { light, ground } = data;
  const dim = theme.dark && !light.night;
  const strong = (color: Color) => (cubes ? vivify(color, VIVID) : color);
  const far = (color: Color) => strong(dim ? mix(color, DUSK, 0.36) : color);
  const near = (color: Color) => (dim ? mix(color, DUSK, 0.1) : color);
  const tone = ({ base, other, side, mark, pattern }: Ground): GroundTones => ({
    base: far(rgb(base)), other: far(rgb(other)), side: far(rgb(side)), otherSide: far(mix(rgb(side), rgb(mark), 0.12)), mark: far(rgb(mark)),
    front: far(mix(rgb(base), rgb(light.shadow), 0.35)), pattern,
  });
  const reader = (paints: readonly Paint[]) => (letter: string) => strong(near(readPaint(paints, letter)));
  const drop = rgb(data.drop);
  return {
    sky: dim ? mix(rgb(light.sky), NIGHT, 0.7) : rgb(light.sky),
    veil: dim ? mix(rgb(data.veil), DUSK, 0.5) : rgb(data.veil),
    shadow: withAlpha(rgb(light.shadow), light.shadowStrength),
    shade: rgb(light.shadow),
    foot: mix(far(rgb(ground.meadow.base)), [0, 0, 0, 1], 0.17),
    glow: withAlpha(rgb(light.glow), light.night ? 0.3 : 0.16),
    beam: light.beam ? { rim: near(rgb(light.beam.rim)), body: near(rgb(light.beam.body)) } : null,
    bank: far(rgb(data.bank)),
    bankSide: far(mix(rgb(data.bank), rgb(ground.meadow.side), 0.3)),
    air: rgb(data.air.color),
    specks: { dust: near(rgb(data.dust)), drop, star: rgb(0xfff0a0), ring: withAlpha(drop, 0.55) },
    ground: {
      meadow: tone(ground.meadow), path: tone(ground.path), stream: tone(ground.stream), special: tone(ground.special ?? ground.path),
    },
    colorOf: reader([data.paint, COMMON_PAINT]),
    heroColor: (paint) => reader([paint]),
  };
}
