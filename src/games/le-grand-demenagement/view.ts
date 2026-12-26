/** Moving day on warm oak planks: a dark felt moving blanket, kraft cardboard pads, and terracotta packing straps. */
import { hex, mix, withAlpha } from '../../gl/color';
import type { Renderer } from '../../gl/types';
import type { Mark } from '../../patience/figures';
import { BOTTOM, CARD, PITCH, type Plan } from '../../patience/table';
import type { Look } from '../../patience/view';

export const C = {
  plank: [hex(0xc99c6d), hex(0xbc8e5f)], plankDark: [hex(0x6e4f38), hex(0x5f432f)],
  seam: hex(0x473020), blanket: hex(0x5c3a24), border: hex(0x452a19),
  cardboard: hex(0xcfa16e), cardboardShade: hex(0xb0804f),
  strap: hex(0x8f3216), strapLight: hex(0xb34320),
  tape: hex(0xede0c4), buckle: hex(0xd4a24c), stitch: hex(0xf2d9a6),
} as const;

const SEAM = withAlpha(C.seam, 0.3);

/** A small crown mark showing that an empty column waits for a king. */
export const drawCrown: Mark = (pen, cx, cy, color) => {
  pen.poly([cx - 10, cy + 4, cx + 10, cy + 4, cx + 10, cy + 9, cx - 10, cy + 9], color);
  for (const dx of [-6.5, 0, 6.5]) pen.poly([cx + dx - 3.5, cy + 4, cx + dx + 3.5, cy + 4, cx + dx, cy - 8], color);
};

function drawCrate(r: Renderer, x: number, y: number, w: number, h: number, closed: boolean, shade: number): void {
  const base = mix(C.cardboard, C.seam, shade);
  const edge = mix(C.cardboardShade, C.seam, shade);
  r.rect(x + 4, y + 5, w, h, withAlpha(C.seam, 0.28), { radius: 4 });
  r.rect(x, y, w, h, edge, { radius: 4 });
  r.rect(x + 3, y + 3, w - 6, h - 6, base, { radius: 3 });
  if (closed) {
    r.line(x + 3, y + h / 2, x + w - 3, y + h / 2, 2, edge);
    r.rect(x + 4, y + h / 2 - 5, w - 8, 10, C.tape, { radius: 1 });
    for (const dx of [w * 0.24, w * 0.76]) {
      r.rect(x + dx - 4, y, 8, h, C.strap);
      r.rect(x + dx - 5.5, y + h / 2 - 4, 11, 8, C.buckle, { radius: 1.5 });
    }
  } else {
    r.rect(x + 10, y + 10, w - 20, h - 20, edge, { radius: 2 });
    r.line(x + 10, y + 10, x + 22, y + 22, 1.4, C.seam);
    r.line(x + w - 10, y + 10, x + w - 22, y + 22, 1.4, C.seam);
  }
}

function ground2d(r: Renderer, { width, middle, stretch, places }: Plan, won: number | null): void {
  const { height } = r;
  const { dark } = r.theme;
  const planks = dark ? C.plankDark : C.plank;
  const shade = dark ? 0.35 : 0;
  r.clear(planks[0]);
  for (let y = -160, i = 0; y < height + 160; y += 28, i++) {
    r.rect(-24, y, width + 48, 27, planks[i % 2]);
    r.line(-24, y + 27, width + 24, y + 27, 1, SEAM);
  }
  const half = 3.5 * PITCH * stretch + 4;
  const beside = middle - half;
  const closed = won !== null;
  if (beside > 72) {
    drawCrate(r, beside * 0.2, 66, Math.min(82, beside * 0.65), 74, closed, shade);
    drawCrate(r, width - beside * 0.8, height - 150, Math.min(78, beside * 0.62), 68, true, shade);
  } else {
    drawCrate(r, 24, -84, 78, 60, closed, shade);
    drawCrate(r, 260, -82, 72, 56, true, shade);
  }
  // Moving blanket with stitched border and two terracotta straps along the bottom.
  r.rect(middle - half + 4, 4, 2 * half, BOTTOM + 1, withAlpha(C.seam, 0.32), { radius: 6 });
  r.rect(middle - half, -2, 2 * half, BOTTOM + 2, C.border, { radius: 5 });
  r.rect(middle - half + 3, 1, 2 * half - 6, BOTTOM - 4, C.blanket, { radius: 4 });
  for (const y of [BOTTOM - 46, BOTTOM - 26]) r.rect(middle - half + 3, y, 2 * half - 6, 9, C.strap);
  for (let i = 0; i < 24; i++) {
    const x = middle - half + 10 + (i * (2 * half - 28)) / 23;
    r.line(x, BOTTOM - 9, x + 7, BOTTOM - 9, 1.5, C.stitch);
  }
  // Raised kraft cardboard pads under the four suit families.
  for (const { name, x, y } of places) {
    if (name !== 'family') continue;
    r.rect(x - 1.5, y - 1.5, CARD.width + 3, CARD.height + 3, C.cardboardShade, { radius: 7 });
    r.rect(x + 0.5, y + 0.5, CARD.width - 1, CARD.height - 1, C.cardboard, { radius: 6 });
  }
}

export const look: Look = {
  cloth: C.blanket,
  line: C.stitch,
  back: { ground: C.strap, line: C.stitch },
  ground2d,
};
