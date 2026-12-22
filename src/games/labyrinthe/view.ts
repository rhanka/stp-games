/** The 2D view: the whole hedge maze from above, plus the controls shared with the 3D view. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { BONUS_TIME, CAUGHT_TIME, cellIndex, hedgeTiles, mothMode, WIN_WAVES, type Dir, type Moth, type MothKind, type World } from './rules';
import { cellCentre, FIELD_HEIGHT, HUD_HEIGHT, mazeLayout, PAD, padButton, VIEW, type MazeLayout } from './layout';
import { fr } from './texts';

export const HEADING: Record<Dir, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export interface Palette {
  shade(color: Color, amount: number): Color;
  light(color: Color, amount: number): Color;
  dusk: Color;
  shadow: Color;
  hedge: readonly [Color, Color, Color];
  hedgeDark: Color;
  leafLight: Color;
  path: Color;
  pathAlt: Color;
  glow: Color;
  /** Glow lightened once, for the heart of a light or flower; never mixed per frame. */
  glowLight: Color;
  petal: Color;
  petalDark: Color;
  fireflyBody: Color;
  fireflyFace: Color;
  /** Firefly body darkened once, for its stripes. */
  fireflyDark: Color;
  wing: Color;
  ink: Color;
  mothWing: Record<MothKind, Color>;
  mothBody: Record<MothKind, Color>;
  /** Wing lightened once per kind, for inner wings and the tracker's pale stripes. */
  mothWingLight: Record<MothKind, Color>;
  /** Wing darkened once per kind, for the keeper's dots and the roamer's spots. */
  mothWingDark: Record<MothKind, Color>;
  /** Body lightened once per kind, for the spots along a moth's back. */
  mothBodyLight: Record<MothKind, Color>;
}

export function createPalette(theme: Theme): Palette {
  const dark = theme.dark ? theme.background : theme.inverse;
  const bright = theme.dark ? theme.inverse : theme.background;
  const [blue, orange, , , green, yellow, purple] = theme.pieces;
  const shade = (color: Color, amount: number) => mix(color, dark, amount);
  const light = (color: Color, amount: number) => mix(color, bright, amount);
  // Garden colours of our own, told apart by pattern and wing shape first,
  // and never by a hue already used for a light or a hedge: chartreuse with
  // dark dots for the keeper, deep blue-violet with pale stripes for the
  // tracker, pale lilac with dark spots for the roamer (never the yellow of
  // the lights), deep teal with a scalloped pale edge for the lurker (never
  // the green of the hedges). No red-orange-teal-pink quartet.
  const mothBase: Record<MothKind, Color> = {
    keeper: light(mix(green, yellow, 0.5), 0.18),
    tracker: light(mix(blue, purple, 0.45), 0.12),
    roamer: light(mix(purple, yellow, 0.2), 0.35),
    lurker: light(mix(blue, green, 0.5), 0.25),
  };
  const mothWing: Record<MothKind, Color> = { ...mothBase };
  const mothBody: Record<MothKind, Color> = {
    keeper: shade(mothBase.keeper, 0.45),
    tracker: shade(mothBase.tracker, 0.45),
    roamer: shade(mothBase.roamer, 0.45),
    lurker: shade(mothBase.lurker, 0.45),
  };
  const mothWingLight: Record<MothKind, Color> = {
    keeper: light(mothBase.keeper, 0.38),
    tracker: light(mothBase.tracker, 0.38),
    roamer: light(mothBase.roamer, 0.38),
    lurker: light(mothBase.lurker, 0.38),
  };
  const mothWingDark: Record<MothKind, Color> = {
    keeper: shade(mothBase.keeper, 0.55),
    tracker: shade(mothBase.tracker, 0.55),
    roamer: shade(mothBase.roamer, 0.55),
    lurker: shade(mothBase.lurker, 0.55),
  };
  const mothBodyLight: Record<MothKind, Color> = {
    keeper: light(mothBody.keeper, 0.3),
    tracker: light(mothBody.tracker, 0.3),
    roamer: light(mothBody.roamer, 0.3),
    lurker: light(mothBody.lurker, 0.3),
  };
  const glow = light(yellow, 0.35);
  const fireflyBody = shade(orange, 0.3);
  return {
    shade,
    light,
    dusk: mix(theme.background, blue, theme.dark ? 0.08 : 0.22),
    shadow: withAlpha(dark, 0.28),
    hedge: [shade(green, 0.16), shade(green, 0.28), shade(green, 0.38)] as const,
    hedgeDark: shade(green, 0.5),
    leafLight: light(green, 0.35),
    path: mix(theme.background, green, theme.dark ? 0.32 : 0.18),
    pathAlt: mix(theme.background, green, theme.dark ? 0.38 : 0.24),
    glow,
    glowLight: light(glow, 0.5),
    petal: light(theme.pieces[7], 0.35),
    petalDark: shade(theme.pieces[7], 0.25),
    fireflyBody,
    fireflyFace: light(orange, 0.65),
    fireflyDark: shade(fireflyBody, 0.45),
    wing: withAlpha(bright, 0.55),
    ink: dark,
    mothWing,
    mothBody,
    mothWingLight,
    mothWingDark,
    mothBodyLight,
  };
}

