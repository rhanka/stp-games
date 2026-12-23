/**
 * What the flat boards are made of: a table of planks, frames, hollows, squares of two woods, discs and tiles that stand out. The same things as
 * in the 3D views (src/gl3d/places/table.ts), seen from above. Each one has a light edge above and a dark one below, as the buttons of ivory.ts.
 */
import { mix, withAlpha } from './color';
import { roundOf } from './options';
import type { Color, Renderer, Theme } from './types';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
const BLACK = hex(0x140700);
const WHITE = hex(0xfffaf0);

/** The colours of a thing that stands out: its face, the edge that the light meets, the one in the shade, and what is drawn on it. */
export interface Tone { readonly face: Color; readonly light: Color; readonly edge: Color; readonly mark: Color }

function toneOf(face: Color, mark: Color): Tone {
  return { face, light: mix(face, WHITE, 0.42), edge: mix(face, BLACK, 0.45), mark };
}

export interface Woods {
  /** The table under the board, and what is written on it. */
  readonly planks: readonly Color[];
  readonly seam: Color;
  readonly ink: Color;
  /** Squares, and the lines of their wood. */
  readonly maple: Color;
  readonly mapleGrain: Color;
  readonly walnut: Color;
  readonly walnutGrain: Color;
  readonly frame: Tone;
  /** Light wood, for a tray. */
  readonly pale: Tone;
  /** A frame in blue lacquer, for a board that stands on the table. */
  readonly lacquer: Tone;
  /** The bottom of a hole in it. */
  readonly hole: Color;
  /** The cloth of a board, and the squares between its squares. */
  readonly felt: Color;
  readonly feltDark: Color;
  readonly feltLine: Color;
  readonly ivory: Tone;
  readonly ebony: Tone;
  readonly red: Tone;
  readonly yellow: Tone;
  /** Where something can be done: the same blue as in 3D, with a dark rim so that it shows on any ground. */
  readonly mark: Color;
  readonly markRim: Color;
  readonly brass: Color;
  /** A king in check, a piece that is taken. No red shows on both woods: it is always between lines of `ivory.face`. The same as in 3D. */
  readonly alarm: Color;
  /** Shades, from the lightest. */
  readonly shades: readonly [Color, Color, Color];
  readonly shine: Color;
}

function createWoods(dark: boolean): Woods {
  /** The lamp of the evening is weaker than the window of the day. */
  const lit = (value: number) => (dark ? mix(hex(value), BLACK, 0.2) : hex(value));
  const table = dark ? hex(0x4c2f20) : hex(0x855434);
  const ink = hex(0x2c1a0f);
  const [maple, walnut] = [lit(0xe8c594), dark ? hex(0x84543a) : hex(0x9b6442)];
  return {
    planks: [table, mix(table, BLACK, 0.08), mix(table, WHITE, 0.025), mix(table, BLACK, 0.045)],
    seam: withAlpha(BLACK, 0.3),
    ink: hex(0xfff6e2),
    maple,
    mapleGrain: withAlpha(mix(maple, walnut, 0.6), 0.28),
    walnut,
    walnutGrain: withAlpha(BLACK, 0.13),
    frame: toneOf(dark ? hex(0x3a2116) : hex(0x5c3622), hex(0xfff6e2)),
    pale: toneOf(lit(0xdba768), ink),
    lacquer: toneOf(dark ? hex(0x235a8c) : hex(0x2e70ad), hex(0xfff6e2)),
    hole: dark ? hex(0x09121d) : hex(0x122a42),
    felt: dark ? hex(0x4a8560) : hex(0x559366),
    feltDark: dark ? hex(0x366a50) : hex(0x3b7350),
    feltLine: withAlpha(BLACK, 0.34),
    ivory: { ...toneOf(dark ? hex(0xecdab4) : hex(0xfaeed6), ink), edge: dark ? hex(0x8a6536) : hex(0xb48748) },
    ebony: { face: hex(0x2b1a13), light: hex(0x7d5a45), edge: hex(0x0d0603), mark: hex(0xf6e7c8) },
    red: toneOf(lit(0xd8412c), hex(0xfff1dc)),
    yellow: toneOf(lit(0xf6bb35), ink),
    mark: hex(0x45b8f0),
    markRim: hex(0x12303f),
    brass: hex(0xf1b043),
    alarm: hex(0xa5110a),
    shades: [withAlpha(BLACK, 0.1), withAlpha(BLACK, 0.2), withAlpha(BLACK, 0.38)],
    shine: withAlpha(WHITE, 0.45),
  };
}
const WOODS = [createWoods(false), createWoods(true)] as const;
export const woodsOf = (theme: Pick<Theme, 'dark'>): Woods => WOODS[theme.dark ? 1 : 0];

