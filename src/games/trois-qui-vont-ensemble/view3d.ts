import { MOODS, type Mood } from '../../gl3d/moods';
import { lathe, type Mesh, plate, type Point2 } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { gridDims, type Layout, slotRect } from './layout';
import { enamelOf, hangerOf, metalOf, shapeOf } from './rules';
import { buildOutline2D, type DrawState, easeOut, P } from './view2d';

const PITCH = 1.08;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-7, -1, -7];
const STAGE_MAX: readonly [number, number, number] = [7, 2, 7];

// Gentler warm-white evening key so brass stays gold, silver bright, and blued steel blue.
const JEWEL_EVENING: Mood = {
  ...MOODS.evening,
  key: { direction: [-0.45, 0.82, -0.35], color: [1.9, 1.72, 1.48], soft: 0.08 },
  sky: [0.3, 0.34, 0.44],
  bounce: [0.28, 0.22, 0.18],
  rim: { direction: [0.6, 0.35, -0.68], color: [0.85, 1.15, 1.75] },
};

const lookDay: SceneLook = {
  mood: MOODS.day,
  lamp: { at: [-2.2, 2.2, -1.6], color: [1.3, 1.15, 0.9], reach: 6.5 },
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
};
const lookNight: SceneLook = {
  mood: JEWEL_EVENING,
  lamp: { at: [-2.0, 2.1, -1.4], color: [1.45, 1.25, 0.95], reach: 6.0 },
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
};

interface Meshes {
  readonly bodies: readonly Mesh[];
  readonly dome: Mesh;
  readonly tri: Mesh;
}

let cachedMeshes: Meshes | null = null;
function meshesOf(): Meshes {
  if (cachedMeshes) return cachedMeshes;
  const bodies: Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const outline = buildOutline2D(i % 3, Math.floor(i / 3)).map(([x, y]): Point2 => [x, y]);
    bodies.push(plate(outline, 0.16, 0.032));
  }
  const dome = lathe([[0.46, 0], [0.46, 0.035], [0.36, 0.075], [0.18, 0.095], [0, 0.1]], 14);
  const triPts: Point2[] = Array.from({ length: 3 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
    return [Math.cos(a) * 0.3, Math.sin(a) * 0.3];
  });
  const tri = plate(triPts, 0.035, 0.008);
  cachedMeshes = { bodies, dome, tri };
  return cachedMeshes;
}

const CRESCENT_DOTS: readonly (readonly [number, number, number])[] = [
  [-0.14, 0.16, 0.04], [-0.19, 0.06, 0.075], [-0.17, -0.05, 0.09],
  [-0.08, -0.14, 0.088], [0.04, -0.18, 0.072], [0.15, -0.14, 0.045],
];
const SUN_RAYS: readonly (readonly [number, number, number])[] = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return [Math.cos(a) * 0.23, Math.sin(a) * 0.23, a];
});
const RING_SEG: readonly (readonly [number, number, number])[] = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return [Math.cos(a) * 0.22, Math.sin(a) * 0.22, a];
});

export interface TrayCam {
  readonly camera: Camera;
  readonly cx: number;
  readonly cy: number;
  readonly scale: number;
}

export function trayCamera(layout: Layout, traySize: 9 | 12): TrayCam {
  const { width: W, height: H, velvet } = layout;
  const { cols } = gridDims(layout.wide, traySize);
  const cx = velvet.x + velvet.width / 2;
  const cy = velvet.y + velvet.height / 2;
  const scale = velvet.width / cols;
  const near = 0.5, far = 45, dist = 18;
  const view = new Float32Array([
    1, 0, 0, 0,
    0, COS_P, SIN_P, 0,
    0, -SIN_P, COS_P, 0,
    0, 0, -dist, 1,
  ]);
  const projection = new Float32Array([
    (2 * scale) / W, 0, 0, 0,
    0, (2 * scale) / H, 0, 0,
    0, 0, -2 / (far - near), 0,
    (2 * cx) / W - 1, 1 - (2 * cy) / H, -(far + near) / (far - near), 1,
  ]);
  return { camera: { views: [{ projection, view, area: { x: 0, y: 0, width: W, height: H } }] }, cx, cy, scale };
}

const toWX = (cam: TrayCam, px: number): number => (px - cam.cx) / cam.scale;
const toWZ = (cam: TrayCam, py: number): number => (py - cam.cy) / (cam.scale * SIN_P);

