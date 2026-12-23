/**
 * The room around a board: a wooden table with a lamp, three books and a cup, and a window behind. In the evening the lamp is lit; by
 * day the window gives the light. It stays around the eye, whichever way the board is turned.
 */
import type { Color, Theme } from '../../gl/types';
import { type Backdrop, DAY, EVENING } from '../moods';
import { type Mesh, lathe } from '../shapes';
import type { Renderer3D, SceneLook } from '../types';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
const toned = ([r, g, b]: Color, tone: number): Color => [Math.min(1, r * tone), Math.min(1, g * tone), Math.min(1, b * tone), 1];

/** Colours of things, the same by day and in the evening: the light changes, not the wood. */
export const WOODS = {
  maple: hex(0xd9ae78), walnut: hex(0x7a4930), frame: hex(0x4a2b1e), table: hex(0x6a4531), boxwood: hex(0xf6e7c8), ebony: hex(0x35201b), brass: hex(0xe0b060),
} as const;
/** Of a square where something can be done: it stands out on both woods. */
export const SIGNAL = hex(0x38b6e8);
/** Around a king in check and a piece that is taken. No red shows on both woods, in every light: `drawAlarm` lays it between lines of boxwood. */
export const ALARM = hex(0xa5110a);

/** No two planks side by side are alike. */
const TONES = [1, 0.86, 1.08, 0.93, 0.82, 1.12, 0.97];
export const PLANKS: readonly Color[] = TONES.map((tone) => toned(WOODS.table, tone));
export const UNDER = toned(WOODS.table, 0.3);

const PAPER = hex(0xe9dcc0);
const CHINA = hex(0xf1ece2);
const TEA = hex(0x8c4a2f);
const PLAIN_SHADE = hex(0xe9d7b8);
const SHADE = [hex(0xffd79c), hex(0xff9440)] as const;
const COVERS = [hex(0x5a2327), hex(0x24414f), hex(0x6d5a34)];

/** Where the things stand, behind the middle of the far side of the board. */
const LAMP = { x: -3.05, away: 5.3 };
const BOOKS = { x: 0.1, away: 3.3 };
const CUP = { x: 3.35, away: 2.05 };
/** Of the table behind the board: the lamp stands near its edge. */
export const BEHIND = 7.3;
/** Of the shade, over the table. */
const SHADE_FOOT = 1.65;
const SHADE_TOP = 3.6;
const SHADE_RADIUS = 1.28;
const SHADE_NARROW = 0.9;

/** The shade is a cone in bands: each one is the band under it, made smaller. */
const BANDS = 14;
const SMALLER = (SHADE_NARROW / SHADE_RADIUS) ** (1 / BANDS);
/** From the tip of that cone, where every band meets. */
const TIP = SHADE_FOOT + ((SHADE_TOP - SHADE_FOOT) * SHADE_RADIUS) / (SHADE_RADIUS - SHADE_NARROW);

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const lampFoot = once(() => lathe([
  [0, 0], [0.8, 0], [0.86, 0.04], [0.82, 0.1], [0.5, 0.17], [0.2, 0.3], [0.11, 0.5], [0.17, 0.62], [0.17, 0.7], [0.08, 0.82], [0.07, 2.1], [0, 2.12],
], 28));
/** Around the tip as its origin, with a wall that has two sides: a band, or the whole shade. */
const shade = (smaller: number) => once(() => {
  const [low, high] = [SHADE_FOOT - TIP, (SHADE_FOOT - TIP) * smaller];
  const [wide, narrow] = [SHADE_RADIUS, SHADE_RADIUS * smaller];
  return lathe([[wide - 0.03, low], [wide, low], [narrow, high], [narrow - 0.03, high], [wide - 0.03, low]], 24);
});
const shadeBand = shade(SMALLER);
const wholeShade = shade(SHADE_NARROW / SHADE_RADIUS);
const hem = once(() => lathe([[SHADE_RADIUS - 0.05, -0.03], [SHADE_RADIUS + 0.02, -0.03], [SHADE_RADIUS + 0.02, 0.03], [SHADE_RADIUS - 0.05, 0.03], [SHADE_RADIUS - 0.05, -0.03]], 32));
const saucer = once(() => lathe([[0, 0], [0.5, 0], [0.6, 0.03], [0.95, 0.15], [0.96, 0.18], [0.92, 0.18], [0.55, 0.08], [0, 0.08]], 28));
const cup = once(() => lathe([
  [0, 0.08], [0.3, 0.08], [0.32, 0.14], [0.45, 0.28], [0.55, 0.5], [0.58, 0.72], [0.55, 0.74], [0.52, 0.72], [0.48, 0.5], [0.3, 0.24], [0, 0.22],
], 28));
/** A ring, for the handle. */
const handle = once(() => lathe(Array.from({ length: 9 }, (_, i): [number, number] => [0.17 + 0.045 * Math.cos((i * Math.PI) / 4), 0.045 * Math.sin((i * Math.PI) / 4)]), 16));

/** Colours of the lamp, from its foot to its top. */
const litBands = Array.from({ length: BANDS }, (_, i): Color => {
  const share = i / (BANDS - 1);
  return [0, 1, 2, 3].map((at) => SHADE[0][at] + (SHADE[1][at] - SHADE[0][at]) * share) as unknown as Color;
});

