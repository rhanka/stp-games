import type { Color, Renderer } from '../../gl/types';
import { RIDERS, type RiderId } from './riders';

const rgb = (hex: number, a = 1): Color => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, a];

/** The flat picture behind the painted box: a rider over the void, between two peaks like horns. In a square of 360. */
const outfits: Record<RiderId, readonly [number, number, number]> = {
  sacha: [0xe62e62, 0x3a2a6e, 0xffc53d], tonnerre: [0x16734f, 0x203b59, 0xf5a72c],
  plume: [0x2aaeb2, 0x872e5b, 0xf66bb0], banquise: [0x55abe2, 0x264a82, 0xd6e9ff],
  tuba: [0xe76a92, 0x7db82d, 0xe9dc48],
};

export function coverPicture(r: Renderer, rider: RiderId = 'sacha') {
  const [coat, trousers, trim] = outfits[rider].map((color) => rgb(color));
  const shape = (hex: number, ...points: number[]) => r.poly(points.map((v, i) => (i % 2 ? v + 130 : v)), rgb(hex));
  r.clear(rgb(0x3b2a86));
  r.rect(0, 130, 390, 220, rgb(0xa8558c));
  r.circle(275, 175, 26, rgb(0xffe3d4));
  // The two peaks, lit from the left.
  shape(0xe79a72, 30, 260, 92, 60, 118, 20, 150, 260); shape(0x6a4a86, 118, 20, 205, 260, 150, 260);
  shape(0xe79a72, 262, 260, 318, 50, 322, 90, 340, 260); shape(0x6a4a86, 318, 50, 390, 200, 390, 260, 340, 260);
  for (const [x, y, size] of [[40, 372, 60], [150, 384, 70], [270, 376, 74], [370, 380, 56]]) r.circle(x, y, size, rgb(0xe9d6f6));
  shape(0xf6e9fb, 0, 250, 150, 285, 260, 285, 390, 236, 390, 360, 0, 360);
  shape(0x25b4dc, 0, 318, 390, 300, 390, 420, 0, 420);
  // The rider, arms and board wide.
  r.line(190, 290, 158, 322, 13, coat); r.line(206, 290, 240, 320, 13, coat);
  r.rect(180, 272, 36, 56, coat, { radius: 14 });
  r.line(190, 322, 172, 372, 17, trousers); r.line(206, 322, 224, 372, 17, trousers);
  if (RIDERS[rider].craft === 'skis') {
    r.line(135, 380, 203, 369, 7, trim);
    r.line(185, 387, 261, 375, 7, trim);
  } else r.line(146, 382, 250, 376, 10, trim);
  r.circle(198, 256, 18, rgb(0xa9694c)); r.rect(180, 234, 36, 20, trousers, { radius: 9 }); r.rect(182, 250, 32, 9, trim, { radius: 4 });
  r.line(212, 276, 286, 262, 11, trim);
}
