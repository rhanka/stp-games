import {
  ANGLE_STEP,
  type ChapterId,
  flight,
  FORCE_STEPS,
  type Launch,
  type LevelDef,
  LEVELS_PER_CHAPTER,
  MAX_FORCE,
  MIN_FORCE,
  RING_RADIUS,
  roundLaunch,
} from './rules';

/**
 * 36 handcrafted levels across 4 chapters of 9, defined in the upright 9 x 14 map.
 * New ideas appear alone on their first level:
 * - L5 (ch 1, idx 4): ringed planet
 * - L11 (ch 2, idx 1): turning moon
 * - L19 (ch 3, idx 0): dark star (pusher)
 * - L25 (ch 3, idx 6): dust cloud (sand tray)
 */
export const LEVELS: readonly LevelDef[] = [
  // ---- Chapter 1: Planets & Ringed Planet (levels 1-9) ----
  {
    id: 1, chapter: 1, index: 0, par: 2,
    launch: { x: 4.5, y: 12.2 }, target: { x: 4.7, y: 2 },
    bodies: [
      { kind: 'planet', x: 7.6, y: 7.2, r: 0.55, mu: 10, matter: 'stone' },
    ],
    beacons: [{ x: 3.6, y: 6.8 }],
    answer: { angle: -15.5, force: 0.35 },
  },
  {
    id: 2, chapter: 1, index: 1, par: 2,
    launch: { x: 4.5, y: 12.2 }, target: { x: 3.8, y: 2 },
    bodies: [
      { kind: 'planet', x: 1, y: 7.2, r: 0.58, mu: 14, matter: 'copper' },
    ],
    beacons: [{ x: 5.2, y: 6.7 }],
    answer: { angle: 5.5, force: 0.6 },
  },
  {
    id: 3, chapter: 1, index: 2, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 7.4, y: 2.1 },
    bodies: [
      { kind: 'planet', x: 6.4, y: 6.6, r: 0.6, mu: 12, matter: 'glass' },
    ],
    beacons: [{ x: 6.3, y: 9.9 }, { x: 8, y: 4.4 }],
    answer: { angle: 28.5, force: 0.85 },
  },
  {
    id: 4, chapter: 1, index: 3, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 7, y: 2 },
    bodies: [
      { kind: 'planet', x: 1.2, y: 7.5, r: 0.52, mu: 10, matter: 'ivory' },
      { kind: 'planet', x: 6.2, y: 5.4, r: 0.52, mu: 10, matter: 'stone' },
    ],
    beacons: [{ x: 4.7, y: 9.9 }, { x: 5.2, y: 3.9 }],
    answer: { angle: 7.5, force: 0.3 },
  },
  {
    // New idea alone: ringed planet (stronger pull)
    id: 5, chapter: 1, index: 4, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 3.1, y: 2 },
    bodies: [
      { kind: 'ringed', x: 7, y: 5.9, r: 0.7, mu: 27, matter: 'copper', ringTilt: 0.35 },
    ],
    beacons: [{ x: 3.1, y: 9.6 }, { x: 2.4, y: 4.4 }],
    answer: { angle: -32, force: 0.4 },
  },
  {
    id: 6, chapter: 1, index: 5, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 2.8, y: 2.1 },
    bodies: [
      { kind: 'ringed', x: 2.8, y: 6.7, r: 0.72, mu: 24, matter: 'glass', ringTilt: -0.3 },
    ],
    beacons: [{ x: 2.7, y: 10.1 }, { x: 1.8, y: 4.3 }],
    answer: { angle: -42.5, force: 0.5 },
  },
  {
    id: 7, chapter: 1, index: 6, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 3.6, y: 2 },
    bodies: [
      { kind: 'planet', x: 2.9, y: 8.7, r: 0.55, mu: 17, matter: 'stone' },
      { kind: 'planet', x: 8, y: 4, r: 0.55, mu: 16, matter: 'copper' },
    ],
    beacons: [{ x: 2.3, y: 9.8 }, { x: 2.8, y: 4.2 }],
    answer: { angle: -44, force: 0.6 },
  },
  {
    id: 8, chapter: 1, index: 7, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 5.1, y: 2 },
    bodies: [
      { kind: 'ringed', x: 6, y: 6.4, r: 0.68, mu: 28, matter: 'copper', ringTilt: 0.4 },
      { kind: 'planet', x: 1, y: 3.4, r: 0.48, mu: 7, matter: 'ivory' },
    ],
    beacons: [{ x: 6.4, y: 10 }, { x: 6.9, y: 4 }],
    answer: { angle: 33, force: 0.625 },
  },
  {
    id: 9, chapter: 1, index: 8, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 7.6, y: 2 },
    bodies: [
      { kind: 'planet', x: 2.3, y: 9.2, r: 0.5, mu: 14, matter: 'ivory' },
      { kind: 'ringed', x: 7.1, y: 6.7, r: 0.68, mu: 27, matter: 'glass', ringTilt: -0.35 },
      { kind: 'planet', x: 3.1, y: 3.4, r: 0.48, mu: 11, matter: 'stone' },
    ],
    beacons: [{ x: 6.6, y: 10.1 }, { x: 8.2, y: 4.4 }],
    answer: { angle: 40, force: 0.95 },
  },

  // ---- Chapter 2: Turning Moons (levels 10-18) ----
  {
    id: 10, chapter: 2, index: 0, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 6.1, y: 2 },
    bodies: [
      { kind: 'planet', x: 1.5, y: 7.8, r: 0.52, mu: 13, matter: 'stone' },
      { kind: 'ringed', x: 6, y: 4.6, r: 0.68, mu: 21, matter: 'copper', ringTilt: 0.3 },
    ],
    beacons: [{ x: 6.2, y: 10.1 }, { x: 7.6, y: 4.8 }],
    answer: { angle: 30, force: 0.6 },
  },
  {
    // New idea alone: turning moon (no other body)
    id: 11, chapter: 2, index: 1, par: 2,
    launch: { x: 4.5, y: 12.2 }, target: { x: 6.1, y: 2 },
    bodies: [
      { kind: 'moon', cx: 3.5, cy: 7.4, orbitR: 2.4, orbitSpeed: 0.5, phase: 0.2, r: 0.38, mu: 8 },
    ],
    beacons: [{ x: 6.9, y: 6.8 }],
    answer: { angle: 28.5, force: 0.6 },
  },
  {
    id: 12, chapter: 2, index: 2, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 4.4, y: 2 },
    bodies: [
      { kind: 'planet', x: 7.5, y: 6.2, r: 0.55, mu: 16, matter: 'glass' },
      { kind: 'moon', cx: 4.5, cy: 6.1, orbitR: 2.2, orbitSpeed: -0.6, phase: 2.8, r: 0.36, mu: 10 },
    ],
    beacons: [{ x: 2.9, y: 10 }, { x: 3.4, y: 4.3 }],
    answer: { angle: -34.5, force: 0.45 },
  },
  {
    id: 13, chapter: 2, index: 3, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 2, y: 2 },
    bodies: [
      { kind: 'ringed', x: 2.4, y: 7.8, r: 0.68, mu: 24, matter: 'copper', ringTilt: 0.35 },
      { kind: 'moon', cx: 5.5, cy: 5.3, orbitR: 1.9, orbitSpeed: 0.7, phase: 0, r: 0.34, mu: 4 },
    ],
    beacons: [{ x: 2.2, y: 10 }, { x: 1.2, y: 4.2 }],
    answer: { angle: -47.5, force: 0.625 },
  },
  {
    id: 14, chapter: 2, index: 4, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 4.9, y: 2 },
    bodies: [
      { kind: 'moon', cx: 4.4, cy: 7.9, orbitR: 2.2, orbitSpeed: 0.7, phase: 0.1, r: 0.36, mu: 8 },
      { kind: 'moon', cx: 5.7, cy: 5.7, orbitR: 2.2, orbitSpeed: -0.65, phase: 3, r: 0.36, mu: 5 },
    ],
    beacons: [{ x: 3.4, y: 9.3 }, { x: 4, y: 4.1 }],
    answer: { angle: -21, force: 0.5 },
  },
  {
    id: 15, chapter: 2, index: 5, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 4.5, y: 2 },
    bodies: [
      { kind: 'planet', x: 7.8, y: 7, r: 0.56, mu: 17, matter: 'ivory' },
      { kind: 'moon', cx: 5.5, cy: 5.1, orbitR: 1.8, orbitSpeed: 0.85, phase: 1.8, r: 0.34, mu: 5 },
    ],
    beacons: [{ x: 3, y: 10.1 }, { x: 2.9, y: 4.5 }],
    answer: { angle: -31.5, force: 0.3 },
  },
  {
    id: 16, chapter: 2, index: 6, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 3.4, y: 2 },
    bodies: [
      { kind: 'ringed', x: 7.4, y: 5.9, r: 0.68, mu: 24, matter: 'glass', ringTilt: -0.3 },
      { kind: 'moon', cx: 4.9, cy: 7.8, orbitR: 2.5, orbitSpeed: 0.55, phase: 2.4, r: 0.35, mu: 10 },
    ],
    beacons: [{ x: 2.2, y: 10.1 }, { x: 2, y: 3.9 }],
    answer: { angle: -51.5, force: 0.475 },
  },
  {
    id: 17, chapter: 2, index: 7, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 3.2, y: 2.1 },
    bodies: [
      { kind: 'planet', x: 3.3, y: 7.5, r: 0.52, mu: 17, matter: 'stone' },
      { kind: 'planet', x: 8, y: 5.5, r: 0.52, mu: 13, matter: 'copper' },
      { kind: 'moon', cx: 5.6, cy: 6.2, orbitR: 2.1, orbitSpeed: -0.75, phase: 0.3, r: 0.34, mu: 7 },
    ],
    beacons: [{ x: 2.5, y: 10 }, { x: 2.1, y: 4.3 }],
    answer: { angle: -41.5, force: 0.55 },
  },
  {
    id: 18, chapter: 2, index: 8, par: 5,
    launch: { x: 4.5, y: 12.2 }, target: { x: 2, y: 2 },
    bodies: [
      { kind: 'ringed', x: 1.9, y: 6.3, r: 0.68, mu: 18, matter: 'copper', ringTilt: 0.35 },
      { kind: 'moon', cx: 6.8, cy: 9.1, orbitR: 1.7, orbitSpeed: 0.8, phase: 0, r: 0.34, mu: 7 },
      { kind: 'moon', cx: 5.5, cy: 5.1, orbitR: 1.7, orbitSpeed: -0.75, phase: 0.4, r: 0.34, mu: 7 },
    ],
    beacons: [{ x: 2.4, y: 10.2 }, { x: 0.9, y: 4.4 }],
    answer: { angle: -44.5, force: 0.525 },
  },

  // ---- Chapter 3: Dark Star & Dust Cloud (levels 19-27) ----
  {
    // New idea alone: dark star (pusher)
    id: 19, chapter: 3, index: 0, par: 2,
    launch: { x: 4.5, y: 12.2 }, target: { x: 6.6, y: 2 },
    bodies: [
      { kind: 'dark', x: 3.5, y: 6.3, r: 0.56, mu: 10 },
    ],
    beacons: [{ x: 4.2, y: 6.4 }],
    answer: { angle: -4.5, force: 0.85 },
  },
  {
    id: 20, chapter: 3, index: 1, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 3.5, y: 2 },
    bodies: [
      { kind: 'dark', x: 6.9, y: 7.1, r: 0.58, mu: 16 },
    ],
    beacons: [{ x: 5.7, y: 8.9 }, { x: 4.7, y: 4.5 }],
    answer: { angle: 11.5, force: 0.775 },
  },
  {
    id: 21, chapter: 3, index: 2, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 5.9, y: 2 },
    bodies: [
      { kind: 'dark', x: 2.9, y: 8, r: 0.55, mu: 10 },
      { kind: 'planet', x: 5.9, y: 6.4, r: 0.56, mu: 17, matter: 'glass' },
    ],
    beacons: [{ x: 6, y: 10.4 }, { x: 7.6, y: 4.3 }],
    answer: { angle: 28, force: 0.375 },
  },
  {
    id: 22, chapter: 3, index: 3, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 2.9, y: 2 },
    bodies: [
      { kind: 'dark', x: 1.8, y: 7.8, r: 0.56, mu: 18 },
      { kind: 'dark', x: 7, y: 7.5, r: 0.56, mu: 19 },
    ],
    beacons: [{ x: 5.5, y: 8.9 }, { x: 5.4, y: 6.9 }, { x: 4, y: 4.7 }],
    answer: { angle: 7.5, force: 0.625 },
  },
  {
    id: 23, chapter: 3, index: 4, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 4.7, y: 2 },
    bodies: [
      { kind: 'dark', x: 1.5, y: 8.6, r: 0.56, mu: 12 },
      { kind: 'ringed', x: 5.6, y: 6.7, r: 0.68, mu: 23, matter: 'copper', ringTilt: 0.35 },
    ],
    beacons: [{ x: 6.2, y: 10.2 }, { x: 7.5, y: 7.4 }, { x: 6.5, y: 4 }],
    answer: { angle: 30.5, force: 0.425 },
  },
  {
    id: 24, chapter: 3, index: 5, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 2, y: 2 },
    bodies: [
      { kind: 'dark', x: 7.6, y: 8.6, r: 0.55, mu: 11 },
      { kind: 'planet', x: 2.4, y: 6.9, r: 0.55, mu: 16, matter: 'ivory' },
      { kind: 'moon', cx: 5.1, cy: 3.8, orbitR: 2, orbitSpeed: 0.65, phase: 0.1, r: 0.34, mu: 7 },
    ],
    beacons: [{ x: 2.4, y: 10.1 }, { x: 0.7, y: 7.4 }, { x: 0.8, y: 4.1 }],
    answer: { angle: -41.5, force: 0.4 },
  },
  {
    // New idea alone: dust cloud (sand tray that slows the craft)
    id: 25, chapter: 3, index: 6, par: 2,
    launch: { x: 4.5, y: 12.2 }, target: { x: 4.5, y: 2.0 },
    bodies: [
      { kind: 'dust', x: 4.5, y: 7.0, r: 2.0, drag: 0.75 },
    ],
    beacons: [{ x: 4.5, y: 7.0 }],
    answer: { angle: 0, force: 0.65 },
  },
  {
    id: 26, chapter: 3, index: 7, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 5.5, y: 2 },
    bodies: [
      { kind: 'dust', x: 4.7, y: 7.1, r: 1.9, drag: 0.7 },
      { kind: 'planet', x: 6.4, y: 5.2, r: 0.56, mu: 15, matter: 'stone' },
    ],
    beacons: [{ x: 6.3, y: 10.4 }, { x: 7.8, y: 8.1 }, { x: 8, y: 4.3 }],
    answer: { angle: 40.5, force: 0.275 },
  },
  {
    id: 27, chapter: 3, index: 8, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 6.5, y: 2 },
    bodies: [
      { kind: 'dust', x: 4.5, y: 8.2, r: 1.7, drag: 0.65 },
      { kind: 'dark', x: 1.6, y: 6.4, r: 0.55, mu: 13 },
      { kind: 'planet', x: 7, y: 4.9, r: 0.55, mu: 10, matter: 'copper' },
    ],
    beacons: [{ x: 4.1, y: 8.6 }, { x: 5.8, y: 7.9 }, { x: 8.3, y: 5.4 }],
    answer: { angle: -14, force: 0.3 },
  },

  // ---- Chapter 4: Grand Orrery (levels 28-36) ----
  {
    id: 28, chapter: 4, index: 0, par: 3,
    launch: { x: 4.5, y: 12.2 }, target: { x: 3.9, y: 2 },
    bodies: [
      { kind: 'planet', x: 2.6, y: 8.4, r: 0.54, mu: 8, matter: 'glass' },
      { kind: 'dust', x: 4.9, y: 6.6, r: 1.7, drag: 0.7 },
      { kind: 'planet', x: 6.4, y: 5.7, r: 0.54, mu: 17, matter: 'ivory' },
    ],
    beacons: [{ x: 2.1, y: 9.9 }, { x: 1.4, y: 6.7 }, { x: 2.4, y: 4 }],
    answer: { angle: -45.5, force: 0.425 },
  },
  {
    id: 29, chapter: 4, index: 1, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 5, y: 2 },
    bodies: [
      { kind: 'ringed', x: 7, y: 6.3, r: 0.68, mu: 17, matter: 'copper', ringTilt: 0.4 },
      { kind: 'dust', x: 4, y: 5.3, r: 1.6, drag: 0.6 },
      { kind: 'moon', cx: 5.6, cy: 7.7, orbitR: 2.2, orbitSpeed: 0.65, phase: 2.5, r: 0.34, mu: 5 },
    ],
    beacons: [{ x: 6.5, y: 10.1 }, { x: 8, y: 7.4 }, { x: 6.9, y: 3.8 }],
    answer: { angle: 44, force: 0.425 },
  },
  {
    id: 30, chapter: 4, index: 2, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 4.6, y: 2 },
    bodies: [
      { kind: 'dark', x: 1.2, y: 9.6, r: 0.54, mu: 15 },
      { kind: 'dark', x: 6.2, y: 8.1, r: 0.54, mu: 17 },
      { kind: 'ringed', x: 7, y: 5, r: 0.66, mu: 15, matter: 'stone', ringTilt: -0.3 },
    ],
    beacons: [{ x: 2.5, y: 9.8 }, { x: 2.6, y: 7.8 }, { x: 3.5, y: 4.9 }],
    answer: { angle: -37.5, force: 0.625 },
  },
  {
    id: 31, chapter: 4, index: 3, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 2, y: 2 },
    bodies: [
      { kind: 'dust', x: 4.1, y: 7.7, r: 1.85, drag: 0.65 },
      { kind: 'moon', cx: 5.6, cy: 7.8, orbitR: 2.4, orbitSpeed: 0.7, phase: 0.1, r: 0.34, mu: 8 },
      { kind: 'moon', cx: 5.3, cy: 3.9, orbitR: 2.3, orbitSpeed: -0.65, phase: 3, r: 0.34, mu: 8 },
    ],
    beacons: [{ x: 4.6, y: 7.6 }, { x: 4.1, y: 4.7 }, { x: 2.9, y: 3.3 }],
    answer: { angle: -1.5, force: 0.825 },
  },
  {
    id: 32, chapter: 4, index: 4, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 3.7, y: 2 },
    bodies: [
      { kind: 'planet', x: 2.7, y: 7.2, r: 0.54, mu: 11, matter: 'copper' },
      { kind: 'dark', x: 5.8, y: 6.4, r: 0.55, mu: 10 },
      { kind: 'dust', x: 4.8, y: 5.2, r: 1.5, drag: 0.65 },
    ],
    beacons: [{ x: 2.4, y: 10.1 }, { x: 1, y: 6.7 }, { x: 2.4, y: 3.7 }],
    answer: { angle: -36.5, force: 0.3 },
  },
  {
    id: 33, chapter: 4, index: 5, par: 4,
    launch: { x: 4.5, y: 12.2 }, target: { x: 6.4, y: 2 },
    bodies: [
      { kind: 'ringed', x: 7.8, y: 7.1, r: 0.68, mu: 14, matter: 'glass', ringTilt: 0.35 },
      { kind: 'dark', x: 1.2, y: 9.9, r: 0.54, mu: 12 },
      { kind: 'dark', x: 1.4, y: 5, r: 0.54, mu: 9 },
      { kind: 'dust', x: 3.9, y: 7.2, r: 1.6, drag: 0.55 },
    ],
    beacons: [{ x: 2.3, y: 9.3 }, { x: 2.7, y: 6.4 }, { x: 4.3, y: 4.1 }],
    answer: { angle: -34.5, force: 0.675 },
  },
  {
    id: 34, chapter: 4, index: 6, par: 5,
    launch: { x: 4.5, y: 12.2 }, target: { x: 4.1, y: 2 },
    bodies: [
      { kind: 'planet', x: 1.9, y: 7.6, r: 0.52, mu: 8, matter: 'ivory' },
      { kind: 'dark', x: 6.4, y: 7.7, r: 0.54, mu: 14 },
      { kind: 'dust', x: 4.1, y: 6, r: 1.6, drag: 0.55 },
      { kind: 'planet', x: 6.2, y: 5.3, r: 0.52, mu: 12, matter: 'stone' },
      { kind: 'moon', cx: 2.9, cy: 5.6, orbitR: 1.8, orbitSpeed: 0.7, phase: 2.7, r: 0.33, mu: 8 },
    ],
    beacons: [{ x: 3.1, y: 10.6 }, { x: 1.4, y: 8.4 }, { x: 1.7, y: 4.6 }],
    answer: { angle: -34, force: 0.2 },
  },
  {
    id: 35, chapter: 4, index: 7, par: 5,
    launch: { x: 4.5, y: 12.2 }, target: { x: 3.1, y: 2 },
    bodies: [
      { kind: 'ringed', x: 2, y: 6.6, r: 0.68, mu: 25, matter: 'copper', ringTilt: -0.35 },
      { kind: 'dark', x: 6.4, y: 6.3, r: 0.54, mu: 17 },
      { kind: 'moon', cx: 3.9, cy: 7.9, orbitR: 1.9, orbitSpeed: 0.7, phase: 0.2, r: 0.34, mu: 7 },
      { kind: 'moon', cx: 6.3, cy: 3.4, orbitR: 1.8, orbitSpeed: -0.75, phase: 0.4, r: 0.34, mu: 8 },
    ],
    beacons: [{ x: 2.7, y: 9.9 }, { x: 1.2, y: 7.2 }, { x: 1.8, y: 4 }],
    answer: { angle: -44.5, force: 0.525 },
  },
  {
    id: 36, chapter: 4, index: 8, par: 5,
    launch: { x: 4.5, y: 12.2 }, target: { x: 6.9, y: 2 },
    bodies: [
      { kind: 'ringed', x: 6, y: 6.9, r: 0.68, mu: 15, matter: 'copper', ringTilt: 0.35 },
      { kind: 'planet', x: 3.3, y: 4.8, r: 0.54, mu: 13, matter: 'glass' },
      { kind: 'dark', x: 3.1, y: 7.9, r: 0.54, mu: 17 },
      { kind: 'dust', x: 4.2, y: 6.5, r: 1.65, drag: 0.55 },
      { kind: 'moon', cx: 5.2, cy: 5.5, orbitR: 1.8, orbitSpeed: -0.7, phase: 0.2, r: 0.33, mu: 5 },
    ],
    beacons: [{ x: 4.3, y: 10.3 }, { x: 5.9, y: 9.1 }, { x: 7.7, y: 5.4 }],
    answer: { angle: -20, force: 0.25 },
  },
];

