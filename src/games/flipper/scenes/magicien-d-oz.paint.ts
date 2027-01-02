import { arcOf, hex, type Painter, type Pen } from '../kit';
import { EYES } from './magicien-d-oz.journey';

export const FIELD = hex('29475f');
export const TIMBER = hex('777c7e');
export const BOARDS = [
  ['4d514e', '62655e', '555a53'],
  ['29475f', '355f7a', '30556e'],
  ['254d40', '346855', '2b594a'],
].map((tones) => tones.map(hex));
export const CLAY = hex('b66142');
export const GOLD = hex('f2d36b');
export const INK = hex('252e39');
export const MINT = hex('81c8a3');
export const WHEAT = hex('c8ab6c');
export const SILVER = hex('c8d6df');
const BRONZE = hex('98613a');
const HAIR = hex('58392b');
const SKIN = hex('cc916b');
const LINEN = hex('ede1c2');

export function oval(w: Pen, color: string | typeof GOLD, x: number, y: number, z: number, a: number, b: number, c: number) {
  w.use('satin', color, 0);
  w.at(x, y, z, () => w.scaled(a, b, c, () => w.lump(0, 0, 0, 1, 17, 13, 0.016)));
}

export function shoe(w: Pen) {
  w.use('steel', SILVER, 4);
  w.box(0, 0.11, 0.06, 0.31, 0.19, 0.81, 0.07);
  w.use('steel', 'a9b7c4', 2);
  w.box(0, 0.05, -0.232, 0.23, 0.092, 0.24, 0.034);
  oval(w, 'c6d6e5', 0, 0.22, 0.205, 0.17, 0.114, 0.314);
  w.use('steel', SILVER, 2);
  w.box(0, 0.244, -0.203, 0.295, 0.18, 0.342, 0.067);
  oval(w, '62788c', 0, 0.335, -0.157, 0.117, 0.023, 0.133);
  w.use('satin', 'ebf4f8', 2);
  w.tube([[-0.151, 0.261, 0.04], [-0.083, 0.332, 0.04], [0.083, 0.332, 0.04], [0.151, 0.261, 0.04]], 0.026, 7);
}

const shirt = [hex('b47642'), hex('648266'), SILVER];
const pants = [hex('73547a'), hex('84754d'), hex('849ca5')];
const hat = [HAIR, GOLD, SILVER];

