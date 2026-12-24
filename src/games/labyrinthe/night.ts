/** The night forest, a look for older players: a small drone gathers sparks among the animals of the night. Same rules, same mazes. */
import { spoken } from '../../core/i18n';
import { mix, withAlpha } from '../../gl/color';
import type { Color } from '../../gl/types';
import { sized, type Cast, type Figure, type MothPose } from './cast';
import { blade, figureOf, type Part } from './figures';
import { drawForest, drawForest2d, type ForestColors } from './forest';
import type { MothKind } from './rules';
import type { GardenColors, Skin } from './skin';

const rgb = (hex: number): Color => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, 1];
const [NIGHT, WHITE] = [rgb(0x0a1420), rgb(0xf4fbff)];

const rotor = (ahead: number): Part[] => [
  { ball: [0.15, ahead, 0.035], size: [0.08, 0.08, 0.008], both: true, paint: 'rotor', when: 'whole' },
  { ball: [0.15, ahead, 0.035], size: [0.022, 0.022, 0.02], both: true, paint: 'trim', only: 'flat' },
];
/** Four rotors in a cross and one lamp: nothing else in the forest is so regular. */
const DRONE: readonly Part[] = [
  { fin: blade(0.21, 0.045, 1), at: [0.01, 0, 0.01], angle: 0.785, both: true, paint: 'dark' },
  { fin: blade(0.21, 0.045, 1), at: [0.01, 0, 0.01], angle: -0.785, both: true, paint: 'dark' },
  ...rotor(0.15), ...rotor(-0.15),
  // A dark rim under the hull: it is seen on the light that the drone throws as well as on the ground.
  { ball: [0, -0.005, -0.01], size: [0.102, 0.142, 0.034], paint: 'dark' },
  { ball: [0, -0.005, 0.005], size: [0.078, 0.115, 0.06], paint: 'hull' },
  { ball: [0, -0.045, 0.035], size: [0.04, 0.05, 0.034], paint: 'trim' },
  { ball: [0, 0.085, 0.02], size: [0.046, 0.036, 0.036], paint: 'lamp', glow: 1.4, when: 'whole' },
  { ball: [0, 0.085, 0.02], size: [0.046, 0.036, 0.036], paint: 'dark', when: 'curled' },
];

const eyes = (right: number, ahead: number, up: number, size: number): Part[] => [
  { ball: [right, ahead, up], size: [size, size, size], both: true, paint: 'eye', glow: 1.2, when: 'awake' },
  { ball: [right, ahead, up], size: [size, size * 0.35, size * 0.5], both: true, paint: 'dark', when: 'asleep' },
];

/** How far aside the snake winds, from its head to its tail. */
const WINDING = Array.from({ length: 10 }, (_, i): Part => ({
  ball: [0.165 * Math.sin(i * 0.86), 0.16 - 0.04 * i, 0], size: [0.054 - 0.0031 * i, 0.05 - 0.0024 * i, 0.044 - 0.0024 * i],
  paint: i % 3 === 1 ? 'light' : 'body', when: 'awake',
}));
const COILED = Array.from({ length: 13 }, (_, i): Part => ({
  ball: [(0.13 - 0.007 * i) * Math.cos(i * 0.75), (0.13 - 0.007 * i) * Math.sin(i * 0.75) - 0.02, 0.004 * i], size: [0.045, 0.045, 0.04],
  paint: i % 3 === 1 ? 'light' : 'body', when: 'asleep',
}));

