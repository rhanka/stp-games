import { expect, it } from 'vitest';
import { darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { INSTANCE_FLOATS } from '../../gl3d/scene';
import { createRecordingRenderer3D, meshOf } from '../../gl3d/testing';
import { finish, PAINTS } from './paint';
import type { Mesh } from '../../gl3d/shapes';
import { drawCar, driverMesh, SHAPES, vehicle } from './vehicles';

it('keeps the six marks readable in both lights', () => {
  for (const theme of [testTheme, darkTestTheme])
    for (const paint of PAINTS) {
      const { body, trim } = finish(theme, paint);
      expect(contrast(body, trim)).toBeGreaterThanOrEqual(3);
    }
});

it('fits the five silhouettes on the stand, sharing the wheel meshes across the grid', () => {
  const scene = createRecordingRenderer3D();
  const camera = createPerspectiveCamera(scene, { distance: 8 });
  for (const id of SHAPES) {
    scene.record({
      render3d(r) {
        r.begin(camera);
        drawCar(r, id, finish(r.theme, 'vert'));
      },
    });
    expect(scene.stats().triangles).toBeGreaterThan(1800);
    expect(scene.stats().triangles).toBeLessThanOrEqual(3000);
    for (const piece of scene.shapes()) {
      const mesh = meshOf(piece)!;
      expect(mesh.vertices.every(Number.isFinite)).toBe(true);
      expect(Math.max(...mesh.indices) * 6 + 6).toBe(mesh.vertices.length);
    }
  }
  scene.record({
    render3d(r) {
      r.begin(camera);
      SHAPES.forEach((id, i) => drawCar(r, id, finish(r.theme, PAINTS[i])));
    },
  });
  expect(scene.stats().drawCalls).toBeLessThanOrEqual(31);
});

it('builds one shared driver within 240 triangles with closed outward faces', () => {
  const { torso, head } = driverMesh();
  expect(driverMesh()).toBe(driverMesh());
  const parts = [...torso, ...head];
  expect(new Set(parts.map(([role]) => role))).toEqual(new Set(['body', 'trim', 'dark']));

  let triangles = 0;
  for (const [, mesh] of parts) {
    expect(mesh.indices.length % 3).toBe(0);
    triangles += mesh.indices.length / 3;
    const point = (index: number) => [0, 1, 2].map((a) => mesh.centre[a] + mesh.vertices[index * 6 + a] * mesh.size[a]);
    const key = (p: number[]) => p.map((v) => v.toFixed(5)).join(',');
    const faces: number[][][] = [];
    const directed = new Map<string, number>();
    const byVertex = new Map<string, number[]>();

    for (let t = 0; t < mesh.indices.length; t += 3) {
      const ring = [mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2]];
      const [a, b, c] = ring.map(point);
      const ab = b.map((v, i) => v - a[i]);
      const ac = c.map((v, i) => v - a[i]);
      const cross = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      expect(Math.hypot(...cross)).toBeGreaterThan(2e-5);
      for (const idx of ring) {
        const normal = [0, 1, 2].map((axis) => mesh.vertices[idx * 6 + 3 + axis]);
        expect(Math.hypot(...normal)).toBeCloseTo(1, 5);
        const metricNormal = normal.map((n, axis) => n / mesh.size[axis]);
        expect(metricNormal[0] * cross[0] + metricNormal[1] * cross[1] + metricNormal[2] * cross[2]).toBeGreaterThan(0);
      }
      const f = faces.push([a, b, c]) - 1;
      const keys = [a, b, c].map(key);
      for (let e = 0; e < 3; e++) {
        const u = keys[e];
        const v = keys[(e + 1) % 3];
        directed.set(`${u}>${v}`, (directed.get(`${u}>${v}`) ?? 0) + 1);
        let list = byVertex.get(u);
        if (!list) byVertex.set(u, (list = []));
        list.push(f);
      }
    }
    for (const [edge, count] of directed) {
      const [u, v] = edge.split('>');
      expect(directed.get(`${v}>${u}`)).toBe(count);
    }
    const seen = new Set<number>();
    for (let start = 0; start < faces.length; start++) {
      if (seen.has(start)) continue;
      const queue = [start];
      seen.add(start);
      let volume6 = 0;
      while (queue.length > 0) {
        const f = queue.pop()!;
        const [a, b, c] = faces[f];
        volume6 += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
        for (const p of [a, b, c])
          for (const next of byVertex.get(key(p)) ?? [])
            if (!seen.has(next)) {
              seen.add(next);
              queue.push(next);
            }
      }
      expect(volume6 / 6).toBeGreaterThan(1e-5);
    }
  }
  expect(triangles).toBeGreaterThanOrEqual(180);
  expect(triangles).toBeLessThanOrEqual(240);
});

