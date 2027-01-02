/** Carved figures for the story on the riverbanks. Local +z is each figure's front. */
import { eyes, hex, type Pen } from '../kit';
import { CREAM, GOLD, INK, WOOD } from './momotaro.paint';

const PALE = hex('dbbd94');
const RUSSET = hex('a65938');
const UMBER = hex('643e30');
const SKIN = hex('cc9265');
const INDIGO = hex('315776');
const RED = hex('a73539');
const GREEN = hex('286250');
const SLATE = hex('4b646d');
const BOTH = [-1, 1] as const;

/** Rounded, painted wood, with an ellipsoid's three half axes. */
function carving(w: Pen, x: number, y: number, z: number, width: number, height: number, depth: number, tilt = 0) {
  w.at(x, y, z, () => w.scaled(width, height, depth, () => w.lump(0, 0, 0, 1, 4, w.cut ? 10 : 14, 0.015)), 0, 0, tilt);
}

/** A short crossed jacket, a plain sash and work trousers. Bare feet, no insignia. */
function child(w: Pen, stride: number) {
  for (const s of BOTH) {
    const step = s * stride;
    w.use('satin', INDIGO, 4);
    w.tube([[s * 0.137, 0.68, -0.008], [s * 0.16, 0.32, 0.06 + step * 0.48], [s * 0.16, 0.13, step]], (t) => 0.142 - 0.048 * t, 9);
    w.use('skin', SKIN, 4);
    carving(w, s * 0.16, 0.065, step + 0.055, 0.1, 0.065, 0.157);
    w.use('satin', CREAM, 3);
    w.tube([[s * 0.25, 1.135, 0], [s * 0.35, 0.99, -step * 0.4], [s * 0.39, 0.88, -step * 0.64]], (t) => 0.138 - t * 0.031, 9);
    w.use('skin', SKIN, 4);
    carving(w, s * 0.395, 0.825, -step * 0.64, 0.066, 0.087, 0.065);
  }
  w.use('satin', CREAM, 5);
  w.at(0, 0, 0, () => w.scaled(1, 1, 0.71, () => w.lathe(0, 0, 0, [[0, 0.67], [0.275, 0.67], [0.227, 0.86], [0.275, 1.105], [0.209, 1.2], [0.115, 1.235]], 17)));
  w.use('satin', INDIGO, 1);
  w.rod([-0.134, 1.217, 0.099], [0.201, 0.855, 0.152], 0.023);
  w.rod([0.135, 1.213, 0.099], [-0.015, 1.043, 0.186], 0.018);
  w.use('satin', RUSSET, 1);
  w.at(0, 0, 0, () => w.scaled(1, 1, 0.73, () => w.lathe(0, 0.812, 0, [[0.252, 0], [0.249, 0.091], [0.227, 0.11]], 16)));
  w.use('skin', SKIN, 1);
  carving(w, 0, 1.43, 0.027, 0.216, 0.254, 0.196);
  for (const s of BOTH) carving(w, s * 0.212, 1.403, 0.011, 0.045, 0.069, 0.044);
  w.use('satin', INK, 2);
  carving(w, 0, 1.565, -0.034, 0.227, 0.157, 0.203);
  carving(w, -0.143, 1.486, 0.071, 0.076, 0.115, 0.101, -0.28);
  eyes(w, 0.083, 1.453, 0.201, 0.044, CREAM, INK);
  w.use('skin', SKIN, 2);
  carving(w, 0, 1.402, 0.229, 0.042, 0.038, 0.041);
  w.use('satin', UMBER, 1);
  w.tube([[-0.051, 1.355, 0.211], [0, 1.34, 0.221], [0.051, 1.355, 0.211]], 0.012);
}

/** A short-coated Japanese dog with erect ears, pale muzzle and curved tail. */
function dog(w: Pen, stride: number) {
  for (const s of BOTH) for (const end of BOTH) {
    const z = end * 0.319;
    const foot = z + stride * s * end;
    w.use('fur', end === 1 ? PALE : RUSSET, 1);
    w.tube([[s * 0.184, 0.485, z], [s * 0.192, 0.195, z + (foot - z) * 0.58], [s * 0.194, 0.078, foot]], (t) => 0.118 - t * 0.059, 8);
    w.use('fur', PALE, 2);
    carving(w, s * 0.194, 0.052, foot + 0.045, 0.083, 0.056, 0.109);
  }
  w.use('fur', RUSSET, 3);
  carving(w, 0, 0.48, -0.12, 0.257, 0.245, 0.508);
  w.tube([[0, 0.58, -0.515], [0, 0.804, -0.685], [0, 1, -0.585], [0.06, 1.024, -0.406], [0.099, 0.903, -0.316]], (t) => 0.105 - t * 0.058, 8);
  carving(w, 0, 0.742, 0.33, 0.206, 0.265, 0.225);
  carving(w, 0, 0.869, 0.486, 0.247, 0.221, 0.241);
  for (const s of BOTH) carving(w, s * 0.172, 1.056, 0.475, 0.086, 0.182, 0.069, -s * 0.29);
  w.use('fur', PALE, 1);
  for (const s of BOTH) carving(w, s * 0.173, 1.059, 0.528, 0.04, 0.116, 0.026, -s * 0.29);
  carving(w, 0, 0.51, 0.28, 0.207, 0.244, 0.245);
  carving(w, 0, 0.776, 0.671, 0.162, 0.106, 0.209);
  eyes(w, 0.112, 0.9, 0.673, 0.053, CREAM, INK);
  w.use('ceramic', INK, 1);
  carving(w, 0, 0.811, 0.845, 0.084, 0.052, 0.052);
}