function drawPendant3D(
  r: Renderer3D,
  meshes: Meshes,
  id: number,
  wx: number,
  wz: number,
  yBase: number,
  radW: number,
  features: 3 | 4,
  lifted: number,
) {
  const sh = shapeOf(id), mt = metalOf(id), en = enamelOf(id), hg = hangerOf(id);
  const mat = mt === 0 ? 'brass' : 'steel';
  const col = P.metals[mt];
  const offZ = features === 4 ? radW * 0.14 / SIN_P : 0;
  const py = yBase + 0.08 + lifted * 0.36;
  const pz = wz + offZ;
  const sz = radW * (1 + lifted * 0.08);
  r.shadow(wx + lifted * 0.08, yBase + 0.008, pz + lifted * 0.06, sz * 2.1, sz * 2.1 / SIN_P);
  r.push();
  r.translate(wx, py, pz);
  r.scale(sz, sz, sz / SIN_P);
  // Turned metal pendant body (single plate mesh per shape & edge type).
  r.material(mat);
  r.push();
  r.rotateX(-Math.PI / 2);
  r.mesh(meshes.bodies[sh + mt * 3], 0, 0, 0, col);
  r.pop();
  // Hanger at top (Difficile only), pointing along -z (up on screen).
  if (features === 4) {
    const hz = -1.04;
    if (hg === 0) {
      for (let i = 0; i < 8; i++) {
        const [rx, ry, a] = RING_SEG[i];
        r.push();
        r.translate(rx, 0.01, hz - ry);
        r.rotateY(a);
        r.box(0, 0, 0, 0.085, 0.07, 0.21, col, 0.02);
        r.pop();
      }
    } else if (hg === 1) {
      r.push(); r.translate(-0.22, 0.01, hz); r.rotateY(0.32); r.box(0, 0, 0, 0.28, 0.08, 0.22, col, 0.04); r.pop();
      r.push(); r.translate(0.22, 0.01, hz); r.rotateY(-0.32); r.box(0, 0, 0, 0.28, 0.08, 0.22, col, 0.04); r.pop();
      r.sphere(0, 0.02, hz, 0.11, P.metalHis[mt]);
    } else {
      r.box(-0.14, 0.01, hz, 0.09, 0.08, 0.44, col, 0.03);
      r.box(0.14, 0.01, hz, 0.09, 0.08, 0.44, col, 0.03);
      r.box(0, 0.01, hz - 0.19, 0.34, 0.08, 0.09, col, 0.03);
      r.box(0, 0.01, hz + 0.19, 0.34, 0.08, 0.09, col, 0.03);
    }
  }
  // Glossy enamel cabochon dome.
  const ez = sh === 0 ? 0.12 : sh === 2 ? -0.06 : 0;
  r.material('enamel');
  r.push();
  r.translate(0, 0.065, ez);
  r.mesh(meshes.dome, 0, 0, 0, P.enamelBg[en]);
  r.pop();
  // Enamel cut motif on top of dome.
  const ink = P.enamelGlow[en];
  const my = 0.155;
  if (en === 0) {
    r.push(); r.translate(0, my, ez); r.rotateX(-Math.PI / 2); r.mesh(meshes.tri, 0, 0, 0, ink); r.pop();
    r.push(); r.translate(0, my, ez); r.rotateY(Math.PI); r.rotateX(-Math.PI / 2); r.mesh(meshes.tri, 0, 0, 0, ink); r.pop();
  } else if (en === 1) {
    for (let i = 0; i < CRESCENT_DOTS.length; i++) {
      const [dx, dy, dr] = CRESCENT_DOTS[i];
      r.cylinder(dx, my, ez - dy, dr, 0.035, ink);
    }
  } else {
    r.cylinder(0, my, ez, 0.135, 0.038, ink);
    for (let i = 0; i < 8; i++) {
      const [rx, ry, a] = SUN_RAYS[i];
      r.push(); r.translate(rx, my, ez - ry); r.rotateY(a); r.box(0, 0, 0, 0.12, 0.032, 0.055, ink, 0.01); r.pop();
    }
  }
  r.pop();
}

const CORNER_POS: readonly Vec3[] = [[-1, 0, -1], [1, 0, -1], [-1, 0, 1], [1, 0, 1]];

