/** The 2D view: the whole hedge maze from above, plus the controls shared with the 3D view. */
import { chance } from '../../core/random';
import { mix, withAlpha } from '../../gl/color';
import { drawButton, inkOf } from '../../gl/ivory';
import { readable } from '../../gl/readable';
import type { Color, Renderer, Theme } from '../../gl/types';
import { CAST, HALO, Pen, type Cast, type CastColors, type MothPose, type PlayerPose } from './cast';
import { drawMeadow2d } from './meadow';
import { CAUGHT_TIME, cellIndex, mothMode, stirring, type Dir, type Maze, type Moth, type MothKind, type World } from './rules';
import {
  cellCentre, HEDGE, hedgePieces, LIVES, mazeLayout, PAD, padButton, UPRIGHT, VIEW, type HedgePiece, type Layout, type MazeLayout,
} from './layout';
import type { GardenColors, Skin } from './skin';
import { texts } from './texts';

export const HEADING: Record<Dir, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export interface Palette extends CastColors, GardenColors {
  cast: Cast;
  skin: Skin | null;
  shade(color: Color, amount: number): Color;
  light(color: Color, amount: number): Color;
}

function createPalette(theme: Theme, skin: Skin | null): Palette {
  const dark = theme.dark ? theme.background : theme.inverse;
  const bright = theme.dark ? theme.inverse : theme.background;
  const [blue, , , , green, yellow] = theme.vivid;
  const shade = (color: Color, amount: number) => mix(color, dark, amount);
  const light = (color: Color, amount: number) => mix(color, bright, amount);
  if (skin) return { ...skin.cast.colors(theme), ...skin.colors, cast: skin.cast, skin, shade, light };
  const glow = light(yellow, theme.dark ? 0.35 : 0.12);
  // Dusk lies on the paths: dark enough for the lights to shine on them, pale enough for the hedges to stand out.
  const ground = mix(mix(theme.background, green, theme.dark ? 0.3 : 0.4), blue, 0.18);
  const meadow = theme.dark ? mix(green, [0.03, 0.1, 0.09, 1], 0.8) : light(mix(green, yellow, 0.42), 0.34);
  return {
    ...CAST.colors(theme),
    cast: CAST,
    skin,
    words: theme.text,
    shade,
    light,
    // Fresher than the paths in the light, darker than the hedges at night: the garden stands out on it, and so do the words.
    meadow,
    blade: theme.dark ? light(meadow, 0.14) : shade(meadow, 0.2),
    daisy: theme.dark ? shade(theme.inverse, 0.3) : theme.background,
    trunk: shade(theme.vivid[1], 0.5),
    shadow: withAlpha(dark, 0.28),
    hedge: [shade(green, 0.24), shade(green, 0.32), shade(green, 0.4)] as const,
    hedgeDark: shade(green, 0.58),
    leafLight: light(green, 0.35),
    path: ground,
    pathAlt: mix(ground, green, 0.12),
    glow,
    glowLight: light(glow, 0.5),
    petal: light(theme.vivid[7], 0.35),
    petalDark: shade(theme.vivid[7], 0.25),
    cap: light(theme.vivid[7], 0.35),
    ink: dark,
  };
}

const paletteCache = new WeakMap<Theme, Palette[]>();

/** The palette of a theme and of a look, mixed once and kept: drawing a frame allocates no colour. */
export function paletteFor(theme: Theme, skin: Skin | null = null): Palette {
  let palettes = paletteCache.get(theme);
  if (!palettes) paletteCache.set(theme, (palettes = []));
  let palette = palettes.find((one) => one.skin === skin);
  if (!palette) palettes.push((palette = createPalette(theme, skin)));
  return palette;
}

export const mixNumber = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Stable variety for the scenery, without touching the seeded generator. */
export const scatter = (a: number, b: number): number => Math.floor(97 * chance(a, b));

const piecesCache = new WeakMap<Maze, HedgePiece[]>();

/** The hedges of a maze, computed once and kept: every wave has its own maze. */
export function piecesOf(maze: Maze): HedgePiece[] {
  let pieces = piecesCache.get(maze);
  if (!pieces) {
    pieces = hedgePieces(maze);
    piecesCache.set(maze, pieces);
  }
  return pieces;
}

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

/** Turned aside as soon as it is caught, in radians. */
const STARTLED = 0.7;
/**
 * What the player's character shows, in both views. Caught, it is another figure from the first frame: curled up, turned aside, its light
 * out. It then folds its wings while it turns round once.
 */