const HUNTERS: Record<MothKind, readonly Part[]> = {
  // An owl: wide round wings, a large head and two large eyes.
  keeper: [
    { fin: blade(0.13, 0.075), at: [0.008, -0.1, 0], angle: -1.25, folded: -1.45, both: true, paint: 'light', edge: 'edge' },
    { fin: [[0, 0.09], [0.13, 0.11], [0.22, 0.06], [0.245, -0.02], [0.2, -0.09], [0.1, -0.11], [0, -0.08]], at: [0.01, 0.02, 0.01], angle: 0, folded: -1.2, lift: [0.1, 0.3, 0], both: true, paint: 'body', edge: 'edge' },
    { fin: [[0.05, 0.04], [0.19, 0.035], [0.215, -0.005], [0.05, 0.01]], at: [0.01, 0.02, 0.024], angle: 0, folded: -1.2, lift: [0.1, 0.3, 0], both: true, paint: 'light' },
    { ball: [0, -0.03, 0.01], size: [0.07, 0.125, 0.06], paint: 'body' },
    { fin: [[0, 0.025], [0.065, 0], [0, -0.025]], at: [0.045, 0.14, 0.04], angle: 0.9, both: true, paint: 'light', edge: 'edge' },
    { ball: [0, 0.1, 0.03], size: [0.082, 0.062, 0.055], paint: 'light' },
    ...eyes(0.036, 0.125, 0.07, 0.026),
    { ball: [0, 0.158, 0.05], size: [0.012, 0.018, 0.014], paint: 'dark' },
  ],
  // A stag beetle: long and narrow, two jaws ahead.
  tracker: [
    { fin: blade(0.2, 0.075), at: [0.02, 0.03, 0.02], angle: -0.5, folded: -1.45, lift: [0.15, 0.25, 0], both: true, paint: 'light', edge: 'edge' },
    { fin: blade(0.13, 0.034), at: [0.03, 0.14, 0], angle: 0.85, both: true, paint: 'light', edge: 'edge' },
    { fin: blade(0.07, 0.03), at: [0.115, 0.225, 0], angle: 2.3, both: true, paint: 'light', edge: 'edge' },
    { ball: [0, -0.085, 0], size: [0.072, 0.15, 0.06], paint: 'body' },
    { ball: [0, -0.085, 0.056], size: [0.006, 0.13, 0.008], paint: 'edge' },
    { ball: [0, 0.06, 0.01], size: [0.075, 0.05, 0.055], paint: 'dark' },
    { ball: [0, 0.12, 0.01], size: [0.055, 0.042, 0.042], paint: 'body' },
    ...[-0.03, -0.09, -0.15].map((ahead): Part => ({ ball: [0.036, ahead, 0.05], size: [0.011, 0.018, 0.01], both: true, paint: 'lure', glow: 0.9 })),
    ...eyes(0.042, 0.135, 0.035, 0.017),
  ],
  // A bat: two pointed wings, cut out behind, and two ears.
  roamer: [
    { fin: [[0, 0.05], [0.12, 0.1], [0.13, -0.05], [0.06, -0.1], [0, -0.05]], at: [0.01, 0, 0], angle: 0, folded: -1.1, lift: [0.1, 0.4, 0], both: true, paint: 'body', edge: 'edge' },
    { fin: [[0.115, 0.105], [0.27, 0.01], [0.235, -0.11], [0.125, -0.02]], at: [0.01, 0, 0.002], angle: 0, folded: -1.1, lift: [0.1, 0.4, 0], both: true, paint: 'light', edge: 'edge' },
    { ball: [0, -0.01, 0.01], size: [0.036, 0.085, 0.036], paint: 'dark' },
    { fin: [[0, 0.025], [0.075, 0.004], [0, -0.022]], at: [0.02, 0.09, 0.02], angle: 1.1, both: true, paint: 'light', edge: 'edge' },
    { ball: [0, 0.075, 0.02], size: [0.042, 0.036, 0.034], paint: 'body' },
    ...eyes(0.019, 0.094, 0.045, 0.014),
  ],
  // A snake: a long winding line, and a ring when it sleeps.
  lurker: [
    ...WINDING.reverse(), ...COILED,
    { fin: [[0, 0.008], [0.07, 0.012], [0.07, -0.012], [0, -0.008]], at: [0, 0.21, 0.01], angle: Math.PI / 2, paint: 'edge', when: 'awake' },
    { ball: [0, 0.185, 0.012], size: [0.058, 0.056, 0.045], paint: 'light', when: 'awake' },
    { ball: [0, 0, 0.05], size: [0.05, 0.05, 0.04], paint: 'light', when: 'asleep' },
    { ball: [0.026, 0.2, 0.045], size: [0.016, 0.016, 0.016], both: true, paint: 'eye', glow: 1.2, when: 'awake' },
    { ball: [0.022, 0.02, 0.08], size: [0.015, 0.006, 0.008], both: true, paint: 'dark', when: 'asleep' },
  ],
};
const COLORS: Record<MothKind, readonly [body: number, light: number, size: number]> = {
  keeper: [0xcdbb98, 0xfff3dc, 0.72], tracker: [0x22a0ae, 0x9af2ff, 0.72], roamer: [0x8f62e6, 0xf0e6ff, 0.7], lurker: [0xe0406a, 0xffb0c2, 0.74],
};
const KINDS = Object.keys(COLORS) as MothKind[];
const each = <T>(make: (kind: MothKind) => T): Record<MothKind, T> => Object.fromEntries(KINDS.map((kind) => [kind, make(kind)])) as Record<MothKind, T>;

const hunter = (kind: MothKind): Figure<MothPose> => {
  const [body, light] = COLORS[kind].slice(0, 2).map(rgb);
  const awake = { body, light, dark: mix(body, NIGHT, 0.75), edge: mix(light, WHITE, 0.5), eye: rgb(0xfff27a), lure: mix(light, WHITE, 0.6) };
  const asleep = { ...awake, body: mix(body, WHITE, 0.12), light: mix(light, WHITE, 0.12), lure: light };
  return sized(figureOf(HUNTERS[kind], (_, pose) => (pose.awake ? awake : asleep)), COLORS[kind][2]);
};
const drone = { hull: rgb(0xff8a2b), trim: WHITE, dark: rgb(0x0b111a), rotor: withAlpha(rgb(0xd8f6ff), 0.85), lamp: rgb(0xfff3b0) };
const droneOff = { ...drone, hull: mix(drone.hull, NIGHT, 0.35), trim: mix(WHITE, NIGHT, 0.35) };