export function drawTray3D(r: Renderer3D, cam: TrayCam, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const meshes = meshesOf();
  r.begin(cam.camera, dark ? lookNight : lookDay);
  const { tray, velvet, nests } = layout;
  const tx = toWX(cam, tray.x + tray.width / 2), tz = toWZ(cam, tray.y + tray.height / 2);
  const tw = tray.width / cam.scale, td = tray.height / (cam.scale * SIN_P);
  const vw = velvet.width / cam.scale, vd = velvet.height / (cam.scale * SIN_P);
  // Warm polished walnut table.
  r.material('polish');
  r.box(0, -0.22, 0, 26, 0.14, 24, dark ? P.tableNight : P.tableDay, 0);
  // Outer walnut tray frame (4 beveled bars around the velvet bed).
  r.material('varnish');
  r.box(tx, -0.09, tz, tw, 0.14, td, P.frameDark, 0.04);
  const fh = 0.2, fwX = (tw - vw) / 2, fwZ = (td - vd) / 2;
  r.box(tx, fh / 2 - 0.04, tz - (vd + fwZ) / 2, tw, fh, fwZ, P.frameMid, 0.03);
  r.box(tx, fh / 2 - 0.04, tz + (vd + fwZ) / 2, tw, fh, fwZ, P.frameMid, 0.03);
  r.box(tx - (vw + fwX) / 2, fh / 2 - 0.04, tz, fwX, fh, vd, P.frameMid, 0.03);
  r.box(tx + (vw + fwX) / 2, fh / 2 - 0.04, tz, fwX, fh, vd, P.frameMid, 0.03);
  // Deep velvet bed.
  r.material('felt');
  r.box(tx, -0.02, tz, vw, 0.06, vd, dark ? P.velvetNight : P.velvetDay, 0.01);
  // Brass corner brackets.
  r.material('brass');
  for (let i = 0; i < 4; i++) {
    const [sx, , sz] = CORNER_POS[i];
    const cx = tx + sx * (tw / 2 - 0.12), cz = tz + sz * (td / 2 - 0.12);
    r.box(cx, 0.15, cz, 0.34, 0.06, 0.12, P.cornerBrass, 0.015);
    r.box(cx + sx * 0.11, 0.15, cz + sz * 0.11, 0.12, 0.06, 0.34, P.cornerBrass, 0.015);
  }
  // 3 recessed velvet nests with brass rims.
  for (let i = 0; i < 3; i++) {
    const n = nests[i];
    const nx = toWX(cam, n.x + n.width / 2), nz = toWZ(cam, n.y + n.height / 2);
    const nr = (Math.min(n.width, n.height) * 0.46) / cam.scale;
    r.material('brass');
    r.push(); r.scale(nr, 1, nr / SIN_P); r.cylinder(nx / nr, -0.09, nz / (nr / SIN_P), 1.06, 0.12, P.cornerBrass); r.pop();
    r.material('felt');
    r.push(); r.scale(nr, 1, nr / SIN_P); r.cylinder(nx / nr, -0.07, nz / (nr / SIN_P), 0.92, 0.1, dark ? P.velvetDeepNight : P.velvetDeepDay); r.pop();
    if (s.phase === 'good') r.halo(nx, 0.05, nz, nr * 2.8, P.goodHalo, true);
  }
  const flyingSlots = new Set<number>();
  for (let i = 0; i < s.flights.length; i++) flyingSlots.add(s.flights[i].slot);
  // Tray pendants.
  for (let i = 0; i < s.traySize; i++) {
    const sr = slotRect(layout, s.traySize, i);
    const wx = toWX(cam, sr.x + sr.width / 2), wz = toWZ(cam, sr.y + sr.height / 2);
    const radW = (Math.min(sr.width, sr.height) * (s.features === 4 ? 0.35 : 0.4)) / cam.scale;
    if (s.hintLit.includes(i) && !s.selected.includes(i)) r.halo(wx, 0.03, wz, radW * 2.9, P.hintHalo, true);
    if (s.selected.includes(i) || flyingSlots.has(i)) continue;
    const isRefill = s.phase === 'refill' && s.refillSlots.includes(i);
    const lift = isRefill ? (r.reducedMotion ? 0 : 1 - easeOut(s.phaseT)) : 0;
    drawPendant3D(r, meshes, s.tray[i], wx, wz, 0.01, radW, s.features, lift);
  }
  // Stationary pendants in nests.
  for (let ni = 0; ni < s.selected.length; ni++) {
    const slot = s.selected[ni];
    if (flyingSlots.has(slot)) continue;
    const n = nests[ni];
    const nx = toWX(cam, n.x + n.width / 2), nz = toWZ(cam, n.y + n.height / 2);
    const nr = (Math.min(n.width, n.height) * (s.features === 4 ? 0.33 : 0.37)) / cam.scale;
    const lift = s.phase === 'good' && !r.reducedMotion ? 0.4 + s.phaseT * 0.4 : 0;
    if (s.phase === 'good') {
      r.push(); r.glow(0.45);
      drawPendant3D(r, meshes, s.tray[slot], nx, nz, -0.02, nr, s.features, lift);
      r.pop();
    } else {
      drawPendant3D(r, meshes, s.tray[slot], nx, nz, -0.02, nr, s.features, lift);
    }
  }
  // Active flights.
  for (let i = 0; i < s.flights.length; i++) {
    const fl = s.flights[i];
    const sr = slotRect(layout, s.traySize, fl.slot);
    const n = nests[fl.nest];
    const ax = toWX(cam, sr.x + sr.width / 2), az = toWZ(cam, sr.y + sr.height / 2);
    const bx = toWX(cam, n.x + n.width / 2), bz = toWZ(cam, n.y + n.height / 2);
    const ar = (Math.min(sr.width, sr.height) * (s.features === 4 ? 0.35 : 0.4)) / cam.scale;
    const br = (Math.min(n.width, n.height) * (s.features === 4 ? 0.33 : 0.37)) / cam.scale;
    const k = r.reducedMotion ? 1 : easeOut(fl.t);
    const u = fl.toNest ? k : 1 - k;
    const lift = r.reducedMotion ? 0 : Math.sin(k * Math.PI) * 1.1;
    drawPendant3D(r, meshes, s.tray[fl.slot], ax + (bx - ax) * u, az + (bz - az) * u, 0.01, ar + (br - ar) * u, s.features, lift);
  }
}
