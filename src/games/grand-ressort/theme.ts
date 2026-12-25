/** The theme `games-workshop-night`, as data: colours of the screen, lights as linear light. No colour of the game is written elsewhere. */
import { hex } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Mood } from '../../gl3d/moods';

export const NIGHT = {
  name: 'games-workshop-night',
  colors: {
    // Behind: never lighter than `far`, so that all that counts stays at 3:1 on it.
    air: hex(0x0d1430), far: hex(0x1b2547), farther: hex(0x141c3a), window: hex(0x8a5a2c), wheel: hex(0x2d3b6c), dial: hex(0x34406e),
    // What one stands on: its body is dark, its edge is lit.
    body: hex(0x5b3f3a), panel: hex(0x6f4d42), edge: hex(0xf0b866), ledge: hex(0xf2c57c), belt: hex(0x58c7c9), rubber: hex(0x2c3350), train: hex(0x1f7f8c),
    // The music box: its wall, its case, its velvet, its dancer.
    plum: hex(0x35162f), lacquer: hex(0x4a1a24), petrol: hex(0x16333d), velvet: hex(0x5e1c38), pearl: hex(0xf6ebe4), silk: hex(0x2f4d7c), plume: hex(0x26406b), bronze: hex(0x3b2a1f), stud: hex(0x5e4a30), pewter: hex(0x36323a),
    // What moves: steel carries, red hurts.
    steel: hex(0xb7c4dc), brass: hex(0xe8b04c), iron: hex(0x5f6d92), danger: hex(0xff5a48), stripe: hex(0xffe2c4),
    spring: hex(0x66eab8), lamp: hex(0xffc46b), off: hex(0x97a0bd), piece: hex(0xffd766),
    copper: hex(0xe58f58), sand: hex(0xf4d6a6), scarf: hex(0xb48cff), coat: hex(0x3fb6f2), face: hex(0xfff1d8), boot: hex(0xff8a4c), eye: hex(0x17203f), beetle: hex(0xf0629a), white: hex(0xffffff),
  },
  mood: {
    key: { direction: [-0.42, 0.72, 0.62], color: [2.3, 1.85, 1.45], soft: 0.06 },
    shadow: 0.86,
    sky: [0.3, 0.4, 0.72],
    bounce: [0.34, 0.24, 0.2],
    rim: { direction: [0.6, 0.45, -0.66], color: [0.6, 1.1, 2.2] },
    window: { direction: [0.3, 0.6, 0.74], outer: 0.95, inner: 0.985, color: [2, 2.1, 2.6] },
    occlusion: { radius: 0.6, strength: 0.7 },
    exposure: 1.05,
    saturation: 1.12,
    vignette: 0.3,
    shine: 0.35,
    backdrop: {
      top: [0.004, 0.007, 0.03], middle: [0.012, 0.022, 0.075], bottom: [0.03, 0.022, 0.05], horizon: 0.55,
      glow: { x: 0.72, y: 0.2, radius: 0.3, color: [0.05, 0.07, 0.14] },
    },
  } satisfies Mood,
  /** Metres from the eye where the workshop melts into the night. */
  fog: { near: 34, far: 92, color: hex(0x121a3a) },
} as const;

export const INK: Readonly<Record<keyof typeof NIGHT.colors, Color>> = NIGHT.colors;
