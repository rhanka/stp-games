/** The 2D view: the same field seen straight from above, over the same rings. It draws no text: `hud.ts` writes over it. */
import { createRandom } from '../../core/random';
import type { Color, Renderer } from '../../gl/types';
import { type Effects, waveRadius } from './effects';
import { FLAT, VIEW } from './layout';
import { type CometColors, createPaletteCache, own, type Palette } from './palette';
import { copyX, copyY, createPassages, findCopies, findPassages, type Passages, threatens } from './passage';
import {
  type Comet, DEPTH, type Game, gateX, gateY, type Helm, isCrystal, LIGHTHOUSE_REACH, type Point, RADII, radiusOf, type Side, WIDTH,
} from './rules';
import type { CometKind, Size } from './sectors';

const U = FLAT.unit;
export const flatX = (x: number): number => FLAT.x + x * U;
export const flatY = (y: number): number => FLAT.y + y * U;

/** Rings of the planet, whose middle is far above the view: inner radius, width, tone. */
const RINGS = { x: 235, y: -330 };
const BANDS = [
  [352, 14, 0], [372, 44, 1], [416, 20, 2], [440, 62, 3], [512, 12, 5], [530, 50, 4], [580, 70, 1], [664, 16, 0], [680, 56, 3], [736, 24, 2], [764, 70, 1], [842, 60, 4],
] as const;

// A frame makes no object: the styles are made once, and the points of the polygons are written over the last ones.
const EDGE = { stroke: 1.2 };
/** Rings of the waves, thinner and thinner, then turns of the sparks, which are squares. */
const THICK = Array.from({ length: 13 }, (_, i) => ({ stroke: 1 + i / 4 }));
const TURNED = Array.from({ length: 24 }, (_, i) => ({ rotation: (i * Math.PI) / 48 }));
const three = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5];

function triangle(r: Renderer, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, color: Color): void {
  three[0] = ax;
  three[1] = ay;
  three[2] = bx;
  three[3] = by;
  three[4] = cx;
  three[5] = cy;
  r.poly(three, color);
}

/** The thing being drawn: its place on the screen, its turn, its scale. */
const thing = { x: 0, y: 0, turn: 0, sin: 0, cos: 1, scale: 1 };
function hold(x: number, y: number, turn: number, scale: number): void {
  thing.x = x;
  thing.y = y;
  thing.turn = turn;
  thing.sin = Math.sin(turn);
  thing.cos = Math.cos(turn);
  thing.scale = scale;
}
/** A place of the thing: to its right, then forward. */
const atX = (right: number, ahead: number): number => thing.x + (thing.cos * right + thing.sin * ahead) * thing.scale;
const atY = (right: number, ahead: number): number => thing.y + (thing.sin * right - thing.cos * ahead) * thing.scale;
/** The same by an angle and a distance. */
const aroundX = (angle: number, far: number): number => thing.x + Math.sin(thing.turn + angle) * thing.scale * far;
const aroundY = (angle: number, far: number): number => thing.y - Math.cos(thing.turn + angle) * thing.scale * far;

export interface View {
  draw(r: Renderer, helm: Helm): void;
}