const paletteCache = new WeakMap<Theme, Palette>();

/** The palette of a theme, mixed once and kept: drawing a frame allocates no colour. */
export function paletteFor(theme: Theme): Palette {
  let palette = paletteCache.get(theme);
  if (!palette) {
    palette = createPalette(theme);
    paletteCache.set(theme, palette);
  }
  return palette;
}

export const mixNumber = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Stable variety for the scenery, without touching the seeded generator. */
export const scatter = (a: number, b: number): number => (((a * 73 + b * 151 + 7) % 97) + 97) % 97;

const tilesCache = new WeakMap<object, ReturnType<typeof hedgeTiles>>();
const tilesOf = (world: World): ReturnType<typeof hedgeTiles> => {
  let tiles = tilesCache.get(world.maze);
  if (!tiles) {
    tiles = hedgeTiles(world.maze);
    tilesCache.set(world.maze, tiles);
  }
  return tiles;
};

function ellipse(r: Renderer, cx: number, cy: number, rx: number, ry: number, angle: number, color: Color): void {
  const points: number[] = [];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * Math.PI * 2;
    const ex = Math.cos(t) * rx;
    const ey = Math.sin(t) * ry;
    points.push(cx + ex * cos - ey * sin, cy + ex * sin + ey * cos);
  }
  r.poly(points, color);
}

/**
 * A four-point sparkle from convex pieces only: one diamond through the four
 * hollows, plus one triangle per point. A single eight-point polygon would be
 * fanned from its first point by the renderer and its hollows filled in.
 */
function star4(r: Renderer, cx: number, cy: number, radius: number, rotation: number, color: Color): void {
  const inner: [number, number][] = [];
  for (let k = 0; k < 4; k++) {
    const angle = rotation + Math.PI / 4 + (k * Math.PI) / 2;
    inner.push([cx + Math.cos(angle) * radius * 0.36, cy + Math.sin(angle) * radius * 0.36]);
  }
  r.poly(inner.flat(), color);
  for (let k = 0; k < 4; k++) {
    const angle = rotation + (k * Math.PI) / 2;
    const tipX = cx + Math.cos(angle) * radius;
    const tipY = cy + Math.sin(angle) * radius;
    const prev = inner[(k + 3) % 4];
    const next = inner[k];
    r.poly([prev[0], prev[1], tipX, tipY, next[0], next[1]], color);
  }
}

const KIND_ORDER: Record<MothKind, number> = { keeper: 0, tracker: 1, roamer: 2, lurker: 3 };

