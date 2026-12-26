/** 3D luthier workbench with baked soundboard, turned brass bell, steel diamond bridge, vibrating strings, and harmonic motes. */
import { hex, withAlpha } from '../../gl/color';
import { bake } from '../../gl3d/bake';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import { lathe, plate, type Point2 } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { APPROACH_BEATS, comboMultFor, judgedBeatOf } from './rules';
import type { DrawState } from './view2d';

const DEG = Math.PI / 180;

/** Builds a smooth round outline of `sides` points (strictly >= 72 when round, no duplicates, CCW). */
export function makeCircleOutline(radius: number, sides = 72): Point2[] {
  const pts: Point2[] = new Array(sides);
  for (let i = 0; i < sides; i++) {
    const a = (i * Math.PI * 2) / sides;
    pts[i] = [Math.cos(a) * radius, Math.sin(a) * radius];
  }
  return pts;
}

export const BELL_DISC_OUTLINE: readonly Point2[] = makeCircleOutline(0.92, 72);
export const DIAMOND_BRIDGE_OUTLINE: readonly Point2[] = [
  [0, -0.96],
  [0.96, 0],
  [0, 0.96],
  [-0.96, 0],
];

const BELL_PROFILE: readonly Point2[] = [
  [0, 0],
  [0.84, 0],
  [0.96, 0.08],
  [0.94, 0.24],
  [0.84, 0.34],
  [0.66, 0.34],
  [0.58, 0.16],
  [0, 0.16],
];

const LUTHIER_DAY: Mood = {
  ...DAY,
  key: { direction: [-0.42, 0.78, 0.46], color: [2.25, 2.12, 1.92], soft: 0.11 },
  sky: [0.46, 0.5, 0.58],
  bounce: [0.38, 0.32, 0.25],
  exposure: 0.95,
  vignette: 0.16,
  backdrop: {
    top: [0.24, 0.2, 0.17],
    middle: [0.46, 0.38, 0.3],
    bottom: [0.3, 0.24, 0.19],
    horizon: 0.38,
  },
};

// Evening rim balances warm tube lamp against cool indigo so inks stay true without shifting pink.
const LUTHIER_EVENING: Mood = {
  ...EVENING,
  pool: undefined,
  key: { direction: [-0.4, 0.8, 0.45], color: [1.55, 1.52, 1.62], soft: 0.09 },
  sky: [0.2, 0.26, 0.38],
  bounce: [0.18, 0.18, 0.22],
  rim: { direction: [0.6, 0.42, -0.66], color: [0.78, 1.02, 1.48] },
  window: { direction: [0.16, 0.72, -0.66], outer: 0.94, inner: 0.985, color: [1.1, 1.32, 1.82] },
  exposure: 1.08,
  saturation: 1.02,
  vignette: 0.28,
  backdrop: {
    top: [0.028, 0.036, 0.068],
    middle: [0.064, 0.072, 0.115],
    bottom: [0.038, 0.044, 0.074],
    horizon: 0.36,
  },
};

const STAGE_BOUNDS = { min: [-7, -0.8, -5] as const, max: [7, 4.2, 5] as const };

const LOOK_DAY: SceneLook = {
  whole: true,
  stage: STAGE_BOUNDS,
  mood: LUTHIER_DAY,
  background: hex(0x524438),
};

const LOOK_EVENING: SceneLook = {
  whole: true,
  stage: STAGE_BOUNDS,
  mood: LUTHIER_EVENING,
  background: hex(0x161a2e),
};

const C = {
  benchDay: hex(0x4a3425),
  benchEvening: hex(0x231a15),
  boardLight: hex(0x9a6b41),
  boardMid: hex(0x7c5333),
  boardDark: hex(0x543622),
  purfling: hex(0x2d1c13),
  felt: hex(0x1b2131),
  brass: hex(0xd4a246),
  brassBright: hex(0xf6cf68),
  brassDark: hex(0x886122),
  steel: hex(0xb3c0d1),
  steelBright: hex(0xdcf3fa),
  steelDark: hex(0x596678),
  ivory: hex(0xede5d2),
  cyan: hex(0x32cce3),
  gold: hex(0xf4c852),
  chord: hex(0xf4a261),
  error: hex(0xe76f51),
  mote: withAlpha(hex(0xf6cf68), 0.72),
  wallDay: hex(0x6b5340),
  wallEvening: hex(0x262c44),
  lampGlass: hex(0xffe19c),
} as const;

