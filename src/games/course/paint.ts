import { PILOTS, type PilotId } from './rules';
import type { ShapeId } from './vehicles';
import { hex, mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';

export const PAINTS = ['rouge', 'bleu', 'jaune', 'vert', 'orange', 'violet'] as const;
export type Paint = (typeof PAINTS)[number];
export interface Finish {
  body: Color;
  trim: Color;
  dark: Color;
  glass: Color;
  paint: Paint;
}

/** Darken the cooler paints so the pale markings keep their contrast even in the evening. */
export function finish(theme: Theme, paint: Paint): Finish {
  const [blue, orange, red, teal, green, yellow, purple] = theme.vivid;
  const dark = hex(0x241d42);
  const glass = mix(dark, blue, 0.4);
  const white = hex(0xfffaf3);
  const [body, trim] = {
    rouge: [mix(red, hex(0xc82513), 0.46), white],
    bleu: [mix(blue, hex(0x0b36a1), 0.64), yellow],
    jaune: [yellow, dark],
    vert: [mix(green, hex(0x006032), 0.55), white],
    orange: [orange, dark],
    violet: [mix(purple, hex(0x641591), 0.6), mix(white, teal, 0.21)],
  }[paint];
  return { body, trim, dark, glass, paint };
}

const strip = (x: number, w: number, length = 1) => [x - w, -length, x + w, -length, x + w, length, x - w, length];
/** Convex pieces of the mark, from -1 to 1. Positive y points towards the nose. */
export const marks: Record<Paint, number[][]> = {
  rouge: [strip(0, 0.26)],
  bleu: [strip(0, 1, 0.29)],
  jaune: [strip(-0.4, 0.17), strip(0.4, 0.17)],
  vert: [Array.from({ length: 16 }, (_, i) => [0.76 * Math.cos((i * Math.PI) / 8), 0.76 * Math.sin((i * Math.PI) / 8)]).flat()],
  orange: [-1, 1].map((s) => [0, 0.9, s, -0.15, s, -0.84, 0, 0.2]),
  violet: [
    [0.8, 1, -0.8, 0, 0.08, 0],
    [-0.8, -1, 0.8, 0.16, -0.15, 0.16],
  ],
};

// Keep the driver order of the seeded race. Only the drawing and the option names change.
export const was = { loir: 'sprint', oie: 'aileron', taupe: 'dune', escargot: 'bolide', grenouille: 'derive' } as const satisfies Record<PilotId, ShapeId>;
export function driver(value: string): PilotId {
  return PILOTS.find(p => was[p] === value || p === value) ?? 'loir';
}

export function grid(theme: Theme, player: PilotId, chosen: Paint) {
  const paints = PAINTS.filter(value => value !== chosen);
  return Object.fromEntries(PILOTS.map(p => [p, finish(theme, p === player ? chosen : paints.shift()!)])) as Record<PilotId, Finish>;
}
