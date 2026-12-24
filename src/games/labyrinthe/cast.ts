/**
 * Who flies in the garden: the shape and the colours of the player and of the moths, in both views. The game only says what they do, with a
 * pose. Another set of characters is another `Cast`, in a `Skin`: nothing else has to change.
 */
import { contrast, mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { plate, type Mesh, type Point2 } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import type { MothKind } from './rules';

export interface CastColors {
  fireflyBody: Color;
  fireflyFace: Color;
  fireflyDark: Color;
  /** Fine and clear: what is under it shows. */
  wing: Color;
  /** The fine rib along the front of a clear wing: it keeps the outline in full light. */
  rib: Color;
  mothWing: Record<MothKind, Color>;
  mothBody: Record<MothKind, Color>;
  /** For the pale marks of the wings. */
  mothWingLight: Record<MothKind, Color>;
  /** For the dark marks of the wings. */
  mothWingDark: Record<MothKind, Color>;
  mothBodyLight: Record<MothKind, Color>;
  /** The thin edge of the wings, and the feelers: against the ground, so pale on a dark one. */
  mothEdge: Record<MothKind, Color>;
  /** Eyes, open or shut: they stand out on the head in both themes. */
  mothEye: Record<MothKind, Color>;
}
/** The colours of a figure, with those that it takes from the garden. */
export type FigureColors = CastColors & { glow: Color; glowLight: Color; ink: Color };

/** What every figure is doing. */
export interface Pose {
  /** From 0, the wings along the body, to 1, spread. */
  open: number;
  /** Beat of the wings, from -1 to 1; 0 for a moment without motion. */
  beat: number;
}
export interface PlayerPose extends Pose {
  /** From 1, its whole light, to 0. */
  light: number;
  /** Caught: curled up into a ball, its eyes shut. It says so from the first moment, before its wings are folded. */
  curled: boolean;
}
export interface MothPose extends Pose {
  awake: boolean;
}

/**
 * In cells, the origin at the middle and what is ahead at the top. A corridor is 0.66 wide, and a figure turns on the spot: it stays within
 * `REACH` of its origin, every wing included.
 */
export interface Figure<P extends Pose> {
  flat(pen: Pen, colors: FigureColors, pose: P): void;
  /** Ahead is -z, as for everything in 3D. The origin is at the height where it flies. */
  solid(r3: Renderer3D, colors: FigureColors, pose: P): void;
}
export const REACH = 0.24;
/** Radius of the soft light around whoever flies, in cells. Those of the firefly and of a moth touch well before a catch: nobody is caught by surprise. */
export const HALO = { player: 0.5, moth: 0.34 };

export interface Cast {
  colors(theme: Theme): CastColors;
  player: Figure<PlayerPose>;
  moths: Record<MothKind, Figure<MothPose>>;
}

/** Draws in the frame of a figure, seen from above: to its right, then ahead of it, in cells. */
export class Pen {
  private readonly r: Renderer;
  private readonly cx: number;
  private readonly cy: number;
  private readonly cell: number;
  private readonly ahead: readonly [number, number];

  constructor(r: Renderer, cx: number, cy: number, cell: number, ahead: readonly [number, number]) {
    this.r = r;
    this.cx = cx;
    this.cy = cy;
    this.cell = cell;
    this.ahead = ahead;
  }

  x = (right: number, ahead: number): number => this.cx + (ahead * this.ahead[0] - right * this.ahead[1]) * this.cell;
  y = (right: number, ahead: number): number => this.cy + (ahead * this.ahead[1] + right * this.ahead[0]) * this.cell;

  sized = (size: number): Pen => new Pen(this.r, this.cx, this.cy, this.cell * size, this.ahead);

  poly(points: readonly Point2[], color: Color): void {
    this.r.poly(points.flatMap(([right, ahead]) => [this.x(right, ahead), this.y(right, ahead)]), color);
  }
  oval(right: number, ahead: number, wide: number, long: number, color: Color): void {
    this.poly(CIRCLE.map(([x, y]) => [right + x * wide, ahead + y * long]), color);
  }
  dot(right: number, ahead: number, radius: number, color: Color): void {
    this.r.circle(this.x(right, ahead), this.y(right, ahead), radius * this.cell, color);
  }
  line(right: number, ahead: number, toRight: number, toAhead: number, width: number, color: Color): void {
    this.r.line(this.x(right, ahead), this.y(right, ahead), this.x(toRight, toAhead), this.y(toRight, toAhead), width * this.cell, color);
  }
}

/** The same figure, so many times larger in both views. */
export const sized = <P extends Pose>(figure: Figure<P>, size: number): Figure<P> => ({
  flat: (pen, colors, pose) => figure.flat(pen.sized(size), colors, pose),
  solid(r3, colors, pose) {
    r3.push();
    r3.scale(size);
    figure.solid(r3, colors, pose);
    r3.pop();
  },
});

const SIDES = [-1, 1] as const;
const CIRCLE = Array.from({ length: 20 }, (_, i): Point2 => [Math.cos((i / 20) * 2 * Math.PI), Math.sin((i / 20) * 2 * Math.PI)]);

/** One wing: narrow where it is held, round at its end. It is 1 long and 1 wide. */
const LEAF = [1, -1].flatMap((side) => Array.from({ length: 10 }, (_, i): Point2 => {
  const t = (1 - side * Math.cos((i / 10) * Math.PI)) / 2;
  return [t, (side * Math.sin(Math.PI * t ** 1.7) ** 0.8) / 2];
}));
let leafMesh: Mesh | null = null;

/** A wing of the right side; the left one is its mirror. */
interface Wing {
  /** Where it is held. */
  right: number;
  ahead: number;
  /** Of the spread wing: 0 straight aside, more turns it ahead. */
  angle: number;
  length: number;
  width: number;
}
/** Along the body, the wings are turned back that far. */
const FOLDED = -1.38;
const turnOf = (wing: Wing, open: number, spread = 0.12) => FOLDED + spread * (wing.angle + 0.5) + (wing.angle - FOLDED - spread * (wing.angle + 0.5)) * open;

function flatWing(pen: Pen, wing: Wing, side: number, angle: number, lift: number, color: Color, grow = 0): void {
  const [cos, sin, narrow] = [Math.cos(angle), Math.sin(angle), side * Math.cos(lift)];
  pen.poly(LEAF.map(([along, across]) => {
    const [u, v] = [along * (wing.length + grow) - grow / 2, across * (wing.width + grow)];
    return [(wing.right + u * cos - v * sin) * narrow, wing.ahead + u * sin + v * cos];
  }), color);
}

/** Opens the group of a wing: x goes along it, and z across it. */
function openWing(r3: Renderer3D, wing: Wing, side: number, angle: number, lift: number): void {
  r3.push();
  r3.rotateZ(side * lift);
  r3.translate(side * wing.right, 0, -wing.ahead);
  r3.rotateY(side > 0 ? angle : Math.PI - angle);
}
function solidWing(r3: Renderer3D, wing: Wing, height: number, color: Color, grow = 0): void {
  leafMesh ??= plate(LEAF, 1, 0.02);
  r3.push();
  r3.translate(-grow / 2, height, 0);
  r3.rotateX(-Math.PI / 2);
  r3.scale(wing.length + grow, wing.width + grow, 0.008);
  r3.mesh(leafMesh, 0, 0, 0, color);
  r3.pop();
}
function ball(r3: Renderer3D, y: number, z: number, wide: number, high: number, long: number, color: Color): void {
  r3.push();
  r3.translate(0, y, z);
  r3.scale(wide, high, long);
  r3.sphere(0, 0, 0, 1, color);
  r3.pop();
}
/** Two fine feelers that part ahead of the head. */
function feelers(r3: Renderer3D, z: number, length: number, color: Color, apart = 0.5): void {
  for (const side of SIDES) {
    r3.push();
    r3.translate(side * 0.012, 0.012, z);
    r3.rotateY(side * -apart);
    r3.rotateX(-1.25);
    r3.cylinder(0, length / 2, 0, 0.0045, length, color);
    r3.pop();
  }
}

// The firefly: a slim body between two wing cases, four clear wings, and a lit abdomen.
const WINGS: readonly Wing[] = [
  { right: 0.012, ahead: 0.03, angle: 0.2, length: 0.155, width: 0.07 },
  { right: 0.012, ahead: 0.01, angle: -0.42, length: 0.145, width: 0.06 },
];
const CASE: Wing = { right: 0.01, ahead: 0.045, angle: -0.98, length: 0.14, width: 0.05 };

/** The dark belts around the ball of a curled firefly: how far ahead, and half their width. */
const BELTS = [[-0.062, 0.058], [-0.03, 0.077], [0.002, 0.075]] as const;

function flatCurled(pen: Pen, c: FigureColors, open: number): void {
  for (const side of SIDES) for (const wing of WINGS) flatWing(pen, wing, side, turnOf(wing, open), 0, c.wing);
  pen.dot(0, -0.015, 0.09, c.fireflyDark);
  pen.dot(0, -0.015, 0.079, c.fireflyBody);
  for (const [ahead, half] of BELTS) pen.line(-half + 0.008, ahead, half - 0.008, ahead, 0.012, c.fireflyDark);
  pen.dot(0, 0.05, 0.04, c.fireflyFace);
  for (const side of SIDES) {
    pen.line(side * 0.009, 0.058, side * 0.027, 0.062, 0.009, c.ink);
    pen.line(side * 0.03, 0.075, side * 0.088, 0.055, 0.011, c.ink);
  }
}

function solidCurled(r3: Renderer3D, c: FigureColors, open: number): void {
  for (const side of SIDES) {
    for (const wing of WINGS) {
      openWing(r3, wing, side, turnOf(wing, open), 0.1);
      solidWing(r3, wing, 0.02, c.wing);
      r3.pop();
    }
  }
  ball(r3, 0, 0.015, 0.084, 0.07, 0.084, c.fireflyBody);
  for (const [ahead, half] of BELTS) ball(r3, 0.002, -ahead, half + 0.008, 0.073, 0.007, c.fireflyDark);
  ball(r3, 0.032, -0.055, 0.04, 0.036, 0.036, c.fireflyFace);
  for (const side of SIDES) r3.box(side * 0.018, 0.064, -0.068, 0.02, 0.008, 0.009, c.ink);
  feelers(r3, -0.06, 0.065, c.ink, 1.5);
}

const firefly: Figure<PlayerPose> = {
  flat(pen, c, { open, beat, light, curled }) {
    if (curled) return flatCurled(pen, c, open);
    const lift = open * (0.25 + 0.3 * beat);
    for (const side of SIDES) {
      for (const wing of WINGS) {
        const angle = turnOf(wing, open);
        flatWing(pen, wing, side, angle, lift, c.wing);
        const [u, v] = [wing.length * 0.94, wing.width * 0.18];
        pen.line(side * wing.right, wing.ahead, side * Math.cos(lift) * (wing.right + u * Math.cos(angle) - v * Math.sin(angle)),
          wing.ahead + u * Math.sin(angle) + v * Math.cos(angle), 0.008, c.rib);
      }
    }
    pen.oval(0, -0.075, 0.05, 0.09, c.fireflyDark);
    pen.oval(0, -0.08, 0.04, 0.08, mix(c.fireflyBody, c.glow, light));
    pen.oval(0, -0.09, 0.022, 0.05, mix(c.fireflyBody, c.glowLight, light));
    for (const side of SIDES) {
      flatWing(pen, CASE, side, turnOf(CASE, open), 0, c.fireflyBody);
      pen.line(side * 0.012, 0.11, side * 0.05, 0.165, 0.011, c.ink);
    }
    pen.oval(0, 0.035, 0.034, 0.045, c.fireflyDark);
    pen.dot(0, 0.09, 0.029, c.fireflyFace);
    for (const side of SIDES) pen.dot(side * 0.02, 0.102, 0.0075, c.ink);
  },
  solid(r3, c, { open, beat, light, curled }) {
    if (curled) return solidCurled(r3, c, open);
    for (const side of SIDES) {
      for (const wing of WINGS) {
        openWing(r3, wing, side, turnOf(wing, open), open * (0.25 + 0.3 * beat));
        solidWing(r3, wing, 0.02, c.wing);
        r3.box(wing.length * 0.48, 0.026, -side * wing.width * 0.16, wing.length * 0.9, 0.006, 0.007, c.rib);
        r3.pop();
      }
      openWing(r3, CASE, side, turnOf(CASE, open), open * 0.35);
      solidWing(r3, CASE, 0.034, c.fireflyBody);
      r3.pop();
    }
    r3.push();
    r3.glow(0.4 * light);
    ball(r3, -0.004, 0.08, 0.043, 0.038, 0.085, mix(c.fireflyBody, c.glow, light));
    r3.pop();
    ball(r3, 0.004, -0.03, 0.036, 0.034, 0.048, c.fireflyDark);
    ball(r3, 0.008, -0.088, 0.03, 0.028, 0.032, c.fireflyFace);
    for (const side of SIDES) r3.sphere(side * 0.021, 0.018, -0.102, 0.009, c.ink);
    feelers(r3, -0.105, 0.065, c.ink);
  },
};

/** What tells a moth from the others: first the outline of its wings, then the marks on them, then its colours. */
interface MothShape {
  /** The two pairs, or more: from the back to the front. */
  wings: readonly Wing[];
  /** On which wing, how far along it, how far across, and the radius. */
  spots: readonly (readonly [wing: number, along: number, across: number, radius: number])[];
  /** Pale bars across the first wings: how far along, and how long. */
  bars?: readonly (readonly [along: number, long: number])[];
  pale?: boolean;
  /** Half of the width and of the length of the body. */
  body: readonly [number, number];
}

const SHAPES: Record<MothKind, MothShape> = {
  // Wide and round, one big eye on each wing.
  keeper: {
    wings: [
      { right: 0.01, ahead: -0.02, angle: -0.72, length: 0.185, width: 0.16 },
      { right: 0.01, ahead: 0.02, angle: 0.3, length: 0.215, width: 0.18 },
    ],
    spots: [[1, 0.64, 0, 0.04], [0, 0.64, 0, 0.032]],
    body: [0.032, 0.1],
  },
  // An arrow: long narrow wings swept back, and a long body.
  tracker: {
    wings: [
      { right: 0.01, ahead: 0, angle: -1, length: 0.13, width: 0.075 },
      { right: 0.01, ahead: 0.07, angle: -0.5, length: 0.255, width: 0.085 },
    ],
    spots: [],
    bars: [[0.45, 0.07], [0.66, 0.082], [0.85, 0.06]],
    body: [0.034, 0.15],
  },
  // A cross: four wings apart from each other.
  roamer: {
    wings: [
      { right: 0.01, ahead: -0.02, angle: -0.85, length: 0.21, width: 0.095 },
      { right: 0.01, ahead: 0.03, angle: 0.52, length: 0.25, width: 0.105 },
    ],
    spots: [[1, 0.5, 0.12, 0.02], [1, 0.77, -0.08, 0.029], [0, 0.72, 0, 0.026]],
    body: [0.024, 0.11],
  },
  // A scalloped fan: three round lobes, each with a pale end.
  lurker: {
    wings: [
      { right: 0.01, ahead: -0.03, angle: -1.05, length: 0.19, width: 0.1 },
      { right: 0.01, ahead: -0.01, angle: -0.3, length: 0.22, width: 0.105 },
      { right: 0.01, ahead: 0.02, angle: 0.5, length: 0.235, width: 0.105 },
    ],
    spots: [[0, 0.8, 0, 0.03], [1, 0.82, 0, 0.032], [2, 0.82, 0, 0.032]],
    pale: true,
    body: [0.032, 0.1],
  },
};
/** Width of the edge around a wing, on both sides together. In 3D, a small picture loses a part of it. */
const EDGE = { flat: 0.018, solid: 0.026 };

const moth = (kind: MothKind): Figure<MothPose> => {
  const { wings, spots, bars = [], pale, body: [wide, long] } = SHAPES[kind];
  return {
    flat(pen, c, { open, beat, awake }) {
      const [wingColor, dark, light, body, edge] = [c.mothWing[kind], c.mothWingDark[kind], c.mothWingLight[kind], c.mothBody[kind], c.mothEdge[kind]];
      const lift = open * (0.22 + 0.4 * beat);
      const narrow = Math.cos(lift);
      for (const side of SIDES) {
        for (const wing of wings) flatWing(pen, wing, side, turnOf(wing, open), lift, edge, EDGE.flat);
        wings.forEach((wing, index) => {
          const angle = turnOf(wing, open);
          const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
          const at = (along: number, across: number): Point2 => [
            side * narrow * (wing.right + along * wing.length * cos - across * sin), wing.ahead + along * wing.length * sin + across * cos];
          flatWing(pen, wing, side, angle, lift, wingColor);
          for (const [on, along, across, radius] of spots) if (on === index) pen.dot(...at(along, across * wing.width), radius, pale ? light : dark);
          if (index === wings.length - 1) for (const [along, bar] of bars) pen.line(...at(along, bar / 2 - 0.012), ...at(along, 0.012 - bar / 2), 0.024, light);
        });
      }
      for (const side of SIDES) pen.line(side * 0.01, long * 0.8, side * 0.055, long * 0.8 + 0.07, 0.012, edge);
      pen.oval(0, -long * 0.25, wide * 0.85, long * 0.85, body);
      pen.oval(0, long * 0.3, wide, long * 0.42, c.mothBodyLight[kind]);
      pen.dot(0, long * 0.78, wide * 0.8, body);
      const [across, eyes, eye] = [wide * 0.5, long * 0.78 + 0.008, c.mothEye[kind]];
      for (const side of SIDES) {
        if (awake) pen.dot(side * across, eyes, 0.0095, eye);
        else pen.line(side * (across - 0.007), eyes, side * (across + 0.007), eyes + 0.003, 0.008, eye);
      }
    },
    solid(r3, c, { open, beat, awake }) {
      const [wingColor, dark, light, body, edge] = [c.mothWing[kind], c.mothWingDark[kind], c.mothWingLight[kind], c.mothBody[kind], c.mothEdge[kind]];
      for (const side of SIDES) {
        wings.forEach((wing, index) => {
          openWing(r3, wing, side, turnOf(wing, open), open * (0.15 + 0.28 * beat));
          const height = 0.012 + 0.007 * index;
          solidWing(r3, wing, height - 0.005, edge, EDGE.solid);
          solidWing(r3, wing, height, wingColor);
          for (const [on, along, across, radius] of spots) {
            if (on === index) r3.cylinder(along * wing.length, height + 0.004, -side * across * wing.width, radius, 0.006, pale ? light : dark);
          }
          if (index === wings.length - 1) for (const [along, bar] of bars) r3.box(along * wing.length, height + 0.004, 0, 0.024, 0.006, bar, light, 0.002);
          r3.pop();
        });
      }
      ball(r3, 0, long * 0.25, wide * 0.85, wide * 0.8, long * 0.85, body);
      ball(r3, 0.01, -long * 0.3, wide, wide, long * 0.42, c.mothBodyLight[kind]);
      ball(r3, 0.006, -long * 0.78, wide * 0.8, wide * 0.8, wide * 0.8, body);
      const [across, height, ahead, eye] = [wide * 0.5, 0.006 + wide * 0.68, -long * 0.78 - 0.006, c.mothEye[kind]];
      for (const side of SIDES) {
        if (awake) r3.sphere(side * across, height, ahead, 0.0105, eye);
        else r3.box(side * across, height, ahead, 0.02, 0.008, 0.008, eye);
      }
      feelers(r3, -long * 0.8, 0.075, edge);
    },
  };
};

export const FIREFLIES: Cast = {
  colors(theme) {
    const dark = theme.dark ? theme.background : theme.inverse;
    const bright = theme.dark ? theme.inverse : theme.background;
    const [blue, orange, , , green, yellow, purple] = theme.vivid;
    const each = (color: (kind: MothKind) => Color): Record<MothKind, Color> =>
      ({ keeper: color('keeper'), tracker: color('tracker'), roamer: color('roamer'), lurker: color('lurker') });
    // Never a hue already used for a light or a hedge: chartreuse for the keeper, deep blue-violet for the tracker, pale lilac for the roamer
    // (never the yellow of the lights), deep teal for the lurker (never the green of the hedges).
    const mothWing: Record<MothKind, Color> = {
      keeper: mix(mix(green, yellow, 0.5), bright, 0.18),
      tracker: mix(mix(blue, purple, 0.45), bright, theme.dark ? 0.3 : 0.12),
      roamer: mix(mix(purple, yellow, 0.2), bright, 0.35),
      lurker: mix(mix(blue, green, 0.5), bright, 0.25),
    };
    const mothBody = each((kind) => mix(mothWing[kind], dark, theme.dark ? 0.28 : 0.45));
    const fireflyBody = mix(orange, dark, 0.3);
    return {
      fireflyBody,
      fireflyFace: mix(orange, bright, 0.65),
      fireflyDark: mix(fireflyBody, dark, 0.45),
      wing: withAlpha(mix(bright, blue, theme.dark ? 0.1 : 0.2), 0.62),
      rib: mix(blue, dark, theme.dark ? 0.1 : 0.55),
      mothWing,
      mothBody,
      mothWingLight: each((kind) => mix(mothWing[kind], bright, 0.38)),
      mothWingDark: each((kind) => mix(mothWing[kind], dark, 0.55)),
      mothBodyLight: each((kind) => mix(mothBody[kind], bright, 0.3)),
      mothEdge: each((kind) => (theme.dark ? mix(mothWing[kind], bright, 0.65) : mix(mothWing[kind], dark, 0.6))),
      mothEye: each((kind) => (contrast(dark, mothBody[kind]) > contrast(bright, mothBody[kind]) ? dark : bright)),
    };
  },
  // Half a corridor for the firefly and for each moth: small insects in a large garden. Their lights show where they are, see `HALO`.
  player: sized(firefly, 1),
  moths: { keeper: sized(moth('keeper'), 0.72), tracker: sized(moth('tracker'), 0.68), roamer: sized(moth('roamer'), 0.7), lurker: sized(moth('lurker'), 0.72) },
};

/** Those who play when no other look is chosen. */
export const CAST = FIREFLIES;
