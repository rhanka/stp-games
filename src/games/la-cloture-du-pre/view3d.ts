import { bake } from '../../gl3d/bake';
import type { Mood } from '../../gl3d/moods';
import { fit, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { gridTopo } from './rules';
import { type DrawState, hex, P } from './view2d';

const PITCH = 1.02;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-10, -0.8, -11];
const STAGE_MAX: readonly [number, number, number] = [10, 3.0, 9];

const MOOD_DAY: Mood = {
  key: { direction: [-0.52, 0.72, 0.45], color: [1.34, 1.22, 0.96], soft: 0.1 },
  shadow: 0.56,
  sky: [0.46, 0.56, 0.66],
  bounce: [0.24, 0.28, 0.18],
  rim: { direction: [0.55, 0.42, -0.72], color: [0.48, 0.44, 0.32] },
  window: { direction: [-0.45, 0.62, 0.64], outer: 0.92, inner: 0.985, color: [1.45, 1.32, 1.02] },
  occlusion: { radius: 0.44, strength: 0.68 },
  exposure: 1.0,
  saturation: 1.05,
  vignette: 0.14,
  shine: 0.22,
  backdrop: { top: [0.24, 0.42, 0.58], middle: [0.58, 0.64, 0.54], bottom: [0.24, 0.34, 0.18], horizon: 0.36 },
};

const MOOD_NIGHT: Mood = {
  key: { direction: [-0.45, 0.8, 0.38], color: [0.84, 0.96, 1.18], soft: 0.1 },
  shadow: 0.62,
  sky: [0.16, 0.26, 0.38],
  bounce: [0.09, 0.14, 0.16],
  rim: { direction: [0.52, 0.46, -0.72], color: [0.32, 0.48, 0.68] },
  window: { direction: [0.15, 0.72, -0.68], outer: 0.91, inner: 0.98, color: [1.1, 1.24, 1.48] },
  occlusion: { radius: 0.46, strength: 0.76 },
  exposure: 1.05,
  saturation: 1.04,
  vignette: 0.22,
  shine: 0.18,
  backdrop: { top: [0.03, 0.06, 0.13], middle: [0.06, 0.11, 0.18], bottom: [0.03, 0.07, 0.09], horizon: 0.35 },
};

const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY,
  background: P.hillFarDay,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'la-cloture-du-pre',
};
const LOOK_NIGHT: SceneLook = {
  mood: MOOD_NIGHT,
  background: P.hillFarNight,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'la-cloture-du-pre',
};

const C = {
  lawnDay: hex(0x4a7231),
  lawnNight: hex(0x162729),
  moundDay: hex(0x5b843b),
  moundNight: hex(0x1d3336),
  borderStoneDay: hex(0x7c7568),
  borderStoneNight: hex(0x3a434a),
  grassDay: [hex(0x5f8c3d), hex(0x699844), hex(0x537e35)] as const,
  grassNight: [hex(0x223b35), hex(0x28453d), hex(0x1d332e)] as const,
  grassWinDay: [hex(0x7ab04f), hex(0x86bc57), hex(0x6fa345)] as const,
  grassWinNight: [hex(0x315648), hex(0x3a6452), hex(0x2b4b3f)] as const,
  postBase: hex(0x4a3323),
  postBody: hex(0x684934),
  postCap: hex(0x825e44),
  railLow: hex(0x7d573b),
  railTop: hex(0x9a6d4b),
  railWave: hex(0xf6cf6f),
  twigA: hex(0x967753),
  twigB: hex(0x705638),
  plaqueDay: hex(0xf7f0df),
  plaqueNight: hex(0xdfd4be),
  plaqueRimDay: hex(0x7b6c57),
  plaqueRimNight: hex(0x53483b),
  daisy: hex(0xf5f0dc),
  butter: hex(0xe8c448),
  flowerNight: hex(0x9eb2bf),
  wool: hex(0xf4efe4),
  woolShade: hex(0xdcd3c2),
  sheepHead: hex(0x3a322b),
  lanternIron: hex(0x252423),
  lanternGlow: hex(0xffd272),
  lanternHalo: [1.0, 0.8, 0.36, 0.42] as const,
  hedgeDay: hex(0x3a602a),
  hedgeNight: hex(0x152c26),
};

const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

