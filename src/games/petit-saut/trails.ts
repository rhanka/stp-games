/** What a hero leaves behind when it hops: small shapes, told apart by their outline as well as by their two colours. */
import type { Color, Renderer } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { readPaint } from './art/model';
import type { TrailId } from './path';

export type TrailShape = 'flat' | 'ball' | 'leaf' | 'flake' | 'bit' | 'note' | 'feather' | 'star';

interface Trail {
  shape: TrailShape;
  colors: readonly [Color, Color];
}

const pair = (a: number, b: number): readonly [Color, Color] => [readPaint([{ a }], 'a'), readPaint([{ b }], 'b')];

export const TRAILS: Readonly<Record<TrailId, Trail>> = {
  petales: { shape: 'flat', colors: pair(0xff9fc0, 0xffe0ea) },
  bulles: { shape: 'ball', colors: pair(0xbfeaff, 0xf2fcff) },
  feuilles: { shape: 'leaf', colors: pair(0xe8883a, 0xf4c04a) },
  flocons: { shape: 'flake', colors: pair(0xffffff, 0xcfe4ff) },
  confettis: { shape: 'bit', colors: pair(0xff6b6b, 0x4fc3c8) },
  notes: { shape: 'note', colors: pair(0x4a4e8c, 0x9b6bd6) },
  plumes: { shape: 'feather', colors: pair(0xfff6e6, 0xa8c8ee) },
  etoiles: { shape: 'star', colors: pair(0xffdf5a, 0xfff6c4) },
};

/** Draws one of them, `size` metres wide at most; `turn` goes on with its age. `dark` shows the shape of a trail that is not open yet. */
export function drawTrail3D(r3: Renderer3D, id: TrailId, odd: boolean, x: number, y: number, z: number, size: number, turn: number, dark: Color | null = null): void {
  const { shape, colors } = TRAILS[id];
  const color = dark ?? colors[odd ? 1 : 0];
  r3.push();
  r3.translate(x, y, z);
  if (shape === 'ball') {
    // A disc turned to the eye: a third of the triangles of a sphere, and the same at ten pixels.
    r3.rotateX(1);
    r3.cylinder(0, 0, 0, size * 0.55, 0.02, color);
    r3.box(-size * 0.18, 0.015, -size * 0.18, size * 0.24, 0.02, size * 0.24, dark ?? colors[1 - (odd ? 1 : 0)]);
    r3.pop();
    return;
  }
  r3.rotateX(-0.8);
  r3.rotateZ(shape === 'note' ? Math.sin(turn) * 0.3 : turn);
  if (shape === 'flat') r3.box(0, 0, 0, size * 0.9, size * 0.6, 0.02, color);
  else if (shape === 'leaf') {
    r3.box(0, 0, 0, size * 1.1, size * 0.55, 0.02, color);
    r3.box(size * 0.7, 0, 0, size * 0.5, size * 0.14, 0.02, color);
  } else if (shape === 'bit') {
    r3.rotateX(turn * 2);
    r3.box(0, 0, 0, size * 0.65, size * 0.65, 0.02, color);
  } else if (shape === 'feather') {
    r3.box(0, 0, 0, size * 1.6, size * 0.4, 0.02, color);
    r3.box(-size * 0.2, 0, 0.012, size * 1.5, size * 0.1, 0.02, dark ?? colors[odd ? 0 : 1]);
  } else if (shape === 'note') {
    r3.box(-size * 0.2, -size * 0.45, 0, size * 0.6, size * 0.45, 0.04, color);
    r3.box(size * 0.08, size * 0.15, 0, size * 0.14, size * 1.2, 0.04, color);
    r3.box(size * 0.3, size * 0.62, 0, size * 0.5, size * 0.25, 0.04, color);
  } else {
    r3.box(0, 0, 0, size * 1.6, size * 0.3, 0.03, color);
    r3.box(0, 0, 0, size * 0.3, size * 1.6, 0.03, color);
    if (shape === 'flake') {
      r3.rotateZ(Math.PI / 4);
      r3.box(0, 0, 0, size * 1.2, size * 0.2, 0.03, color);
      r3.box(0, 0, 0, size * 0.2, size * 1.2, 0.03, color);
    }
  }
  r3.pop();
}

const turned = { rotation: 0 };
const ring = { stroke: 1.5 };

/** The same shapes in the flat view, `size` units wide at most. */
export function drawTrail(r: Renderer, id: TrailId, odd: boolean, x: number, y: number, size: number, turn: number, dark: Color | null = null): void {
  const { shape, colors } = TRAILS[id];
  const color = dark ?? colors[odd ? 1 : 0];
  turned.rotation = turn;
  if (shape === 'ball') {
    r.circle(x, y, size * 0.6, color);
    r.circle(x, y, size * 0.6, dark ?? colors[odd ? 0 : 1], ring);
  } else if (shape === 'note') {
    r.circle(x - size * 0.2, y + size * 0.5, size * 0.35, color);
    r.rect(x + size * 0.02, y - size * 0.7, size * 0.18, size * 1.2, color);
    r.rect(x + size * 0.02, y - size * 0.7, size * 0.6, size * 0.28, color);
  } else if (shape === 'star' || shape === 'flake') {
    r.rect(x - size * 0.8, y - size * 0.15, size * 1.6, size * 0.3, color, turned);
    r.rect(x - size * 0.15, y - size * 0.8, size * 0.3, size * 1.6, color, turned);
    if (shape === 'star') return;
    turned.rotation = turn + Math.PI / 4;
    r.rect(x - size * 0.6, y - size * 0.1, size * 1.2, size * 0.2, color, turned);
    r.rect(x - size * 0.1, y - size * 0.6, size * 0.2, size * 1.2, color, turned);
  } else {
    const wide = shape === 'feather' ? 1.6 : shape === 'bit' ? 0.7 : 1.1;
    const tall = shape === 'feather' ? 0.4 : shape === 'bit' ? 0.7 : 0.55;
    r.rect(x - (size * wide) / 2, y - (size * tall) / 2, size * wide, size * tall, color, turned);
  }
}
