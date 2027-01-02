import { blend, hex, type Painter, type Pen } from '../kit';

export const FIELD = hex('264a41');
export const INK = hex('172e2d');
export const HEDGE = hex('377052');
export const LEAF = hex('7eab58');
export const GOLD = hex('ddbf5f');
export const CLAY = hex('a5613f');
export const LINEN = hex('f3dfac');
export const BLUE = hex('456782');
const SKIN = hex('cc9365');
const HAIR = hex('553b30');

export function field(p: Painter) {
  for (let row = 0; row < 13; row++) {
    const z = 3.8 + 1.21 * row;
    for (const side of [-1, 1]) {
      p.fill([[side * 0.18, z], [side * 4.49, z - 0.75], [side * 4.55, z - 0.48], [side * 0.35, z + 0.12]],
        blend(FIELD, row % 2 ? INK : HEDGE, 0.52));
    }
  }
  const inlay = blend(HEDGE, LEAF, 0.23);
  for (const side of [-1, 1]) {
    // Roots and paired leaves in the wood at the foot of the playfield.
    let from: readonly [number, number] = [side * 0.08, 18.05];
    for (let i = 1; i < 6; i++) {
      const to = [side * (0.07 + 0.079 * i * i), 18.05 - 0.26 * i] as const;
      p.line(...from, ...to, 0.057 - 0.005 * i, inlay);
      p.fill([to, [to[0] + side * 0.28, to[1] - 0.29], [to[0] + side * 0.78, to[1] - 0.46], [to[0] + side * 0.49, to[1] - 0.09]], inlay);
      from = to;
    }
  }
  for (let i = 0; i < 51; i++) {
    const x = (i * 83 % 307) / 36 - 4.2;
    const z = 3 + (i * 131 % 503) / 30;
    p.line(x, z, x + 0.09, z - 0.11, 0.027, i % 3 ? HEDGE : LEAF);
  }
}

export function token(p: Painter, step: number, x = 0, z = 0, k = 1) {
  const ellipse = (a: number, b: number, w: number, h: number, color: typeof FIELD) => {
    p.fill(Array.from({ length: 16 }, (_, i) => {
      const angle = i * Math.PI / 8;
      return [x + k * (a + w * Math.cos(angle)), z + k * (b + h * Math.sin(angle))];
    }), color);
  };
  if (step === 0) {
    for (const d of [-1, 1]) {
      ellipse(d * 0.22, d * 0.18, 0.28, 0.33, LEAF);
      ellipse(d * 0.23 - 0.07, d * 0.22, 0.11, 0.21, HEDGE);
    }
  } else if (step === 1) {
    ellipse(0, 0.15, 0.49, 0.43, CLAY);
    p.fill([[-0.25, -0.44], [0.25, -0.44], [0.14, 0], [-0.14, 0]].map(([a, b]) => [x + a * k, z + b * k]), CLAY);
    p.line(x - 0.23 * k, z - 0.17 * k, x + 0.23 * k, z - 0.17 * k, 0.075 * k, GOLD);
    ellipse(0, 0.17, 0.18, 0.18, GOLD);
  } else if (step === 2) {
    ellipse(0, 0.05, 0.35, 0.49, GOLD);
    ellipse(-0.09, -0.1, 0.11, 0.22, LINEN);
  } else {
    for (let i = 0; i < 5; i++) {
      const a = -0.29 + 0.13 * i;
      p.line(x + a * k, z + 0.37 * k, x + a * k, z + (-0.07 - i * 0.082) * k, 0.03 * k, LINEN);
    }
    p.line(x - 0.43 * k, z + 0.47 * k, x + 0.34 * k, z + 0.47 * k, 0.13 * k, GOLD);
    p.line(x - 0.43 * k, z + 0.47 * k, x - 0.48 * k, z + 0.05 * k, 0.12 * k, CLAY);
    p.line(x - 0.48 * k, z + 0.05 * k, x + 0.34 * k, z - 0.56 * k, 0.11 * k, GOLD);
    p.line(x + 0.34 * k, z - 0.56 * k, x + 0.34 * k, z + 0.47 * k, 0.12 * k, GOLD);
  }
}

type Tone = typeof FIELD;
export function oval(w: Pen, color: Tone, x: number, y: number, z: number, a: number, b: number, c: number) {
  w.use('satin', color, y);
  w.at(x, y, z, () => w.scaled(a, b, c, () => w.lump(0, 0, 0, 1, 4, 14, 0.026)));
}

