/** The shapes of the four machines, measured on their triangles: no browser, no picture. */
import { describe, expect, it } from 'vitest';
import { testTheme } from '../../core/testing';
import { createIsometricCamera } from '../../gl3d/camera';
import { VERTEX_FLOATS } from '../../gl3d/geometry';
import { INSTANCE_FLOATS, MODEL_FLOATS, Scene, trianglesOf } from '../../gl3d/scene';
import { ARCHITECTURES, drawWorkshopKart, MACHINE_IDS, type MachineId } from './kartMachines';
import { PILOTS, type PilotId } from './state';

/** The whole machine at rest, as a soup of world triangles: nine numbers a triangle. */
function trianglesOfMachine(id: MachineId, pilot: PilotId): number[] {
  const scene = new Scene({ view: { width: 64, height: 64 }, theme: testTheme, reducedMotion: false, level: 'high' });
  scene.begin(createIsometricCamera({ width: 64, height: 64 }, { show: { width: 8, height: 8, depth: 8 } }));
  drawWorkshopKart(scene, id, pilot, { action: 'rest', age: 0, clock: 0 }, true, false);
  const out: number[] = [];
  for (const batch of scene.batches) {
    if (!batch.count) continue;
    const { vertices, indices, first, count } = trianglesOf(batch);
    const stride = batch.model ? MODEL_FLOATS : VERTEX_FLOATS;
    const { data } = batch;
    for (let i = 0; i < batch.count * INSTANCE_FLOATS; i += INSTANCE_FLOATS) {
      const [r0x, r0y, r0z, tx] = data.subarray(i, i + 4);
      const [r1x, r1y, r1z, ty] = data.subarray(i + 4, i + 8);
      const [r2x, r2y, r2z, tz] = data.subarray(i + 8, i + 12);
      const [sx, sy, sz] = data.subarray(i + 12, i + 15);
      for (let j = first; j < first + count; j += 3) {
        for (let k = 0; k < 3; k++) {
          const v = indices[j + k] * stride;
          const [lx, ly, lz] = [vertices[v] * sx, vertices[v + 1] * sy, vertices[v + 2] * sz];
          out.push(r0x * lx + r0y * ly + r0z * lz + tx, r1x * lx + r1y * ly + r1z * lz + ty, r2x * lx + r2y * ly + r2z * lz + tz);
        }
      }
    }
  }
  return out;
}

interface View { yaw: number; pitch: number }
/** Behind, from the side, and from three quarters front right, as the workshop shows them. */
const VIEWS: Readonly<Record<string, View>> = {
  behind: { yaw: 0, pitch: 0 },
  side: { yaw: Math.PI / 2, pitch: 0 },
  'three quarters': { yaw: Math.PI - 0.98, pitch: 0.31 },
};

/** The silhouette of a triangle soup, seen from a view, fitted into `size` pixels and centred on a canvas. */
function silhouette(soup: number[], { yaw, pitch }: View, size = 40): { grid: Uint8Array; wide: number; high: number } {
  const cx = Math.sin(yaw) * Math.cos(pitch), cy = Math.sin(pitch), cz = Math.cos(yaw) * Math.cos(pitch);
  const [fx, fy, fz] = [-cx, -cy, -cz];
  let [rx, ry, rz] = [-fz, 0, fx];
  const rl = Math.hypot(rx, ry, rz) || 1;
  [rx, ry, rz] = [rx / rl, ry / rl, rz / rl];
  const [ux, uy, uz] = [ry * fz - rz * fy, rz * fx - rx * fz, rx * fy - ry * fx];
  const count = soup.length / 3;
  const xs = new Float64Array(count), ys = new Float64Array(count);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [soup[i * 3], soup[i * 3 + 1], soup[i * 3 + 2]];
    const [px, py] = [x * rx + y * ry + z * rz, x * ux + y * uy + z * uz];
    xs[i] = px; ys[i] = py;
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (py < minY) minY = py; if (py > maxY) maxY = py;
  }
  const scale = size / Math.max(maxX - minX, maxY - minY);
  const wide = size + 8, high = size + 8;
  const ox = (wide - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (high - (maxY - minY) * scale) / 2 - minY * scale;
  const grid = new Uint8Array(wide * high);
  for (let t = 0; t < count; t += 3) {
    const ax = xs[t] * scale + ox, ay = ys[t] * scale + oy;
    const bx = xs[t + 1] * scale + ox, by = ys[t + 1] * scale + oy;
    const cx2 = xs[t + 2] * scale + ox, cy2 = ys[t + 2] * scale + oy;
    const area = (bx - ax) * (cy2 - ay) - (by - ay) * (cx2 - ax);
    if (Math.abs(area) < 1e-9) continue;
    const fromX = Math.max(0, Math.floor(Math.min(ax, bx, cx2))), toX = Math.min(wide - 1, Math.ceil(Math.max(ax, bx, cx2)));
    const fromY = Math.max(0, Math.floor(Math.min(ay, by, cy2))), toY = Math.min(high - 1, Math.ceil(Math.max(ay, by, cy2)));
    for (let y = fromY; y <= toY; y++) for (let x = fromX; x <= toX; x++) {
      const px = x + 0.5, py = y + 0.5;
      const b0 = ((bx - px) * (cy2 - py) - (by - py) * (cx2 - px)) / area;
      const b1 = ((cx2 - px) * (ay - py) - (cy2 - py) * (ax - px)) / area;
      const b2 = 1 - b0 - b1;
      if (b0 >= 0 && b1 >= 0 && b2 >= 0) grid[y * wide + x] = 1;
    }
  }
  return { grid, wide, high };
}