let turfMesh: Mesh | null = null;
function getTurfMesh(): Mesh {
  if (turfMesh) return turfMesh;
  const hw = 0.49;
  const hd = 0.49;
  const b = 0.03;
  const y0 = -0.06;
  const y1 = 0.025;
  const pts: number[][] = [
    [-hw, y1, -hd, 0, 1, 0], [hw, y1, -hd, 0, 1, 0], [hw, y1, hd, 0, 1, 0], [-hw, y1, hd, 0, 1, 0],
    [-hw - b, y0, hd + b, 0, 0, 1], [hw + b, y0, hd + b, 0, 0, 1], [hw, y1, hd, 0, 0, 1], [-hw, y1, hd, 0, 0, 1],
    [hw + b, y0, hd + b, 1, 0, 0], [hw + b, y0, -hd - b, 1, 0, 0], [hw, y1, -hd, 1, 0, 0], [hw, y1, hd, 1, 0, 0],
    [-hw - b, y0, -hd - b, -1, 0, 0], [-hw - b, y0, hd + b, -1, 0, 0], [-hw, y1, hd, -1, 0, 0], [-hw, y1, -hd, -1, 0, 0],
  ];
  const idx = [0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11, 12, 13, 14, 12, 14, 15];
  turfMesh = fit({ points: pts, indices: idx }, [], []);
  return turfMesh;
}

function bounceProgress(t: number): number {
  if (t >= 1) return 1;
  if (t <= 0) return 0;
  return 1 - Math.exp(-5.5 * t) * Math.cos(t * Math.PI * 2.1);
}

export function meadowCamera(layout: Layout, size: number): Camera {
  const { width: W, height: H, board: b } = layout;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const scale = b.width / size;
  const near = 0.5;
  const far = 48;
  const dist = 16;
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
  return { views: [{ projection, view, area: { x: 0, y: 0, width: W, height: H } }] };
}

let staticState: DrawState | null = null;
let staticDark = false;

function drawStaticMeadow(r: Renderer3D) {
  const s = staticState!;
  const dark = staticDark;
  const size = s.size;
  const zStep = 1 / SIN_P;
  const halfW = size / 2;
  const halfD = (size * zStep) / 2;
  const turf = getTurfMesh();

  // Wide rolling meadow ground & surrounding low hills.
  r.material('grass');
  r.box(0, -0.22, 0, 44, 0.2, 34, dark ? C.lawnNight : C.lawnDay, 0);
  r.push(); r.translate(-halfW - 4.2, -0.18, -1.8); r.scale(4.2, 0.65, 5.0); r.sphere(0, 0, 0, 1, dark ? C.moundNight : C.moundDay); r.pop();
  r.push(); r.translate(halfW + 4.4, -0.18, -1.4); r.scale(3.8, 0.58, 4.6); r.sphere(0, 0, 0, 1, dark ? C.moundNight : C.moundDay); r.pop();
  r.push(); r.translate(0, -0.2, -halfD - 4.2); r.scale(7.5, 0.72, 3.2); r.sphere(0, 0, 0, 1, dark ? C.moundNight : C.moundDay); r.pop();

  // Low dry-stone curb framing the pasture.
  const stone = dark ? C.borderStoneNight : C.borderStoneDay;
  r.material('stone');
  for (const sy of [-1, 1]) r.box(0, -0.02, sy * (halfD + 0.22), size + 0.64, 0.12, 0.2, stone, 0.03);
  for (const sx of [-1, 1]) r.box(sx * (halfW + 0.22), -0.02, 0, 0.2, 0.12, size * zStep + 0.44, stone, 0.03);

  // Subtle hedgerow tufts outside the corners.
  r.material('leaf');
  const hedge = dark ? C.hedgeNight : C.hedgeDay;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      r.sphere(sx * (halfW + 0.72), 0.12, sz * (halfD + 0.62), 0.34, hedge);
      r.sphere(sx * (halfW + 1.05), 0.08, sz * (halfD + 0.42), 0.24, hedge);
    }
  }

  // Mown grass patch per grid square with wildflowers.
  const pal = dark ? C.grassNight : C.grassDay;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const wx = col + 0.5 - halfW;
      const wz = (row + 0.5 - size / 2) * zStep;
      const hVar = (hash(col * 1.9, row * 2.7) - 0.5) * 0.012;
      const tone = pal[((col & 1) + (hash(col, row) > 0.6 ? 1 : 0)) % 3];
      r.material('grass');
      r.push();
      r.translate(wx, hVar, wz);
      r.scale(1, 1, zStep);
      r.mesh(turf, 0, 0, 0, tone);
      r.pop();
      if (hash(col + 19, row + 11) > 0.45) {
        const fx = wx - 0.26 + hash(row, col) * 0.12;
        const fz = wz + 0.26 * zStep;
        r.material('ceramic');
        r.sphere(fx, 0.045 + hVar, fz, 0.038, dark ? C.flowerNight : ((row + col) % 2 === 0 ? C.daisy : C.butter));
      }
    }
  }

  // Weathered chestnut fence posts at every grid intersection.
  r.material('wood');
  for (let pr = 0; pr <= size; pr++) {
    for (let pc = 0; pc <= size; pc++) {
      const wx = pc - halfW;
      const wz = (pr - size / 2) * zStep;
      r.cylinder(wx, 0.08, wz, 0.088, 0.14, C.postBase);
      r.cylinder(wx, 0.22, wz, 0.068, 0.34, C.postBody);
      r.box(wx, 0.4, wz, 0.15, 0.04, 0.15, C.postCap, 0.012);
    }
  }
}

