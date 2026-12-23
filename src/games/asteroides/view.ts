/** The 2D view: the same field seen straight from above, over the same rings. It draws no text: `hud.ts` writes over it. */
import { createRandom } from '../../core/random';
import type { Color, Renderer } from '../../gl/types';
import { type Effects, waveRadius } from './effects';
import { FLAT, VIEW } from './layout';
import { type CometColors, createPaletteCache, own, type Palette } from './palette';
import { eachCopy, eachPassage, threatens } from './passage';
import {
  type Comet, DEPTH, type Game, type Helm, LIGHTHOUSE_REACH, type Point, RADII, radiusOf, type Side, WIDTH,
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

export interface View {
  draw(r: Renderer, helm: Helm): void;
}

export function createView(game: Game, fx: Effects): View {
  const paletteFor = createPaletteCache();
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
        const [inner, width, tone] = BANDS[i];
        r.circle(RINGS.x, RINGS.y, inner + width, p.bands[tone]);
        r.circle(RINGS.x, RINGS.y, inner, p.sky);
      }
      r.circle(RINGS.x, -118, 150, p.planet[0]);
      r.circle(RINGS.x - 16, -128, 146, p.planet[1]);
      for (const { x, y, size } of stars) r.circle(x, y, size, p.star);

      drawEdges(r, p, game, fx, still);
      drawLighthouse(r, p, game, time);
      for (const comet of game.comets) drawComet(r, p, game, comet, time);
      for (const { id, x, y, life } of game.crystals) eachCopy(x, y, 0.4, (cx, cy) => drawCrystal(r, p, cx, cy, Math.min(1, 0.4 + life / 5), id, time));
      drawLine(r, p, game, time);
      for (const { id, what, kind, x, y } of game.thrown) {
        if (what === 'crystal') drawCrystal(r, p, x, y, 1, id, time);
        else drawRock(r, p.comets[kind], p, kind, 1, 1, x, y, id, time * 4);
      }
      for (const { x, y, angle } of game.shots) {
        const [sin, cos] = [Math.sin(angle), -Math.cos(angle)];
        r.line(flatX(x - sin * 0.6), flatY(y - cos * 0.6), flatX(x + sin * 0.2), flatY(y + cos * 0.2), 8, p.shotGlow);
        r.line(flatX(x - sin * 0.25), flatY(y - cos * 0.25), flatX(x + sin * 0.2), flatY(y + cos * 0.2), 4, p.shot);
      }
      if (game.smuggler) drawSmuggler(r, p, game);
      if (game.phase === 'ready') drawAim(r, p, game.ship, game.ship.angle);
      if (helm.goal && game.phase === 'play') drawGoal(r, p, game.ship, helm.goal, time);
      eachCopy(game.ship.x, game.ship.y, 0.7, (x, y) => drawTug(r, p, game, fx, x, y, still));
      if (still) return;
      for (const { x, y, h, size, life, span, tone } of fx.sparks) {
        const side = size * U * (0.4 + (0.8 * life) / span);
        r.rect(flatX(x) - side / 2, flatY(y) - side / 2, side, side, p.sparks[tone], { rotation: h * 3 + size * 40 });
      }
      for (const wave of fx.waves) r.circle(flatX(wave.x), flatY(wave.y), waveRadius(wave) * U, p.sparks[wave.tone], { stroke: 1 + 3 * (wave.life / wave.span) });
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

const place = (side: Side, at: number): Point =>
  (side === 'top' ? { x: at, y: 0 } : side === 'bottom' ? { x: at, y: DEPTH } : { x: side === 'left' ? 0 : WIDTH, y: at });
/** Into the field. */
const INWARD: Record<Side, Point> = { top: { x: 0, y: 1 }, right: { x: -1, y: 0 }, bottom: { x: 0, y: -1 }, left: { x: 1, y: 0 } };

function drawEdges(r: Renderer, p: Palette, game: Game, fx: Effects, still: boolean): void {
  r.rect(flatX(0), flatY(0), WIDTH * U, DEPTH * U, p.buoy, { stroke: 1.2 });
  for (let i = 0; i <= DEPTH; i++) for (const x of [0, WIDTH]) r.circle(flatX(x), flatY(i), 2.2, p.buoy);
  for (let i = 1; i < WIDTH; i++) for (const y of [0, DEPTH]) r.circle(flatX(i), flatY(y), 2.2, p.buoy);
  const shine = (side: Side, at: number, strength: number, half: number, color: Color) => {
    const { x, y } = place(side, at);
    const along = INWARD[side].x === 0;
    const reach = half * U * strength;
    r.line(flatX(x) - (along ? reach : 0), flatY(y) - (along ? 0 : reach), flatX(x) + (along ? reach : 0), flatY(y) + (along ? 0 : reach), 2 + 3 * strength, color);
  };
  eachPassage(game, ({ side, at, strength, what }) => {
    shine(side, at, strength, what === 'ship' ? 1.5 : 1, what === 'arrival' ? p.warn : p.lit);
    if (what === 'comet') return;
    const { x, y } = place(side, at);
    const way = INWARD[side];
    for (let i = 0; i < 2; i++) {
      const [tipX, tipY] = [flatX(x + way.x * (0.35 + i * 0.34)), flatY(y + way.y * (0.35 + i * 0.34))];
      const size = 5 + 3 * strength;
      for (const hand of [-1, 1]) r.line(tipX, tipY, tipX - (way.x - way.y * hand) * size, tipY - (way.y + way.x * hand) * size, 3, what === 'ship' ? p.aim : p.warn);
    }
  });
  if (fx.edge && !still) shine(fx.edge.side, fx.edge.at, fx.edge.left, 2.6, p.lit);
}

function drawLighthouse(r: Renderer, p: Palette, { lighthouse, line, phase }: Game, time: number): void {
  const [x, y] = [flatX(lighthouse.x), flatY(lighthouse.y)];
  const waited = line.some(({ what }) => what === 'crystal');
  const turn = time * (phase === 'clear' || phase === 'winning' ? 3.2 : 0.8);
  r.circle(x, y, LIGHTHOUSE_REACH * U, p.goldGlow);
  drawCircle(r, x, y, LIGHTHOUSE_REACH * U, 18, waited ? 0.75 : 0.45, waited ? 3 : 1.6, p.gold, time * 0.25);
  for (const hand of [0, Math.PI]) {
    const [a, b] = [turn + hand - 0.16, turn + hand + 0.16];
    r.poly([x, y, x + Math.sin(a) * 60, y - Math.cos(a) * 60, x + Math.sin(b) * 60, y - Math.cos(b) * 60], p.goldGlow);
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
  eachCopy(x, y, radius + 0.3, (cx, cy) => {
    const [sx, sy] = [flatX(cx), flatY(cy)];
    if (speed > 0.4) {
      const [bx, by] = [-vx / speed, -vy / speed];
      const length = (radius + 0.8 + Math.min(2, speed * 0.5)) * U;
      const wide = radius * 0.85 * U;
      r.poly([sx - by * wide, sy + bx * wide, sx + bx * length, sy + by * length, sx + by * wide, sy - bx * wide], colors.tail);
    }
    drawRock(r, colors, p, kind, size, hits, cx, cy, id, time);
    drawCircle(r, sx, sy, (radius + 0.14) * U, 8 + size * 4, warned ? 0.92 : 0.5, warned ? 3.2 : 1.5, warned ? p.warn : colors.ring, time * 0.3 + id);
  }, entering);
}

const FACETS = 8;

/** Ice has facets and a sharp outline, clay is made of round lumps, a hollow one shows its opening and the light inside. */
function drawRock(r: Renderer, { faces, deep }: CometColors, p: Palette, kind: CometKind, size: Size, hits: number, x: number, y: number, id: number, time: number): void {
  const [sx, sy] = [flatX(x), flatY(y)];
  const radius = RADII[size] * U;
  const turn = own(id, 2) * 6 + time * (1.5 - size * 0.32) * (own(id, 1) < 0.5 ? -1 : 1);
  const at = (angle: number, far: number) => [sx + Math.sin(turn + angle) * radius * far, sy - Math.cos(turn + angle) * radius * far] as const;
  if (kind === 'clay') {
    for (let i = 0; i < 5; i++) r.circle(...at(i * 1.257, 0.42), radius * (0.5 + own(id, i) * 0.08), faces[i % 2 === 0 ? 0 : 2]);
    r.circle(sx - radius * 0.12, sy - radius * 0.14, radius * 0.62, faces[1]);
    for (let i = 0; i < 4; i++) r.circle(...at(i * 1.7 + 0.4, 0.25 + 0.4 * own(id, i + 5)), radius * 0.1, deep);
    return;
  }
  for (let i = 0; i < FACETS; i++) {
    const [a, b] = [(i * 2 * Math.PI) / FACETS, ((i + 1) * 2 * Math.PI) / FACETS];
    const far = (k: number) => 0.84 + 0.16 * own(id, 10 + (k % FACETS));
    // The star is on the left, above: the facets on that side are brighter.
    const lit = -Math.sin(turn + a + 0.4 - 0.7);
    r.poly([...at(0.6, 0.12), ...at(a, far(i)), ...at(b, far(i + 1))], lit < -0.35 ? faces[1] : lit < 0.4 ? faces[0] : faces[2]);
  }
  if (kind === 'ice') {
    r.line(...at(0.3, 0.6), ...at(3.3, 0.5), Math.max(1.2, radius * 0.06), deep);
    r.line(...at(1.9, 0.1), ...at(1.6, 0.62), Math.max(1.2, radius * 0.06), deep);
    return;
  }
  if (hits < 2) for (let i = 0; i < 5; i++) r.line(...at(i * 1.257, 0.5), ...at(i * 1.257 + 0.2, 0.86), 2.4, p.lantern);
  r.circle(sx, sy, radius * 0.52, deep);
  r.circle(sx, sy, radius * 0.34, p.lantern);
}

function drawCrystal(r: Renderer, p: Palette, x: number, y: number, size: number, id: number, time: number): void {
  const [sx, sy] = [flatX(x), flatY(y)];
  const s = size * U * 0.34;
  const wide = s * (0.72 + 0.1 * Math.sin(time * 3 + id));
  r.circle(sx, sy, s * 1.35, p.goldGlow);
  r.poly([sx, sy - s, sx + wide, sy, sx, sy + s], p.goldDeep);
  r.poly([sx, sy - s, sx - wide, sy, sx, sy + s], p.gold);
  r.poly([sx, sy - s, sx - wide, sy, sx, sy], p.goldLight);
}

function drawLine(r: Renderer, p: Palette, { ship, line }: Game, time: number): void {
  let x = ship.x - Math.sin(ship.angle) * 0.5;
  let y = ship.y + Math.cos(ship.angle) * 0.5;
  for (const link of line) {
    const dx = link.x - x - WIDTH * Math.round((link.x - x) / WIDTH);
    const dy = link.y - y - DEPTH * Math.round((link.y - y) / DEPTH);
    r.line(flatX(x), flatY(y), flatX(x + dx), flatY(y + dy), 2.2, p.rope);
    [x, y] = [link.x, link.y];
  }
  for (const link of line) {
    eachCopy(link.x, link.y, 0.5, (cx, cy) => {
      if (link.what === 'crystal') {
        drawCrystal(r, p, cx, cy, 0.95, link.id, time);
        return;
      }
      drawRock(r, p.comets[link.kind], p, link.kind, 1, 1, cx, cy, link.id, time);
      // Held by a net: one band for each blow that it can still give.
      for (let k = 0; k < link.hits; k++) {
        const height = flatY(cy) + (k - (link.hits - 1) / 2) * 6;
        r.line(flatX(cx) - 9, height, flatX(cx) + 9, height, 2, p.rope);
      }
    });
  }
}

function drawAim(r: Renderer, p: Palette, { x, y }: Point, angle: number): void {
  const at = (far: number, side = 0) => [flatX(x + Math.sin(angle) * far + Math.cos(angle) * side), flatY(y - Math.cos(angle) * far + Math.sin(angle) * side)] as const;
  for (let i = 0; i < 4; i++) r.line(...at(1.1 + i * 0.45), ...at(1.3 + i * 0.45), 4, p.aim);
  r.poly([...at(3.4), ...at(2.85, 0.36), ...at(2.85, -0.36)], p.aim);
}

function drawGoal(r: Renderer, p: Palette, ship: Point, goal: Point, time: number): void {
  const [dx, dy] = [goal.x - ship.x, goal.y - ship.y];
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
  const [sin, cos] = [Math.sin(ship.angle), Math.cos(ship.angle)];
  const [sx, sy] = [flatX(x), flatY(y)];
  /** To the right of the tug, then forward. */
  const at = (right: number, ahead: number) => [sx + (cos * right + sin * ahead) * s, sy + (sin * right - cos * ahead) * s] as const;
  if (!lost) {
    const kick = still ? 0 : fx.kick * 0.2;
    const [hx, hy] = [Math.sin(ship.turret), -Math.cos(ship.turret)];
    const far = (value: number) => [sx + hx * (value - kick) * U, sy + hy * (value - kick) * U] as const;
    r.line(...far(0.5), ...far(0.9), 3.5, p.metal);
    const [cx, cy] = far(0.95);
    r.line(cx - hy * 4.5, cy + hx * 4.5, cx + hy * 4.5, cy - hx * 4.5, 6, p.gold);
  }
  for (const hand of [-0.27, 0.27]) {
    if (ship.push > 0.05 && !lost) {
      const length = (0.25 + ship.push * 0.7) * (1 + 0.16 * Math.sin(time * 31 + hand * 9));
      r.poly([...at(hand - 0.13, -0.5), ...at(hand + 0.13, -0.5), ...at(hand, -0.55 - length)], p.flame);
      r.poly([...at(hand - 0.07, -0.5), ...at(hand + 0.07, -0.5), ...at(hand, -0.5 - length * 0.6)], p.flameCore);
    }
    r.line(...at(hand, -0.36), ...at(hand, -0.5), 0.24 * s, p.metal);
  }
  r.circle(sx, sy, 0.54 * s, p.trim);
  r.circle(sx, sy, 0.47 * s, p.hull);
  r.line(...at(0, 0.3), ...at(0, 0.46), 0.14 * s, p.trim);
  r.circle(...at(0, 0), 0.32 * s, p.trim);
  r.circle(...at(0, -0.04), 0.27 * s, p.scarf);
  for (const hand of [-1, 1]) r.circle(...at(hand * 0.16, -0.07), 0.07 * s, p.black);
  r.circle(...at(0, 0.18), 0.1 * s, p.white);
  r.circle(...at(0, 0), 0.2 * s, p.white);
  for (const hand of [-1, 1]) r.line(...at(hand * 0.09, -0.12), ...at(hand * 0.075, 0.13), 0.075 * s, p.black);
  r.circle(...at(0, 0.27), 0.045 * s, p.black);
  if (ship.shield && !lost) {
    r.circle(sx, sy, 0.98 * U, p.shield);
    drawCircle(r, sx, sy, 0.98 * U, 10, 0.55, 2, p.shieldRim, time * 0.9);
  } else if (ship.calm > 0 && !lost) {
    drawCircle(r, sx, sy, (0.9 + 0.08 * Math.sin(time * 9)) * U, 6, 0.4, 2, p.shieldRim, -time * 2);
  }
}

function drawSmuggler(r: Renderer, p: Palette, { smuggler, line }: Game): void {
  const { x, y, vx, vy, mode, loot } = smuggler!;
  const [sx, sy] = [flatX(x), flatY(y)];
  const last = line.at(-1);
  if (mode === 'work' && last?.what === 'crystal') r.line(sx, sy, flatX(last.x), flatY(last.y), 2, p.white);
  drawCircle(r, sx, sy, 0.86 * U, 10, mode === 'work' ? 0.95 : 0.4, mode === 'work' ? 3.4 : 1.6, mode === 'work' ? p.gold : p.craft);
  r.circle(sx, sy, 0.68 * U, p.craftDark);
  r.circle(sx, sy, 0.58 * U, p.craft);
  const speed = Math.hypot(vx, vy);
  const [ax, ay] = speed > 0.3 ? [vx / speed, vy / speed] : [0, -1];
  const at = (right: number, ahead: number) => [sx + (-ay * right + ax * ahead) * U, sy + (ax * right + ay * ahead) * U] as const;
  r.line(...at(0, -0.3), ...at(0, -0.85), 5, p.feather);
  r.circle(...at(0, 0), 0.33 * U, p.black);
  for (const hand of [-1, 1]) r.circle(...at(hand * 0.2, 0.02), 0.13 * U, p.white);
  r.circle(...at(0, 0.34), 0.2 * U, p.black);
  r.poly([...at(-0.08, 0.5), ...at(0.08, 0.5), ...at(0, 0.76)], p.metal);
  if (loot > 0) drawCrystal(r, p, x, y + 0.7, 0.9, 1, 0);
}

