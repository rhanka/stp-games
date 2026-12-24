/** The friends who come to the bakery, glad or not yet, and the colours of the place and of what is shared there. */
import { mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import { type Paint, PAINTED, type Paints } from '../../gl3d/toys/paints';
import { ball, block, cone, type Part, type Toy, wheel } from '../../gl3d/toys/toy';
import { type Food, type Guest, GUESTS } from './rules';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
const { ink: { face: INK }, white: { face: WHITE }, cream: { face: CREAM } } = PAINTED;
const coat = (face: Color) => ({ face, shade: mix(face, INK, 0.26) });
/** Wood paints would give a bear the grain of a plank: it takes the name of a lacquer that no friend wears. */
export const COATS: Paints = { ...PAINTED, purple: coat(hex(0x8f5b35)), leaf: coat(hex(0xd9b48a)), grey: coat(hex(0x8b93a3)), green: coat(hex(0x7fbf4d)), orange: coat(hex(0xe8782a)) };

export const TONES = {
  counter: hex(0xe6d3ae), plank: hex(0xdcc69a), edge: hex(0xb98b57), flour: hex(0xfbf4e6),
  plaster: hex(0xf0dcc0), tile: hex(0xc4633f), tile2: hex(0xb5553a), grout: hex(0xe3c3a0), brick: hex(0xa94f35), brick2: hex(0xc06a45), soot: hex(0x2a1610), ember: hex(0xe85a14), flame: hex(0xffa52e),
  tray: hex(0x2f7f8e), trayRim: hex(0x24616f), trayFlat: hex(0x1f5663), paper: hex(0xf6ead2), paperLine: hex(0x8d6a45),
  crust: hex(0xbb7c38), crustDark: hex(0x9a5524), crumb: hex(0xf6e2b4), biscuit: hex(0xd99a4e), custard: hex(0xfbd767), berry: hex(0xc91f31), berryLight: hex(0xf0787a),
  cocoa: hex(0x43210f), cocoaTop: hex(0x643318), cocoaEdge: hex(0x32170a), sack: hex(0xdcc7a0), milk: WHITE, jar: hex(0xcfe3e2), jam: hex(0xa81f3d), cloth: hex(0xd8694a),
  gap: hex(0x8a5a12), measure: hex(0x2b63a8), measureLight: hex(0xbcd3ee),
} as const;
/** Top and side of each food, for the flat view and for what is cut. */
export const FOOD_TONES: Readonly<Record<Food, { readonly top: Color; readonly side: Color; readonly cut: Color }>> = {
  pain: { top: TONES.crust, side: TONES.crustDark, cut: TONES.crumb },
  tarte: { top: TONES.custard, side: TONES.biscuit, cut: CREAM },
  chocolat: { top: TONES.cocoa, side: TONES.cocoaEdge, cut: TONES.cocoaTop },
};

const both = (make: (side: 1 | -1) => Part | readonly Part[]): Part[] => ([-1, 1] as const).flatMap((side) => make(side));
interface Look {
  readonly fur: Paint;
  readonly belly: Paint;
  readonly scarf: Paint;
  /** Around the mouth. */
  readonly muzzle: Paint | null;
  readonly nose: Paint;
  /** Ears, spikes, a beak, stripes. */
  readonly more: readonly (Part | readonly Part[])[];
  /** Height of the eyes, how far apart, and how far out. */
  readonly eyes?: readonly [height: number, apart: number, out: number];
}

const mouthOf = (glad: boolean, y: number, z: number): Part[] => (glad
  ? [-2, -1, 0, 1, 2].map((i) => block('ink', i * 0.052, y + i * i * 0.016, z - i * i * 0.0045, 0.064, 0.034, 0.03, 0, i * 0.3))
  : [block('ink', 0, y + 0.02, z, 0.13, 0.03, 0.03, 0)]);
const eyesOf = (glad: boolean, [y, apart, z]: readonly [number, number, number]): Part[] => both((side) => (glad
  ? [-1, 0, 1].map((i) => block('ink', side * apart + i * 0.052, y + 0.02 - i * i * 0.03, z, 0.07, 0.036, 0.03, 0, i * -0.55))
  : [ball('ink', side * apart, y, z, 0.12, 0.14, 0.08), wheel('white', side * apart - 0.025, y + 0.035, z + 0.035, 0.042, 0.02)]));

function animal({ fur, belly, scarf, muzzle, nose, more, eyes = [0.93, 0.19, 0.37] }: Look, glad: boolean): Toy {
  const all = more.flat();
  // Seen from the front, what is behind the head is drawn before it.
  const parts = [
    ...all.filter(({ z }) => z <= 0.03),
    ball(fur, 0, 0.33, -0.02, 0.64, 0.66, 0.56), ball(belly, 0, 0.3, 0.13, 0.42, 0.48, 0.34),
    ...both((side) => (glad ? ball(fur, side * 0.42, 0.62, 0.06, 0.17, 0.38, 0.17, side * -0.7) : ball(fur, side * 0.31, 0.34, 0.12, 0.17, 0.34, 0.17, side * 0.35))),
    block(scarf, 0, 0.55, 0.02, 0.56, 0.13, 0.5, 0.06), block(scarf, 0.14, 0.42, 0.26, 0.13, 0.24, 0.07, 0.03, 0.12),
    ball(fur, 0, 0.88, 0.02, 0.9, 0.76, 0.74),
    ...all.filter(({ z }) => z > 0.03),
    ...(muzzle ? [ball(muzzle, 0, 0.77, 0.3, 0.4, 0.28, 0.24), ball(nose, 0, 0.85, 0.41, 0.12, 0.08, 0.07), ...mouthOf(glad, 0.735, 0.415)] : mouthOf(glad, 0.74, 0.37)),
    ...both((side) => wheel('pink', side * 0.29, 0.79, 0.3, 0.14, 0.05, 0.09)), ...eyesOf(glad, eyes),
  ];
  return { parts, layers: parts };
}

const LOOKS: Readonly<Record<Guest, Look>> = {
  lapin: { fur: 'white', belly: 'cream', scarf: 'red', muzzle: 'cream', nose: 'pink', more: both((side) => [ball('white', side * 0.2, 1.44, -0.04, 0.2, 0.62, 0.15, side * -0.16), ball('pink', side * 0.2, 1.43, 0.025, 0.1, 0.44, 0.07, side * -0.16)]) },
  renard: {
    fur: 'orange', belly: 'white', scarf: 'teal', muzzle: 'white', nose: 'ink',
    more: [both((side) => [cone('orange', side * 0.27, 1.3, 0, 0.32, 0.38, side * -0.2), cone('ink', side * 0.29, 1.4, 0, 0.13, 0.18, side * -0.2), ball('white', side * 0.27, 0.76, 0.2, 0.32, 0.26, 0.22)]), ball('orange', 0.42, 0.3, -0.2, 0.26, 0.56, 0.26, -0.5), ball('white', 0.55, 0.52, -0.2, 0.17, 0.2, 0.17)],
  },
  ours: { fur: 'purple', belly: 'leaf', scarf: 'yellow', muzzle: 'leaf', nose: 'ink', more: both((side) => [ball('purple', side * 0.33, 1.2, -0.02, 0.28, 0.28, 0.18), ball('leaf', side * 0.33, 1.2, 0.05, 0.16, 0.16, 0.1)]) },
  chat: {
    fur: 'grey', belly: 'white', scarf: 'pink', muzzle: 'white', nose: 'pink',
    more: [both((side) => [cone('grey', side * 0.28, 1.28, 0, 0.3, 0.32, side * -0.22), cone('pink', side * 0.28, 1.27, 0.07, 0.15, 0.18, side * -0.22), block('ink', side * 0.36, 0.77, 0.3, 0.2, 0.018, 0.018, 0, side * 0.12)]), [-0.11, 0, 0.11].map((x) => block('ink', x, 1.14, 0.27, 0.045, 0.14, 0.05, 0.01))],
  },
  souris: { fur: 'leaf', belly: 'cream', scarf: 'blue', muzzle: 'cream', nose: 'pink', more: both((side) => [ball('leaf', side * 0.41, 1.23, -0.04, 0.46, 0.46, 0.14), ball('pink', side * 0.41, 1.22, 0.03, 0.32, 0.32, 0.08)]) },
  herisson: {
    fur: 'leaf', belly: 'cream', scarf: 'green', muzzle: 'cream', nose: 'ink', eyes: [0.9, 0.19, 0.38],
    more: [ball('purple', 0, 0.96, -0.12, 1.06, 0.88, 0.72), [-1.25, -0.8, -0.4, 0, 0.4, 0.8, 1.25].map((turn) => cone('purple', Math.sin(turn) * 0.54, 0.98 + Math.cos(turn) * 0.46, -0.1, 0.24, 0.26, -turn)), both((side) => ball('leaf', side * 0.36, 1.12, 0.17, 0.18, 0.18, 0.1))],
  },
  chouette: {
    fur: 'purple', belly: 'cream', scarf: 'orange', muzzle: null, nose: 'orange', eyes: [0.94, 0.2, 0.44],
    more: [both((side) => [ball('white', side * 0.2, 0.94, 0.31, 0.38, 0.38, 0.2), cone('purple', side * 0.33, 1.25, 0.02, 0.22, 0.3, side * -0.45)]), cone('yellow', 0, 0.835, 0.44, 0.13, 0.17, Math.PI)],
  },
  grenouille: { fur: 'green', belly: 'cream', scarf: 'red', muzzle: null, nose: 'ink', eyes: [1.24, 0.25, 0.22], more: both((side) => [ball('green', side * 0.25, 1.2, 0.04, 0.32, 0.32, 0.3), ball('white', side * 0.25, 1.23, 0.12, 0.23, 0.23, 0.18)]) },
};
/** Each friend before, then after the shares are fair. */
export const FRIENDS = Object.fromEntries(GUESTS.map((name) => [name, [animal(LOOKS[name], false), animal(LOOKS[name], true)] as const])) as Record<Guest, readonly [Toy, Toy]>;