function drawSheep3D(r: Renderer3D, wx: number, wz: number, facing: number, nod: number) {
  r.shadow(wx, 0.035, wz, 0.44, 0.32);
  r.push();
  r.translate(wx, 0.18, wz);
  r.rotateY(facing > 0 ? 0.25 : Math.PI - 0.25);
  r.material('matte');
  for (const sx of [-0.1, 0.1]) for (const sz of [-0.07, 0.07]) r.cylinder(sx, -0.09, sz, 0.025, 0.14, C.sheepHead);
  r.material('felt');
  r.push(); r.scale(0.18, 0.13, 0.14); r.sphere(0, 0.02, 0, 1, C.wool); r.pop();
  r.sphere(-0.08, 0.03, 0.04, 0.095, C.woolShade);
  r.sphere(0.06, 0.05, -0.04, 0.09, C.wool);
  r.sphere(-0.18, 0.03, 0, 0.045, C.wool);
  r.push();
  r.translate(0.18, 0.02 - nod * 0.1, 0);
  r.rotateZ(-nod * 0.65);
  r.material('matte');
  r.push(); r.scale(0.09, 0.07, 0.07); r.sphere(0.04, 0, 0, 1, C.sheepHead); r.pop();
  r.box(0.02, 0.05, 0.075, 0.05, 0.025, 0.025, C.sheepHead, 0.008);
  r.box(0.02, 0.05, -0.075, 0.05, 0.025, 0.025, C.sheepHead, 0.008);
  r.pop();
  r.pop();
}