export function playerPose({ phase, phaseTime, time }: World, reduced: boolean): PlayerPose & { turned: number } {
  if (phase !== 'caught') return { open: 1, beat: reduced ? 0 : Math.sin(time * 22), light: 1, curled: false, turned: 0 };
  const t = reduced ? 1 : Math.min(1, phaseTime / CAUGHT_TIME);
  return { open: 0.6 * (1 - Math.min(1, t * 2)), beat: 0, light: 0, curled: true, turned: STARTLED + t * Math.PI * 2 };
}

/** Asleep by a flower or in its nest, a moth folds its wings. About to wake up, it half opens them and they tremble. */
export function mothPose(world: World, moth: Moth, reduced: boolean): MothPose {
  const awake = mothMode(world, moth) === 'awake';
  const stirs = stirring(world, moth);
  const beat = reduced ? 0 : awake ? Math.sin(world.time * 14 + KIND_ORDER[moth.kind] * 1.7) : stirs ? Math.sin(world.time * 40) : 0;
  return { open: awake ? 1 : stirs ? 0.5 + 0.1 * beat : 0, beat, awake };
}

/** Whether a moth sleeps on, in its nest or by a flower: both views write it. One that is about to wake up is no longer safe. */
export const sleepsOn = (world: World, moth: Moth): boolean => mothMode(world, moth) !== 'awake' && !stirring(world, moth);

/** A moth asleep has its wings folded: it is drawn that much larger, to be found on a small screen. It is back to its size as they open. */
const ASLEEP = 0.5;
export const mothSize = (open: number): number => 1 + ASLEEP * (1 - open);
/** In another look, those who hunt are never smaller than this on a phone: they decide the round. */
export const HUNTER = 1.25;
export const hunterSize = (open: number, grown: number): number => Math.max(mothSize(open), grown > 1 ? HUNTER : 1);

function drawMoth(r: Renderer, p: Palette, world: World, moth: Moth, layout: MazeLayout, grown: number): void {
  const { cell } = layout;
  const c = cellCentre(layout, moth.x, moth.y);
  ellipse(r, c.x + cell * 0.02, c.y + cell * 0.07, cell * 0.13, cell * 0.08, 0, p.shadow);
  const pose = mothPose(world, moth, r.reducedMotion);
  p.cast.moths[moth.kind].flat(new Pen(r, c.x, c.y, cell * (p.skin ? hunterSize(pose.open, grown) : 1), HEADING[moth.heading]), p, pose);
  if (sleepsOn(world, moth)) {
    const size = readable(r, 14);
    r.text('z', c.x + cell * 0.2, c.y - cell * 0.2, size + 1, p.words, { weight: 'bold' });
    r.text('z', c.x + cell * 0.2 + size * 0.5, c.y - cell * 0.2 - size * 0.72, size, p.words);
  }
}

const GLOW_STEPS = 14;

/** The lights on the ground, under the hedges: they say where everyone is, better than their size would. A moth that sleeps has none. */
function drawGlows(r: Renderer, p: Palette, world: World, layout: MazeLayout, grown: number): void {
  const soft = (x: number, y: number, reach: number, color: Color) => {
    const c = cellCentre(layout, x, y);
    for (let i = GLOW_STEPS; i > 0; i--) r.circle(c.x, c.y, layout.cell * reach * (i / GLOW_STEPS), color);
  };
  for (const moth of world.moths) {
    // A light rim in another look: its shape is seen on a dark path, asleep too.
    if (p.skin) soft(moth.x, moth.y, 0.36, withAlpha(p.mothEdge[moth.kind], 0.035));
    if (mothMode(world, moth) === 'awake') soft(moth.x, moth.y, HALO.moth, withAlpha(p.mothWing[moth.kind], 0.06));
  }
  soft(world.player.x, world.player.y, HALO.player * grown, withAlpha(p.glow, (p.skin || r.theme.dark ? 0.1 : 0.16) * playerPose(world, r.reducedMotion).light));
}