export function createView(game: Game, fx: Effects): View {
  const paletteFor = createPaletteCache(true);
  const passages = createPassages();
  const random = createRandom(5);
  const stars = Array.from({ length: 60 }, () => ({ x: random() * VIEW.width, y: random() * VIEW.height, size: 0.6 + random() ** 3 * 1.4 }));
  return {
    draw(r, helm) {
      const p = paletteFor(r.theme);
      const still = r.reducedMotion;
      const time = still ? 0 : fx.clock;
      r.clear(p.sky);
      // From the outside in: each disc hides the middle of the one before.
      for (let i = BANDS.length - 1; i >= 0; i--) {
        const inner = BANDS[i][0];
        r.circle(RINGS.x, RINGS.y, inner + BANDS[i][1], p.bands[BANDS[i][2]]);
        r.circle(RINGS.x, RINGS.y, inner, p.sky);
      }
      r.circle(RINGS.x, -118, 150, p.planet[0]);
      r.circle(RINGS.x - 16, -128, 146, p.planet[1]);
      for (let i = 0; i < stars.length; i++) r.circle(stars[i].x, stars[i].y, stars[i].size, p.star);

      drawEdges(r, p, game, fx, passages, still);
      drawLighthouse(r, p, game, time);
      for (let i = 0; i < game.comets.length; i++) drawComet(r, p, game, game.comets[i], time);
      for (let i = 0; i < game.crystals.length; i++) {
        const { id, x, y, life } = game.crystals[i];
        for (let k = findCopies(x, y, 0.4) - 1; k >= 0; k--) drawCrystal(r, p, copyX[k], copyY[k], Math.min(1, 0.4 + life / 5), id, time);
      }
      drawLine(r, p, game, time);
      for (let i = 0; i < game.thrown.length; i++) {
        const { id, what, kind, x, y } = game.thrown[i];
        if (what === 'crystal') drawCrystal(r, p, x, y, 1, id, time);
        else drawRock(r, p.comets[kind], p, kind, 1, 1, x, y, id, time * 4);
      }
      for (let i = 0; i < game.shots.length; i++) {
        const { x, y, angle } = game.shots[i];
        hold(flatX(x), flatY(y), angle, U);
        r.line(atX(0, -0.6), atY(0, -0.6), atX(0, 0.2), atY(0, 0.2), 8, p.shotGlow);
        r.line(atX(0, -0.25), atY(0, -0.25), atX(0, 0.2), atY(0, 0.2), 4, p.shot);
      }
      if (game.smuggler) drawSmuggler(r, p, game);
      if (game.phase === 'ready') drawAim(r, p, game.ship, game.ship.angle);
      if (helm.goal && game.phase === 'play') drawGoal(r, p, game.ship, helm.goal, time);
      for (let k = findCopies(game.ship.x, game.ship.y, 0.7) - 1; k >= 0; k--) drawTug(r, p, game, fx, copyX[k], copyY[k], still);
      if (still) return;
      for (let i = 0; i < fx.sparks.length; i++) {
        const { x, y, h, size, life, span, tone } = fx.sparks[i];
        const side = size * U * (0.4 + (0.8 * life) / span);
        const turn = Math.floor(((h * 3 + size * 40) * 48) / Math.PI) % TURNED.length;
        r.rect(flatX(x) - side / 2, flatY(y) - side / 2, side, side, p.sparks[tone], TURNED[turn < 0 ? turn + TURNED.length : turn]);
      }
      for (let i = 0; i < fx.waves.length; i++) {
        const wave = fx.waves[i];
        r.circle(flatX(wave.x), flatY(wave.y), waveRadius(wave) * U, p.sparks[wave.tone], THICK[Math.max(0, Math.round((12 * wave.life) / wave.span))]);
      }
    },
  };
}

/** `share` is the part of the circle covered by the `count` dashes. */
function drawCircle(r: Renderer, x: number, y: number, radius: number, count: number, share: number, thick: number, color: Color, turn = 0): void {
  const half = (Math.PI / count) * share;
  for (let i = 0; i < count; i++) {
    const angle = turn + (i * 2 * Math.PI) / count;
    r.line(x + Math.sin(angle - half) * radius, y - Math.cos(angle - half) * radius, x + Math.sin(angle + half) * radius, y - Math.cos(angle + half) * radius, thick, color);
  }
}

/** Into the field. */
const INWARD: Record<Side, Point> = { top: { x: 0, y: 1 }, right: { x: -1, y: 0 }, bottom: { x: 0, y: -1 }, left: { x: 1, y: 0 } };

function shine(r: Renderer, side: Side, at: number, strength: number, half: number, color: Color): void {
  const x = flatX(gateX(side, at));
  const y = flatY(gateY(side, at));
  const reach = half * U * strength;
  const dx = INWARD[side].x === 0 ? reach : 0;
  const dy = reach - dx;
  r.line(x - dx, y - dy, x + dx, y + dy, 2 + 3 * strength, color);
}

