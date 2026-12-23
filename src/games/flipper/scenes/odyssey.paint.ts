/**
 * What is painted on the fourth table, as on a vase: the floor with its ship, the five faces of the great cup, the cloth of Penelope. Both views draw
 * it from here, one with the painter of the floor in 3D, the other with that of src/games/flipper/flat.ts.
 */
import type { Color } from '../../../gl/types';
import { type Point2, triangulate } from '../../../gl3d/shapes';
import { arcOf, hex, lerp, type Painter, RAD, times, TURN } from '../kit';
import type { Place } from '../tables/types';

export const BLACK = hex('1f1714');
export const CLAY = hex('ab582a');
export const CREAM = hex('eed9b0');
export const WINE = hex('7e1c2c');
export const BLUES = ['123f66', '1f6b98', 'bfe3ea'].map(hex);
const DARK = hex('8a441a');
const GOLD = hex('e39a30');
const COLORS: Readonly<Record<string, Color>> = { k: BLACK, r: WINE, c: CLAY, w: CREAM };

/** Printed by docs/design/pinball/figures.mjs, where the places can be read. */
export const FIGURES = {
  ram: 'k=P@PBYD[EPHPIZVZWPZP[Z]Z^PaPa\\c`ebj_maldhhelak\\iRjDi=f;a9Z<Z>^',
  dolphin: 'k:W5\\<[A_JcLjRcZ`_ZgWgU`TZSXNTSJVAU:P;U wfU`TZSPUFWPYZX`W',
  ship: 'k$W*P2KnKxM}J{QwVx`u^rU4T-X)a/f*i$c',
  archer: 'kCPJPJRGSObIdCT kPdUbZZYP`P`R\\S^[Wf kNrRrTtVtVxXyVzU}P}M{Mv kSrSnhphr kMsLn@pAsOrOpFq rGaYaVjVsKsLj wL|V|P~ cL|V|Q~',
  weaver: 'rPPePfc`e^oZrVoUfMdLS wWq\\q^v\\{W|UySwUuVr kW~]}avch^j\\q\\xXzTz wWnWjEmBpFp',
  wind: 'wFBPAWFXJ\\K[N]PZR]TXZV`LbD^BTCJ cXaPfDd2h<a.]:X,R<P2HBIFTJ\\ cBHJIUER=J7H<>:',
} as const;
export type FigureName = keyof typeof FIGURES;
/** Its feet at 0, z down. The faces are triangles, for any brush. */
const cut = (corners: readonly Place[]) => {
  const area = corners.reduce((sum, [a, b], i) => sum + a * corners[(i + 1) % corners.length][1] - b * corners[(i + 1) % corners.length][0], 0);
  const outline: readonly Point2[] = area > 0 ? corners : [...corners].reverse();
  return { outline: outline as readonly Place[], faces: triangulate(outline).map((face) => face.map((i) => outline[i] as Place)) };
};
export const figure = (name: FigureName) => FIGURES[name].split(' ').map((shape) => ({
  color: COLORS[shape[0]], ...cut(times((shape.length - 1) / 2, (i): Place => [(shape.charCodeAt(2 * i + 1) - 80) / 20, (80 - shape.charCodeAt(2 * i + 2)) / 20])),
}));
type At = (x: number, z: number) => Place;
export const paint = (p: Painter, name: FigureName, at: At, color?: Color) => {
  for (const shape of figure(name)) for (const face of shape.faces) p.fill(face.map(([x, z]) => at(x, z)), color ?? shape.color);
};

