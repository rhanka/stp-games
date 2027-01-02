import { dim, hex, type Paint, type V } from '../../../../cities/mason';
import type { Site } from '../../../../cities/street';

export const limestone = hex(0xdbccb1), trim = hex(0xf7ebce), shade = hex(0x9b8871),
  slate = hex(0x475467), bronze = hex(0x36615b), gilt = hex(0xf6bb49), recess = hex(0x2a292a);
export const sides = [-1, 1];

/** Preserve the order of the mason's pen, even when a grid spans frames. */
export function stages(site: Site, jobs: (() => void)[]) {
  if (site.defer) site.defer(jobs);
  else for (const job of jobs) job();
}
export const row = (n: number, span: number, draw: (x: number, i: number) => void) => {
  for (let i = 0; i < n; i++) draw(((i + .5) / n - .5) * span, i);
};

// Original linework for repeated motifs. A separate atlas on the landmark
// models, independent of the A/B sheet on the surrounding district.
let atlas: ImageBitmap | undefined;
function ink(canvas: HTMLCanvasElement | OffscreenCanvas) {
  const g = canvas.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    g.save();
    g.translate(i % 4 * 256, Math.floor(i / 4) * 256);
    const rect = (color: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    };
    const ring = (x: number, y: number, r: number, width: number, color: string) => {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    };
    const stone = '#fff8e9', warm = '#d7cbbc', dark = '#343033';
    rect(stone, 0, 0, 256, 256);
    for (let j = 0; j < 16; j++) rect('#eaddcb', 0, 16 * j, 256, 1);
    if (i === 3 || i === 6) {
      ring(128, 128, 62, 116, i === 6 ? '#f2e0a7' : '#34323b');
      for (let j = 0; j < 24; j++) {
        g.save();
        g.translate(128, 128);
        g.rotate(Math.PI * j / 12);
        rect(i === 6 ? dark : warm, -1.8, 22, 3.6, 81);
        if (i === 3) ring(0, 88, 11, 3, stone);
        g.restore();
      }
      for (const r of [18, 53, 104, 115]) ring(128, 128, r, r === 104 ? 7 : 4, i === 6 ? '#956c37' : warm);
    } else if (i === 4) {
      for (let x = 8; x < 256; x += 31) {
        rect('#494446', x, 23, 26, 212);
        rect(warm, x + 6, 30, 15, 193);
        ring(x + 13, 155, 9, 5, stone);
        rect(stone, x, 190, 26, 16);
        rect(stone, x, 45, 26, 18);
      }
      rect('#b9aa90', 0, 18, 256, 7);
    } else if (i === 7) {
      rect('#578384', 0, 0, 256, 256);
      for (let j = 0; j < 8; j++) {
        const x = j * 32, y = Math.sin(j * 7) * 32 + 95;
        rect('#294242', x, y, 28, 183 - y);
        rect('#82a699', x, y, 8, 174 - y);
        ring(x + 13, y - 12, 8, 8, '#83a695');
        rect('#253f3e', x, 180, 12, 48);
        rect('#93aaa4', x, 136, 18, 6);
      }
      rect('#b2ccba', 0, 0, 256, 29);
      rect('#162e2c', 0, 29, 256, 20);
    } else {
      const gothic = i === 2, flat = i === 1;
      for (const d of [0, 7, 15, 22]) {
        g.beginPath();
        g.moveTo(12 + d, 242);
        if (flat) {
          g.lineTo(12 + d, d + 8);
          g.lineTo(244 - d, d + 8);
        } else if (gothic) {
          g.lineTo(12 + d, 81);
          g.quadraticCurveTo(18 + d, 32, 128, 4 + d);
          g.quadraticCurveTo(238 - d, 32, 244 - d, 81);
        } else {
          g.lineTo(12 + d, 96);
          g.bezierCurveTo(12 + d, d - 21, 244 - d, d - 21, 244 - d, 96);
        }
        g.lineTo(244 - d, 242);
        g.fillStyle = [0, 15].includes(d) ? '#ad9a83' : d === 7 ? stone : i === 5 ? '#231f20' : '#313946';
        g.fill();
      }
      if (gothic) {
        for (let k = 79; k < 235; k += 7) rect('#585055', 34, k, 188, 2);
        ring(128, 53, 20, 6, warm);
      }
      if (i !== 5) {
        for (const x of [46, 135]) for (let y = 88; y < 234; y += 38) rect('#62707b', x, y, 73, 33);
        rect(warm, 124, 53, 9, 186);
        rect(warm, 33, 119, 190, 5);
      }
      rect('#9c9082', 5, 242, 246, 7);
      rect(stone, 5, 239, 246, 4);
    }
    g.restore();
  }
}

export async function prepare() {
  if (atlas || typeof OffscreenCanvas !== 'undefined' || typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  ink(canvas);
  atlas = await createImageBitmap(canvas);
}

export function motif({ m }: Site, index: number) {
  if (!atlas && typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(1024, 512);
    ink(canvas);
    atlas = canvas.transferToImageBitmap();
  }
  if (atlas && index === 7) m.tile(atlas, 788, 271, 216, 227);
  else if (atlas) m.tile(atlas, index % 4 * 256 + 2, Math.floor(index / 4) * 256 + 2, 252, 252);
}

/** Local metres, x to the observer's right, z towards the observer.
 * Heights are measured upwards from the monument's own paved level. */
export function frame(site: Site, x: number, y: number, z: number, degrees: number) {
  const { m, detail } = site;
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const at = (u: number, h: number, d = 0): V => [x + u * c - d * s, y + h, z + u * s + d * c];
  const out: V = [-s, 0, c];
  m.base = at(0, 0);
  m.use('stone');
  const box = (paint: Paint, u: number, h: number, d: number, w: number, tall: number, deep: number, faces?: string) =>
    m.box(paint, at(u, h, d), [w, tall, deep], -a, faces);
  const panel = (index: number, u: number, bottom: number, d: number, w: number, h: number, paint = limestone) => {
    m.face(paint, out, at(u - w / 2, bottom, d), at(u + w / 2, bottom, d), at(u + w / 2, bottom + h, d), at(u - w / 2, bottom + h, d));
    motif(site, index);
  };
  const bar = (paint: Paint, x: number, y: number, z: number, u: number, v: number, w: number, width: number) =>
    m.bar(paint, at(x, y, z), at(u, v, w), width);
  const peak = (paint: Paint, u: number, bottom: number, d: number, half: number, rise: number) => {
    m.face(paint, out, at(u - half, bottom, d), at(u + half, bottom, d), at(u, bottom + rise, d));
    if (detail > 1) for (const k of sides) bar(trim, u + half * k, bottom, d, u, bottom + rise, d, .32);
  };
  const roof = (paint: Paint, u: number, bottom: number, d: number, w: number, depth: number, rise: number, ridge = .55, top = .07) => {
    const v = (i: number, k: number, high: boolean) => at(u + i * w * (high ? ridge : 1) / 2, bottom + (high ? rise : 0), d + k * depth * (high ? top : 1) / 2);
    for (const k of sides) {
      m.face(paint, [0, 1, 0], v(-1, k, false), v(1, k, false), v(1, k, true), v(-1, k, true));
      m.face(dim(paint, .89), [0, 1, 0], v(k, -1, false), v(k, 1, false), v(k, 1, true), v(k, -1, true));
    }
    m.face(paint, [0, 1, 0], v(-1, -1, true), v(-1, 1, true), v(1, 1, true), v(1, -1, true));
  };
  return { at, box, bar, panel, peak, roof, out };
}
