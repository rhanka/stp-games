import type { BoxKit } from "../../core/box";
import type { Color, Renderer } from "../../gl/types";

export function coverPicture(r: Renderer) {
  r.clear([0.17, 0.21, 0.39, 1]);
  r.poly([130, 340, 223, 340, 360, 600, 0, 600], [0.19, 0.27, 0.40, 1]);
  r.rect(89, 326, 182, 29, [0.25, 0.26, 0.48, 1]);
  r.rect(91, 322, 177, 5, [1, 0.68, 0.36, 1]);
  for (let col = 0; col < 14; col++) for (let row = 0; row < 2; row++) {
    if ((col + row) % 2 === 0) r.rect(96 + 12 * col, 330 + 10 * row, 12, 10, [0.86, 0.92, 0.96, 1]);
  }
  for (const side of [-1, 1]) {
    const x = 180 + side * 65;
    r.rect(175 + side * 81, 353, 10, 68, [0.30, 0.37, 0.54, 1]);
    r.line(x, 343, 180 + side * 178, 588, 3, [0.43, 0.56, 0.66, 1]);
    for (let i = 0; i < 4; i++) {
      r.rect(side > 0 ? 267 + i * 22 : 13 + i * 25, 270 + i * 14, 12, 7, [0.37, 0.65, 0.84, 1]);
    }
  }
  for (const [x, y, scale, paint] of [
    [194, 381, 0.29, [0.79, 0.64, 0.43, 1]],
    [136, 408, 0.42, [0.28, 0.52, 0.75, 1]],
    [229, 429, 0.48, [0.76, 0.34, 0.21, 1]],
    [194, 507, 1, [0.28, 0.61, 0.69, 1]],
  ] as const) {
    const poly = (points: number[], color: Color) =>
      r.poly(points.map((point, i) => point * scale + (i % 2 ? y : x)), color);
    poly([-54, -20, -36, -38, 34, -38, 54, -20, 75, -6, 68, 23, -68, 23, -75, -6], paint);
    poly([-47, -19, -32, -34, 30, -34, 46, -19], [0.16, 0.26, 0.39, 1]);
    poly([-71, 5, 71, 5, 67, 23, -66, 23], [0.07, 0.11, 0.19, 1]);
    for (const side of [-1, 1]) {
      r.line(x + side * 55 * scale, y + 30 * scale, x + side * 76 * scale, y + 65 * scale, 8 * scale, [0.88, 0.25, 0.42, 0.39]);
      r.line(x + side * 25 * scale, y + scale, x + side * 65 * scale, y - 5 * scale, 6 * scale, [1, 0.31, 0.38, 1]);
    }
  }
}

export function box({ room, block, group, cut }: BoxKit): void {
  const paint = "#468899", dark = "#15273f", lamp = "#ff5e71";
  room({ ground: "#263552", far: "#584f7a", eye: [3.1, 1.92, 5.5], at: [0, 0.62, 0], night: true });
  for (const x of [-2.05, 2.05]) block([x, 0.97, -2.12], [0.2, 1.94, 0.25], "#47517d", 0.02);
  block([0, 1.98, -2.12], [4.3, 0.31, 0.27], "#47517d", 0.02);
  block([0, 2.14, -2.10], [4.23, 0.055, 0.23], { color: "#ffc279", glow: 0.75 }, 0.01);
  for (let i = 0; i < 10; i++) for (let row = 0; row < 2; row++) {
    if ((i + row) % 2 === 0) block([(i - 4.5) * 0.35, 1.91 + row * 0.13, -1.977],
      [0.35, 0.13, 0.025], "#e4eef8", 0);
  }
  group({ turn: [0, -15, 0] }, () => {
    cut([0, 0, 0], [[-1.26, 0.17], [1.26, 0.17], [1.22, 0.52], [0.95, 0.67], [-0.95, 0.67], [-1.22, 0.52]], 2.86, { color: paint, gloss: 0.7 }, 0.08);
    cut([0, 0, -0.18], [[-0.98, 0.60], [0.98, 0.60], [0.65, 1.05], [-0.65, 1.05]], 1.37, { color: dark, gloss: 0.9 }, 0.03);
    block([0, 0.21, 1.36], [2.23, 0.20, 0.24], dark, 0.05);
    for (const side of [-1, 1]) {
      block([side * 1.03, 0.23, -0.99], [0.38, 0.45, 0.43], dark, 0.10);
      block([side * 1.03, 0.23, 0.91], [0.38, 0.45, 0.43], dark, 0.10);
      block([side * 0.78, 0.51, 1.43], [0.66, 0.085, 0.10], { color: lamp, glow: 0.75 }, 0.03);
    }
  });
}