/** The wave of the Greeks, one long and one high: it rises, curls over and comes back under itself. */
export const CURL: readonly Place[] = [[0, 0], [0.22, 0.12], [0.36, 0.36], [0.44, 0.68], [0.56, 0.92], [0.74, 1], [0.92, 0.9], [1, 0.68], [0.96, 0.5], [0.86, 0.43], [0.77, 0.52], [0.83, 0.66], [0.73, 0.73], [0.63, 0.6], [0.62, 0.36], [0.74, 0.14], [1, 0]];
/** The line of its crest: for each cut, the corners that keep it round. */
const CREST = [CURL.slice(0, 12), CURL.slice(0, 10), [0, 2, 3, 5, 7, 9].map((k) => CURL[k])] as const;
const LOBE = cut(CURL.map(([x, y]): Place => [x, -y])).faces;
/** A row of them that stands on the line `z`. */
export function curls(p: Painter, from: number, count: number, z: number, long: number, tall: number, body: Color, line?: Color) {
  for (let i = 0; i < count; i++) for (const face of LOBE) p.fill(face.map(([a, b]): Place => [from + (i + a) * long, z + b * tall]), body);
  if (line) for (let i = 0; i < count; i++) p.path(CREST[p.cut].map(([a, b]): Place => [from + (i + a) * long, z - b * tall]), 0.09 * tall, line);
}
/** The key of the Greeks: `count` hooks along a line. `at`: the place of a share of the length and of the height. */
export function key(p: Painter, count: number, at: At, wide: number, color: Color) {
  for (let i = 0; i < count; i++) p.path([[1, 1], [0, 1], [0, 0], [0.78, 0], [0.78, 0.7], [0.38, 0.7], [0.38, 0.36]].map(([a, b]) => at((i + a) / count, b)), wide, color);
}

/** The six gates of the row: x and z of an axe, on the left wall then on the right one. */
export const AXES = times(12, (i): Place => {
  const t = ((i >> 1) + 0.45) / 6;
  return i % 2 ? [lerp(2.55, 4.2, t), lerp(9.6, 5.55, t)] : [lerp(1.35, 3.1, t), lerp(9.2, 4.9, t)];
});