/** The share of the union of two silhouettes that only one of them fills. */
function difference(a: Uint8Array, b: Uint8Array): number {
  let union = 0, only = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] || b[i]) {
      union++;
      if (a[i] !== b[i]) only++;
    }
  }
  return union ? only / union : 0;
}

const PILOT: PilotId = 'nox';
const soups = Object.fromEntries(MACHINE_IDS.map((id) => [id, trianglesOfMachine(id, PILOT)])) as Record<MachineId, number[]>;

describe('kart machine architectures', () => {
  it('gives each machine its own wheel plan', () => {
    for (let i = 0; i < MACHINE_IDS.length; i++) for (let j = i + 1; j < MACHINE_IDS.length; j++) {
      const [a, b] = [ARCHITECTURES[MACHINE_IDS[i]].wheels, ARCHITECTURES[MACHINE_IDS[j]].wheels];
      const same = a.length === b.length && a.every((w, k) => w.x === b[k].x && w.z === b[k].z && w.r === b[k].r && w.wide === b[k].wide);
      expect(same, `${MACHINE_IDS[i]} and ${MACHINE_IDS[j]} share a wheel plan`).toBe(false);
    }
  });

  it('gives each machine its own seat and posture', () => {
    for (let i = 0; i < MACHINE_IDS.length; i++) for (let j = i + 1; j < MACHINE_IDS.length; j++) {
      const [a, b] = [ARCHITECTURES[MACHINE_IDS[i]].seat, ARCHITECTURES[MACHINE_IDS[j]].seat];
      expect(a.y !== b.y || a.z !== b.z || a.tilt !== b.tilt, `${MACHINE_IDS[i]} and ${MACHINE_IDS[j]} share a seat`).toBe(true);
    }
  });

  it('keeps every machine within the collision width, whatever the driver', () => {
    for (const id of MACHINE_IDS) for (const pilot of PILOTS) {
      const soup = trianglesOfMachine(id, pilot);
      let widest = 0;
      for (let i = 0; i < soup.length; i += 3) widest = Math.max(widest, Math.abs(soup[i]));
      expect(widest, `${id} with ${pilot}`).toBeLessThanOrEqual(1.07);
    }
  });
});

describe('kart machine outlines at 40 px', () => {
  for (const [name, view] of Object.entries(VIEWS)) {
    it(`tells every pair apart from ${name}, by at least 35 % of their union`, () => {
      const shapes = Object.fromEntries(MACHINE_IDS.map((id) => [id, silhouette(soups[id], view).grid])) as Record<MachineId, Uint8Array>;
      const shares: [string, number][] = [];
      for (let i = 0; i < MACHINE_IDS.length; i++) for (let j = i + 1; j < MACHINE_IDS.length; j++) {
        shares.push([`${MACHINE_IDS[i]} vs ${MACHINE_IDS[j]}`, difference(shapes[MACHINE_IDS[i]], shapes[MACHINE_IDS[j]])]);
      }
      console.log(`  ${name}: ${shares.map(([pair, share]) => `${pair}=${(share * 100).toFixed(1)}%`).join(' ')}`);
      for (const [pair, share] of shares) expect(share, `${pair} from ${name}`).toBeGreaterThanOrEqual(0.35);
    });
  }
});