export function levelOf(chapter: ChapterId, index: number): LevelDef {
  const safeCh = Math.max(1, Math.min(4, chapter));
  const safeIdx = Math.max(0, Math.min(LEVELS_PER_CHAPTER - 1, index));
  return LEVELS[(safeCh - 1) * LEVELS_PER_CHAPTER + safeIdx];
}

const NEIGHBOUR_OFFSETS: readonly (readonly [number, number])[] = [
  [-ANGLE_STEP, 0],
  [ANGLE_STEP, 0],
  [0, -1 / FORCE_STEPS],
  [0, 1 / FORCE_STEPS],
];

/** Counts how many of the 4 one-notch neighbours (angle or force) also reach the arrival ring. */
export function countNeighbours(
  level: LevelDef,
  launch: Launch,
  ringRadius: number = RING_RADIUS.facile,
): number {
  let ok = 0;
  for (let i = 0; i < NEIGHBOUR_OFFSETS.length; i++) {
    const [da, df] = NEIGHBOUR_OFFSETS[i];
    const cand = roundLaunch({ angle: launch.angle + da, force: launch.force + df });
    if (cand.angle === launch.angle && cand.force === launch.force) continue;
    if (flight(level, cand, { ringRadius, recordPath: false }).status === 'won') ok++;
  }
  return ok;
}