/** Wing reach and width per kind, cell units: round, long, middling, short and wide. */
const WING_SHAPE: Record<MothKind, { length: number; width: number }> = {
  keeper: { length: 0.58, width: 0.27 },
  tracker: { length: 0.74, width: 0.18 },
  roamer: { length: 0.66, width: 0.22 },
  lurker: { length: 0.6, width: 0.25 },
};

function drawMoth(r: Renderer, p: Palette, world: World, moth: Moth, layout: MazeLayout): void {
  const { cell } = layout;
  const c = cellCentre(layout, moth.x, moth.y);
  const [hx, hy] = HEADING[moth.heading];
  const angle = Math.atan2(hy, hx);
  const mode = mothMode(world, moth);
  const reduced = r.reducedMotion;
  // Asleep by a flower or in its nest, a moth does not flap: the wings stay tucked.
  const flap = reduced || mode !== 'awake' ? -0.4 : Math.sin(world.time * 15 + KIND_ORDER[moth.kind] * 1.7);
  ellipse(r, c.x + 2, c.y + cell * 0.16, cell * 0.55, cell * 0.2, 0, p.shadow);
  const folded = mode !== 'awake';
  const spread = mode === 'nest' ? 2.55 : mode === 'sleep' ? 2.3 : 1.15;
  const shape = WING_SHAPE[moth.kind];
  const wingLength = cell * shape.length * (1 + 0.16 * flap);
  const wingWidth = cell * shape.width * (folded ? 0.85 : 1);
  const wingColor = p.mothWing[moth.kind];
  const dark = p.mothWingDark[moth.kind];
  const pale = p.mothWingLight[moth.kind];
  for (const side of [-1, 1]) {
    const wingAngle = angle + side * spread + side * flap * 0.18;
    const wdx = Math.cos(wingAngle);
    const wdy = Math.sin(wingAngle);
    const wcx = c.x + wdx * wingLength * 0.5;
    const wcy = c.y + wdy * wingLength * 0.5;
    ellipse(r, wcx, wcy, wingLength * 0.58, wingWidth, wingAngle, withAlpha(wingColor, 0.95));
    ellipse(r, wcx, wcy, wingLength * 0.34, wingWidth * 0.55, wingAngle, pale);
    const px = -wdy;
    const py = wdx;
    // Patterns first, colour second: big, unmistakable, one per kind.
    if (moth.kind === 'keeper') {
      for (const at of [0.25, 0.5, 0.75]) {
        r.circle(c.x + wdx * wingLength * at, c.y + wdy * wingLength * at, cell * 0.095, dark);
      }
    } else if (moth.kind === 'tracker') {
      for (const at of [0.35, 0.62]) {
        const bx = c.x + wdx * wingLength * at;
        const by = c.y + wdy * wingLength * at;
        r.line(bx - px * cell * 0.17, by - py * cell * 0.17, bx + px * cell * 0.17, by + py * cell * 0.17, cell * 0.13, pale);
      }
    } else if (moth.kind === 'roamer') {
      for (const [at, off] of [[0.3, -0.4], [0.45, 0.4], [0.62, -0.35], [0.78, 0.3]] as const) {
        r.circle(c.x + wdx * wingLength * at + px * cell * 0.2 * off * 2, c.y + wdy * wingLength * at + py * cell * 0.2 * off * 2, cell * 0.1, dark);
      }
    } else {
      for (const off of [-1, 0, 1]) {
        const ex = c.x + wdx * wingLength * 0.92 + px * cell * 0.16 * off;
        const ey = c.y + wdy * wingLength * 0.92 + py * cell * 0.16 * off;
        r.circle(ex, ey, cell * 0.115, pale);
        r.circle(ex, ey, cell * 0.05, dark);
      }
    }
  }
  ellipse(r, c.x, c.y, cell * 0.3, cell * 0.21, angle, p.mothBody[moth.kind]);
  for (const side of [-1, 1]) {
    const px = -hy * side;
    const py = hx * side;
    for (const at of [-0.12, 0, 0.12]) {
      r.circle(c.x + hx * cell * at + px * cell * 0.16, c.y + hy * cell * at + py * cell * 0.16, cell * 0.055, p.mothBodyLight[moth.kind]);
    }
  }
  const headX = c.x + hx * cell * 0.27;
  const headY = c.y + hy * cell * 0.27;
  r.circle(headX, headY, cell * 0.16, p.mothBody[moth.kind]);
  for (const side of [-1, 1]) {
    const px = -hy * side;
    const py = hx * side;
    const eyeX = headX + hx * cell * 0.09 + px * cell * 0.07;
    const eyeY = headY + hy * cell * 0.09 + py * cell * 0.07;
    if (mode === 'awake') {
      r.circle(eyeX, eyeY, cell * 0.035, p.ink);
    } else {
      r.line(eyeX - px * cell * 0.05, eyeY - py * cell * 0.05, eyeX + px * cell * 0.05, eyeY + py * cell * 0.05, 2, p.ink);
    }
    const droop = mode === 'awake' ? 0 : 0.9;
    const swing = 0.7 + droop;
    const dirX = hx * Math.cos(swing) + px * Math.sin(swing);
    const dirY = hy * Math.cos(swing) + py * Math.sin(swing);
    const tipX = headX + dirX * cell * 0.3;
    const tipY = headY + dirY * cell * 0.3;
    r.line(headX, headY, tipX, tipY, 2, p.ink);
    for (const at of [0.45, 0.7, 0.95]) {
      const bx = headX + dirX * cell * 0.3 * at;
      const by = headY + dirY * cell * 0.3 * at;
      r.line(bx, by, bx + (dirX * 0.6 + hx * 0.4) * cell * 0.08, by + (dirY * 0.6 + hy * 0.4) * cell * 0.08, 1.5, p.ink);
    }
  }
  if (mode === 'nest') {
    // Both letters stay at least 12 CSS px at the real 360 x 640 scale.
    r.text('z', c.x + cell * 0.34, c.y - cell * 0.5, 15, p.ink, { weight: 'bold' });
    r.text('z', c.x + cell * 0.52, c.y - cell * 0.72, 14, p.ink);
  }
}