function drawEdges(r: Renderer, p: Palette, game: Game, fx: Effects, passages: Passages, still: boolean): void {
  r.rect(flatX(0), flatY(0), WIDTH * U, DEPTH * U, p.buoy, EDGE);
  for (let i = 0; i <= DEPTH; i++) for (let x = 0; x <= WIDTH; x += WIDTH) r.circle(flatX(x), flatY(i), 2.2, p.buoy);
  for (let i = 1; i < WIDTH; i++) for (let y = 0; y <= DEPTH; y += DEPTH) r.circle(flatX(i), flatY(y), 2.2, p.buoy);
  findPassages(game, passages);
  for (let k = 0; k < passages.count; k++) {
    const { side, at, strength, what } = passages.items[k];
    shine(r, side, at, strength, what === 'ship' ? 1.5 : 1, what === 'arrival' ? p.warn : p.lit);
    if (what === 'comet') continue;
    const way = INWARD[side];
    const size = 5 + 3 * strength;
    for (let i = 0; i < 2; i++) {
      const tipX = flatX(gateX(side, at) + way.x * (0.35 + i * 0.34));
      const tipY = flatY(gateY(side, at) + way.y * (0.35 + i * 0.34));
      for (let hand = -1; hand <= 1; hand += 2) {
        r.line(tipX, tipY, tipX - (way.x - way.y * hand) * size, tipY - (way.y + way.x * hand) * size, 3, what === 'ship' ? p.aim : p.warn);
      }
    }
  }
  if (fx.edge && !still) shine(r, fx.edge.side, fx.edge.at, fx.edge.left, 2.6, p.lit);
}

function drawLighthouse(r: Renderer, p: Palette, { lighthouse, line, phase }: Game, time: number): void {
  const x = flatX(lighthouse.x);
  const y = flatY(lighthouse.y);
  const waited = line.some(isCrystal);
  const turn = time * (phase === 'clear' || phase === 'winning' ? 3.2 : 0.8);
  r.circle(x, y, LIGHTHOUSE_REACH * U, p.goldGlow);
  drawCircle(r, x, y, LIGHTHOUSE_REACH * U, 18, waited ? 0.75 : 0.45, waited ? 3 : 1.6, p.gold, time * 0.25);
  hold(x, y, turn, 60);
  for (let hand = 0; hand < 2; hand++) {
    const way = hand * Math.PI;
    triangle(r, x, y, aroundX(way - 0.16, 1), aroundY(way - 0.16, 1), aroundX(way + 0.16, 1), aroundY(way + 0.16, 1), p.goldGlow);
  }
  r.circle(x, y, 19, p.metal);
  r.circle(x, y, 16.5, p.trim);
  r.circle(x, y, 12, p.hull);
  r.circle(x, y, 9, p.white);
  r.circle(x, y, 6, p.gold);
  r.circle(x, y, 3, p.goldLight);
}

function drawComet(r: Renderer, p: Palette, game: Game, comet: Comet, time: number): void {
  const { id, kind, size, x, y, vx, vy, hits, entering } = comet;
  const radius = radiusOf(comet);
  const colors = p.comets[kind];
  const warned = game.phase === 'play' && threatens(game, comet);
  const speed = Math.hypot(vx, vy);
  for (let k = findCopies(x, y, radius + 0.3, entering) - 1; k >= 0; k--) {
    const sx = flatX(copyX[k]);
    const sy = flatY(copyY[k]);
    if (speed > 0.4) {
      const bx = -vx / speed;
      const by = -vy / speed;
      const length = (radius + 0.8 + Math.min(2, speed * 0.5)) * U;
      const wide = radius * 0.85 * U;
      triangle(r, sx - by * wide, sy + bx * wide, sx + bx * length, sy + by * length, sx + by * wide, sy - bx * wide, colors.tail);
    }
    drawRock(r, colors, p, kind, size, hits, copyX[k], copyY[k], id, time);
    drawCircle(r, sx, sy, (radius + 0.14) * U, 8 + size * 4, warned ? 0.92 : 0.5, warned ? 3.2 : 1.5, warned ? p.warn : colors.ring, time * 0.3 + id);
  }
}