function drawFirefly(r: Renderer, p: Palette, world: World, layout: MazeLayout, grown: number): void {
  const cell = layout.cell * grown;
  const c = cellCentre(layout, world.player.x, world.player.y);
  const pose = playerPose(world, r.reducedMotion);
  const [hx, hy] = HEADING[world.player.facing];
  const [cos, sin] = [Math.cos(pose.turned), Math.sin(pose.turned)];
  p.cast.player.flat(new Pen(r, c.x, c.y, cell, [hx * cos - hy * sin, hx * sin + hy * cos]), p, pose);
  if (world.bonusTimeLeft > 0) {
    // A dashed ring, shorter as the bonus fades: the timer without words, in the colour of the flower.
    const fraction = world.bonusTimeLeft / world.config.flowerTime;
    const radius = cell * 0.25;
    for (let i = 0; i < 14; i++) {
      if (i / 14 >= fraction) continue;
      const a1 = (i / 14) * Math.PI * 2;
      const a2 = a1 + (Math.PI * 2) / 14 - 0.18;
      r.line(c.x + Math.cos(a1) * radius, c.y + Math.sin(a1) * radius, c.x + Math.cos(a2) * radius, c.y + Math.sin(a2) * radius, Math.max(1.5, cell * 0.035), p.petalDark);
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
      r.circle(c.x, c.y, 2 + grow * layout.cell * 0.28, withAlpha(p.glow, alpha * 0.9), { stroke: 2.5 });
    } else if (pop.kind === 'bonus') {
      r.circle(c.x, c.y, 3 + grow * layout.cell * 0.75, withAlpha(p.petal, alpha), { stroke: 2.5 });
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + grow * 1.2;
        r.circle(c.x + Math.cos(a) * grow * layout.cell * 0.65, c.y + Math.sin(a) * grow * layout.cell * 0.65, 2, withAlpha(p.petal, alpha));
      }
    } else {
      r.circle(c.x, c.y, 3 + grow * layout.cell * 0.55, withAlpha(p.words, alpha * 0.7), { stroke: 2 });
    }
  }
}

function drawFlower(r: Renderer, p: Palette, world: World, layout: MazeLayout, col: number, row: number): void {
  const c = cellCentre(layout, col, row);
  const cell = layout.cell;
  const rotation = r.reducedMotion ? 0.3 : world.time * 0.6;
  ellipse(r, c.x + cell * 0.02, c.y + cell * 0.07, cell * 0.2, cell * 0.14, 0, p.shadow);
  for (let i = 0; i < 6; i++) {
    const a = rotation + (i * Math.PI) / 3;
    ellipse(r, c.x + Math.cos(a) * cell * 0.13, c.y + Math.sin(a) * cell * 0.13, cell * 0.1, cell * 0.055, a, p.petal);
  }
  r.circle(c.x, c.y, cell * 0.08, p.petalDark);
  r.circle(c.x, c.y, cell * 0.06, p.glow);
  r.circle(c.x, c.y, cell * 0.03, p.glowLight);
}

function drawPad(r: Renderer, world: World, pressed: Dir | null, layout: Layout): void {
  const { theme } = r;
  for (const direction of PAD) {
    const box = padButton(direction, layout);
    const kept = direction === world.player.desired;
    const look = kept ? 'strong' : 'ready';
    const cx = box.x + box.width / 2;
    const cy = drawButton(r, box, look, direction === pressed, false, 16);
    const [hx, hy] = HEADING[direction];
    const color = inkOf(theme, look);
    r.line(cx - hx * 11, cy - hy * 11, cx + hx * 4, cy + hy * 4, 5, color);
    r.poly([cx + hx * 14, cy + hy * 14, cx + hx * 2 - hy * 10, cy + hy * 2 + hx * 10, cx + hx * 2 + hy * 10, cy + hy * 2 - hx * 10], color);
    // The kept turn stays marked under its arrow.
    if (kept) r.circle(cx, cy + 19, 3.5, color);
  }
}

const LIFE: PlayerPose = { open: 1, beat: 0, light: 1, curled: false };
const LOST_LIFE: PlayerPose = { open: 0, beat: 0, light: 0, curled: false };