function drawFirefly(r: Renderer, p: Palette, world: World, layout: MazeLayout): void {
  const { cell } = layout;
  const player = world.player;
  const c = cellCentre(layout, player.x, player.y);
  const [hx, hy] = HEADING[player.facing];
  const angle = Math.atan2(hy, hx);
  const reduced = r.reducedMotion;
  ellipse(r, c.x + 2, c.y + cell * 0.18, cell * 0.5, cell * 0.18, 0, p.shadow);
  if (world.phase === 'caught') {
    // Curled up gently: a ball with tucked wings and closed eyes.
    const t = reduced ? 1 : Math.min(1, world.phaseTime / CAUGHT_TIME);
    const spin = t * Math.PI * 2;
    r.circle(c.x, c.y, cell * 0.34, p.fireflyBody);
    for (let i = 0; i < 6; i++) {
      const a = spin + (i * Math.PI) / 3;
      r.line(c.x + Math.cos(a) * cell * 0.2, c.y + Math.sin(a) * cell * 0.2, c.x + Math.cos(a) * cell * 0.34, c.y + Math.sin(a) * cell * 0.34, 3, p.fireflyDark);
    }
    r.circle(c.x + Math.cos(spin) * cell * 0.12, c.y + Math.sin(spin) * cell * 0.12, cell * 0.17, p.fireflyFace);
    r.line(c.x - cell * 0.06, c.y + cell * 0.05, c.x + cell * 0.02, c.y + cell * 0.05, 2.5, p.ink);
    return;
  }
  for (const [radius, alpha] of [[0.64, 0.1], [0.52, 0.16], [0.42, 0.22]] as const) {
    r.circle(c.x, c.y, cell * radius, withAlpha(p.glow, alpha));
  }
  const flap = reduced ? 0.9 : 1 + 0.18 * Math.sin(world.time * 20);
  for (const side of [-1, 1]) {
    const wingAngle = angle + side * (Math.PI / 2 + 0.55);
    const wdx = Math.cos(wingAngle);
    const wdy = Math.sin(wingAngle);
    ellipse(r, c.x + wdx * cell * 0.3, c.y + wdy * cell * 0.3, cell * 0.34 * flap, cell * 0.15, wingAngle, p.wing);
  }
  // Glowing abdomen behind, striped body, kind face in front.
  r.circle(c.x - hx * cell * 0.2, c.y - hy * cell * 0.2, cell * 0.19, p.glow);
  ellipse(r, c.x, c.y, cell * 0.31, cell * 0.24, angle, p.fireflyBody);
  for (const at of [-0.08, 0.06]) {
    const bx = c.x - hx * cell * at;
    const by = c.y - hy * cell * at;
    r.line(bx + hy * cell * 0.17, by - hx * cell * 0.17, bx - hy * cell * 0.17, by + hx * cell * 0.17, 3, p.fireflyDark);
  }
  const headX = c.x + hx * cell * 0.26;
  const headY = c.y + hy * cell * 0.26;
  r.circle(headX, headY, cell * 0.17, p.fireflyFace);
  for (const side of [-1, 1]) {
    const px = -hy * side;
    const py = hx * side;
    r.circle(headX + hx * cell * 0.08 + px * cell * 0.07, headY + hy * cell * 0.08 + py * cell * 0.07, cell * 0.035, p.ink);
    for (const at of [-0.14, 0, 0.14]) {
      r.line(c.x + hx * cell * at + px * cell * 0.2, c.y + hy * cell * at + py * cell * 0.2, c.x + hx * cell * at + px * cell * 0.3, c.y + hy * cell * at + py * cell * 0.3, 2, p.ink);
    }
    const dirX = hx * Math.cos(0.55) + px * Math.sin(0.55);
    const dirY = hy * Math.cos(0.55) + py * Math.sin(0.55);
    const tipX = headX + dirX * cell * 0.3;
    const tipY = headY + dirY * cell * 0.3;
    r.line(headX, headY, tipX, tipY, 2, p.ink);
    r.circle(tipX, tipY, cell * 0.045, p.glow);
  }
  if (world.bonusTimeLeft > 0) {
    // A dashed ring, shorter as the bonus fades: the timer without words.
    const fraction = world.bonusTimeLeft / BONUS_TIME;
    for (let i = 0; i < 14; i++) {
      if (i / 14 >= fraction) continue;
      const a1 = (i / 14) * Math.PI * 2;
      const a2 = a1 + (Math.PI * 2) / 14 - 0.12;
      r.line(c.x + Math.cos(a1) * cell * 0.66, c.y + Math.sin(a1) * cell * 0.66, c.x + Math.cos(a2) * cell * 0.66, c.y + Math.sin(a2) * cell * 0.66, 3.5, p.glow);
    }
  }
}