/** Wool, linen and work boots, shared proportions with a broader adult silhouette for the giant. */
export function person(w: Pen, giant: boolean) {
  const breadth = giant ? 1.47 : 1;
  const coat = giant ? hex('694a58') : CLAY;
  oval(w, coat, 0, 0.95, 0, 0.29 * breadth, 0.4, 0.2 * breadth);
  w.use('wood', HAIR, 2);
  w.bar([-0.24 * breadth, 0.16], [0.24 * breadth, 0.16], 0.68, 0.083, 0.096);
  w.use('brass', GOLD, 1);
  w.box(0, 0.72, 0.222 * breadth, 0.1 * breadth, 0.075, 0.042, 0.015);
  for (const d of [-1, 1]) {
    const x = d * 0.14 * breadth;
    oval(w, giant ? hex('574d3a') : BLUE, x, 0.42, 0, 0.113 * breadth, 0.31, 0.12);
    oval(w, HAIR, x + d * 0.03, 0.12, 0.09, 0.123 * breadth, 0.12, 0.22);
    w.use('satin', LINEN, d);
    w.rod([d * 0.25 * breadth, 1.14, 0], [d * 0.43 * breadth, giant ? 0.93 : 0.82, 0.15], 0.093, 9);
    oval(w, SKIN, d * 0.43 * breadth, giant ? 0.9 : 0.77, 0.185, 0.093, 0.12, 0.105);
  }
  oval(w, SKIN, 0, 1.45, 0.033, 0.216 * breadth, 0.252, 0.208);
  oval(w, HAIR, -0.03, 1.6, -0.035, 0.25 * breadth, 0.157, 0.224);
  oval(w, giant ? HAIR : HEDGE, 0, giant ? 1.298 : 1.665, giant ? 0.155 : -0.026, 0.20 * breadth, giant ? 0.137 : 0.079, 0.168);
  for (const d of [-1, 1]) {
    const x = d * 0.082 * breadth;
    oval(w, INK, x, 1.461, 0.223, 0.029, 0.025, 0.021);
    if (giant) oval(w, HAIR, x, 1.506, 0.219, 0.071, 0.018, 0.032);
  }
  oval(w, SKIN, 0, 1.408, 0.24, 0.055 * breadth, 0.048, 0.055);
}

export function cow(w: Pen) {
  oval(w, CLAY, -0.12, 0.64, 0, 0.73, 0.43, 0.33);
  oval(w, LINEN, -0.33, 0.74, 0.24, 0.31, 0.28, 0.123);
  oval(w, LINEN, 0.26, 0.56, 0.23, 0.18, 0.19, 0.13);
  for (const x of [-0.58, 0.3]) for (const z of [-0.2, 0.2]) {
    oval(w, CLAY, x, 0.28, z, 0.09, 0.25, 0.09);
    oval(w, HAIR, x, 0.076, z + 0.019, 0.094, 0.074, 0.112);
  }
  oval(w, CLAY, 0.55, 0.8, 0.14, 0.26, 0.28, 0.26);
  oval(w, SKIN, 0.74, 0.68, 0.325, 0.217, 0.13, 0.146);
  for (const d of [-1, 1]) {
    oval(w, CLAY, 0.56 + d * 0.25, 0.984, 0.2, 0.12, 0.06, 0.087);
    oval(w, INK, 0.61 + d * 0.13, 0.856, 0.365, 0.029, 0.026, 0.022);
    w.use('satin', LINEN, 3);
    w.tube([[0.55 + d * 0.16, 0.97, 0.1], [0.55 + d * 0.22, 1.09, 0.092], [0.55 + d * 0.2, 1.17, 0.086]], (t) => 0.061 * (1 - t) + 0.009, 7);
  }
  w.use('wood', HAIR, 1);
  w.tube([[-0.76, 0.78, -0.02], [-0.93, 0.56, -0.04], [-0.94, 0.31, 0]], 0.038, 7);
}

export function hen(w: Pen) {
  oval(w, LINEN, 0, 0.44, 0, 0.46, 0.29, 0.26);
  oval(w, CLAY, -0.02, 0.47, 0.207, 0.29, 0.17, 0.084);
  oval(w, LINEN, 0.3, 0.7, 0, 0.17, 0.24, 0.15);
  for (let i = 0; i < 3; i++) {
    oval(w, CLAY, -0.33 - i * 0.09, 0.61 + i * 0.07, -0.15 + i * 0.12, 0.17, 0.21, 0.08);
    oval(w, CLAY, 0.22 + i * 0.062, 0.902 + i % 2 * 0.043, 0.012, 0.055, 0.08, 0.047);
  }
  oval(w, INK, 0.365, 0.774, 0.123, 0.025, 0.025, 0.021);
  oval(w, GOLD, 0.457, 0.71, 0.039, 0.11, 0.046, 0.071);
  w.use('brass', CLAY, 1);
  for (const x of [-0.11, 0.15]) {
    w.rod([x, 0.3, 0], [x, 0.055, 0.054], 0.033, 7);
    w.rod([x, 0.055, 0.054], [x + 0.12, 0.042, 0.15], 0.021, 6);
  }
}

export function harp(w: Pen) {
  const neck = (x: number) => 0.58 + 0.47 * x + 0.19 * Math.cos((x + 0.34) * 5);
  w.use('wood', CLAY, 4);
  w.tube([[-0.57, 0.12, 0], [-0.5, 0.31, 0], [-0.32, neck(-0.32), 0], [0, neck(0), 0], [0.47, neck(0.47), 0]], 0.073, 10);
  w.rod([-0.57, 0.12, 0], [0.47, 0.12, 0], 0.092, 10);
  w.rod([0.47, 0.12, 0], [0.47, neck(0.47), 0], 0.07, 10);
  w.use('brass', GOLD, 1);
  for (let i = 0; i < 10; i++) {
    const x = -0.44 + i * 0.094;
    w.rod([x, 0.16, 0.018], [x, neck(x), 0.018], 0.008 + (9 - i) * 0.0007, 5);
  }
}