/** A stocky Japanese macaque, with a short tail and a bare face inside grey-brown fur. */
function monkey(w: Pen, stride: number) {
  w.use('fur', hex('766451'), 2);
  carving(w, 0, 0.486, -0.043, 0.242, 0.31, 0.228);
  carving(w, 0, 0.402, -0.245, 0.099, 0.065, 0.128);
  for (const s of BOTH) {
    const step = s * stride;
    w.tube([[s * 0.145, 0.465, -0.08], [s * 0.177, 0.274, 0.095 + step], [s * 0.177, 0.105, step + 0.027]], (t) => 0.13 - 0.064 * t, 8);
    w.tube([[s * 0.19, 0.709, 0.002], [s * 0.322, 0.485, -step * 0.52], [s * 0.311, 0.305, -step + 0.034]], (t) => 0.109 - 0.053 * t, 8);
    w.use('skin', UMBER, 1);
    carving(w, s * 0.177, 0.052, step + 0.105, 0.075, 0.055, 0.117);
    carving(w, s * 0.308, 0.269, -step + 0.057, 0.061, 0.087, 0.053);
    w.use('fur', hex('766451'), 2);
  }
  carving(w, 0, 0.853, 0.066, 0.221, 0.22, 0.191);
  for (const s of BOTH) carving(w, s * 0.209, 0.842, 0.067, 0.055, 0.067, 0.047);
  w.use('skin', hex('bc7367'), 4);
  carving(w, 0, 0.855, 0.224, 0.145, 0.151, 0.071);
  carving(w, 0, 0.786, 0.268, 0.099, 0.064, 0.067);
  eyes(w, 0.065, 0.882, 0.284, 0.039, CREAM, INK);
  w.use('skin', UMBER, 1);
  w.rod([-0.043, 0.767, 0.325], [0.043, 0.767, 0.325], 0.012);
}

/** A green pheasant in profile, with a red face, barred wing and tapered tail. */
function pheasant(w: Pen, stride: number) {
  w.use('wood', SLATE, 1);
  for (const s of BOTH) {
    const foot = s * stride;
    w.tube([[s * 0.107, 0.333, -0.037], [s * 0.11, 0.147, foot - 0.052], [s * 0.114, 0.036, foot]], 0.023, 7);
    for (const spread of BOTH) w.rod([s * 0.114, 0.036, foot], [s * 0.115 + spread * 0.043, 0.018, foot + 0.108], 0.012);
  }
  w.use('satin', GREEN, 3);
  carving(w, 0, 0.419, -0.03, 0.177, 0.177, 0.35);
  w.tube([[0, 0.472, 0.195], [0, 0.647, 0.211], [0, 0.786, 0.267]], (t) => 0.116 - 0.053 * t, 9);
  carving(w, 0, 0.814, 0.305, 0.098, 0.11, 0.137);
  for (const s of BOTH) {
    w.use('satin', WOOD, 2);
    carving(w, s * 0.145, 0.465, -0.126, 0.084, 0.116, 0.293);
    w.use('satin', PALE, 2);
    for (let i = 0; i < 4; i++) w.rod([s * 0.218, 0.471, 0.033 - i * 0.078], [s * (0.21 - i * 0.006), 0.423, -0.011 - i * 0.078], 0.011);
    w.use('skin', RED, 2);
    carving(w, s * 0.085, 0.829, 0.359, 0.033, 0.061, 0.072);
    w.use('ceramic', INK, 1);
    w.lump(s * 0.113, 0.843, 0.371, 0.024, 1, 7, 0);
  }
  for (const s of BOTH) {
    w.use('satin', SLATE, 3);
    w.tube([[s * 0.067, 0.436, -0.26], [s * 0.088, 0.515, -0.66], [s * 0.105, 0.577, -1.09]], (t) => 0.062 - 0.058 * t, 7);
    w.use('satin', GOLD, 1);
    for (let i = 0; i < 4; i++) w.rod([s * 0.111, 0.502 + i * 0.018, -0.52 - i * 0.13], [s * 0.079, 0.53 + i * 0.018, -0.56 - i * 0.13], 0.012);
  }
  w.use('ceramic', PALE, 2);
  w.tube([[0, 0.798, 0.416], [0, 0.773, 0.497]], (t) => 0.043 - t * 0.04, 7);
}

export const FIGURES = { child, dog, monkey, bird: pheasant } as const;
