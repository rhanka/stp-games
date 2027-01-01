import type { Color, Renderer } from '../../gl/types';

const rgb = (hex: number, a = 1): Color => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, a];

/** The flat picture behind the painted box: a rider over the void, between two peaks like horns. In a square of 360. */
export function coverPicture(r: Renderer) {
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
  r.line(190, 290, 158, 322, 13, rgb(0xe62e62)); r.line(206, 290, 240, 320, 13, rgb(0xe62e62));
  r.rect(180, 272, 36, 56, rgb(0xe62e62), { radius: 14 });
  r.line(190, 322, 172, 372, 17, rgb(0x3a2a6e)); r.line(206, 322, 224, 372, 17, rgb(0x3a2a6e));
  r.line(146, 382, 250, 376, 10, rgb(0xffc53d));
  r.circle(198, 256, 18, rgb(0xa9694c)); r.rect(180, 234, 36, 20, rgb(0x5b1f5e), { radius: 9 }); r.rect(182, 250, 32, 9, rgb(0xffc53d), { radius: 4 });
  r.line(212, 276, 286, 262, 11, rgb(0xffc53d));
}
