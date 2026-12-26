/** Teenager look: sharp cold porcelain on obsidian lacquer, cyan and brass joint, night slate tray. */
import { hex } from '../../../gl/color';
import type { Color } from '../../../gl/types';
import { latheFaces, type Point2 } from '../../../gl3d/faces';
import { DAY, EVENING, type Mood } from '../../../gl3d/moods';
import { fit, type Mesh } from '../../../gl3d/shapes';
import { cupSpot, lampSpot, TABLE_Y } from '../table3d';
import type { TileSkin } from '../view';

const STEEL_LIGHT: Color = hex(0x9aa4b2);
const STEEL_DARK: Color = hex(0x3a4352);
const DIFFUSER_DAY: Color = hex(0xdce6f2);
const DIFFUSER_EVE: Color = hex(0x88dcff);
const CHAWAN_STONE: Color = hex(0x2d3440);
const MATCHA: Color = hex(0x4b7d54);
const LAMP_POOL_EVE: Color = [0.36, 0.74, 0.96, 0.18];

const LAMP_PROFILE: readonly Point2[] = [
  [0, 0], [0.36, 0], [0.36, 0.05], [0.1, 0.05], [0.06, 0.08], [0.055, 1.18],
  [0.24, 1.24], [0.26, 1.28], [0.26, 1.62], [0.23, 1.65], [0, 1.65],
];
const LAMP_RING: readonly Point2[] = [[0.245, 1.22], [0.268, 1.235], [0.268, 1.285], [0.245, 1.285]];
const CHAWAN: readonly Point2[] = [
  [0, 0], [0.24, 0], [0.25, 0.04], [0.36, 0.12], [0.43, 0.28], [0.45, 0.44],
  [0.43, 0.46], [0.41, 0.44], [0.39, 0.28], [0.31, 0.12], [0.2, 0.06], [0, 0.06],
];
const MATCHA_DISC: readonly Point2[] = [[0.395, 0.34], [0, 0.34]];

interface Props {
  readonly lamp: Mesh;
  readonly ring: Mesh;
  readonly chawan: Mesh;
  readonly matcha: Mesh;
}
const propsCache = new Map<number, Props>();
function propsOf(sides: number): Props {
  let props = propsCache.get(sides);
  if (!props) {
    props = {
      lamp: fit(latheFaces(LAMP_PROFILE, sides), [], []),
      ring: fit(latheFaces(LAMP_RING, sides), [], []),
      chawan: fit(latheFaces(CHAWAN, sides), [], []),
      matcha: fit(latheFaces(MATCHA_DISC, sides), [], []),
    };
    propsCache.set(sides, props);
  }
  return props;
}

const LAQUE_DAY: Mood = {
  ...DAY,
  key: { direction: [-0.46, 0.78, 0.42], color: [0.8, 0.82, 0.86], soft: 0.08 },
  shadow: 0,
  pool: { full: 14, end: 28, rest: 0.74 },
  sky: [0.33, 0.36, 0.41],
  bounce: [0.24, 0.27, 0.32],
  rim: { direction: [0.58, 0.36, -0.73], color: [0.2, 0.27, 0.34] },
  window: { direction: [-0.36, 0.68, -0.64], outer: 0.95, inner: 0.985, color: [1.12, 1.15, 1.2] },
  occlusion: { radius: 0.36, strength: 0 },
  exposure: 0.98,
  saturation: 1.06,
  vignette: 0.16,
  shine: 0.5,
  backdrop: { top: [0.02, 0.028, 0.045], middle: [0.045, 0.06, 0.09], bottom: [0.02, 0.028, 0.045], horizon: 0.36 },
};

const LAQUE_EVENING: Mood = {
  ...EVENING,
  key: { direction: [-0.46, 0.78, 0.42], color: [0.82, 0.82, 0.85], soft: 0.08 },
  shadow: 0,
  pool: { full: 12, end: 26, rest: 0.6 },
  sky: [0.26, 0.3, 0.38],
  bounce: [0.2, 0.23, 0.3],
  rim: { direction: [0.58, 0.36, -0.73], color: [0.18, 0.38, 0.5] },
  window: { direction: [-0.36, 0.68, -0.64], outer: 0.95, inner: 0.985, color: [0.95, 1.1, 1.25] },
  occlusion: { radius: 0.36, strength: 0 },
  exposure: 0.98,
  saturation: 1.08,
  vignette: 0.24,
  shine: 0.5,
};