export function drawMeadow3D(r: Renderer3D, camera: Camera, s: DrawState) {
  const dark = r.theme.dark;
  const size = s.size;
  const topo = gridTopo(size);
  const zStep = 1 / SIN_P;
  const halfW = size / 2;

  staticState = s;
  staticDark = dark;
  const p = s.puzzle;
  const staticKey = `${dark ? 'n' : 'd'}:${size}:${p ? `${p.level}:${p.seed}:${p.puzzleIndex}` : 'wait'}`;

  r.begin(camera, dark ? LOOK_NIGHT : LOOK_DAY);
  r.still('meadow', bake, drawStaticMeadow, staticKey);

  // Brightened pasture tiles strictly inside the closed fence loop.
  if (s.won) {
    const winPal = dark ? C.grassWinNight : C.grassWinDay;
    r.material('grass');
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (s.inside[row * size + col] !== 1) continue;
        const wx = col + 0.5 - halfW;
        const wz = (row + 0.5 - size / 2) * zStep;
        r.box(wx, 0.032, wz, 0.94, 0.02, 0.94 * zStep, winPal[(row + col) % 3], 0.01);
      }
    }
  }

  // Enamelled ivory clue plaques seated flat on the meadow.
  if (p && !s.making) {
    r.material('ceramic');
    const pFill = dark ? C.plaqueNight : C.plaqueDay;
    const pRim = dark ? C.plaqueRimNight : C.plaqueRimDay;
    for (let c = 0; c < topo.numCells; c++) {
      if (p.clues[c] < 0) continue;
      const row = (c / size) | 0;
      const col = c % size;
      const wx = col + 0.5 - halfW;
      const wz = (row + 0.5 - size / 2) * zStep;
      r.shadow(wx, 0.036, wz, 0.58, 0.58 * zStep);
      r.box(wx, 0.05, wz, 0.56, 0.04, 0.56 * zStep, pRim, 0.04);
      r.box(wx, 0.072, wz, 0.49, 0.028, 0.49 * zStep, pFill, 0.035);
    }
  }

  // Two-rail chestnut fences with drop bounce and travelling win wave; crossed twigs for crosses.
  const wavePos = s.won && !r.reducedMotion && s.waveT < 1 ? s.waveT * s.loopOrder.edges.length : -10;
  r.material('wood');
  for (let e = 0; e < topo.numEdges; e++) {
    const st = s.edges[e];
    if (st === 0) continue;
    const info = topo.edgeInfo[e];
    const ax = info.c - halfW;
    const az = (info.r - size / 2) * zStep;
    const bx = info.horiz ? ax + 1 : ax;
    const bz = info.horiz ? az : az + zStep;
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    if (st === 1) {
      const len = info.horiz ? 0.96 : 0.96 * zStep;
      const drop = r.reducedMotion ? 1 : s.edgeDrop[e];
      const b1 = bounceProgress(Math.min(1, drop * 1.35));
      const b2 = bounceProgress(Math.max(0, Math.min(1, (drop - 0.12) * 1.35)));
      let glow = 0;
      if (wavePos >= 0) {
        const idx = s.loopOrder.edges.indexOf(e);
        if (idx >= 0) glow = Math.max(0, 1 - Math.abs(idx - wavePos) / 2.2);
      }
      r.push();
      r.translate(mx, 0, mz);
      if (!info.horiz) r.rotateY(Math.PI / 2);
      r.shadow(0, 0.035, 0, len, 0.18);
      if (glow > 0.15) r.glow(glow * 0.75);
      r.box(0, 0.16 + (1 - b1) * 0.45, 0, len, 0.068, 0.044, glow > 0.15 ? C.railWave : C.railLow, 0.01);
      if (drop > 0.12) {
        r.box(0, 0.31 + (1 - b2) * 0.55, 0, len, 0.068, 0.046, glow > 0.15 ? C.railWave : C.railTop, 0.01);
      }
      r.pop();
    } else {
      r.push();
      r.translate(mx, 0.052, mz);
      r.rotateY(Math.PI / 4);
      r.box(0, 0, 0, 0.24, 0.026, 0.036, C.twigA, 0.008);
      r.rotateY(Math.PI / 2);
      r.box(0, 0.012, 0, 0.24, 0.026, 0.036, C.twigB, 0.008);
      r.pop();
    }
  }

  // Evening dusk lanterns on every fourth post of the closed fence loop.
  if (s.won && dark) {
    const posts = s.loopOrder.posts;
    for (let i = 0; i < posts.length; i += 4) {
      const post = posts[i];
      const pr = (post / (size + 1)) | 0;
      const pc = post % (size + 1);
      const wx = pc - halfW;
      const wz = (pr - size / 2) * zStep;
      r.material('steel');
      r.box(wx, 0.44, wz, 0.13, 0.025, 0.13, C.lanternIron, 0.006);
      r.cone(wx, 0.59, wz, 0.1, 0.08, C.lanternIron);
      r.material('glass');
      r.push();
      r.glow(0.95);
      r.box(wx, 0.51, wz, 0.085, 0.11, 0.085, C.lanternGlow, 0.01);
      r.pop();
      r.halo(wx, 0.51, wz, 0.72, C.lanternHalo);
    }
  }

  // Three grazing sheep strictly inside the closed meadow.
  if (s.won) {
    for (let i = 0; i < s.sheep.length; i++) {
      const sh = s.sheep[i];
      const wx = sh.c + 0.5 - halfW;
      const wz = (sh.r + 0.5 - size / 2) * zStep;
      const nod = r.reducedMotion ? 0.5 : 0.45 + 0.45 * Math.sin(s.time * 2.1 + sh.phase);
      drawSheep3D(r, wx, wz, sh.facing, nod);
    }
  }
}
