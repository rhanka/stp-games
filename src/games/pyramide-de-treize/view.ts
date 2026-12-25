/** The camp on the sand, seen from above: a blue rug, a cat that looks at the cards, stone pyramids and an oasis at the sides. */
import { hex, mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { PITCH, type Plan } from '../../patience/table';
import type { Mark } from '../../patience/figures';
import type { Look } from '../../patience/view';

export const C = {
  sand: hex(0xe3bf82), sandDark: hex(0xc79c5c), night: hex(0x3d3f5e),
  rug: hex(0x1f4b78), rugNight: hex(0x1a3a60), edge: hex(0xb5472a), gold: hex(0xf0c060), fringe: hex(0xf3e6c8),
  stone: [hex(0xd9b071), hex(0xc99c5b)], cap: hex(0xf6cf5a), slab: hex(0xa79a86),
  water: hex(0x3aa3b8), bank: hex(0x7da04c), leaf: [hex(0x5a9447), hex(0x74ad50)], trunk: hex(0x8a6038), clay: hex(0xb9613a),
  fur: hex(0x3a332f), furLight: hex(0x6a5d54), eye: hex(0xf4d35e), collar: hex(0x2fb0a5), nose: hex(0xd9897c),
} as const;
/** On the rug, where no card ever lies: between the top of the pyramid and the place of those that have left. In units of the plan, the middle of a card there. */
export const CAT = { x: 232, y: 10 } as const;
/** The rug ends under the last row. */
const FOOT = 431;

// What the empty places are for ------------------------------------------------------------------------------------

/** From the stock at its left, a card comes here. */
export const drawTurned: Mark = (pen, cx, cy, color) => {
  pen.line(cx - 13, cy, cx + 3, cy, 5, color);
  pen.poly([cx + 1, cy - 11, cx + 14, cy, cx + 1, cy + 11], color);
};
/** A card may wait here: an hourglass. */
export const drawWait: Mark = (pen, cx, cy, color) => {
  for (const side of [-1, 1]) {
    pen.line(cx - 11, cy + side * 16, cx + 11, cy + side * 16, 4, color);
    pen.poly([cx - 9, cy + side * 13, cx + 9, cy + side * 13, cx, cy - side], color);
  }
};
/** Two cards that make 13 leave here. */
export const drawThirteen: Mark = (pen, cx, cy, color) => {
  pen.line(cx - 9, cy - 11, cx - 9, cy + 11, 4.5, color);
  pen.line(cx - 9, cy - 11, cx - 15, cy - 6, 4.5, color);
  for (const middle of [cy - 5.5, cy + 5.5]) {
    const at = (i: number) => [cx + 5 + Math.cos(i * 0.6 - 2.1) * 6, middle + Math.sin(i * 0.6 - 2.1) * 5.5] as const;
    for (let i = 0; i < 7; i++) pen.line(...at(i), ...at(i + 1), 4.5, color);
  }
};

function drawPalm(r: Renderer, x: number, y: number, size: number, shade: number): void {
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 + 0.3;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const at = (far: number, side: number) => [x + (cos * far - sin * side) * size, y + (sin * far + cos * side) * size];
    r.poly([...at(0, 0), ...at(0.55, -0.17), ...at(1, 0), ...at(0.55, 0.17)], mix(C.leaf[i % 2], C.night, shade));
  }
  r.circle(x, y, size * 0.13, C.trunk);
}
/** Seven steps, as the pyramid of cards. Lit from the left. */
function drawPyramid(r: Renderer, x: number, y: number, size: number, shade: number, won: boolean): void {
  r.poly([x + size / 2, y - size / 2, x + size * 0.8, y + size * 0.2, x + size * 0.8, y + size * 0.62, x + size / 2, y + size / 2], withAlpha(C.night, 0.18));
  for (let i = 0; i < 7; i++) {
    const half = (size / 2) * (1 - i / 7);
    r.rect(x - half, y - half, 2 * half, 2 * half, mix(C.stone[1], C.night, shade + 0.18));
    r.poly([x - half, y - half, x + half, y - half, x, y, x - half, y + half], mix(C.stone[i % 2], C.night, shade));
  }
  r.rect(x - size / 14, y - size / 14, size / 7, size / 7, won ? C.eye : mix(C.cap, C.night, shade));
}
function drawCat(r: Renderer, x: number, y: number, hop: number, swing: number): void {
  const top = y - hop;
  r.circle(x, y + 22, 18, withAlpha(C.night, 0.28));
  for (let i = 0; i < 6; i++) r.circle(x + 15 + i * 3 + swing * i, top + 21 - i * i * 0.7, 3.4, C.fur);
  r.rect(x - 14, top - 2, 28, 28, C.fur, { radius: 13 });
  r.rect(x - 9, top + 6, 18, 4, C.collar, { radius: 2 });
  r.circle(x, top + 11, 2.6, C.gold);
  for (const side of [-1, 1]) {
    r.poly([x + side * 15, top - 26, x + side * 14, top - 8, x + side * 3, top - 17], C.fur);
    r.poly([x + side * 13, top - 21, x + side * 12, top - 12, x + side * 6, top - 16], C.nose);
  }
  r.circle(x, top - 8, 14.5, C.fur);
  for (const side of [-1, 1]) {
    r.circle(x + side * 6, top - 9, 3.6, C.eye);
    r.circle(x + side * 6, top - 9, 1.6, C.fur);
  }
  r.poly([x - 2, top - 4, x + 2, top - 4, x, top - 1.6], C.nose);
}