const END = hex(0x121724);
const INKS = {
  blue: hex(0x14489e),
  orange: hex(0xa64212),
  red: hex(0xb31b34),
  teal: hex(0x0a6f7f),
  green: hex(0x0f6e4e),
  gold: hex(0x8f6200),
  purple: hex(0x5d349e),
  pink: hex(0xa8245e),
  brown: hex(0x593524),
};
const FRAMES = { free: hex(0x0f5c78), selected: hex(0x006e8c), hinted: hex(0x3b6b00), marked: hex(0xa81e30) };

const laque: TileSkin = {
  id: 'laque',
  shape: { id: 'laque', planRadius: 0.058, crownRadius: 0.026 },
  day: {
    table: hex(0x1e2531),
    wood: hex(0x171c26),
    woodPlank: hex(0x1d2330),
    trayRail: hex(0x232b38),
    brassLine: hex(0x38a8c7),
    shadow: [0.02, 0.04, 0.08, 0.32],
    face: hex(0xeef2f8),
    faceBlocked: hex(0xb2bccb),
    edge: hex(0xd6dde7),
    edgeBlocked: hex(0xa5b0c0),
    joint: hex(0x2fa6cc),
    jointTrim: hex(0xc9a052),
    back: hex(0x263042),
    backBlocked: hex(0x1b2230),
    end: END,
    pale: hex(0xf7f9fc),
    inks: INKS,
    frames: FRAMES,
    spark: hex(0x4bd8ff),
  },
  evening: {
    table: hex(0x131822),
    wood: hex(0x11151d),
    woodPlank: hex(0x151a24),
    trayRail: hex(0x1b222e),
    brassLine: hex(0x4ad6ff),
    shadow: [0.01, 0.02, 0.05, 0.45],
    face: hex(0xe2e8f2),
    faceBlocked: hex(0xa6b1c2),
    edge: hex(0xcbd3e0),
    edgeBlocked: hex(0x98a4b6),
    joint: hex(0x4ad6ff),
    jointTrim: hex(0xd4a94e),
    back: hex(0x1f2838),
    backBlocked: hex(0x161c28),
    end: END,
    pale: hex(0xf4f7fb),
    inks: INKS,
    frames: FRAMES,
    spark: hex(0x5be0ff),
  },
  faceMaterial: 'ceramic',
  backMaterial: 'ceramic',
  jointMaterial: 'brass',
  matMaterial: 'stone',
  railMaterial: 'polish',
  plankMaterial: 'stone',
  moodDay: LAQUE_DAY,
  moodEvening: LAQUE_EVENING,
  lampColor: [0.76, 0.88, 0.98],
  plankTones: [hex(0x1a202c), hex(0x141923), hex(0x1f2633), hex(0x161c27)],
  seamWood: hex(0x0c1018),
  railBevelLight: hex(0x58667d),
  railInnerDark: hex(0x0e131b),
  trimColor: hex(0xc9a052),
  drawProps(sub, bounds, dark, level) {
    const props = propsOf(level === 'high' ? 24 : 18);
    const [lx, lz] = lampSpot(bounds);
    const [tx, tz] = cupSpot(bounds);
    sub.material('steel', 0);
    sub.mesh(props.lamp, lx, TABLE_Y, lz, dark ? STEEL_DARK : STEEL_LIGHT);
    sub.material('enamel', 0);
    sub.glow(dark ? 0.55 : 0);
    sub.mesh(props.ring, lx, TABLE_Y, lz, dark ? DIFFUSER_EVE : DIFFUSER_DAY);
    sub.glow(0);
    sub.material('stone', 0);
    sub.mesh(props.chawan, tx, TABLE_Y, tz, CHAWAN_STONE);
    sub.material('enamel', 0);
    sub.mesh(props.matcha, tx, TABLE_Y, tz, MATCHA);
  },
  propShadows(r3, bounds, dark) {
    const [lx, lz] = lampSpot(bounds);
    const [tx, tz] = cupSpot(bounds);
    r3.shadow(lx + 0.08, TABLE_Y + 0.0025, lz - 0.06, 1.2, 1.2);
    if (dark) r3.halo(lx, TABLE_Y + 0.006, lz, 3.6, LAMP_POOL_EVE, true);
    r3.shadow(tx + 0.07, TABLE_Y + 0.0025, tz - 0.05, 1.15, 1.15);
  },
};

export default laque;