const FACETS = 8;
/** How far corner `k` of a comet stands out. */
const corner = (id: number, k: number): number => 0.84 + 0.16 * own(id, 10 + (k % FACETS));

/** Ice has facets and a sharp outline, clay is made of round lumps, a hollow one shows its opening and the light inside. */
function drawRock(r: Renderer, { faces, deep }: CometColors, p: Palette, kind: CometKind, size: Size, hits: number, x: number, y: number, id: number, time: number): void {
  const sx = flatX(x);
  const sy = flatY(y);
  const radius = RADII[size] * U;
  const turn = own(id, 2) * 6 + time * (1.5 - size * 0.32) * (own(id, 1) < 0.5 ? -1 : 1);
  hold(sx, sy, turn, radius);
  if (kind === 'clay') {
    // 1.257: a fifth of a turn.
    for (let i = 0; i < 5; i++) r.circle(aroundX(i * 1.257, 0.42), aroundY(i * 1.257, 0.42), radius * (0.5 + own(id, i) * 0.08), faces[i % 2 === 0 ? 0 : 2]);
    r.circle(sx - radius * 0.12, sy - radius * 0.14, radius * 0.62, faces[1]);
    for (let i = 0; i < 4; i++) {
      const far = 0.25 + 0.4 * own(id, i + 5);
      r.circle(aroundX(i * 1.7 + 0.4, far), aroundY(i * 1.7 + 0.4, far), radius * 0.1, deep);
    }
    return;
  }
  for (let i = 0; i < FACETS; i++) {
    const a = (i * 2 * Math.PI) / FACETS;
    const b = ((i + 1) * 2 * Math.PI) / FACETS;
    // The star is on the left, above: the facets on that side are brighter.
    const lit = -Math.sin(turn + a + 0.4 - 0.7);
    triangle(
      r, aroundX(0.6, 0.12), aroundY(0.6, 0.12), aroundX(a, corner(id, i)), aroundY(a, corner(id, i)), aroundX(b, corner(id, i + 1)), aroundY(b, corner(id, i + 1)),
      lit < -0.35 ? faces[1] : lit < 0.4 ? faces[0] : faces[2],
    );
  }
  if (kind === 'ice') {
    const thick = Math.max(1.2, radius * 0.06);
    r.line(aroundX(0.3, 0.6), aroundY(0.3, 0.6), aroundX(3.3, 0.5), aroundY(3.3, 0.5), thick, deep);
    r.line(aroundX(1.9, 0.1), aroundY(1.9, 0.1), aroundX(1.6, 0.62), aroundY(1.6, 0.62), thick, deep);
    return;
  }
  if (hits < 2) {
    for (let i = 0; i < 5; i++) r.line(aroundX(i * 1.257, 0.5), aroundY(i * 1.257, 0.5), aroundX(i * 1.257 + 0.2, 0.86), aroundY(i * 1.257 + 0.2, 0.86), 2.4, p.lantern);
  }
  r.circle(sx, sy, radius * 0.52, deep);
  r.circle(sx, sy, radius * 0.34, p.lantern);
}

function drawCrystal(r: Renderer, p: Palette, x: number, y: number, size: number, id: number, time: number): void {
  const sx = flatX(x);
  const sy = flatY(y);
  const s = size * U * 0.34;
  const wide = s * (0.72 + 0.1 * Math.sin(time * 3 + id));
  r.circle(sx, sy, s * 1.35, p.goldGlow);
  triangle(r, sx, sy - s, sx + wide, sy, sx, sy + s, p.goldDeep);
  triangle(r, sx, sy - s, sx - wide, sy, sx, sy + s, p.gold);
  triangle(r, sx, sy - s, sx - wide, sy, sx, sy, p.goldLight);
}