const PLANK = 88;
/** The table, on the whole canvas. */
export function drawTable(r: Renderer): void {
  const { planks, seam, shades } = woodsOf(r.theme);
  r.clear(planks[0]);
  for (let i = 0, top = 0; top < r.height; i++, top += PLANK) {
    const tall = Math.min(PLANK, r.height - top);
    r.rect(0, top, r.width, tall, planks[i % planks.length]);
    for (let line = 0; line < 5; line++) {
      const at = 9 + line * 16 + ((i * 7 + line * 5) % 9);
      if (at > tall - 2) break;
      r.rect(((i * 53 + line * 97) % 11) * r.width * 0.035, top + at, r.width * (0.3 + ((i + line * 3) % 4) * 0.1), 1, shades[0]);
    }
    if (tall === PLANK) r.rect(0, top + PLANK - 1.2, r.width, 1.2, seam);
  }
}

/** A frame around a box, `wide` outside of it: it stands on the table. */
export function drawFrame(r: Renderer, x: number, y: number, width: number, height: number, tone: Tone, wide = 8, radius = 10): void {
  const { shades } = woodsOf(r.theme);
  const [left, top, w, h] = [x - wide, y - wide, width + 2 * wide, height + 2 * wide];
  const corner = roundOf(radius);
  r.rect(left, top + 5, w, h, shades[1], corner);
  r.rect(left, top + 3, w, h, tone.edge, corner);
  r.rect(left, top, w, h, tone.light, corner);
  r.rect(left, top + 1.6, w, h - 1.6, tone.face, corner);
  r.rect(x - 1.5, y - 1.5, width + 3, height + 3, tone.edge, roundOf(Math.max(2, radius - wide + 1.5)));
}

/** The shade that an edge of wood throws on what is lower, over what is already drawn there; then the light on the edge below. */
export function drawInset(r: Renderer, x: number, y: number, width: number, height: number, radius = 3, below = true): void {
  const { shades, shine } = woodsOf(r.theme);
  r.rect(x, y, width, 7, shades[0], roundOf(radius));
  r.rect(x, y, width, 4, shades[0], roundOf(radius));
  r.rect(x, y, width, 2, shades[1], roundOf(radius));
  r.rect(x, y, 3, height, shades[0], roundOf(radius));
  if (below) r.rect(x + radius, y + height - 1, width - 2 * radius, 1, shine);
}

/** A hollow with its ground. */
export function drawHollow(r: Renderer, x: number, y: number, width: number, height: number, ground: Color, radius = 6): void {
  r.rect(x, y, width, height, ground, roundOf(radius));
  drawInset(r, x, y, width, height, radius);
}

/** A square of wood. `seed` makes no two of them alike. */
export function drawSquare(r: Renderer, x: number, y: number, size: number, dark: boolean, seed: number): void {
  const { maple, walnut, mapleGrain, walnutGrain } = woodsOf(r.theme);
  r.rect(x, y, size, size, dark ? walnut : maple);
  const grain = dark ? walnutGrain : mapleGrain;
  for (let i = 0; i < 3; i++) {
    const at = y + size * (0.16 + 0.3 * i + ((seed * 13 + i * 5) % 7) * 0.025);
    const short = ((seed * 7 + i * 3) % 4) * size * 0.1;
    r.rect(x + 2 + short, at, size - 4 - short - (i === 1 ? short : 0), 0.9, grain);
  }
}

/** A round hole through a board, dark, with the light on its lower edge. */
export function drawHole(r: Renderer, x: number, y: number, radius: number, tone: Tone): void {
  const { hole } = woodsOf(r.theme);
  r.circle(x, y + 1.4, radius + 1, tone.light);
  r.circle(x, y - 0.4, radius + 0.8, tone.edge);
  r.circle(x, y, radius, hole);
}