/** Dorothy, the scarecrow and the tin woodman share a stance and differ in cloth, head and joints. */
export function person(w: Pen, who: number, silver = true) {
  const [coat, legs, cap] = [shirt[who], pants[who], hat[who]];
  const tin = who === 2;
  w.use('satin', legs, 8);
  for (const s of [-1, 1]) {
    w.rod([s * 0.19, 1.14, 0], [s * 0.24, 0.19, 0.09 * s], 0.11, 9);
    if (!who && silver) w.at(s * 0.245, 0, -0.07 + 0.09 * s, () => w.scaled(0.82, 0.62, 0.65, () => shoe(w)), s * 0.14);
    else {
      w.use('satin', tin ? SILVER : HAIR, s);
      w.box(s * 0.24, 0.11, 0.15 + 0.09 * s, 0.23, 0.21, 0.38, 0.065);
    }
    if (tin) oval(w, '536d72', s * 0.215, 0.68, 0.05, 0.138, 0.09, 0.14);
  }
  w.use('satin', coat, 3);
  if (who === 0) w.lathe(0, 0.73, 0, [[0.46, 0], [0.39, 0.15], [0.27, 0.65], [0.33, 0.98], [0.18, 1.06]], 14);
  else w.box(0, 1.49, 0, 0.61, 0.74, 0.37, 0.08);
  w.use('satin', tin ? '6e848c' : INK, 2);
  w.box(0, 1.4, 0.01, 0.58, 0.093, 0.39, 0.035);
  for (const s of [-1, 1]) {
    const x = s * (who === 1 ? 0.74 : 0.54);
    const y = who === 1 ? 1.67 : s === 1 ? 1.31 : 1.19;
    w.use('satin', coat, s);
    w.tube([[s * 0.27, 1.69, 0], [s * 0.45, y + 0.13, 0.026], [x, y, 0.15]], 0.105, 9);
    oval(w, tin ? SILVER : who ? GOLD : SKIN, x, y, 0.18, 0.102, 0.135, 0.08);
    if (who === 1) {
      w.use('satin', WHEAT, s);
      for (let j = 0; j < 4; j++) w.rod([x, y, 0.17], [x + s * (0.16 + 0.02 * j), y + (j - 1.5) * 0.06, 0.17], 0.019, 5);
    }
    if (!who) oval(w, HAIR, s * 0.27, 1.83, -0.07, 0.12, 0.32, 0.14);
  }
  const face = tin ? SILVER : who ? LINEN : SKIN;
  oval(w, face, 0, 2, 0.02, 0.27, 0.29, 0.251);
  oval(w, face, 0, 1.987, 0.274, 0.066, 0.056, 0.078);
  for (const s of [-1, 1]) {
    oval(w, INK, s * 0.107, 2.05, 0.243, 0.035, 0.04, 0.018);
    if (tin) oval(w, '789294', s * 0.23, 1.63, 0.194, 0.035, 0.035, 0.021);
  }
  w.use('satin', HAIR, 4);
  w.tube([[-0.09, 1.924, 0.239], [0.015, 1.904, 0.266], [0.095, 1.926, 0.241]], 0.012, 6);
  w.use('satin', cap, 3);
  if (!who) w.lathe(0, 2.01, -0.04, [[0.286, 0], [0.291, 0.16], [0.22, 0.26], [0, 0.293]], 15);
  if (who === 1) w.lathe(0, 2.238, 0, [[0.43, -0.035], [0.43, 0], [0.25, 0.039], [0.2, 0.23], [0, 0.245]], 15);
  if (tin) w.lathe(0, 2.23, 0, [[0.284, 0], [0.275, 0.05], [0.063, 0.29], [0.054, 0.4], [0, 0.4]], 15);
}

export function animal(w: Pen, lion: boolean) {
  const fur = lion ? WHEAT : hex('46443e');
  const dark = lion ? BRONZE : HAIR;
  oval(w, fur, 0, 0.65, -0.2, 0.39, 0.36, 0.74);
  for (const s of [-1, 1]) for (const z of [-0.63, 0.27]) {
    oval(w, fur, s * 0.255, 0.34, z, 0.124, 0.3, 0.142);
    oval(w, fur, s * 0.255, 0.09, z + 0.065, 0.14, 0.1, 0.18);
  }
  w.use('satin', fur, 7);
  w.tube([[0.02, 0.65, -0.71], [0.11, 0.83, -1.03], [0.19, 1.07, -1.14], [0.33, 1.09, -1.3]], 0.047, 8);
  oval(w, dark, 0.335, 1.096, -1.29, 0.095, 0.071, 0.14);
  if (lion) for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5;
    oval(w, i % 2 ? BRONZE : hex('a06e42'), 0.37 * Math.sin(angle), 0.87 + 0.39 * Math.cos(angle), 0.29, 0.17, 0.19, 0.27);
  }
  oval(w, fur, 0, 0.91, 0.43, 0.29, 0.31, 0.285);
  for (const s of [-1, 1]) {
    oval(w, dark, s * 0.22, lion ? 1.17 : 1.23, 0.43, 0.1, lion ? 0.112 : 0.186, 0.078);
    oval(w, LINEN, s * 0.1, 0.835, 0.699, 0.12, 0.102, 0.13);
    oval(w, INK, s * 0.125, 0.981, 0.68, 0.027, 0.038, 0.018);
  }
  oval(w, INK, 0, 0.9, 0.805, 0.098, 0.048, 0.04);
}