it('seats the driver above the headrest line and clear of every part in all five open shapes', () => {
  const recordedTris = (scene: ReturnType<typeof createRecordingRenderer3D>, filter: (mesh: Mesh) => boolean) => {
    const out: number[][][] = [];
    for (const { mesh, count, data } of scene.batches) {
      if (!mesh || !filter(mesh)) continue;
      for (let i = 0; i < count; i++) {
        const m = data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS);
        for (let t = 0; t < mesh.indices.length; t += 3) {
          out.push(
            [mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2]].map((idx) => {
              const vx = mesh.vertices[idx * 6] * mesh.size[0];
              const vy = mesh.vertices[idx * 6 + 1] * mesh.size[1];
              const vz = mesh.vertices[idx * 6 + 2] * mesh.size[2];
              return [
                m[0] * vx + m[1] * vy + m[2] * vz + m[3],
                m[4] * vx + m[5] * vy + m[6] * vz + m[7],
                m[8] * vx + m[9] * vy + m[10] * vz + m[11],
              ];
            }),
          );
        }
      }
    }
    return out;
  };
  const hits = (p0: number[], p1: number[], [a, b, c]: number[][]) => {
    const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-9) return false;
    const f = 1 / det;
    const s = [p0[0] - a[0], p0[1] - a[1], p0[2] - a[2]];
    const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
    if (u < 0 || u > 1) return false;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
    if (v < 0 || u + v > 1) return false;
    const t = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
    return t > 1e-5 && t < 1 - 1e-5;
  };
  const boxOf = (tri: number[][]) => [0, 1, 2].map((a) => [Math.min(tri[0][a], tri[1][a], tri[2][a]), Math.max(tri[0][a], tri[1][a], tri[2][a])]);

  const { torso, head } = driverMesh();
  const headMeshes = new Set(head.map(([, mesh]) => mesh));
  const driverMeshes = new Set([...torso, ...head].map(([, mesh]) => mesh));
  const scene = createRecordingRenderer3D();
  const camera = createPerspectiveCamera(scene, { distance: 8 });

  for (const id of SHAPES) {
    const { spec } = vehicle(id);
    if (spec.closed) continue;
    const empty = scene.record({
      render3d(r) {
        r.begin(camera);
        drawCar(r, id, finish(r.theme, 'rouge'));
      },
    }).stats().triangles;

    for (const steer of [-1, 0, 1]) {
      scene.record({
        render3d(r) {
          r.begin(camera);
          drawCar(r, id, finish(r.theme, 'rouge'), 0, steer, false, true);
        },
      });
      if (steer === 0) {
        const occupied = scene.stats().triangles;
        expect(occupied - empty).toBeGreaterThanOrEqual(180);
        expect(occupied - empty).toBeLessThanOrEqual(240);
      }
      const carTris = recordedTris(scene, (mesh) => !driverMeshes.has(mesh));
      const carBoxes = carTris.map(boxOf);
      const headTris = recordedTris(scene, (mesh) => headMeshes.has(mesh));
      const driverTris = recordedTris(scene, (mesh) => driverMeshes.has(mesh));
      const helmetTop = Math.max(...headTris.flat().map((p) => p[1]));
      const driverLow = Math.min(...driverTris.flat().map((p) => p[1]));
      expect(driverLow).toBeGreaterThan(spec.seatY);
      expect(helmetTop).toBeGreaterThan(spec.seatY + spec.back + 0.05);

      let crossings = 0;
      for (const dt of driverTris) {
        const db = boxOf(dt);
        for (let c = 0; c < carTris.length; c++) {
          const cb = carBoxes[c];
          if (db[0][1] < cb[0][0] || db[0][0] > cb[0][1] || db[1][1] < cb[1][0] || db[1][0] > cb[1][1] || db[2][1] < cb[2][0] || db[2][0] > cb[2][1])
            continue;
          const ct = carTris[c];
          if (
            hits(dt[0], dt[1], ct) ||
            hits(dt[1], dt[2], ct) ||
            hits(dt[2], dt[0], ct) ||
            hits(ct[0], ct[1], dt) ||
            hits(ct[1], ct[2], dt) ||
            hits(ct[2], ct[0], dt)
          )
            crossings++;
        }
      }
      expect(crossings).toBe(0);
    }
  }
});
