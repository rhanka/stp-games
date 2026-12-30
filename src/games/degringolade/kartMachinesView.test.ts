/** What the player sees from behind, measured on the triangles: no browser, no picture. The heads of the seven drivers on each machine, the porthole of Essorage, the height of Essorage, and the road ahead that no machine may hide more than today's karts, from the eye of eye.ts. */
import { describe, expect, it } from 'vitest';
import { testTheme } from '../../core/testing';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { VERTEX_FLOATS } from '../../gl3d/geometry';
import { INSTANCE_FLOATS, MODEL_FLOATS, Scene, trianglesOf } from '../../gl3d/scene';
import type { Camera, Renderer3D } from '../../gl3d/types';
import { addCircuit, trackOf } from './circuits';
import { createEye, createEyeCamera, EYE, FIELD, followKart } from './eye';
import { ARCHITECTURES, drawWorkshopKart, lamePortholeFace, MACHINE_IDS, washer, type MachineId, type Motion } from './kartMachines';
import { drawMachine, drawPilot, drawWheel, LOOKS, WHEELS } from './karts3d';
import { DT } from './maths';
import paris from './parts/paris';
import { createRace } from './rules';
import { SIZE, stand } from './show';
import { hex, Solid } from './solid';
import { PILOTS, type KartId, type PilotId } from './state';
import { placeAt, read, type Place } from './track';

addCircuit(paris.circuit);

/** A drawing as a soup of world triangles: nine numbers a triangle. */
function soupOf(draw: (r: Renderer3D) => void, camera: Camera, size = { width: 64, height: 64 }): number[] {
  const scene = new Scene({ view: size, theme: testTheme, reducedMotion: false, level: 'high' });
  scene.begin(camera, {});
  draw(scene);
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

/** A depth map of a soup through a camera: ndc z per pixel, Infinity where nothing is drawn. Nearer is smaller. */
function raster(soup: number[], camera: Camera, W: number, H: number): Float32Array {
  const { view, projection } = camera.views[0];
  const depth = new Float32Array(W * H).fill(Infinity);
  const project = (x: number, y: number, z: number): [number, number, number, number] => {
    const cx = view[0] * x + view[4] * y + view[8] * z + view[12];
    const cy = view[1] * x + view[5] * y + view[9] * z + view[13];
    const cz = view[2] * x + view[6] * y + view[10] * z + view[14];
    const cw = view[3] * x + view[7] * y + view[11] * z + view[15];
    const px = projection[0] * cx + projection[4] * cy + projection[8] * cz + projection[12] * cw;
    const py = projection[1] * cx + projection[5] * cy + projection[9] * cz + projection[13] * cw;
    const pz = projection[2] * cx + projection[6] * cy + projection[10] * cz + projection[14] * cw;
    const pw = projection[3] * cx + projection[7] * cy + projection[11] * cz + projection[15] * cw;
    return [(px / pw + 1) / 2 * W, (1 - py / pw) / 2 * H, pz / pw, pw];
  };
  for (let t = 0; t < soup.length; t += 9) {
    const a = project(soup[t], soup[t + 1], soup[t + 2]);
    const b = project(soup[t + 3], soup[t + 4], soup[t + 5]);
    const c = project(soup[t + 6], soup[t + 7], soup[t + 8]);
    if (a[3] <= 0.05 || b[3] <= 0.05 || c[3] <= 0.05) continue;
    const [ax, ay, az] = a, [bx, by, bz] = b, [cx2, cy2, cz2] = c;
    const area = (bx - ax) * (cy2 - ay) - (by - ay) * (cx2 - ax);
    if (Math.abs(area) < 1e-9) continue;
    const fromX = Math.max(0, Math.floor(Math.min(ax, bx, cx2))), toX = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx2)));
    const fromY = Math.max(0, Math.floor(Math.min(ay, by, cy2))), toY = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy2)));
    for (let y = fromY; y <= toY; y++) for (let x = fromX; x <= toX; x++) {
      const px = x + 0.5, py = y + 0.5;
      const b0 = ((bx - px) * (cy2 - py) - (by - py) * (cx2 - px)) / area;
      const b1 = ((cx2 - px) * (ay - py) - (cy2 - py) * (ax - px)) / area;
      const b2 = 1 - b0 - b1;
      if (b0 < 0 || b1 < 0 || b2 < 0) continue;
      const z = b0 * az + b1 * bz + b2 * cz2;
      const at = y * W + x;
      if (z < depth[at]) depth[at] = z;
    }
  }
  return depth;
}

/** The share of `part` pixels that nothing in `full` hides: the part is the frontmost there, within the noise of two drawings. */
function seenShare(full: Float32Array, part: Float32Array, eps = 0.0005): number {
  let count = 0, seen = 0;
  for (let i = 0; i < part.length; i++) {
    if (part[i] === Infinity) continue;
    count++;
    if (part[i] - full[i] <= eps) seen++;
  }
  return count ? seen / count : 1;
}

