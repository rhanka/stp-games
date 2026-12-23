// The shelf under the boxes of the catalogue.
import { S, C, E, makeCamera, sdBox, smooth, mix, mixC, lin, setC, fbm, noise } from './core.mjs';
import { wood, moods } from './chess.mjs';
import { WALNUT } from './room.mjs';
export function shelf({ mood = 'day' } = {}) {
  const day = mood === 'day', w1 = WALNUT[mood][0].map((q) => q * (day ? 1.12 : 1.1)), w2 = WALNUT[mood][1].map((q) => q * (day ? 1.12 : 1.1)), wall = day ? lin('#6e8570') : lin('#625244'), wall2 = day ? lin('#657b67') : lin('#57483b');
  return {
    map: (x, y, z) => { let d = z + 1; S.m = 1; const q = sdBox(x, y + 0.17, z - 0.02, 30, 0.17, 1.02, 0.035); if (q < d) { d = q; S.m = 2; } S.d = d; return d; },
    shade: (m, x, y, z, nx, ny, nz) => { if (m === 1) { setC(mixC(wall, wall2, fbm(x * 0.9, y * 0.9, 2, 3)), 0); return; } setC(ny > 0.6 ? wood(z * 1.2 + 7, x, w1, w2, { plank: 30, seed: 3, joint: false }) : wood(y * 1.4 + 2, x + 9, w1, w2, { plank: 30, seed: 6, joint: false }), 0.36); },
    env: day ? moods.day.env : (dx, dy, dz) => { const w = smooth(-0.2, 0.9, dy); E.r = 0.12 + 0.12 * w; E.g = 0.09 + 0.09 * w; E.b = 0.08 + 0.1 * w; },
    lights: [{ dir: [-0.38, 0.72, 0.58], color: day ? [2.3, 1.95, 1.5] : [1.5, 0.98, 0.5], k: 7, far: 8 }], ambient: day ? { sky: [0.46, 0.54, 0.62], ground: [0.32, 0.28, 0.22] } : { sky: [0.16, 0.19, 0.25], ground: [0.12, 0.09, 0.07] },
    exposure: day ? 0.86 : 1.0, saturation: 1.02, camera: makeCamera({ eye: [0, 3.0, 13], target: [0, -0.3, 0], fov: 10 }), far: 40, near: 6, mirrorFrom: 0.5, aa: 4,
  };
}