function drawPops(r: Renderer, p: Palette, world: World, layout: MazeLayout): void {
  for (const pop of world.pops) {
    const c = cellCentre(layout, pop.x, pop.y);
    const t = Math.min(1, pop.t / 0.5);
    const alpha = 1 - t;
    // Reduced motion: rings sit at their final size from the first frame,
    // they only fade. Nothing spreads, nothing flies out.
    const grow = r.reducedMotion ? 1 : t;
    if (pop.kind === 'light') {
      r.circle(c.x, c.y, 4 + grow * layout.cell * 0.9, withAlpha(p.glow, alpha * 0.9), { stroke: 2.5 });
    } else if (pop.kind === 'bonus') {
      r.circle(c.x, c.y, 6 + grow * layout.cell * 1.5, withAlpha(p.petal, alpha), { stroke: 3.5 });
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + grow * 1.2;
        r.circle(c.x + Math.cos(a) * grow * layout.cell * 1.3, c.y + Math.sin(a) * grow * layout.cell * 1.3, 3.5, withAlpha(p.petal, alpha));
      }
    } else {
      r.circle(c.x, c.y, 5 + grow * layout.cell * 1.1, withAlpha(p.ink, alpha * 0.7), { stroke: 3 });
    }
  }
}

function drawFlower(r: Renderer, p: Palette, world: World, layout: MazeLayout, col: number, row: number): void {
  const c = cellCentre(layout, col, row);
  const cell = layout.cell;
  const rotation = r.reducedMotion ? 0.3 : world.time * 0.6;
  ellipse(r, c.x + 2, c.y + cell * 0.2, cell * 0.42, cell * 0.16, 0, p.shadow);
  for (let i = 0; i < 6; i++) {
    const a = rotation + (i * Math.PI) / 3;
    ellipse(r, c.x + Math.cos(a) * cell * 0.3, c.y + Math.sin(a) * cell * 0.3, cell * 0.24, cell * 0.12, a, p.petal);
  }
  r.circle(c.x, c.y, cell * 0.15, p.glow);
  r.circle(c.x, c.y, cell * 0.15, p.petalDark, { stroke: 2 });
  r.circle(c.x, c.y, cell * 0.06, p.glowLight);
}