function drawStaticWorkbench(r: Renderer3D, dark: boolean): void {
  // Deep oiled walnut workbench surface.
  r.material('wood', 1);
  r.box(0, -0.34, 0, 26, 0.36, 20, dark ? C.benchEvening : C.benchDay, 0);
  // Warm vertical workshop acoustic slats behind the bench.
  for (let i = -8; i <= 8; i++) {
    r.material('wood', i + 20);
    r.box(i * 1.15, 2.2, -5.2, 1.04, 5.4, 0.24, dark ? C.wallEvening : C.wallDay, 0.03);
  }
  // Flamed maple/spruce soundboard body with two close tones & chamfered purfling rim.
  r.material('polish', 3);
  r.box(0, -0.02, 0.4, 6.2, 0.28, 3.6, C.purfling, 0.06);
  r.material('varnish', 5);
  r.box(0, 0.06, 0.4, 5.88, 0.22, 3.28, dark ? C.boardDark : C.boardMid, 0.05);
  r.box(0, 0.14, 0.4, 5.2, 0.1, 2.7, dark ? C.boardMid : C.boardLight, 0.04);
  // Carved dark recessed f-hole rosette and bone bridge nut.
  r.material('matte');
  r.cylinder(0, 0.196, 0.4, 0.56, 0.02, C.purfling);
  r.material('brass', 7);
  r.cylinder(0, 0.205, 0.4, 0.62, 0.015, C.brassDark);
  r.material('ceramic');
  r.box(0, 0.22, -0.78, 3.2, 0.09, 0.16, C.ivory, 0.02);
  // Corner brass bolts securing soundboard to the bench.
  r.material('brass', 9);
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) {
      r.cylinder(sx * 2.78, 0.19, 0.4 + sz * 1.48, 0.09, 0.08, C.brass);
    }
  }
  // Overhead tube lamp housing far back for depth & atmosphere.
  r.material('brass', 12);
  r.box(0, 2.55, -2.5, 4.4, 0.18, 0.34, C.brassDark, 0.04);
  r.material('brass', 13);
  r.box(0, 2.42, -2.5, 3.9, 0.1, 0.22, C.lampGlass, 0.02);
}

export interface View3D {
  fit(layout: Layout): void;
  draw(r3: Renderer3D, ds: DrawState): void;
}

