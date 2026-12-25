/** Before the cabin, on a night of snow, seen from above: a red wool blanket on the planks, four cells with a lantern each, and a fox asleep. */
import { hex, mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Mark } from '../../patience/figures';
import { BOTTOM, CARD, PITCH, type Plan } from '../../patience/table';
import type { Look, Scene } from '../../patience/view';

export const C = {
  snow: hex(0xc3d3ea), snowNight: hex(0x4a5c8c), snowDeep: hex(0x7486b8), shade: hex(0x8ba3cc), night: hex(0x1b2447),
  plank: [hex(0x8a5a3c), hex(0x7d5036)], log: hex(0x6d4430), roof: hex(0x4c3a44), window: hex(0xffcf6b),
  wool: hex(0x8f2333), band: hex(0x6f1828), stitch: hex(0xf1dcbc), slab: hex(0xb98a58),
  iron: hex(0x3a3440), glass: hex(0x75809a), lit: hex(0xffc24d), warm: hex(0xffa63a),
  fir: [hex(0x2c5a4c), hex(0x3a6d59)], trunk: hex(0x5b3b2a),
  fur: hex(0xd9702c), furDark: hex(0xa94d1c), white: hex(0xfaf0e0), dark: hex(0x2a1c1c),
} as const;

/** A candle that nobody has lit yet: the lantern of an empty cell. */
export const drawWick: Mark = (pen, cx, cy, color) => {
  pen.poly([cx - 6, cy - 3, cx + 6, cy - 3, cx + 6, cy + 15, cx - 6, cy + 15], color);
  pen.line(cx, cy - 4, cx, cy - 10, 2.5, color);
  for (const side of [-1, 1]) pen.line(cx + side * 13, cy - 16, cx + side * 13, cy + 21, 3, color);
  pen.line(cx - 15, cy + 21, cx + 15, cy + 21, 3.5, color);
  pen.poly([cx - 15, cy - 15, cx + 15, cy - 15, cx, cy - 25], color);
};

/** From above, with snow on its branches. */
function drawFir(r: Renderer, x: number, y: number, size: number, shade: number): void {
  r.circle(x + size * 0.12, y + size * 0.14, size * 0.52, withAlpha(C.night, 0.2));
  for (let ring = 0; ring < 3; ring++) {
    const far = size * (0.56 - ring * 0.17);
    for (let i = 0; i < 9; i++) {
      const angle = (i * 2 * Math.PI) / 9 + ring * 0.35;
      const at = (d: number, turn: number) => [x + Math.cos(angle + turn) * d, y + Math.sin(angle + turn) * d];
      r.poly([x, y, ...at(far * 0.8, -0.36), ...at(far, 0), ...at(far * 0.8, 0.36)], mix(C.fir[(i + ring) % 2], C.night, shade));
    }
  }
  r.circle(x, y, size * 0.12, mix(C.snow, C.night, shade * 0.6));
}

/** Curled up, its nose under its tail; once awake it sits, and its tail beats the snow. */
function drawFox(r: Renderer, x: number, y: number, k: number, won: number | null, time: number, calm: boolean): void {
  const awake = won !== null;
  const hop = awake && !calm ? 9 * Math.abs(Math.sin(won * 6)) : 0;
  const breath = calm ? 1 : 1 + 0.025 * Math.sin(time * 1.6);
  const at = (dx: number, dy: number) => [x + dx * k, y + (dy - hop) * k] as const;
  const ball = (dx: number, dy: number, radius: number, color: Color) => r.circle(...at(dx, dy), radius * k, color);
  const shape = (color: Color, ...points: number[]) => r.poly(points.map((value, i) => at(i % 2 ? 0 : value, i % 2 ? value : 0)[i % 2]), color);
  r.circle(x, y + 8 * k, 34 * k, withAlpha(C.night, 0.24));
  const tail = awake && !calm ? 5 * Math.sin(won * 9) : 0;
  if (awake) {
    for (let i = 0; i < 6; i++) ball(20 + i * 4.5, 20 - i * 6 + tail * i * 0.2, 10 - Math.abs(i - 2.5), i > 3 ? C.white : C.furDark);
    r.rect(...at(-17, -4), 34 * k, 34 * k, C.fur, { radius: 15 * k });
    shape(C.white, -8, 4, 8, 4, 0, 24);
  } else {
    ball(0, 4, 30 * breath, C.fur);
    ball(3, 5, 16, C.furDark);
    for (let i = 0; i < 9; i++) ball(27 * Math.cos(2.7 - i * 0.24), 4 + 25 * Math.sin(2.7 - i * 0.24), 10 - Math.abs(i - 5) * 0.7, i < 3 ? C.white : C.furDark);
  }
  const [hx, hy] = awake ? [0, -16] : [-13, -7];
  for (const side of [-1, 1]) {
    shape(C.dark, hx + side * 17, hy - 21, hx + side * 16, hy - 3, hx + side * 4, hy - 12);
    shape(C.fur, hx + side * 15, hy - 16, hx + side * 15, hy - 3, hx + side * 6, hy - 10);
  }
  shape(C.fur, hx - 17, hy - 6, hx, hy - 14, hx + 17, hy - 6, hx + 5, hy + 13, hx - 5, hy + 13);
  for (const side of [-1, 1]) shape(C.white, hx + side * 17, hy - 5, hx + side * 5, hy + 1, hx + side * 3, hy + 12);
  for (const side of [-1, 1]) {
    if (awake) ball(hx + side * 7, hy - 3, 2.6, C.dark);
    else r.line(...at(hx + side * 10, hy - 3), ...at(hx + side * 4.5, hy - 1.5), 2.2 * k, C.dark);
  }
  ball(hx, hy + 12, 3.2, C.dark);
}