const band = (p: Painter, z: number, tall: number, color: Color) => p.fill([[-4.94, z], [4.14, z], [4.14, z + tall], [-4.94, z + tall]], color);
/** The side of the vase: tongues under the arch, a ship among the dolphins, a row of waves, the loom, and the rays of its foot. */
export function vase(p: Painter) {
  const fine = p.cut < 2;
  p.fill([...arcOf([0, 5], 5, 180, 0, fine ? 44 : 22), [5, 21.4], [-5, 21.4]], CLAY, [0, 8]);
  p.fill([...arcOf([0, 5], 4.94, 180, 0, fine ? 40 : 20), [4.94, 6.1], [-4.94, 6.1]], BLACK, [0, 4]);
  p.rise(1);
  // Tongues, one of wine for two of clay.
  const tongues = fine ? 40 : 20;
  for (let i = 0; i <= tongues; i++) {
    const [a, half] = [Math.PI - (i * Math.PI) / tongues, 1.25 / tongues];
    const on = (r: number, side: number): Place => [Math.cos(a + side) * r, 5 - Math.sin(a + side) * r];
    p.fill([on(4.84, half), on(4.2, half), on(4.08, half * 0.5), on(4.08, -half * 0.5), on(4.2, -half), on(4.84, -half)], i % 3 ? CLAY : WINE);
  }
  p.path(arcOf([0, 5], 3.96, 180, 0, fine ? 36 : 18), 0.05, CLAY);
  key(p, fine ? 14 : 9, (s, t) => [-4.8 + 8.9 * s, 5.32 + 0.52 * t], 0.09, CLAY);
  for (const z of [6.3, 6.45, 12.2]) p.line(-4.94, z, 4.14, z, 0.06, BLACK);

  // The ship: its sail, its oars, one man at the mast, whom the song calls.
  const [x0, z0, k] = [-0.45, 10.75, 1.45];
  const at: At = (x, z) => [x0 + x * k, z0 + z * k];
  p.rise(1);
  const line = (x: number, y: number, a: number, b: number, wide: number, color: Color) => p.line(...at(x, -y), ...at(a, -b), wide * k, color);
  const swell = (u: number, v: number): Place => at(-1.05 + 2.1 * u + 0.16 * Math.sin(Math.PI * v), -(1.05 + 1.35 * v));
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) p.fill([swell(i / 7, j / 4), swell((i + 1) / 7, j / 4), swell((i + 1) / 7, (j + 1) / 4), swell(i / 7, (j + 1) / 4)], i % 2 ? CREAM : WINE);
  line(0, 0.2, 0, 2.6, 0.07, BLACK);
  line(-1.15, 2.42, 1.15, 2.42, 0.08, BLACK);
  if (fine) for (const s of [-1, 1]) line(s * 1.1, 2.4, s * 1.75, 0.3, 0.018, BLACK);
  paint(p, 'ship', at);
  for (let i = 0; i < 8; i++) line(-1.25 + i * 0.36, 0, -1.6 + i * 0.36, -0.62, 0.05, BLACK);
  // The man, his arms behind the mast, and the heads of those who row.
  p.fill([at(-0.1, -0.2), at(0.1, -0.2), at(0.17, -0.85), at(-0.17, -0.85)], BLACK);
  for (let i = 0; i < 6; i++) if (i !== 3) p.circle(...at(-1.15 + i * 0.4 + (i > 2 ? 0.1 : 0), -0.38), 0.11 * k, BLACK, 12);
  p.circle(...at(0, -0.98), 0.12 * k, BLACK, 12);
  p.rise(1);
  p.circle(...at(1.72, 0.02), 0.13 * k, CREAM, 14);
  for (let i = 0; i < 9; i++) line(-1.42 + i * 0.35, 0.1, -1.22 + i * 0.35, 0.1, 0.05, CLAY);
  p.circle(...at(1.72, 0.02), 0.065 * k, BLACK, 10);
  for (const [x, z, size, side] of [[-3.7, 7.7, 0.62, 1], [3.25, 11.75, 0.55, -1], [-3.75, 11.7, 0.62, 1]]) paint(p, 'dolphin', (a, b) => [x + a * size * side, z + b * size]);

  // The sea under it, then the light band where the lamps of the story are.
  band(p, 12.32, 1.02, BLACK);
  p.rise(1);
  band(p, 12.4, 0.86, BLUES[0]);
  curls(p, -4.94, fine ? 11 : 7, 13.2, 9.08 / (fine ? 11 : 7), 0.7, BLUES[1], fine ? CREAM : undefined);
  // Rays rise from the foot.
  p.fill([[-1.6, 21.4], [0.8, 21.4], [0.8, 20.9], [-1.6, 20.9]], BLACK);
  for (let i = 0; i < 9; i++) p.fill([[-4.2 + i * 0.95 - 0.36, 21.4], [-4.2 + i * 0.95 + 0.36, 21.4], [-4.2 + i * 0.95, 18.95]], BLACK);
  // The lane of the launcher, black, with a chain of buds.
  p.fill([[4.26, 5.5], [4.98, 5.5], [4.98, 21.4], [4.26, 21.4]], BLACK);
  if (fine) for (let z = 7; z < 20; z += 0.8) p.fill([[4.62, z - 0.26], [4.76, z], [4.62, z + 0.16], [4.48, z]], CLAY);

  // The loom: its posts, its beam, its threads and their weights. The cloth hangs over them.
  for (const x of [LOOM.x - 0.14, LOOM.x + 24 * LOOM.wide + 0.14]) p.line(x, LOOM.z - 0.18, x, 18.1, 0.12, BLACK);
  p.line(LOOM.x - 0.34, LOOM.z - 0.12, LOOM.x + 24 * LOOM.wide + 0.34, LOOM.z - 0.12, 0.16, BLACK);
  for (let i = 0; i < (fine ? 24 : 12); i++) {
    const x = LOOM.x + (i + 0.5) * LOOM.wide * (fine ? 1 : 2);
    p.line(x, LOOM.z, x, 17.92, 0.028, CREAM);
    if (i % 2 === 0 || !fine) p.circle(x, 17.98, 0.085, DARK, 8);
  }
}

