import { describe, expect, it } from 'vitest';
import { ART_SCALE, type Ink, type Mark, marksOf, outline, type Point2 } from './art';
import { type Kind, SETS } from './tiles';

const ALL_KINDS = [...new Set<Kind>([...SETS.images, ...SETS.familles])];

const INK_GREY: Readonly<Record<Ink, number>> = {
  blue: 52,
  orange: 96,
  red: 66,
  teal: 72,
  green: 62,
  gold: 138,
  purple: 58,
  pink: 84,
  brown: 54,
  ink: 28,
  pale: 238,
  dot: 24,
  face: 255,
};

const cross = (a: Point2, b: Point2, c: Point2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function signedArea(poly: readonly Point2[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum / 2;
}

function assertConvexCcw(poly: readonly Point2[], label: string): void {
  expect(poly.length, label).toBeGreaterThanOrEqual(3);
  for (const [x, y] of poly) {
    expect(Number.isFinite(x) && Number.isFinite(y), `${label} finite`).toBe(true);
  }
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const c = poly[(i + 2) % poly.length]!;
    expect(cross(a, b, c), `${label} corner ${i}`).toBeGreaterThan(0);
  }
  expect(signedArea(poly), `${label} area`).toBeGreaterThan(0);
}

function insideConvex(poly: readonly Point2[], x: number, y: number): boolean {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < -1e-9) return false;
  }
  return true;
}

function paintGrey(kind: Kind, width = 34, height = 44): Uint8Array {
  const buf = new Uint8Array(width * height).fill(255);
  const half = (width / 2) * ART_SCALE;
  for (const mark of marksOf(kind)) {
    const shade = INK_GREY[mark.ink];
    for (const poly of outline(mark, 12)) {
      let minX = width;
      let maxX = -1;
      let minY = height;
      let maxY = -1;
      for (const [px, py] of poly) {
        const sx = width / 2 + px * half;
        const sy = height / 2 + py * half;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }
      const x0 = Math.max(0, Math.floor(minX));
      const x1 = Math.min(width - 1, Math.ceil(maxX));
      const y0 = Math.max(0, Math.floor(minY));
      const y1 = Math.min(height - 1, Math.ceil(maxY));
      for (let row = y0; row <= y1; row++) {
        const ay = (row + 0.5 - height / 2) / half;
        for (let col = x0; col <= x1; col++) {
          const ax = (col + 0.5 - width / 2) / half;
          if (insideConvex(poly, ax, ay)) buf[row * width + col] = shade;
        }
      }
    }
  }
  return buf;
}

function greyIoU(a: Uint8Array, b: Uint8Array): number {
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < a.length; i++) {
    const wa = 1 - a[i]! / 255;
    const wb = 1 - b[i]! / 255;
    lo += wa < wb ? wa : wb;
    hi += wa > wb ? wa : wb;
  }
  return hi === 0 ? 0 : lo / hi;
}