/** Logs, a roof under the snow, and a window where somebody has left a light. */
function drawCabin(r: Renderer, x: number, y: number, k: number, shade: number, snow: Color): void {
  const box = (dx: number, dy: number, wide: number, high: number, color: Color) => r.rect(x + dx * k, y + dy * k, wide * k, high * k, color, { radius: 2 * k });
  if (r.theme.dark) r.circle(x, y + 12 * k, 62 * k, withAlpha(C.warm, 0.12));
  for (let i = 0; i < 5; i++) box(-48, -12 + i * 11, 96, 11, mix(i % 2 ? C.plank[0] : C.log, C.night, shade));
  box(-32, -4, 30, 26, C.trunk);
  box(-29, -1, 24, 20, C.window);
  box(-18.5, -1, 3, 20, C.trunk);
  box(12, -6, 22, 49, mix(C.roof, C.night, shade));
  r.poly([x - 60 * k, y - 10 * k, x, y - 52 * k, x + 60 * k, y - 10 * k], mix(C.roof, C.night, shade));
  for (const side of [-1, 1]) r.poly([x, y - 62 * k, x + side * 66 * k, y - 13 * k, x + side * 50 * k, y - 15 * k, x, y - 44 * k], mix(snow, C.white, 0.45));
}

function ground2d(r: Renderer, { width, middle, stretch, places }: Plan, won: number | null, time: number, { state: { piles } }: Scene): void {
  const { height, reducedMotion: calm } = r;
  const { dark } = r.theme;
  const shade = dark ? 0.55 : 0.12;
  const snow = dark ? C.snowNight : C.snow;
  r.clear(snow);
  for (let i = 0; i < 26; i++) {
    // Whole steps over two primes: no place comes twice before all have come.
    const [x, y] = [((i * 137) % 101) / 101, ((i * 61) % 97) / 97];
    r.circle(x * (width + 40) - 20, y * (height + 280) - 140, 10 + (i % 4) * 5, withAlpha(C.shade, dark ? 0.12 : 0.3));
  }
  const half = 3.5 * PITCH * stretch + 2;
  const beside = middle - half;
  const aside = beside > 60;
  // The planks of the porch go from side to side under the blanket.
  const porch = aside ? Math.min(half + 18, middle) : Math.max(middle, half) + 30;
  r.rect(middle - porch, -24, 2 * porch, BOTTOM + 44, mix(C.trunk, C.night, 0.4), { radius: 4 });
  for (let y = -24, i = 0; y < BOTTOM + 10; y += 23, i++) r.rect(middle - porch, y, 2 * porch, 22, mix(C.plank[i % 2], C.night, shade));
  if (aside) {
    const k = Math.min(beside / 150, 1.5);
    drawCabin(r, beside * 0.45, height * 0.6, k * 0.9, shade, snow);
    const right = width - middle - half;
    drawFir(r, width - right * 0.3, height * 0.68, k * 74, shade);
    drawFox(r, width - right * 0.5, height * 0.42, Math.min(k, right / 80), won, time, calm);
  } else {
    drawCabin(r, 84, -86, 0.8, shade, snow);
    for (const [x, y, size] of [[330, -98, 76], [190, 574, 62], [330, 556, 70]]) drawFir(r, x, y, size, shade);
    // Under the message of the moment.
    drawFox(r, 78, 576, 0.9, won, time, calm);
  }
  r.rect(middle - half + 3, 3, 2 * half, BOTTOM + 1, withAlpha(C.night, 0.35), { radius: 5 });
  r.rect(middle - half, -3, 2 * half, BOTTOM + 3, C.band, { radius: 4 });
  r.rect(middle - half + 3, 0, 2 * half - 6, BOTTOM - 3, C.wool, { radius: 3 });
  for (const y of [BOTTOM - 52, BOTTOM - 34]) r.rect(middle - half + 3, y, 2 * half - 6, 10, C.band);
  for (let i = 0; i < 26; i++) {
    const x = middle - half + 9 + (i * (2 * half - 26)) / 25;
    r.line(x, BOTTOM - 10, x + 8, BOTTOM - 10, 1.6, C.stitch);
  }
  // A shelf for the families, and a lantern around each cell: it is lit as long as a card waits there.
  const shelf = places.filter(({ name }) => name === 'family');
  const [left, right] = [shelf[0].x - 1.5, shelf[3].x + CARD.width + 1.5];
  r.rect(left, 2, right - left, CARD.height + 6, C.slab, { radius: 6 });
  for (const x of [1, 2, 3].map((i) => (shelf[i - 1].x + shelf[i].x + CARD.width) / 2)) r.line(x, 10, x, CARD.height, 1.2, C.trunk);
  places.forEach(({ name, x, y }, i) => {
    if (name !== 'cell') return;
    const lit = piles[i].length > 0;
    const [wide, high, cx] = [CARD.width + 3, CARD.height + 5, x + CARD.width / 2];
    if (lit) for (const far of [17, 11, 5]) r.rect(x - far, y - far, CARD.width + 2 * far, CARD.height + 2 * far, withAlpha(C.warm, 0.2), { radius: 7 + far });
    const metal = lit ? C.lit : C.iron;
    r.poly([cx - 15, y - 2, cx + 15, y - 2, cx + 7, y - 8, cx - 7, y - 8], metal);
    r.rect(x - 1.5, y - 2.5, wide, high, metal, { radius: 8 });
    r.rect(x + 1.5, y + 0.5, wide - 6, high - 6, C.slab, { radius: 6 });
  });
}

export const look: Look = { cloth: C.wool, line: C.stitch, back: { ground: hex(0x1f4d43), line: hex(0xf0d9a8) }, ground2d };