/** The cloth: 24 threads, 28 rows, four pictures of six rows and a line after each. Printed by the same script. */
export const LOOM = { x: -1.72, z: 15, wide: 0.11, tall: 0.096, rows: 28 } as const;
const PICTURES = '2clz02l2ki3iwyi37mtu3ok0u50i2o1vfuo34feo4oago18sn00mb5o0exjo01e6801e6801e6k2hzic4zsog18y4g2nw3o48ar04uv0c48ar03agd00mk9c';
const DYES = [BLACK, WINE, BLUES[0], BLACK];
/** One row, from the top. */
export function weft(p: Painter, row: number) {
  const { x, z, wide, tall } = LOOM;
  const [step, line] = [Math.floor(row / 7), row % 7];
  const strip = (from: number, to: number, color: Color) => p.fill([[x + from * wide, z + row * tall], [x + to * wide, z + row * tall], [x + to * wide, z + (row + 1) * tall], [x + from * wide, z + (row + 1) * tall]], color);
  strip(0, 24, line === 6 ? DYES[(step + 1) % 4] : CREAM);
  if (line === 6) return;
  const at = 5 * (step * 6 + line);
  const bits = parseInt(PICTURES.slice(at, at + 5), 36);
  for (let i = 0, from = -1; i <= 24; i++) {
    const inked = i < 24 && (bits >> (23 - i)) % 2 === 1;
    if (inked && from < 0) from = i;
    if (!inked && from >= 0) {
      strip(from, i, DYES[step]);
      from = -1;
    }
  }
}

