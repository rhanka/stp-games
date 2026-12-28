import type { BoxKit } from "../../core/box";

export function box({ room, block, group, cut }: BoxKit): void {
  const paint = "#468899", dark = "#15273f", lamp = "#ff5e71";
  room({ ground: dark, far: "#25204b", eye: [3.1, 1.72, 5.5], at: [0, 0.36, 0], night: true });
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