function drawPad(r: Renderer, world: World, pressed: Dir | null): void {
  const { theme } = r;
  r.rect(0, FIELD_HEIGHT, VIEW.width, VIEW.height - FIELD_HEIGHT, theme.surface);
  r.rect(0, FIELD_HEIGHT, VIEW.width, 1.5, theme.border);
  for (const direction of PAD) {
    const { x, y, width, height } = padButton(direction);
    const main = direction === 'up';
    const down = direction === pressed;
    const top = down ? y + 3 : y;
    r.rect(x, y + 3, width, height - 3, theme.borderStrong, { radius: 12 });
    r.rect(x, top, width, height - 3, main ? theme.accent : theme.raised, { radius: 12 });
    if (!main) r.rect(x, top, width, height - 3, theme.borderStrong, { radius: 12, stroke: 1.5 });
    const cx = x + width / 2;
    const cy = top + (height - 3) / 2;
    const [hx, hy] = HEADING[direction];
    const color = main ? theme.accentText : theme.text;
    r.line(cx - hx * 11, cy - hy * 11, cx + hx * 4, cy + hy * 4, 5, color);
    r.poly([cx + hx * 14, cy + hy * 14, cx + hx * 2 - hy * 10, cy + hy * 2 + hx * 10, cx + hx * 2 + hy * 10, cy + hy * 2 - hx * 10], color);
    // The kept turn stays marked under its arrow.
    if (direction === world.player.desired) r.circle(cx, cy + 19, 3.5, main ? theme.accentText : theme.accent);
  }
}

/** Wave, lives and bonus timer over the maze, in both views. */
export function drawHud(r: Renderer, p: Palette, world: World): void {
  const { theme } = r;
  r.text(fr.waveLabel(world.wave, WIN_WAVES), 10, 12, 14, theme.text, { align: 'left', weight: 'bold' });
  for (let i = 0; i < 3; i++) {
    const cx = VIEW.width - 24 - i * 34;
    const alive = i < world.lives;
    r.circle(cx, 13, 9, alive ? withAlpha(p.glow, 0.35) : theme.border);
    r.circle(cx + 5, 13, 4.5, alive ? p.fireflyFace : theme.textMuted);
    r.line(cx - 6, 9, cx - 1, 12, 2, alive ? theme.text : theme.textMuted);
    r.line(cx - 6, 17, cx - 1, 14, 2, alive ? theme.text : theme.textMuted);
  }
  if (world.bonusTimeLeft > 0) {
    const fraction = Math.max(0, Math.min(1, world.bonusTimeLeft / BONUS_TIME));
    r.rect(102, 23, 156, 9, theme.raised, { radius: 4.5 });
    r.rect(102, 23, 156, 9, theme.borderStrong, { radius: 4.5, stroke: 1.5 });
    r.rect(104, 25, 152 * fraction, 5, p.glow, { radius: 2.5 });
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      r.circle(91 + Math.cos(a) * 5, 27 + Math.sin(a) * 5, 3, p.petal);
    }
    r.circle(91, 27, 2.5, p.glow);
  }
}

