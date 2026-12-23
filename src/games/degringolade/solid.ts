/** Flat faces put together: walls, roads, bodies of folded metal. All the faces of one paint are one mesh, so a whole street is one model. */
import type { Color } from '../../gl/types';
import type { Material } from '../../gl3d/materials';
import type { Mesh } from '../../gl3d/shapes';
import { soup } from '../../gl3d/surfaces';
import type { Renderer3D, Vec3 } from '../../gl3d/types';

export interface Paint { readonly color: Color; readonly material: Material; /** Light that it gives by itself. */ readonly glow: number }
export const hex = (code: number, alpha = 1): Color => [(code >> 16) / 255, ((code >> 8) & 255) / 255, (code & 255) / 255, alpha];
export const paint = (code: number, material: Material = 'matte', glow = 0): Paint => ({ color: hex(code), material, glow });

interface Layer { points: number[]; normals: number[]; indices: number[]; mesh: Mesh | null }

export class Solid {
  private readonly layers = new Map<Paint, Layer>();
  triangles = 0;

  /** A flat face, its corners in order. Its light side is the one that `inside` is behind. */
  face(paint: Paint, inside: Vec3, ...corners: Vec3[]): void {
    let layer = this.layers.get(paint);
    if (!layer) this.layers.set(paint, (layer = { points: [], normals: [], indices: [], mesh: null }));
    const [a, b, c] = corners;
    const last = corners[corners.length - 1];
    const [ux, uy, uz, vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2], last[0] - b[0], last[1] - b[1], last[2] - b[2]];
    let [x, y, z] = corners.length === 3
      ? [(b[1] - a[1]) * uz - (b[2] - a[2]) * uy, (b[2] - a[2]) * ux - (b[0] - a[0]) * uz, (b[0] - a[0]) * uy - (b[1] - a[1]) * ux]
      : [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const far = Math.hypot(x, y, z);
    if (far < 1e-9) return;
    const flip = x * (a[0] - inside[0]) + y * (a[1] - inside[1]) + z * (a[2] - inside[2]) < 0 ? -1 : 1;
    [x, y, z] = [(x / far) * flip, (y / far) * flip, (z / far) * flip];
    const first = layer.points.length / 3;
    for (const corner of corners) {
      layer.points.push(corner[0], corner[1], corner[2]);
      layer.normals.push(x, y, z);
    }
    for (let i = 2; i < corners.length; i++) {
      if (flip > 0) layer.indices.push(first, first + i - 1, first + i);
      else layer.indices.push(first, first + i, first + i - 1);
      this.triangles++;
    }
  }

  /** Between two outlines of as many points, one after the other along a line, with their ends. For what bulges everywhere. */
  loft(paint: Paint, rings: readonly (readonly Vec3[])[], ends = true): void {
    const middle = (ring: readonly Vec3[]): Vec3 => [0, 1, 2].map((axis) => ring.reduce((sum, p) => sum + p[axis], 0) / ring.length) as unknown as Vec3;
    for (let i = 1; i < rings.length; i++) {
      const [low, high] = [rings[i - 1], rings[i]];
      const inside = middle([...low, ...high]);
      for (let j = 0; j < low.length; j++) {
        const k = (j + 1) % low.length;
        this.face(paint, inside, low[j], low[k], high[k], high[j]);
      }
    }
    if (!ends) return;
    const inside = middle(rings.flat());
    this.face(paint, inside, ...rings[0]);
    this.face(paint, inside, ...rings[rings.length - 1]);
  }

  /** From a low corner to a high one. */
  box(paint: Paint, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3): void {
    this.loft(paint, [z0, z1].map((z): Vec3[] => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]));
  }

  /** `alpha`: how much of it hides what is behind. */
  draw(r3: Renderer3D, alpha = 1): void {
    for (const [{ color, material, glow }, layer] of this.layers) {
      const { mesh } = (layer.mesh ??= soup(layer.points, layer.normals, layer.indices), layer);
      if (!mesh) continue;
      layer.points.length = layer.normals.length = layer.indices.length = 0;
      r3.push();
      r3.material(material);
      r3.glow(glow);
      r3.mesh(mesh, 0, 0, 0, alpha < 1 ? [color[0], color[1], color[2], alpha] : color);
      r3.pop();
    }
  }
}