function drawLine(r: Renderer, p: Palette, { ship, line }: Game, time: number): void {
  let x = ship.x - Math.sin(ship.angle) * 0.5;
  let y = ship.y + Math.cos(ship.angle) * 0.5;
  for (let i = 0; i < line.length; i++) {
    const link = line[i];
    const dx = link.x - x - WIDTH * Math.round((link.x - x) / WIDTH);
    const dy = link.y - y - DEPTH * Math.round((link.y - y) / DEPTH);
    r.line(flatX(x), flatY(y), flatX(x + dx), flatY(y + dy), 2.2, p.rope);
    x = link.x;
    y = link.y;
  }
  for (let i = 0; i < line.length; i++) {
    const link = line[i];
    for (let copy = findCopies(link.x, link.y, 0.5) - 1; copy >= 0; copy--) {
      const cx = copyX[copy];
      const cy = copyY[copy];
      if (link.what === 'crystal') {
        drawCrystal(r, p, cx, cy, 0.95, link.id, time);
        continue;
      }
      drawRock(r, p.comets[link.kind], p, link.kind, 1, 1, cx, cy, link.id, time);
      // Held by a net: one band for each blow that it can still give.
      for (let k = 0; k < link.hits; k++) {
        const height = flatY(cy) + (k - (link.hits - 1) / 2) * 6;
        r.line(flatX(cx) - 9, height, flatX(cx) + 9, height, 2, p.rope);
      }
    }
  }
}

function drawAim(r: Renderer, p: Palette, { x, y }: Point, angle: number): void {
  hold(flatX(x), flatY(y), angle, U);
  for (let i = 0; i < 4; i++) r.line(atX(0, 1.1 + i * 0.45), atY(0, 1.1 + i * 0.45), atX(0, 1.3 + i * 0.45), atY(0, 1.3 + i * 0.45), 4, p.aim);
  triangle(r, atX(0, 3.4), atY(0, 3.4), atX(0.36, 2.85), atY(0.36, 2.85), atX(-0.36, 2.85), atY(-0.36, 2.85), p.aim);
}

function drawGoal(r: Renderer, p: Palette, ship: Point, goal: Point, time: number): void {
  const dx = goal.x - ship.x;
  const dy = goal.y - ship.y;
  const far = Math.hypot(dx, dy);
  for (let along = 1; along < far - 0.5; along += 0.55) r.circle(flatX(ship.x + (dx / far) * along), flatY(ship.y + (dy / far) * along), 1.4, p.aim);
  drawCircle(r, flatX(goal.x), flatY(goal.y), 0.42 * U, 6, 0.62, 2.4, p.aim, time * 1.5);
}