const cast: Cast = {
  colors: () => ({
    fireflyBody: drone.hull, fireflyFace: drone.trim, fireflyDark: drone.dark, wing: drone.rotor, rib: drone.trim,
    mothWing: each((kind) => rgb(COLORS[kind][1])),
    mothBody: each((kind) => rgb(COLORS[kind][0])),
    mothWingLight: each((kind) => mix(rgb(COLORS[kind][1]), WHITE, 0.4)),
    mothWingDark: each((kind) => mix(rgb(COLORS[kind][0]), NIGHT, 0.6)),
    mothBodyLight: each((kind) => mix(rgb(COLORS[kind][0]), WHITE, 0.3)),
    mothEdge: each((kind) => mix(rgb(COLORS[kind][1]), WHITE, 0.5)),
    mothEye: each(() => rgb(0xfff27a)),
  }),
  player: sized(figureOf(DRONE, (_, pose) => (pose.curled ? droneOff : drone)), 0.82),
  moths: each(hunter),
};

const words = spoken({
  fr: {
    lightsLeft: (count: number) => (count === 1 ? '1 étincelle à trouver.' : `${count} étincelles à trouver.`),
    bonusStart: 'Fleur du soir : la forêt s’endort !',
    bonusEnd: 'La forêt se réveille.',
    caught: (name: string) => `${name} t’a rattrapé !`,
    soon: 'Le drone part dans un instant.',
    respawn: 'Le drone redécolle.',
    waveClear: 'Clairière vidée. Suivante !',
    wonStatus: 'Toute la forêt est explorée !',
    lostStatus: 'Le drone rentre à la base.',
    wonOutcome: 'Mission accomplie : le drone a ramassé toutes les étincelles de la forêt.',
    lostOutcome: (collected: number, score: number) =>
      `Le drone rapporte ${collected} étincelle${collected > 1 ? 's' : ''}, pour ${score} point${score > 1 ? 's' : ''}. La forêt était bien gardée.`,
    mothNames: { keeper: 'Vesper', tracker: 'Cobalt', roamer: 'Suie', lurker: 'Ronce' },
  },
  en: {
    lightsLeft: (count: number) => (count === 1 ? '1 spark to find.' : `${count} sparks to find.`),
    bonusStart: 'Evening flower: the forest sleeps!',
    bonusEnd: 'The forest is waking up.',
    caught: (name: string) => `${name} caught you!`,
    soon: 'The drone leaves in a moment.',
    respawn: 'The drone takes off again.',
    waveClear: 'Clearing done. Next one!',
    wonStatus: 'The whole forest is explored!',
    lostStatus: 'The drone goes back to base.',
    wonOutcome: 'Mission complete: the drone gathered every spark of the forest.',
    lostOutcome: (collected: number, score: number) =>
      `The drone brings back ${collected} spark${collected === 1 ? '' : 's'}, for ${score} point${score === 1 ? '' : 's'}. The forest was well guarded.`,
    mothNames: { keeper: 'Vesper', tracker: 'Cobalt', roamer: 'Soot', lurker: 'Bramble' },
  },
});

/** The moon lies on the paths: dark enough for the lights to shine on them, pale enough for the hedges to stand out. */
export const colors = ((): GardenColors & ForestColors => {
  const [deep, mist, leaf, glow] = [rgb(0x0a1a17), rgb(0x1a3347), rgb(0x27684a), rgb(0xffd55e)];
  const path = rgb(0x53708b);
  return {
    meadow: deep, blade: leaf, daisy: WHITE, dusk: deep, mist, trunk: rgb(0x2a1f1a), leaves: [leaf, mix(leaf, deep, 0.35), mix(leaf, NIGHT, 0.5), mix(leaf, mist, 0.65)] as const, lamp: glow,
    words: WHITE, shadow: withAlpha(NIGHT, 0.4), hedge: [rgb(0x1c4a3a), rgb(0x184234), rgb(0x143a2d)] as const, hedgeDark: rgb(0x0c2620), leafLight: rgb(0x3f8a68),
    path, pathAlt: rgb(0x57748f), glow, glowLight: rgb(0xfff0b8), petal: rgb(0xff9ad5), petalDark: rgb(0xc4569a), ink: NIGHT,
  };
})();

export const night: Skin = {
  cast, colors, words,
  around: (r3, camera, room, maze, time, garden, state) => drawForest(r3, colors, camera, room, maze, time, garden, state),
  aroundFlat: (r, room, garden, time) => drawForest2d(r, colors, room, garden, time),
};