export function drawLamp(r3: Renderer3D): void {
  const lit = r3.theme.dark;
  r3.push();
  r3.material('brass');
  r3.mesh(lampFoot(), 0, 0, 0, WOODS.brass);
  r3.pop();
  r3.push();
  r3.material('cloth');
  r3.translate(0, TIP, 0);
  if (!lit) r3.mesh(wholeShade(), 0, 0, 0, PLAIN_SHADE);
  for (let i = 0; lit && i < BANDS; i++) {
    r3.push();
    r3.scale(SMALLER ** i);
    r3.glow(1.5 - (0.8 * i) / BANDS);
    r3.mesh(shadeBand(), 0, 0, 0, litBands[i]);
    r3.pop();
  }
  if (lit) r3.glow(1.3);
  for (let end = 0; end < 2; end++) {
    const share = end ? SHADE_NARROW / SHADE_RADIUS : 1;
    r3.push();
    r3.translate(0, (SHADE_FOOT - TIP) * share, 0);
    r3.scale(share);
    r3.mesh(hem(), 0, 0, 0, lit ? SHADE[0] : PAPER);
    r3.pop();
  }
  r3.pop();
}

export function drawBooks(r3: Renderer3D): void {
  let foot = 0;
  for (let i = 0; i < COVERS.length; i++) {
    const width = 2.5 - 0.2 * i;
    const height = 0.42 - 0.05 * i;
    const depth = 1.75 - 0.12 * i;
    r3.push();
    r3.translate(0.06 * i, foot, 0);
    r3.rotateY(-0.05 + 0.16 * i * (i - 0.6));
    r3.material('cloth', i);
    r3.box(0, 0.03, 0, width, 0.06, depth, COVERS[i]);
    r3.box(0, height - 0.03, 0, width, 0.06, depth, COVERS[i]);
    r3.box(-width / 2 + 0.03, height / 2, 0, 0.06, height - 0.12, depth, COVERS[i]);
    r3.material('matte');
    r3.box(0.02, height / 2, 0, width - 0.14, height - 0.12, depth - 0.12, PAPER);
    r3.pop();
    foot += height;
  }
}

export function drawCup(r3: Renderer3D): void {
  r3.push();
  r3.material('ceramic');
  r3.mesh(saucer(), 0, 0, 0, CHINA);
  r3.mesh(cup(), 0, 0, 0, CHINA);
  r3.cylinder(0, 0.6, 0, 0.5, 0.02, TEA);
  r3.translate(0.62, 0.45, 0.12);
  r3.rotateY(-0.2);
  r3.rotateX(Math.PI / 2);
  r3.mesh(handle(), 0, 0, 0, CHINA);
  r3.pop();
}

/**
 * What stands on the table, for a board whose far side is `back` metres from its middle. The group of the caller stands on the table.
 * `lampOnly`: something of the game is where the books and the cup would be.
 */
export function drawThings(r3: Renderer3D, back: number, lampOnly = false): void {
  for (let i = 0; i < (lampOnly ? 1 : THINGS.length); i++) {
    const { at, draw } = THINGS[i];
    r3.push();
    r3.translate(at.x, 0, -back - at.away);
    draw(r3);
    r3.pop();
  }
}
const THINGS = [{ at: LAMP, draw: drawLamp }, { at: BOOKS, draw: drawBooks }, { at: CUP, draw: drawCup }];

/** Middle of the shade, from the middle of the board: its halo is behind it. `top` is the height of the table. */
export const shadeAt = (back: number, top: number): [x: number, y: number, z: number] => [LAMP.x, top + (SHADE_FOOT + SHADE_TOP) / 2, -back - LAMP.away];

/** Where the room is seen, in logical units: the middle of the shade, the far edge of the table, and the size of the view. */
export interface RoomPlace { shade: readonly [x: number, y: number]; horizon: number; width: number }

function roomBackdrop(dark: boolean, { shade: [x, y], horizon, width }: RoomPlace): Backdrop {
  const pane = { x: 0.82 * width, y: horizon - 84, halfWidth: 58, halfHeight: 74 };
  if (!dark) {
    return { ...DAY.backdrop!, window: { ...pane, top: [0.55, 0.68, 0.85], bottom: [1.1, 1.1, 1.05] } };
  }
  const { top, middle, bottom, horizon: height } = EVENING.backdrop!;
  return {
    top, middle, bottom, horizon: height,
    window: { ...pane, top: [0.1, 0.19, 0.42], bottom: [0.52, 0.43, 0.44] },
    lights: [
      { x, y, radius: 190, color: [0.44, 0.23, 0.085], soft: true },
      ...([[0.48, 116, 14, 0.4], [0.56, 78, 8.5, 0.3], [0.43, 64, 6.5, 0.3], [0.62, 40, 11, 0.2], [0.35, 128, 6, 0.18]] as const)
        .map(([across, above, radius, strength]) => ({
          x: across * width, y: horizon - above, radius, color: [0.95 * strength, 0.56 * strength, 0.24 * strength] as const,
        })),
    ],
  };
}

/** The look of a scene on the table: evening in the dark theme, day in the light one. `half` is half of the side of the board. */
export function tableLook({ dark }: Pick<Theme, 'dark'>, half: number, place: RoomPlace): SceneLook {
  const far = half + 4.2;
  return {
    mood: dark ? EVENING : DAY,
    backdrop: roomBackdrop(dark, place),
    lamp: dark ? { at: [LAMP.x, 0.9, -half - LAMP.away], color: [2.4, 1.3, 0.55], reach: 2.6 } : undefined,
    stage: { min: [-far, -0.5, -far], max: [far, 1.7, far] },
    follows: true,
    whole: true,
    // For a device without the lights.
    background: dark ? hex(0x2b1c17) : hex(0xcfc4b4),
    ambient: dark ? 0.36 : 0.5,
    shadow: [0.05, 0.02, 0.01, 0.42],
  };
}