export function createView3D(initial: Layout): View3D {
  const bellMesh = lathe(BELL_PROFILE, 24);
  const diamondMesh = plate(DIAMOND_BRIDGE_OUTLINE, 0.22, 0.04);
  const roundDiscMesh = plate(BELL_DISC_OUTLINE, 0.08, 0.02);

  let layout = initial;
  let camera = createPerspectiveCamera(layout, {
    target: [0, 0.1, 0.45],
    distance: layout.wide ? 8.2 : 9.4,
    pitch: 56 * DEG,
    fov: 38 * DEG,
    near: 0.8,
    far: 55,
  });

  function updateCamera(next: Layout): void {
    layout = next;
    const distance = next.wide ? Math.max(7.2, 12.2 / (next.width / next.height)) : 9.4;
    camera = createPerspectiveCamera(next, {
      area: { x: 0, y: 0, width: next.width, height: next.height },
      target: [0, next.wide ? 0.15 : 0.4, next.wide ? 0.45 : 0.15],
      distance,
      pitch: next.wide ? 54 * DEG : 58 * DEG,
      fov: next.wide ? 38 * DEG : 42 * DEG,
      near: 0.8,
      far: 55,
    });
  }
  updateCamera(initial);

  return {
    fit(next) {
      updateCamera(next);
    },
    draw(r3, ds) {
      const dark = r3.theme.dark;
      const still = r3.reducedMotion;
      const { play, downL, downR } = ds;
      r3.begin(camera, dark ? LOOK_EVENING : LOOK_DAY);

      const bakeKey = dark ? 'luthier:d' : 'luthier:l';
      r3.still('luthier', bake, (b) => drawStaticWorkbench(b, dark), bakeKey);

      const lx = -1.75;
      const rx = 1.75;
      const rz = 0.72;
      const ageL = play.beat - play.hitBeatL;
      const ageR = play.beat - play.hitBeatR;
      const flareL = ageL >= 0 && ageL < 0.4 ? 1 - ageL / 0.4 : 0;
      const flareR = ageR >= 0 && ageR < 0.4 ? 1 - ageR / 0.4 : 0;
      const mashL = play.beat - play.mashBeatL >= 0 && play.beat - play.mashBeatL < 0.28 ? 1 - (play.beat - play.mashBeatL) / 0.28 : 0;
      const mashR = play.beat - play.mashBeatR >= 0 && play.beat - play.mashBeatR < 0.28 ? 1 - (play.beat - play.mashBeatR) / 0.28 : 0;

      // Contact shadows under both resonators.
      r3.shadow(lx, 0.195, rz, 2.2, 2.2);
      r3.shadow(rx, 0.195, rz, 2.2, 2.2);

      // Left resonator: turned burnished brass bell.
      r3.push();
      r3.translate(lx, 0.19 - (downL && !still ? 0.04 : 0), rz);
      r3.material('brass', 1);
      r3.glow(flareL * 0.4);
      r3.mesh(bellMesh, 0, 0, 0, mashL > 0.1 ? C.error : flareL > 0.1 ? C.brassBright : C.brass);
      r3.glow(0);
      r3.material('felt', 2);
      r3.cylinder(0, 0.34, 0, 0.56, 0.04, play.holdL && !play.holdL.needsRegrip ? C.cyan : C.felt);
      r3.material('brass', 4);
      r3.push();
      r3.rotateX(-Math.PI / 2);
      r3.scale(0.32, 0.32, 1);
      r3.mesh(roundDiscMesh, 0, 0, 0.38, flareL > 0.1 ? C.gold : C.brassDark);
      r3.pop();
      r3.pop();

      // Right resonator: bevelled brushed-steel diamond bridge.
      r3.push();
      r3.translate(rx, 0.28 - (downR && !still ? 0.04 : 0), rz);
      r3.rotateX(-Math.PI / 2);
      r3.material('steel', 1);
      r3.glow(flareR * 0.4);
      r3.mesh(diamondMesh, 0, 0, 0, mashR > 0.1 ? C.error : flareR > 0.1 ? C.steelBright : C.steel);
      r3.glow(0);
      r3.material('felt', 3);
      r3.scale(0.62, 0.62, 0.7);
      r3.mesh(diamondMesh, 0, 0, 0.12, play.holdR && !play.holdR.needsRegrip ? C.gold : C.felt);
      r3.pop();

      // Vibrating striker arms behind the resonators.
      for (let side = 0; side < 2; side++) {
        const sx = side === 0 ? lx * 0.52 : rx * 0.52;
        const flare = side === 0 ? flareL : flareR;
        const tilt = still ? 0 : flare * 0.28;
        r3.push();
        r3.translate(sx, 0.66, -0.58);
        r3.rotateY(side === 0 ? 0.32 : -0.32);
        r3.rotateX(0.62 + tilt);
        r3.material('wood', 30 + side);
        r3.box(0, 0, 0.45, 0.1, 0.09, 0.9, C.boardMid, 0.02);
        r3.material('felt', 40 + side);
        r3.sphere(0, 0, 0.92, 0.11, side === 0 ? C.cyan : C.gold);
        r3.pop();
      }

      // 5 taut vibrating strings across the soundboard bridge.
      r3.material('steel', 15);
      for (let s = -2; s <= 2; s++) {
        const sz = rz + s * 0.22;
        const hitAge = s < 0 ? ageL : ageR;
        const vib = !still && hitAge >= 0 && hitAge < 0.7 ? Math.sin(ds.timeSec * 45 + s) * (1 - hitAge / 0.7) * 0.045 : 0;
        r3.box(0, 0.26 + vib, sz, 3.6, 0.022, 0.022, s % 2 === 0 ? C.brass : C.steel, 0);
      }

      // Approaching 3D pulse rings gliding down around each resonator.
      const judgedBeat = judgedBeatOf(play) + (ds.aheadSec * play.chart.tempo) / 60;
      const cues = play.chart.cues;
      r3.material('enamel', 50);
      for (let i = play.cursor; i < cues.length; i++) {
        const cue = cues[i];
        const ahead = cue.beat - judgedBeat;
        if (ahead > APPROACH_BEATS) break;
        if (ahead < -0.2 || play.cues[i].status === 3) continue;
        const p = 1 - Math.max(0, ahead) / APPROACH_BEATS;
        const y = 0.26 + (1 - p) * 0.65;
        const isChord = cue.lane === 2;
        const col = isChord ? C.chord : cue.lane === 0 ? C.cyan : C.gold;
        const rRad = 0.88 + (1 - p) * 0.56;
        if (cue.lane === 0 || isChord) {
          for (let seg = 0; seg < 8; seg++) {
            const a = (seg * Math.PI) / 4;
            r3.push();
            r3.translate(lx + Math.cos(a) * rRad, y, rz + Math.sin(a) * rRad);
            r3.rotateY(-a + Math.PI / 2);
            r3.box(0, 0, 0, rRad * 0.76, 0.06, 0.08, col, 0.01);
            r3.pop();
          }
        }
        if (cue.lane === 1 || isChord) {
          for (let seg = 0; seg < 4; seg++) {
            const a = (seg * Math.PI) / 2 + Math.PI / 4;
            r3.push();
            r3.translate(rx + Math.cos(a) * rRad * 0.72, y, rz + Math.sin(a) * rRad * 0.72);
            r3.rotateY(-a + Math.PI / 2);
            r3.box(0, 0, 0, rRad * 1.38, 0.06, 0.08, col, 0.01);
            r3.pop();
          }
        }
      }

      // Floating brass harmonic motes at x3 / x4 streak (hidden under reduced motion).
      const mult = comboMultFor(play.combo);
      if (!still && mult >= 3) {
        const count = mult === 4 ? 6 : 3;
        r3.material('brass', 70);
        for (let m = 0; m < count; m++) {
          const ph = (ds.timeSec * 0.9 + m / count) % 1;
          const mx = (m % 2 === 0 ? lx : rx) + Math.sin(ds.timeSec * 2 + m * 2.1) * 0.55;
          const my = 0.55 + ph * 1.4;
          const mz = rz + Math.cos(ds.timeSec * 1.8 + m) * 0.45;
          r3.sphere(mx, my, mz, 0.055 * (1 - ph * 0.6), C.mote);
        }
      }
    },
  };
}