describe('mahjong tile drawings', () => {
  it('defines all 55 unique kinds across both sets', () => {
    expect(ALL_KINDS.length).toBe(55);
  });

  it('gives every drawing three depths, at least two inks, and depth-sorted cached marks', () => {
    for (const kind of ALL_KINDS) {
      const marks = marksOf(kind);
      expect(marksOf(kind), kind).toBe(marks);
      const depths = new Set(marks.map((m) => m.d));
      expect([...depths].sort(), `${kind} depths`).toEqual([0, 1, 2]);
      const inks = new Set(marks.map((m) => m.ink).filter((i) => i !== 'face'));
      expect(inks.size, `${kind} inks`).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < marks.length; i++) {
        expect(marks[i]!.d, `${kind} sorted ${i}`).toBeGreaterThanOrEqual(marks[i - 1]!.d);
      }
    }
  });

  it('keeps every polygon inside the bed and strictly convex CCW', () => {
    for (const sides of [8, 12]) {
      for (const kind of ALL_KINDS) {
        marksOf(kind).forEach((mark, mi) => {
          const polys = outline(mark, sides);
          expect(polys.length, `${kind}#${mi}`).toBeGreaterThan(0);
          polys.forEach((poly, pi) => {
            assertConvexCcw(poly, `${kind}#${mi}.${pi}@${sides}`);
            for (const [x, y] of poly) {
              expect(Math.abs(x), `${kind}#${mi} x`).toBeLessThanOrEqual(1);
              expect(Math.abs(y), `${kind}#${mi} y`).toBeLessThanOrEqual(1.28);
            }
          });
        });
      }
    }
  });

  it('keeps edge-case marks convex in outline()', () => {
    const samples: readonly Mark[] = [
      { shape: 'disc', x: 0, y: 0, r: 0.4, ink: 'ink', d: 0 },
      { shape: 'ring', x: 0, y: 0, r: 0.5, w: 0.2, ink: 'blue', d: 1 },
      { shape: 'bar', x: 0, y: 0, w: 0.6, h: 0.2, ink: 'red', d: 1, turn: 0.4, radius: 0 },
      { shape: 'bar', x: 0, y: 0, w: 0.4, h: 0.4, ink: 'red', d: 1, turn: 0, radius: 0.2 },
      { shape: 'tip', x: 0, y: 0, w: 0.5, h: 0.6, ink: 'green', d: 1, turn: -0.7 },
      { shape: 'petal', x: 0, y: 0, w: 0.4, h: 0.8, ink: 'pink', d: 1, turn: 0.3, pinch: -0.32 },
      { shape: 'petal', x: 0, y: 0, w: 0.4, h: 0.8, ink: 'pink', d: 1, turn: 0, pinch: 0.32 },
      { shape: 'arc', x: 0, y: 0, rx: 0.28, ry: 0.1, from: -1.35, to: 1.35, w: 0.12, ink: 'red', d: 1, cap: 'round' },
      { shape: 'arc', x: 0, y: 0, rx: 0.5, ry: 0.6, from: 0.4, to: -2.6, w: 0.2, ink: 'purple', d: 1, cap: 'taper' },
      { shape: 'arc', x: 0, y: 0, rx: 0.3, ry: 0.3, from: -Math.PI, to: Math.PI, w: 0.15, ink: 'teal', d: 1, cap: 'flat' },
      { shape: 'taper', x1: -0.4, y1: -0.2, x2: 0.4, y2: 0.3, w1: 0.2, w2: 0.05, ink: 'gold', d: 2 },
    ];
    for (const sides of [8, 12]) {
      samples.forEach((mark, i) => {
        const polys = outline(mark, sides);
        expect(polys.length, `sample#${i}`).toBeGreaterThan(0);
        polys.forEach((poly, pi) => assertConvexCcw(poly, `sample#${i}.${pi}@${sides}`));
      });
    }
  });

  it('keeps all 55 greyscale faces at 34 x 44 px distinct (IoU <= 0.78)', () => {
    const images = ALL_KINDS.map((kind) => paintGrey(kind, 34, 44));
    let worst = 0;
    let pair = '';
    for (let i = 0; i < images.length; i++) {
      for (let j = i + 1; j < images.length; j++) {
        const iou = greyIoU(images[i]!, images[j]!);
        if (iou > worst) {
          worst = iou;
          pair = `${ALL_KINDS[i]} vs ${ALL_KINDS[j]}`;
        }
        expect(iou, `${ALL_KINDS[i]} vs ${ALL_KINDS[j]}`).toBeLessThanOrEqual(0.78);
      }
    }
    expect(worst, pair).toBeLessThanOrEqual(0.78);
  });

  it('keeps nombre-3 and nombre-5 clearly distinct at phone size (34 x 44 px)', () => {
    const iou = greyIoU(paintGrey('nombre-3', 34, 44), paintGrey('nombre-5', 34, 44));
    expect(iou, `nombre-3 vs nombre-5 (${iou.toFixed(3)})`).toBeLessThanOrEqual(0.72);
  });
});