/** A disc seen from above: its shade, its side, its face with a light edge and a groove. */
export function drawDisc(r: Renderer, x: number, y: number, radius: number, tone: Tone, shaded = true): void {
  const thick = Math.max(1.2, radius * 0.12);
  if (shaded) r.circle(x, y + thick * 2, radius * 1.04, woodsOf(r.theme).shades[1]);
  r.circle(x, y + thick, radius, tone.edge);
  r.circle(x, y, radius, tone.light);
  r.circle(x, y + thick * 0.45, radius - thick * 0.5, tone.face);
}

/** The mark of a side, in the middle of a disc: a ring, a cross, a point or a diamond. Never the colour alone. */
export type Sign = 'ring' | 'cross' | 'point' | 'diamond';
export function drawSign(r: Renderer, x: number, y: number, radius: number, sign: Sign, tone: Tone): void {
  const { mark } = tone;
  if (sign === 'ring') r.circle(x, y, radius * 0.56, mark, roundOf(0, radius * 0.2));
  else if (sign === 'point') r.circle(x, y, radius * 0.32, mark);
  else if (sign === 'diamond') {
    const reach = radius * 0.44;
    r.poly([x, y - reach, x + reach, y, x, y + reach, x - reach, y], mark);
  }
  else {
    const reach = radius * 0.38;
    r.line(x - reach, y - reach, x + reach, y + reach, radius * 0.21, mark);
    r.line(x + reach, y - reach, x - reach, y + reach, radius * 0.21, mark);
  }
}

/** A tile or a card that stands on the board, inside its box: `thick` of it is the side. Returns nothing: its face is `height - thick` tall. */
export function drawTile(r: Renderer, x: number, y: number, width: number, height: number, tone: Tone, radius = 8, thick = 3): void {
  const tall = height - thick;
  const corner = roundOf(radius);
  r.rect(x, y + thick, width, tall, tone.edge, corner);
  r.rect(x, y, width, tall, tone.light, corner);
  r.rect(x, y + 1.4, width, tall - 1.4, tone.face, corner);
}

/** Same tile in another colour, mixed once and kept. */
const tinted = new Map<string, Tone>();
export function tintOf(theme: Theme, color: Color, amount: number): Tone {
  const key = `${theme.dark}/${amount}/${color.join()}`;
  let tone = tinted.get(key);
  if (!tone) {
    const { ivory } = woodsOf(theme);
    tinted.set(key, (tone = { face: mix(ivory.face, color, amount), light: ivory.light, edge: mix(ivory.edge, color, amount), mark: ivory.mark }));
  }
  return tone;
}

/** Around a square or a disc: something can be done there, or the keyboard is there. */
export function drawMarkBox(r: Renderer, x: number, y: number, width: number, height: number, radius = 6): void {
  const { mark, markRim } = woodsOf(r.theme);
  r.rect(x - 1, y - 1, width + 2, height + 2, markRim, roundOf(radius + 1, 5));
  r.rect(x, y, width, height, mark, roundOf(radius, 3));
}
/** A whole square, whose king is in check: its red shows on maple, its edge of ivory on walnut. */
export function drawAlarmSquare(r: Renderer, x: number, y: number, size: number): void {
  const { alarm, ivory } = woodsOf(r.theme);
  r.rect(x, y, size, size, ivory.face);
  r.rect(x + 1.4, y + 1.4, size - 2.8, size - 2.8, alarm);
}
export function drawMarkDot(r: Renderer, x: number, y: number, radius: number): void {
  const { mark, markRim } = woodsOf(r.theme);
  r.circle(x, y, radius + 1.6, markRim);
  r.circle(x, y, radius, mark);
}
export function drawMarkRing(r: Renderer, x: number, y: number, radius: number): void {
  const { mark, markRim } = woodsOf(r.theme);
  r.circle(x, y, radius + 1.2, markRim, roundOf(0, 4.6));
  r.circle(x, y, radius, mark, roundOf(0, 2.4));
}

/** A plate of ivory with a few words on it, on the table. */
export function drawPlate(r: Renderer, x: number, y: number, width: number, height: number, radius = 10): void {
  drawTile(r, x, y, width, height, woodsOf(r.theme).ivory, radius, 2.5);
}