/** The eye of the race on a flat road, as a fixed camera: `back` metres behind and `up` metres above the machine, looking at `aim` `ahead` metres in front. */
function behindCamera(kind: 'tall' | 'wide', size: { width: number; height: number }): Camera {
  const { back, up } = EYE[kind];
  const dx = up - EYE.aim, dz = back + EYE.ahead;
  return createPerspectiveCamera(size, {
    target: [0, EYE.aim, -EYE.ahead], yaw: 0, pitch: Math.atan2(dx, dz), distance: Math.hypot(dx, dz),
    fov: kind === 'tall' ? FIELD.tall : FIELD.wide, near: 0.35, far: 2600,
  });
}

const REST: Motion = { action: 'rest', age: 0, clock: 0, stage: 0, steer: 0, speed: 0, calm: false };
const machineSoup = (id: MachineId, pilot: PilotId, camera: Camera, pose = { action: 'rest' as const, age: 0, clock: 0 }) =>
  soupOf((r) => drawWorkshopKart(r, id, pilot, pose, true, false), camera);

/** The head of a driver alone, seated as the machine seats it. */
function headSoup(id: MachineId, pilot: PilotId, camera: Camera): number[] {
  return soupOf((r) => {
    const seat = ARCHITECTURES[id].seat;
    r.push();
    r.translate(seat.x, seat.y, seat.z);
    r.rotateX(seat.tilt);
    drawPilot(r, pilot, 'head');
    r.pop();
  }, camera);
}

/** The porthole of Essorage alone: the drum and ring of the cabinet, the door and the laundry, at rest. */
function portholeSoup(pilot: PilotId, camera: Camera): number[] {
  return soupOf((r) => {
    const look = LOOKS[pilot];
    const s = new Solid();
    lamePortholeFace(s);
    s.dr(r);
    washer(r, REST, hex(look.body), hex(look.trim), pilot);
  }, camera);
}

const EYES = ['tall', 'wide'] as const;
const VIEW = { width: 320, height: 180 };

describe('the machines seen from behind, a few metres back and above', () => {
  for (const kind of EYES) {
    it(`shows the head of each of the seven drivers on each machine, at least 60 % of its pixels, from the ${kind} eye`, () => {
      const camera = behindCamera(kind, VIEW);
      const lines: string[] = [];
      for (const id of MACHINE_IDS) {
        const shares = PILOTS.map((pilot) => {
          const full = raster(machineSoup(id, pilot, camera), camera, VIEW.width, VIEW.height);
          const part = raster(headSoup(id, pilot, camera), camera, VIEW.width, VIEW.height);
          return [pilot, seenShare(full, part)] as const;
        });
        lines.push(`${id}: ${shares.map(([pilot, share]) => `${pilot}=${(share * 100).toFixed(0)}%`).join(' ')}`);
        for (const [pilot, share] of shares) expect(share, `${id} with ${pilot} from the ${kind} eye`).toBeGreaterThanOrEqual(0.6);
      }
      console.log(`  [${kind}] heads: ${lines.join(' | ')}`);
    });

    it(`sees the porthole of Essorage from the ${kind} eye, on each driver`, () => {
      const camera = behindCamera(kind, VIEW);
      const shares = PILOTS.map((pilot) => {
        const full = raster(machineSoup('lame', pilot, camera), camera, VIEW.width, VIEW.height);
        const part = raster(portholeSoup(pilot, camera), camera, VIEW.width, VIEW.height);
        return [pilot, seenShare(full, part)] as const;
      });
      console.log(`  [${kind}] porthole: ${shares.map(([pilot, share]) => `${pilot}=${(share * 100).toFixed(0)}%`).join(' ')}`);
      for (const [pilot, share] of shares) expect(share, `lame with ${pilot} from the ${kind} eye`).toBeGreaterThanOrEqual(0.6);
    });
  }

  it('keeps Essorage at most 2.0 m tall with the tallest driver', () => {
    const camera = behindCamera('tall', VIEW);
    for (const id of MACHINE_IDS) {
      const highs = PILOTS.map((pilot) => {
        const soup = machineSoup(id, pilot, camera);
        let high = -Infinity;
        for (let i = 1; i < soup.length; i += 3) high = Math.max(high, soup[i]);
        return [pilot, high] as const;
      });
      console.log(`  ${id}: ${highs.map(([pilot, high]) => `${pilot}=${high.toFixed(2)}`).join(' ')}`);
      if (id === 'lame') for (const [pilot, high] of highs) expect(high, `lame with ${pilot}`).toBeLessThanOrEqual(2.0);
    }
  });
});

