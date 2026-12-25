import type { Color, Renderer } from '../gl/types';
import type { Mesh } from './shapes';

/** The front faces of a model in a flat picture. No GL context, including for small choice icons. */
export function plate(r: Renderer, x: number, y: number, scale: number, yaw: number, pitch: number) {
  const faces: { points: number[]; color: Color; depth: number }[] = [];
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(pitch),
    s = Math.sin(pitch);
  return {
    mesh({ vertices, indices, centre, size }: Mesh, color: Color, dx = 0, dy = 0, dz = 0, sx = 1, sy = 1, sz = 1) {
      for (let i = 0; i < indices.length; i += 3) {
        const points = [];
        let depth = 0;
        for (let k = i; k < i + 3; k++) {
          const v = indices[k] * 6;
          const u = (vertices[v] * size[0] + centre[0]) * sx + dx;
          const h = (vertices[v + 1] * size[1] + centre[1]) * sy + dy;
          const w = (vertices[v + 2] * size[2] + centre[2]) * sz + dz;
          const z = a * w - b * u;
          points.push(x + scale * (a * u + b * w), y + scale * (s * z - c * h));
          depth += c * z + s * h;
        }
        const [l, t, m, u, n, v] = points;
        if ((m - l) * (v - t) >= (n - l) * (u - t)) continue;
        const top = vertices[indices[i] * 6 + 4];
        const light = 0.79 + 0.21 * top;
        faces.push({ points, color: [color[0] * light, color[1] * light, color[2] * light, 1], depth });
      }
    },
    draw() {
      faces.sort((a, b) => a.depth - b.depth);
      for (const face of faces) r.poly(face.points, face.color);
    },
  };
}