/** A leaf from a place to another. */
const leaf = (p: Painter, x: number, z: number, a: number, long: number, color: Color) => {
  const [c, s] = [Math.cos(a) * long, Math.sin(a) * long];
  p.fill([[x, z], [x + c * 0.5 - s * 0.24, z + s * 0.5 + c * 0.24], [x + c, z + s], [x + c * 0.5 + s * 0.24, z + s * 0.5 - c * 0.24]], color);
};
const round = (p: Painter, radius: number, color: Color, corners = 60) => p.circle(0, 0, radius, color, corners);
const ORANGE = hex('d9641f');
const ROSE = ['e8788a', 'f7b3a6', 'ffe3c4'].map(hex);
/** The five faces of the great cup, of radius 1: the sun, the eye of the Cyclops, the whirl, the olive tree of Ithaca, the dawn with fingers of rose. */
export const FACES: readonly ((p: Painter) => void)[] = [
  (p) => {
    round(p, 1, ORANGE);
    p.rise(1);
    for (let i = 0; i < 16; i++) {
      const a = (i * TURN) / 16;
      const on = (r: number, turn: number): Place => [Math.cos(a + turn) * r, Math.sin(a + turn) * r];
      p.fill(i % 2 ? [on(0.5, -0.13), on(0.72, -0.02), on(0.93, 0.13), on(0.74, 0.13), on(0.5, 0.13)] : [on(0.5, -0.12), on(0.9, 0), on(0.5, 0.12)], i % 2 ? WINE : CREAM);
    }
    round(p, 0.52, BLACK);
    round(p, 0.47, GOLD);
    for (let i = 0; i < 3; i++) p.path(times(p.cut > 1 ? 7 : 12, (k) => onSpiral(k / 11, (i * TURN) / 3, 0.36, 0.7)), 0.05, WINE);
  },
  (p) => {
    round(p, 1, BLACK);
    p.rise(1);
    // An almond, and the brow over it.
    const lid = (up: number, k: number) => times(13, (i): Place => {
      const x = lerp(-0.9, 0.9, i / 12);
      return [x, up * k * (1 - (x / 0.9) ** 2) ** 0.8];
    });
    const almond = (k: number) => [...lid(-1, k), ...lid(1, k * 0.86).reverse().slice(1, -1)];
    p.fill(almond(0.6), CLAY, [0, 0]);
    p.fill(almond(0.5).map(([x, z]): Place => [x * 0.94, z]), CREAM, [0, 0]);
    p.path(arcOf([0, 0.55], 1.28, 45, 135, 14), 0.1, CLAY);
  },
  (p) => {
    round(p, 1, BLUES[0]);
    p.rise(1);
    for (let i = 0; i < 6; i++) p.path(times(p.cut ? 12 : 22, (k) => onSpiral(k / (p.cut ? 11 : 21), (i * TURN) / 6, 0.99, 1.15)), i % 2 ? 0.06 : 0.13, i % 2 ? CREAM : BLUES[1]);
    round(p, 0.09, BLACK, 16);
  },
  (p) => {
    round(p, 1, GOLD);
    p.fill(arcOf([0, 0], 1, -152, -28, 16), BLACK);
    p.rise(1);
    p.fill([[-0.22, 0.5], [0.24, 0.5], [0.1, 0.22], [0.12, -0.05], [-0.1, -0.05], [-0.07, 0.22]], BLACK);
    // Seven branches, their leaves by two, an olive between them.
    for (const [a, long] of [[-172, 0.62], [-148, 0.72], [-120, 0.74], [-92, 0.76], [-64, 0.74], [-34, 0.72], [-8, 0.62]]) {
      const [c, s] = [Math.cos(a * RAD), Math.sin(a * RAD)];
      p.line(0, 0, c * long, s * long, 0.045, BLACK);
      for (let i = p.cut ? 2 : 1; i < 7; i += p.cut ? 2 : 1) for (const side of [-1, 1]) leaf(p, c * long * i / 6, s * long * i / 6, a * RAD + side * 0.75, p.cut ? 0.24 : 0.2, BLACK);
      p.circle(c * long * 0.6 - s * 0.09, s * long * 0.6 + c * 0.09, 0.036, WINE, 8);
    }
    key(p, 7, (s, t) => [-0.66 + 1.32 * s, 0.58 + 0.13 * t], 0.028, GOLD);
  },
  (p) => {
    round(p, 1, ROSE[0]);
    p.rise(1);
    // Five fingers of light, their tips round.
    for (let i = 0; i < 5; i++) {
      const [a, half] = [(-0.5 + (i - 2) * 0.19) * Math.PI, 0.13];
      const tip: Place = [Math.cos(a) * (1 - 0.04 * Math.abs(i - 2)), 0.22 + Math.sin(a) * (1 - 0.04 * Math.abs(i - 2))];
      p.fill([[0, 0.22], ...arcOf(tip, half, (-a - Math.PI / 2) / (TURN / 360), (-a + Math.PI / 2) / (TURN / 360), 6)], i % 2 ? ROSE[1] : ROSE[2]);
    }
    p.circle(0, 0.22, 0.38, GOLD, 32);
    p.fill([[-0.97, 0.22], [0.97, 0.22], ...arcOf([0, 0], 1, -13, -167, 18)], BLUES[1]);
    curls(p, -0.96, 6, 0.24, 0.32, 0.14, BLUES[0], CREAM);
  },
];
function onSpiral(t: number, from: number, radius: number, turns: number): Place {
  const [a, r] = [from + t * turns * TURN, radius * (0.08 + 0.92 * t)];
  return [Math.cos(a) * r, Math.sin(a) * r];
}
/** What looks around in the eye. */
export function pupil(p: Painter) {
  for (const [radius, color] of [[0.36, BLACK], [0.32, CLAY], [0.25, WINE], [0.17, BLACK]] as const) p.circle(0, 0, radius, color, 44);
  p.circle(-0.07, -0.08, 0.045, CREAM, 10);
}