/** Texts and buttons, the same over both views. */
export function drawControls(r: Renderer, world: World, pressed: Dir | null): void {
  const p = paletteFor(r.theme);
  drawHud(r, p, world);
  if (world.phase === 'ready') {
    const width = r.measureText(fr.hint, 15, { weight: 'bold' }) + 32;
    const x = Math.max(6, Math.min(VIEW.width - width - 6, (VIEW.width - width) / 2));
    r.rect(x, HUD_HEIGHT + 8, width, 36, r.theme.raised, { radius: 18 });
    r.rect(x, HUD_HEIGHT + 8, width, 36, r.theme.borderStrong, { radius: 18, stroke: 1.5 });
    r.text(fr.hint, VIEW.width / 2, HUD_HEIGHT + 26, 15, r.theme.text, { weight: 'bold' });
  }
  drawPad(r, world, pressed);
}

export function drawScene(r: Renderer, world: World, pressed: Dir | null): void {
  const p = paletteFor(r.theme);
  const { maze } = world;
  const layout = mazeLayout(maze.cols, maze.rows);
  const tiles = tilesOf(world);
  const tile = layout.cell / 2;
  r.clear(p.dusk);
  r.rect(layout.x - 5, layout.y - 5, layout.width + 10, layout.height + 10, p.hedgeDark, { radius: 10 });
  r.rect(layout.x, layout.y, layout.width, layout.height, p.path);
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      if ((col + row) % 2 === 0) {
        r.rect(layout.x + col * layout.cell, layout.y + row * layout.cell, layout.cell, layout.cell, p.pathAlt);
      }
    }
  }
  for (let ty = 0; ty < tiles.height; ty++) {
    for (let tx = 0; tx < tiles.width; tx++) {
      if (!tiles.hedge[ty * tiles.width + tx]) continue;
      const x = layout.x + tx * tile;
      const y = layout.y + ty * tile;
      const seed = scatter(tx, ty);
      r.rect(x - 0.5, y - 0.5, tile + 1, tile + 1, p.hedge[seed % 3], { radius: tile * 0.22 });
      if (seed % 5 === 0) r.circle(x + tile * 0.3, y + tile * 0.3, tile * 0.09, p.leafLight);
      else if (seed % 7 === 0) r.circle(x + tile * 0.68, y + tile * 0.32, tile * 0.08, p.petal);
    }
  }
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      const cell = cellIndex(maze.cols, col, row);
      if (world.bonuses[cell]) drawFlower(r, p, world, layout, col, row);
      if (!world.lights[cell]) continue;
      const c = cellCentre(layout, col, row);
      const pulse = r.reducedMotion ? 1 : 1 + 0.18 * Math.sin(world.time * 3 + scatter(col, row));
      const radius = layout.cell * 0.21 * pulse;
      r.circle(c.x, c.y, radius * 1.5, withAlpha(p.glow, 0.18));
      star4(r, c.x, c.y, radius, r.reducedMotion ? 0.4 : 0.4 + world.time * 0.4 + scatter(row, col) * 0.02, p.glow);
      r.circle(c.x, c.y, radius * 0.22, p.glowLight);
    }
  }
  drawPops(r, p, world, layout);
  for (const moth of world.moths) drawMoth(r, p, world, moth, layout);
  drawFirefly(r, p, world, layout);
  drawControls(r, world, pressed);
}