/** Wave, lives and bonus timer over the maze, in both views. */
export function drawHud(r: Renderer, p: Palette, world: World, { wide, hud }: Layout = UPRIGHT): void {
  const { theme } = r;
  /** Right end of the lives, their height, and the left end of the timer. */
  const [right, top, x, y] = wide ? [hud.x + LIVES.width - 2, hud.y + 40, hud.x + 16, hud.y + 64] : [VIEW.width, 14, 102, 23];
  const long = wide ? LIVES.width - 24 : 156;
  if (wide) r.text(texts.waveLabel(world.wave, world.config.waves), hud.x + LIVES.width / 2, hud.y + 10, readable(r, 16), p.words, { weight: 'bold' });
  else r.text(texts.waveLabel(world.wave, world.config.waves), 10, 12, readable(r, 14), p.words, { align: 'left', weight: 'bold' });
  for (let i = 0; i < 3; i++) {
    const cx = right - 24 - i * 34;
    const alive = i < world.lives;
    // The player's own figure: with its light for a life that is left, pale and with its wings folded for one that is lost.
    if (alive) r.circle(cx, top, 9.5, withAlpha(p.glow, 0.45));
    else r.opacity(0.4);
    p.cast.player.flat(new Pen(r, cx, top, 66, HEADING.up), p, alive ? LIFE : LOST_LIFE);
    if (!alive) r.opacity(1);
  }
  if (world.bonusTimeLeft > 0) {
    const fraction = Math.max(0, Math.min(1, world.bonusTimeLeft / world.config.flowerTime));
    r.rect(x, y, long, 9, theme.raised, { radius: 4.5 });
    r.rect(x, y, long, 9, theme.borderStrong, { radius: 4.5, stroke: 1.5 });
    r.rect(x + 2, y + 2, (long - 4) * fraction, 5, p.glow, { radius: 2.5 });
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      r.circle(x - 11 + Math.cos(a) * 5, y + 4 + Math.sin(a) * 5, 3, p.petal);
    }
    r.circle(x - 11, y + 4, 2.5, p.glow);
  }
}

/** Texts and buttons, the same over both views. */
export function drawControls(r: Renderer, world: World, pressed: Dir | null, layout = UPRIGHT, skin: Skin | null = null): void {
  const p = paletteFor(r.theme, skin);
  drawHud(r, p, world, layout);
  drawPad(r, world, pressed, layout);
}

export function drawScene(r: Renderer, world: World, pressed: Dir | null, room = UPRIGHT, skin: Skin | null = null): void {
  const p = paletteFor(r.theme, skin);
  const { maze } = world;
  const layout = mazeLayout(maze.cols, maze.rows, room);
  const { cell: size, cellX, cellY } = layout;
  if (skin) skin.aroundFlat(r, room, layout, r.reducedMotion ? 0 : world.time);
  else drawMeadow2d(r, p, room, layout);
  r.rect(layout.x, layout.y, layout.width, layout.height, p.path);
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      if ((col + row) % 2 === 0) {
        r.rect(layout.x + col * cellX, layout.y + row * cellY, cellX, cellY, p.pathAlt);
      }
    }
  }
  drawGlows(r, p, world, layout, room.player);
  const thick = size * HEDGE;
  for (const [i, piece] of piecesOf(maze).entries()) {
    const x = layout.x + (piece.x + 0.5) * cellX;
    const y = layout.y + (piece.y + 0.5) * cellY;
    const width = piece.width * cellX;
    const height = piece.height * cellY;
    // A dark foot, then the leaves on it: the same volumes as in the 3D view, seen from above.
    r.rect(x, y, width, height, p.hedgeDark);
    r.rect(x + 0.5, y + 0.5, width - 1, height - 1 - thick * 0.22, p.hedge[scatter(i, 1) % 3], { radius: thick * 0.3 });
    const long = Math.max(width, height);
    for (let at = thick * 0.6, k = 0; at < long - thick * 0.4; at += thick * 1.7, k++) {
      const seed = scatter(i, k);
      const aside = thick * (0.3 + 0.02 * (seed % 10));
      const [cx, cy] = width >= height ? [x + at, y + aside] : [x + aside, y + at];
      if (seed % 7 === 0) r.circle(cx, cy, thick * 0.17, p.cap);
      else r.circle(cx, cy, thick * 0.13, p.leafLight);
    }
  }
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      const cell = cellIndex(maze.cols, col, row);
      if (world.bonuses[cell]) drawFlower(r, p, world, layout, col, row);
      if (!world.lights[cell]) continue;
      const c = cellCentre(layout, col, row);
      const pulse = r.reducedMotion ? 1 : 1 + 0.18 * Math.sin(world.time * 3 + scatter(col, row));
      const radius = layout.cell * 0.105 * pulse;
      for (const [reach, alpha] of [[2.4, 0.07], [1.9, 0.08], [1.4, 0.1], [0.9, 0.14]] as const) r.circle(c.x, c.y, radius * reach, withAlpha(p.glow, alpha));
      star4(r, c.x, c.y, radius, r.reducedMotion ? 0.4 : 0.4 + world.time * 0.4 + scatter(row, col) * 0.02, p.glow);
      r.circle(c.x, c.y, radius * 0.22, p.glowLight);
    }
  }
  drawPops(r, p, world, layout);
  for (const moth of world.moths) drawMoth(r, p, world, moth, layout, room.player);
  drawFirefly(r, p, world, layout, room.player);
  drawControls(r, world, pressed, room, skin);
}
