/** The hours of the mountain: light, haze, what lies behind. Linear light, as in src/gl3d/moods.ts. */
import type { Mood } from '../../gl3d/moods';
import type { Lamp, MutableVec3, SceneLook, Vec3 } from '../../gl3d/types';

export type Hour = 'morning' | 'evening' | 'night' | 'storm';

interface Sky {
  mood: Mood;
  /** Colour of what the skis leave in the snow, and of the soft discs. */
  mark: readonly [number, number, number, number];
  /** Snow and rock of the peaks, in the light and in the shade, then the sea of clouds; all of them give their own light, as far things do. */
  peaks: { lit: number; shade: number; rock: number; clouds: number; low: number };
  sun: { color: readonly [number, number, number, number]; size: number };
  flakes: number;
}

const from = (x: number, y: number, z: number): Vec3 => [x, y, z];
const none = { radius: 0.55, strength: 0.3 };

export const SKIES: Readonly<Record<Hour, Sky>> = {
  morning: {
    mood: {
      key: { direction: from(-0.62, 0.42, -0.5), color: [1.62, 1.4, 1.1], soft: 0.13 },
      shadow: 0.96,
      sky: [0.3, 0.42, 0.68], bounce: [0.36, 0.42, 0.54],
      rim: { direction: from(0.5, 0.4, -0.72), color: [0.5, 0.5, 0.52] },
      window: { direction: from(-0.42, 0.62, -0.66), outer: 0.93, inner: 0.98, color: [2.4, 2.6, 2.9] },
      occlusion: none,
      haze: { color: [0.42, 0.62, 0.9], density: 0.0013, start: 50, most: 0.86, sun: [0.5, 0.34, 0.12] },
      exposure: 1, saturation: 1.12, vignette: 0.16, shine: 0,
      backdrop: { top: [0.02, 0.14, 0.52], middle: [0.36, 0.62, 0.92], bottom: [0.6, 0.76, 0.93], horizon: 0.42 },
    },
    mark: [0.2, 0.36, 0.68, 0.3],
    peaks: { lit: 0xf3f6ff, shade: 0x6d95dc, rock: 0x43558c, clouds: 0xeaf2ff, low: 0xb9d2f4 },
    sun: { color: [1, 0.94, 0.75, 0.85], size: 620 },
    flakes: 0.35,
  },
  evening: {
    mood: {
      key: { direction: from(-0.6, 0.27, -0.6), color: [2.05, 1.08, 0.5], soft: 0.16 },
      shadow: 0.94,
      sky: [0.3, 0.3, 0.66], bounce: [0.46, 0.28, 0.4],
      rim: { direction: from(0.5, 0.45, -0.72), color: [0.8, 0.42, 0.52] },
      window: { direction: from(-0.6, 0.4, -0.66), outer: 0.9, inner: 0.99, color: [3, 1.7, 0.9] },
      occlusion: none,
      haze: { color: [0.62, 0.36, 0.5], density: 0.0016, start: 45, most: 0.88, sun: [0.85, 0.4, 0.05] },
      exposure: 1, saturation: 1.12, vignette: 0.2, shine: 0,
      backdrop: { top: [0.07, 0.09, 0.36], middle: [0.86, 0.36, 0.34], bottom: [0.95, 0.52, 0.36], horizon: 0.4 },
    },
    mark: [0.3, 0.2, 0.55, 0.32],
    peaks: { lit: 0xffc3a0, shade: 0x8d6fb8, rock: 0x6d4f86, clouds: 0xffcdb4, low: 0xc792c0 },
    sun: { color: [1, 0.72, 0.36, 0.95], size: 900 },
    flakes: 0.35,
  },
  night: {
    mood: {
      key: { direction: from(0.5, 0.6, -0.5), color: [0.42, 0.55, 0.95], soft: 0.15 },
      shadow: 0.9,
      sky: [0.075, 0.12, 0.3], bounce: [0.08, 0.1, 0.22],
      rim: { direction: from(-0.5, 0.4, -0.72), color: [0.3, 0.42, 0.8] },
      window: { direction: from(0.5, 0.6, -0.6), outer: 0.95, inner: 0.99, color: [0.8, 1, 1.6] },
      occlusion: none,
      haze: { color: [0.035, 0.07, 0.19], density: 0.0022, start: 40, most: 0.88, sun: [0.03, 0.05, 0.1] },
      exposure: 1.18, saturation: 1.1, vignette: 0.32, shine: 0,
      backdrop: { top: [0.004, 0.008, 0.045], middle: [0.03, 0.055, 0.19], bottom: [0.05, 0.09, 0.25], horizon: 0.42 },
    },
    mark: [0.02, 0.05, 0.2, 0.42],
    peaks: { lit: 0x5f7cc4, shade: 0x26376f, rock: 0x1d2a57, clouds: 0x3d5696, low: 0x21336b },
    sun: { color: [0.7, 0.82, 1, 0.6], size: 300 },
    flakes: 0.5,
  },
  storm: {
    mood: {
      key: { direction: from(-0.4, 0.8, -0.3), color: [0.62, 0.66, 0.74], soft: 0.3 },
      shadow: 0.6,
      sky: [0.42, 0.5, 0.64], bounce: [0.34, 0.4, 0.5],
      rim: { direction: from(0.5, 0.4, -0.72), color: [0.3, 0.34, 0.42] },
      window: { direction: from(-0.42, 0.62, -0.66), outer: 0.93, inner: 0.98, color: [1, 1.1, 1.3] },
      occlusion: none,
      haze: { color: [0.5, 0.6, 0.74], density: 0.0085, start: 14, most: 0.95, sun: [0.1, 0.1, 0.1] },
      exposure: 1, saturation: 1.06, vignette: 0.22, shine: 0,
      backdrop: { top: [0.3, 0.4, 0.56], middle: [0.5, 0.6, 0.74], bottom: [0.56, 0.66, 0.8], horizon: 0.42 },
    },
    mark: [0.25, 0.36, 0.55, 0.26],
    peaks: { lit: 0xdce6f4, shade: 0xb4c4dc, rock: 0x9aaac6, clouds: 0xdfe8f5, low: 0xc4d2e6 },
    sun: { color: [1, 1, 1, 0], size: 1 },
    flakes: 1,
  },
};

export interface HourLook extends SceneLook { lamps: Lamp[]; stage: { min: MutableVec3; max: MutableVec3 }; shadows: number }
export const lookOf = (hour: Hour): HourLook => ({
  mood: SKIES[hour].mood, whole: true, shadow: SKIES[hour].mark, stage: { min: [0, 0, 0], max: [1, 1, 1] }, shadows: 0,
  lamps: hour === 'night' ? [{ at: [0, 0, 0], color: [1.9, 1.5, 1], reach: 7 }, { at: [0, 0, 0], color: [3.4, 1.7, 0.6], reach: 5 }] : [],
});
