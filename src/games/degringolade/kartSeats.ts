import { MODEL_FLOATS, type Model } from '../../gl3d/scene';
import type { Vec3 } from '../../gl3d/types';
import type { ModelPart } from '../../gl3d/wcr1/models';
import type { KartId, PilotId } from './state';

export type SculptedPilot = 'remi' | 'nox' | 'croc' | 'bison';

export const riderOf: Record<PilotId, SculptedPilot> = {
  remi: 'remi', nox: 'nox', croc: 'croc', bison: 'bison',
  vesper: 'nox', moka: 'nox', suie: 'nox',
};

export const ownerOf: Record<KartId, SculptedPilot> = { comete: 'remi', lame: 'nox', frelon: 'croc', bulldog: 'bison' };
export const atlasPage: Record<SculptedPilot, number> = { remi: 0, nox: 1, croc: 2, bison: 3 };

interface Seat {
  hip: Vec3;
  grip: Vec3;
  foot: Vec3;
  width: number;
  lean: number;
  gripAngle: number;
}

// Rest-space hip and right grip in each Blender cockpit, in game coordinates.
const seats: Record<SculptedPilot, Seat> = {
  remi: { hip: [0, 0.493, -0.167], grip: [0.179, 0.818, -0.537], foot: [0, 0.34, -1.10], width: 1, lean: 0.20, gripAngle: 0.63 },
  nox: { hip: [0, 0.588, -0.709], grip: [0.209, 0.962, -0.983], foot: [0, 0.26, -0.83], width: 1, lean: 0.12, gripAngle: 0.10 },
  croc: { hip: [0, 0.477, 0.126], grip: [0.179, 0.816, -0.311], foot: [0, 0.45, -0.60], width: 1, lean: 0.30, gripAngle: -0.69 },
  bison: { hip: [0, 0.445, -0.086], grip: [0.222, 0.827, -0.486], foot: [0, 0.33, -0.58], width: 1.24, lean: 0.22, gripAngle: -0.69 },
};

/** Fit the body at the hips and blend the arms from each shoulder to its grip.
 * The hand end keeps the wheel/handle angle even when the forearm changes length. */
export function seatRider(kart: KartId, pilot: SculptedPilot, parts: readonly ModelPart[]) {
  const from = seats[pilot], to = seats[ownerOf[kart]];
  const scale = Math.min(1.05, to.width / from.width);
  const lean = to.lean - from.lean;
  const c = Math.cos(lean), s = Math.sin(lean);
  const body = (x: number, y: number, z: number): Vec3 => {
    const h = y - from.hip[1], d = z - from.hip[2];
    return [x * scale, to.hip[1] + scale * (h * c - d * s), to.hip[2] + scale * (h * s + d * c)];
  };
  const legY = from.foot[1] - from.hip[1], legZ = from.foot[2] - from.hip[2];
  const toesY = to.foot[1] - to.hip[1], toesZ = to.foot[2] - to.hip[2];
  const legLength = Math.hypot(legY, legZ), toesLength = Math.hypot(toesY, toesZ);
  const legTurn = Math.atan2(toesZ, toesY) - Math.atan2(legZ, legY);
  const legWidth = Math.min(scale, Math.sqrt(toesLength / legLength));
  let tail: Vec3 | undefined;
  const fitted = parts.map(({ pivot, model }, slot): Model => {
    const vertices = model.vertices.slice();
    const normal = new Int8Array(vertices.buffer);
    const arm = slot === 2 || slot === 3;
    const side = Math.sign(pivot[0]);
    const gx = side * from.grip[0], gy = from.grip[1], gz = from.grip[2];
    const dx = gx - pivot[0], dy = gy - pivot[1], dz = gz - pivot[2];
    const reach = dx * dx + dy * dy + dz * dz;
    const turn = to.gripAngle - from.gripAngle;
    const hc = Math.cos(turn), hs = Math.sin(turn);
    if (slot === 5 && model.indices.length) tail = body(...pivot);
    for (let v = 0; v < vertices.length; v += MODEL_FLOATS) {
      const x = vertices[v] + pivot[0], y = vertices[v + 1] + pivot[1], z = vertices[v + 2] + pivot[2];
      let [px, py, pz] = body(x, y, z);
      let angle = lean;
      if (arm && reach > 0) {
        const along = ((x - pivot[0]) * dx + (y - pivot[1]) * dy + (z - pivot[2]) * dz) / reach;
        const t = Math.min(1, Math.max(0, (along - 0.04) / 0.86));
        const blend = t * t * (3 - 2 * t);
        const hy = y - gy, hz = z - gz;
        px += blend * (side * to.grip[0] + (x - gx) * scale - px);
        py += blend * (to.grip[1] + scale * (hy * hc - hz * hs) - py);
        pz += blend * (to.grip[2] + scale * (hy * hs + hz * hc) - pz);
        angle += (turn - lean) * blend;
      }
      if (slot === 1) {
        const h = y - from.hip[1], d = z - from.hip[2];
        const along = (h * legY + d * legZ) / (legLength * legLength);
        const across = (d * legY - h * legZ) * legWidth / (legLength * toesLength);
        py = to.hip[1] + along * toesY - across * toesZ;
        pz = to.hip[2] + along * toesZ + across * toesY;
        angle = legTurn;
      }
      vertices[v] = px;
      vertices[v + 1] = py;
      vertices[v + 2] = pz;
      const at = v * 4 + 12;
      const ny = normal[at + 1], nz = normal[at + 2];
      normal[at + 1] = normal[at + 5] = Math.round(ny * Math.cos(angle) - nz * Math.sin(angle));
      normal[at + 2] = normal[at + 6] = Math.round(ny * Math.sin(angle) + nz * Math.cos(angle));
    }
    return { vertices, indices: model.indices };
  });
  return { fitted, tail, head: body(...parts[4].pivot) };
}
