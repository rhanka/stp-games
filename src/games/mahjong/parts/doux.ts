/** Child look: plump warm milk-wood blocks, sage jade backs, honey-maple tray, deep flax-linen cloth. */
import { hex } from '../../../gl/color';
import type { Color } from '../../../gl/types';
import { latheFaces, type Point2 } from '../../../gl3d/faces';
import { DAY, EVENING, type Mood } from '../../../gl3d/moods';
import { fit, type Mesh } from '../../../gl3d/shapes';
import { cupSpot, lampSpot, TABLE_Y } from '../table3d';
import type { TileSkin } from '../view';

const MAPLE: Color = hex(0xc99c68);
const SHADE_DAY: Color = hex(0xf6eedf);
const SHADE_EVE: Color = hex(0xfad8a0);
const BOWL_WOOD: Color = hex(0xba8d5a);
const COUNTERS: readonly Color[] = [hex(0x5fa58c), hex(0xc96a5b), hex(0xdca84a)];
const LAMP_POOL_EVE: Color = [1, 0.8, 0.48, 0.2];

const LAMP_BASE: readonly Point2[] = [
  [0, 0], [0.34, 0], [0.36, 0.09], [0.28, 0.24], [0.22, 0.56],
  [0.18, 0.86], [0.09, 1.04], [0.09, 1.18], [0, 1.18],
];
const LAMP_SHADE: readonly Point2[] = [
  [0.44, 1.02], [0.43, 1.16], [0.38, 1.32], [0.28, 1.44], [0.14, 1.5], [0, 1.52],
];
const BOWL: readonly Point2[] = [
  [0, 0], [0.28, 0], [0.4, 0.08], [0.48, 0.24], [0.46, 0.3],
  [0.41, 0.3], [0.38, 0.22], [0.3, 0.1], [0.18, 0.06], [0, 0.06],
];
const COUNTER: readonly Point2[] = [[0, 0], [0.13, 0], [0.13, 0.06], [0.11, 0.08], [0, 0.08]];

interface Props {
  readonly lampBase: Mesh;
  readonly lampShade: Mesh;
  readonly bowl: Mesh;
  readonly counter: Mesh;
}
const propsCache = new Map<number, Props>();
function propsOf(sides: number): Props {
  let props = propsCache.get(sides);
  if (!props) {
    props = {
      lampBase: fit(latheFaces(LAMP_BASE, sides), [], []),
      lampShade: fit(latheFaces(LAMP_SHADE, sides), [], []),
      bowl: fit(latheFaces(BOWL, sides), [], []),
      counter: fit(latheFaces(COUNTER, sides), [], []),
    };
    propsCache.set(sides, props);
  }
  return props;
}

const DOUX_DAY: Mood = {
  ...DAY,
  key: { direction: [-0.44, 0.8, 0.4], color: [0.84, 0.81, 0.74], soft: 0.14 },
  shadow: 0,
  pool: { full: 14, end: 28, rest: 0.76 },
  sky: [0.38, 0.37, 0.34],
  bounce: [0.36, 0.3, 0.22],
  rim: { direction: [0.58, 0.36, -0.73], color: [0.24, 0.21, 0.17] },
  window: { direction: [-0.36, 0.68, -0.64], outer: 0.94, inner: 0.985, color: [0.7, 0.68, 0.62] },
  occlusion: { radius: 0.36, strength: 0 },
  exposure: 0.98,
  saturation: 1.06,
  vignette: 0.1,
  shine: 0.5,
  backdrop: { top: [0.14, 0.11, 0.08], middle: [0.2, 0.16, 0.12], bottom: [0.14, 0.11, 0.08], horizon: 0.36 },
};

const DOUX_EVENING: Mood = {
  ...EVENING,
  key: { direction: [-0.44, 0.8, 0.4], color: [0.84, 0.78, 0.68], soft: 0.14 },
  shadow: 0,
  pool: { full: 12, end: 26, rest: 0.62 },
  sky: [0.32, 0.3, 0.28],
  bounce: [0.32, 0.25, 0.18],
  rim: { direction: [0.58, 0.36, -0.73], color: [0.34, 0.28, 0.2] },
  window: { direction: [-0.36, 0.68, -0.64], outer: 0.94, inner: 0.985, color: [0.75, 0.68, 0.58] },
  occlusion: { radius: 0.36, strength: 0 },
  exposure: 0.98,
  saturation: 1.08,
  vignette: 0.18,
  shine: 0.5,
};