export function field(p: Painter, palette: number) {
  const [base, light, dark] = BOARDS[palette];
  p.fill([...arcOf([0, 5], 5, 180, 0, 40), [5, 21.4], [-5, 21.4]], base, [0, 8]);
  for (let i = 0; i < 19; i++) {
    const z = 2.6 + i * 0.93;
    const span = Math.sqrt(25 - Math.max(0, 5.24 - z) ** 2);
    const color = i % 2 ? light : dark;
    p.fill([[-span, z], [-1.4, z + 0.42], [-1.4, z + 0.76], [-span, z + 0.32]], color);
    p.fill([[-1.4, z + 0.42], [2.6, z + 0.11], [2.6, z + 0.42], [-1.4, z + 0.76]], color);
    p.fill([[2.6, z + 0.11], [span, z - 0.24], [span, z + 0.08], [2.6, z + 0.42]], color);
  }
}

export function rings(p: Painter, sign: number) {
  for (let index = 0; index < EYES.length; index++) {
    const { at: [x, z], r } = EYES[index];
    const color = sign > 0 ? SILVER : sign < 0 ? MINT : hex('7a9b9b');
    p.path(arcOf([x, z], r, 0, 345, 23), 0.06, color, true);
    if (!sign) continue;
    p.path(arcOf([x, z], 1.5, 0, 348.75, 31), 0.054, color, true, [1, 3]);
    if (sign < 0) {
      if (index === 0) {
        p.path(arcOf([x, z], 0.32, 0, 330, 11), 0.104, GOLD, true, [1, 1]);
        p.line(x - 0.078, z + 0.08, x + 0.078, z + 0.08, 0.078, GOLD);
      } else if (index === 1) {
        p.fill([[x - 0.3, z + 0.28], [x + 0.3, z + 0.28], [x + 0.08, z - 0.12], [x - 0.08, z - 0.12]], SILVER);
        p.line(x, z - 0.12, x, z - 0.35, 0.12, SILVER);
      } else crest(p, 2, x, z, 0.69);
    }
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const c = Math.cos(a), s = Math.sin(a);
      const tip = 1.26 + 0.19 * sign;
      const base = 1.26 - 0.18 * sign;
      for (const d of [-1, 1]) p.line(x + tip * c, z + tip * s, x + base * c + d * 0.15 * s, z + base * s - d * 0.15 * c, 0.09, color);
    }
  }
}

export function crest(p: Painter, step: number, x = 0, z = 0, scale = 1) {
  const line = (a: number, b: number, c: number, d: number, width: number, color = GOLD) =>
    p.line(x + a * scale, z + b * scale, x + c * scale, z + d * scale, width * scale, color);
  if (step === 0) for (let i = 0; i < 5; i++) {
    const w = 0.57 - i * 0.113;
    line(-w + i * 0.054, -0.41 + i * 0.207, w + i * 0.054, -0.53 + i * 0.2, 0.107, SILVER);
  }
  if (step === 1) for (const s of [-1, 1]) {
    line(s * 0.28, -0.39, s * 0.39, 0.33, 0.263, SILVER);
    line(s * 0.19, -0.31, s * 0.056, -0.19, 0.061, INK);
  }
  if (step === 2) {
    line(-0.54, 0.19, 0.54, 0.19, 0.105);
    line(-0.25, 0.092, -0.17, -0.33, 0.22);
    line(-0.17, -0.32, 0.16, -0.37, 0.17);
    line(0.16, -0.37, 0.27, 0.04, 0.2);
  }
  if (step === 3) {
    line(-0.37, 0.38, 0.37, 0.38, 0.19, WHEAT);
    line(-0.33, 0.37, -0.33, -0.08, 0.215, WHEAT);
    line(0.33, 0.37, 0.33, -0.08, 0.215, WHEAT);
    line(-0.48, -0.06, 0, -0.49, 0.144, CLAY);
    line(0, -0.49, 0.48, -0.06, 0.144, CLAY);
  }
}