/**
 * Coarse-to-fine deterministic search for a robust launch answer that reaches the ring
 * with all beacons and has at least 3 winning one-notch neighbours (if one exists).
 */
export function findAnswer(level: LevelDef, ringRadius: number = RING_RADIUS.facile): Launch | null {
  const needAll = level.beacons.length;
  interface Cand { launch: Launch; neighbours: number; dist: number; beacons: number }
  const seeds: Launch[] = [];

  const scan = (aMin: number, aMax: number, aStep: number, fMin: number, fMax: number, fStep: number) => {
    for (let a = aMin; a <= aMax; a += aStep) {
      for (let f = fMin; f <= fMax + 1e-9; f += fStep) {
        const l = roundLaunch({ angle: a, force: f });
        const res = flight(level, l, { ringRadius, recordPath: false });
        if (res.status === 'won' && res.collectedCount === needAll) {
          seeds.push(l);
        }
      }
    }
  };

  // Pass 1: forward arc coarse scan.
  scan(-75, 75, 2.5, 0.25, 1.0, 0.05);
  // Pass 2: wider full-circle scan if forward arc found nothing.
  if (seeds.length === 0) {
    scan(-180, 175, 5, MIN_FORCE, MAX_FORCE, 0.05);
  }
  if (seeds.length === 0) return null;

  const seen = new Set<string>();
  let best = null as Cand | null;
  const fStep = 1 / FORCE_STEPS;

  for (let s = 0; s < seeds.length; s++) {
    const base = seeds[s];
    for (let da = -2; da <= 2; da++) {
      for (let df = -2; df <= 2; df++) {
        const l = roundLaunch({ angle: base.angle + da * ANGLE_STEP, force: base.force + df * fStep });
        const key = `${l.angle}:${l.force}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const res = flight(level, l, { ringRadius, recordPath: false });
        if (res.status !== 'won' || res.collectedCount !== needAll) continue;
        const neighbours = countNeighbours(level, l, ringRadius);
        const dist = res.minTargetDist;
        const beacons = res.collectedCount;
        if (
          !best ||
          neighbours > best.neighbours ||
          (neighbours === best.neighbours && dist < best.dist)
        ) {
          best = { launch: l, neighbours, dist, beacons };
        }
      }
    }
    if (best && best.neighbours === 4) break;
  }

  return best ? best.launch : null;
}