const END = hex(0x382214);
const INKS = {
  blue: hex(0x24558f),
  orange: hex(0xa64d1b),
  red: hex(0xb02d38),
  teal: hex(0x196e75),
  green: hex(0x1d6f49),
  gold: hex(0x94630d),
  purple: hex(0x6b4594),
  pink: hex(0xad3466),
  brown: hex(0x663d24),
};
const FRAMES = { free: hex(0x7a5126), selected: hex(0x5c2d08), selectedLight: hex(0xf5d98a), hinted: hex(0x17686b), marked: hex(0xa1252d) };

const doux: TileSkin = {
  id: 'doux',
  shape: { id: 'doux', planRadius: 0.135, crownRadius: 0.046 },
  day: {
    table: hex(0x3f362d),
    wood: hex(0xa98c68),
    woodPlank: hex(0xb89c78),
    trayRail: hex(0x8c6239),
    brassLine: hex(0xd4a85a),
    shadow: [0.1, 0.07, 0.04, 0.24],
    face: hex(0xfff8ea),
    faceBlocked: hex(0xb89968),
    freeInkGround: hex(0xd6c09a),
    edge: hex(0xf0e0c4),
    edgeBlocked: hex(0xaa8a58),
    joint: hex(0xb5834a),
    back: hex(0x5fa58c),
    backBlocked: hex(0x51907a),
    end: END,
    pale: hex(0xfffcf5),
    inks: INKS,
    frames: FRAMES,
    spark: hex(0xe8a838),
  },
  evening: {
    table: hex(0x2f2923),
    wood: hex(0x6b563f),
    woodPlank: hex(0x786148),
    trayRail: hex(0x614429),
    brassLine: hex(0xc99d50),
    shadow: [0.06, 0.04, 0.02, 0.36],
    face: hex(0xf7edd9),
    faceBlocked: hex(0xab8f61),
    freeInkGround: hex(0xcbb38c),
    edge: hex(0xe5d3b4),
    edgeBlocked: hex(0x9e8153),
    joint: hex(0xb5834a),
    back: hex(0x5fa58c),
    backBlocked: hex(0x51907a),
    end: END,
    pale: hex(0xfbf5e8),
    inks: INKS,
    frames: FRAMES,
    spark: hex(0xe8a838),
  },
  faceMaterial: 'satin',
  backMaterial: 'enamel',
  jointMaterial: 'polish',
  matMaterial: 'cloth',
  railMaterial: 'wood',
  plankMaterial: 'wood',
  moodDay: DOUX_DAY,
  moodEvening: DOUX_EVENING,
  lampColor: [0.98, 0.76, 0.44],
  plankTones: [hex(0xb89c78), hex(0xa98c68), hex(0xc0a581), hex(0xb09470)],
  seamWood: hex(0x6d5338),
  railBevelLight: hex(0xd6b180),
  railInnerDark: hex(0x4a331d),
  trimColor: hex(0xd4a85a),
  drawProps(sub, bounds, dark, level) {
    const props = propsOf(level === 'high' ? 24 : 18);
    const [lx, lz] = lampSpot(bounds);
    const [tx, tz] = cupSpot(bounds);
    sub.material('turned', 0);
    sub.mesh(props.lampBase, lx, TABLE_Y, lz, MAPLE);
    sub.material('cloth', 0);
    sub.glow(dark ? 0.45 : 0);
    sub.mesh(props.lampShade, lx, TABLE_Y, lz, dark ? SHADE_EVE : SHADE_DAY);
    sub.glow(0);
    sub.material('turned', 1);
    sub.mesh(props.bowl, tx, TABLE_Y, tz, BOWL_WOOD);
    sub.material('enamel', 0);
    sub.mesh(props.counter, tx - 0.14, TABLE_Y + 0.06, tz - 0.06, COUNTERS[0]);
    sub.mesh(props.counter, tx + 0.12, TABLE_Y + 0.06, tz + 0.04, COUNTERS[1]);
    sub.mesh(props.counter, tx - 0.02, TABLE_Y + 0.14, tz + 0.02, COUNTERS[2]);
  },
  propShadows(r3, bounds, dark) {
    const [lx, lz] = lampSpot(bounds);
    const [tx, tz] = cupSpot(bounds);
    r3.shadow(lx + 0.08, TABLE_Y + 0.0025, lz - 0.06, 1.24, 1.24);
    if (dark) r3.halo(lx, TABLE_Y + 0.006, lz, 3.6, LAMP_POOL_EVE, true);
    r3.shadow(tx + 0.06, TABLE_Y + 0.0025, tz - 0.05, 1.18, 1.18);
  },
};

export default doux;