/** The tug from above: the head of Taisson, a badger, shows its two black stripes. */
function drawTug(r: Renderer, p: Palette, game: Game, fx: Effects, x: number, y: number, still: boolean): void {
  const { ship, phase } = game;
  const time = still ? 0 : fx.clock;
  const lost = phase === 'losing' || phase === 'lost';
  const s = U * 1.32 * (still ? 1 : 1 + Math.sin(fx.squash * Math.PI) * 0.2);
  const sx = flatX(x);
  const sy = flatY(y);
  if (!lost) {
    const kick = still ? 0 : fx.kick * 0.2;
    hold(sx, sy, ship.turret, U);
    r.line(atX(0, 0.5 - kick), atY(0, 0.5 - kick), atX(0, 0.9 - kick), atY(0, 0.9 - kick), 3.5, p.metal);
    const half = 4.5 / U;
    r.line(atX(-half, 0.95 - kick), atY(-half, 0.95 - kick), atX(half, 0.95 - kick), atY(half, 0.95 - kick), 6, p.gold);
  }
  hold(sx, sy, ship.angle, s);
  for (let side = -1; side <= 1; side += 2) {
    const hand = side * 0.27;
    if (ship.push > 0.05 && !lost) {
      const length = (0.25 + ship.push * 0.7) * (1 + 0.16 * Math.sin(time * 31 + hand * 9));
      const inner = -0.5 - length * 0.6;
      triangle(r, atX(hand - 0.13, -0.5), atY(hand - 0.13, -0.5), atX(hand + 0.13, -0.5), atY(hand + 0.13, -0.5), atX(hand, -0.55 - length), atY(hand, -0.55 - length), p.flame);
      triangle(r, atX(hand - 0.07, -0.5), atY(hand - 0.07, -0.5), atX(hand + 0.07, -0.5), atY(hand + 0.07, -0.5), atX(hand, inner), atY(hand, inner), p.flameCore);
    }
    r.line(atX(hand, -0.36), atY(hand, -0.36), atX(hand, -0.5), atY(hand, -0.5), 0.24 * s, p.metal);
  }
  r.circle(sx, sy, 0.54 * s, p.trim);
  r.circle(sx, sy, 0.47 * s, p.hull);
  r.line(atX(0, 0.3), atY(0, 0.3), atX(0, 0.46), atY(0, 0.46), 0.14 * s, p.trim);
  r.circle(sx, sy, 0.32 * s, p.trim);
  r.circle(atX(0, -0.04), atY(0, -0.04), 0.27 * s, p.scarf);
  for (let hand = -1; hand <= 1; hand += 2) r.circle(atX(hand * 0.16, -0.07), atY(hand * 0.16, -0.07), 0.07 * s, p.black);
  r.circle(atX(0, 0.18), atY(0, 0.18), 0.1 * s, p.white);
  r.circle(sx, sy, 0.2 * s, p.white);
  for (let hand = -1; hand <= 1; hand += 2) {
    r.line(atX(hand * 0.09, -0.12), atY(hand * 0.09, -0.12), atX(hand * 0.075, 0.13), atY(hand * 0.075, 0.13), 0.075 * s, p.black);
  }
  r.circle(atX(0, 0.27), atY(0, 0.27), 0.045 * s, p.black);
  if (ship.shield && !lost) {
    r.circle(sx, sy, 0.98 * U, p.shield);
    drawCircle(r, sx, sy, 0.98 * U, 10, 0.55, 2, p.shieldRim, time * 0.9);
  } else if (ship.calm > 0 && !lost) {
    drawCircle(r, sx, sy, (0.9 + 0.08 * Math.sin(time * 9)) * U, 6, 0.4, 2, p.shieldRim, -time * 2);
  }
}

function drawSmuggler(r: Renderer, p: Palette, { smuggler, line }: Game): void {
  const { x, y, vx, vy, mode, loot } = smuggler!;
  const sx = flatX(x);
  const sy = flatY(y);
  const last = line.at(-1);
  if (mode === 'work' && last?.what === 'crystal') r.line(sx, sy, flatX(last.x), flatY(last.y), 2, p.white);
  drawCircle(r, sx, sy, 0.86 * U, 10, mode === 'work' ? 0.95 : 0.4, mode === 'work' ? 3.4 : 1.6, mode === 'work' ? p.gold : p.craft);
  r.circle(sx, sy, 0.68 * U, p.craftDark);
  r.circle(sx, sy, 0.58 * U, p.craft);
  hold(sx, sy, Math.hypot(vx, vy) > 0.3 ? Math.atan2(vx, -vy) : 0, U);
  r.line(atX(0, -0.3), atY(0, -0.3), atX(0, -0.85), atY(0, -0.85), 5, p.feather);
  r.circle(sx, sy, 0.33 * U, p.black);
  for (let hand = -1; hand <= 1; hand += 2) r.circle(atX(hand * 0.2, 0.02), atY(hand * 0.2, 0.02), 0.13 * U, p.white);
  r.circle(atX(0, 0.34), atY(0, 0.34), 0.2 * U, p.black);
  triangle(r, atX(-0.08, 0.5), atY(-0.08, 0.5), atX(0.08, 0.5), atY(0.08, 0.5), atX(0, 0.76), atY(0, 0.76), p.metal);
  if (loot > 0) drawCrystal(r, p, x, y + 0.7, 0.9, 1, 0);
}