describe('the road ahead, from the eye of eye.ts', () => {
  const place: Place = { x: 0, y: 0, z: 0, wayX: 0, wayZ: -1 };
  const track = trackOf('paris');
  // A straight long enough for the eye to settle and the patch to lie on it.
  let s0 = -1;
  for (let s = 0; s < track.length && s0 < 0; s++) {
    let flat = true;
    for (let i = -10; i <= 110; i++) if (Math.abs(read(track.bend, s + i)) > 1 / 800) { flat = false; break; }
    if (flat) s0 = s;
  }
  expect(s0, 'a straight of paris').toBeGreaterThanOrEqual(0);

  /** Today's kart, as the race draws it: its four wheels and its baked body, at the race's scale. */
  const oldKart = (kart: KartId, pilot: PilotId, at: (r: Renderer3D) => void, camera: Camera, size: { width: number; height: number }) =>
    soupOf((r) => {
      at(r);
      r.push();
      r.scale(SIZE);
      for (const { x, z, r: radius, wide } of WHEELS) {
        r.push();
        r.translate(x, radius, z);
        r.scale(wide, radius, radius);
        drawWheel(r, false);
        r.pop();
      }
      drawMachine(r, kart, pilot);
      r.pop();
    }, camera, size);

  for (const kind of EYES) {
    it(`hides no more of the road at 15 m ahead than today's karts, from the ${kind} eye`, () => {
      const size = kind === 'tall' ? { width: 360, height: 754 } : { width: 740, height: 360 };
      const race = createRace({ circuit: 'paris', level: 'normal', seed: 1, laps: 1, karts: [{ kart: 'lame', pilot: 'nox' }] });
      const kart = race.karts[0];
      Object.assign(kart, { s: s0, d: 0, vs: 30, vd: 0 });
      const eye = createEye();
      for (let i = 0; i < 150; i++) { kart.s += 30 * DT; followKart(eye, track, kart, [], 0, DT); }
      const camera = createEyeCamera(size);
      camera.fit(size);
      camera.look(eye, track, size.width / size.height, false);
      const s = kart.s, d = kart.d;
      const at = (r: Renderer3D) => {
        stand(r, track, s, d, 0);
        r.rotateX(Math.atan(read(track.slope, s)));
      };
      // The road from 15 to 20 m ahead, 6 m wide, as world triangles.
      const corner = (ss: number, dd: number) => { placeAt(place, track, ss, dd); return [place.x, place.y, place.z]; };
      const [a, b, c, e] = [corner(s + 15, -3), corner(s + 15, 3), corner(s + 20, 3), corner(s + 20, -3)];
      const patch = [...a, ...b, ...c, ...a, ...c, ...e];
      const W = size.width, H = size.height;
      const patchDepth = raster(patch, camera, W, H);
      const hidden = (soup: number[]) => {
        const machine = raster(soup, camera, W, H);
        let count = 0, covered = 0;
        for (let i = 0; i < patchDepth.length; i++) {
          if (patchDepth[i] === Infinity) continue;
          count++;
          if (machine[i] < patchDepth[i]) covered++;
        }
        return count ? covered / count : 0;
      };
      const machine = (id: MachineId, pilot: PilotId, pose: { action: 'rest' | 'boost'; age: number; clock: number }) =>
        hidden(soupOf((r) => {
          at(r);
          r.push();
          r.scale(SIZE);
          drawWorkshopKart(r, id, pilot, pose, true, false);
          r.pop();
        }, camera, size));
      const lines: string[] = [];
      for (const pilot of PILOTS) {
        const old = (['lame', 'frelon', 'bulldog', 'comete'] as KartId[]).map((kart) => hidden(oldKart(kart, pilot, at, camera, size)));
        const oldMax = Math.max(...old);
        const shares: string[] = [];
        for (const id of MACHINE_IDS) {
          const rest = machine(id, pilot, { action: 'rest', age: 0, clock: 0 });
          const boost = machine(id, pilot, { action: 'boost', age: 0.12, clock: 0.12 });
          // A third of a percent of tolerance for the noise of two rasterizations.
          expect(rest, `${id} with ${pilot} at rest from the ${kind} eye`).toBeLessThanOrEqual(oldMax + 0.003);
          expect(boost, `${id} with ${pilot} in boost from the ${kind} eye`).toBeLessThanOrEqual(oldMax + 0.003);
          shares.push(`${id}=${(rest * 100).toFixed(1)}/${(boost * 100).toFixed(1)}`);
        }
        lines.push(`${pilot} (old max ${(oldMax * 100).toFixed(1)}%): ${shares.join(' ')}`);
      }
      console.log(`  [${kind}] road 15-20 m hidden, rest/boost:\n    ${lines.join('\n    ')}`);
    }, 120_000);
  }
});