function ground2d(r: Renderer, { width, middle, stretch, places }: Plan, won: number | null, time: number): void {
  const { height } = r;
  const { dark } = r.theme;
  const shade = dark ? 0.62 : 0;
  const sand = mix(C.sand, C.night, shade);
  r.clear(sand);
  // The wind has drawn the sand, up to the edges of an upright phone too.
  const line = withAlpha(mix(C.sandDark, C.night, shade), 0.5);
  for (let i = 0; i < 40; i++) {
    // Whole steps over two primes: no place comes twice before all have come.
    const [x, y] = [((i * 137) % 101) / 101, ((i * 61) % 97) / 97];
    r.line(x * width - 14, y * (height + 280) - 140, x * width + 16, y * (height + 280) - 138, 2, line);
  }
  const half = 3.5 * PITCH * stretch + 2;
  const beside = middle - half;
  // At both sides of the rug, or over it and under it on an upright screen.
  const aside = beside > 60;
  const size = aside ? Math.min(beside * 0.62, 130) : 96;
  const middleY = aside ? height * 0.6 : -68;
  const x = aside ? width - beside * 0.5 : 272;
  drawPyramid(r, aside ? beside * 0.5 : 92, middleY, size, shade, won !== null);
  r.circle(x, middleY, size * 0.56, mix(C.bank, C.night, shade));
  r.circle(x, middleY, size * 0.44, mix(C.water, C.night, shade * 0.7));
  drawPalm(r, x - size * 0.42, middleY - size * 0.4, size * 0.34, shade);
  drawPalm(r, x + size * 0.44, middleY + size * 0.34, size * 0.3, shade);
  if (!aside) for (const [left, y, far] of [[40, 566, 32], [322, 548, 28]]) drawPalm(r, left, y, far, shade);
  const rug = dark ? C.rugNight : C.rug;
  r.rect(middle - half + 2, 2, 2 * half, FOOT + 4, withAlpha(C.night, 0.25), { radius: 5 });
  for (let i = 0; i < 24; i++) r.rect(middle - half + 4 + (i * (2 * half - 10)) / 23, FOOT - 2, 3, 9, C.fringe, { radius: 1 });
  r.rect(middle - half, -3, 2 * half, FOOT + 3, C.edge, { radius: 4 });
  r.rect(middle - half + 3, 0, 2 * half - 6, FOOT - 3, rug, { radius: 3 });
  r.rect(middle - half + 5, 2, 2 * half - 10, FOOT - 7, withAlpha(C.gold, 0.55), { radius: 2, stroke: 1 });
  // The stone where a card waits.
  for (const { x, y, rise } of places) if (rise) r.rect(x - 2.5, y - 2, 53, 71, C.slab, { radius: 8 });
  const calm = r.reducedMotion;
  drawCat(r, middle + (CAT.x + 24 - 180) * stretch, CAT.y + 33, won === null || calm ? 0 : 9 * Math.abs(Math.sin(won * 6)), calm ? 0 : 0.5 * Math.sin(time * 1.3));
}

const line: Color = C.gold;
export const look: Look = { cloth: C.rug, line, back: { ground: hex(0x146a6c), line: hex(0xf2ca6b) }, ground2d };
