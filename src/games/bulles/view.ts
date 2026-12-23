/** The flat view: the same lagoon as a paper theatre, seen from the front. It draws the scene; `hud.ts` writes over it. */
import { mix, withAlpha } from '../../gl/color';
import type { Renderer } from '../../gl/types';
import type { Aim } from './aim';
import { drawBubble, drawCreature } from './creatures';
import {
  arch, arrivalOf, BUMP_TIME, BURST_TIME, climbOf, easeOut, type Effects, type Flyer, JOY_TIME, progress, RECOIL_TIME, slideOf, SPLASH_TIME, swayOf,
  waterTime,
} from './effects';
import { BASKET, flatX, flatY, LEFT, SLING, TOP, UNIT, VIEW } from './layout';
import type { Locate } from './hud';
import { along, CREATURES, type Palette } from './palette';
import { cellX, cellY, columnsOf, EMPTY, flightAt, type GameState, LINE, ROWS, WIDTH } from './rules';

const HORIZON = 300;
/** Where the fallen bubbles meet the water, just before the boat. */
const WATER = flatY(10.7);
const RIGHT = LEFT + WIDTH * UNIT;

export const locateFlat: Locate = (x, y) => ({ x: flatX(x), y: flatY(y), scale: UNIT });

function drawSky(r: Renderer, p: Palette, now: number): void {
  const bands = 20;
  for (let i = 0; i < bands; i++) {
    const height = HORIZON / bands;
    r.rect(0, HORIZON - (i + 1) * height, VIEW.width, height + 1, along(p.sky, i / (bands - 1)));
  }
  for (const [radius, i] of [[74, 0], [54, 1], [40, 2]] as const) r.circle(92, 262, radius + i, p.halo);
  r.circle(92, 262, 27, p.sun);
  const clouds = [[70, 128, 1], [300, 170, 1.2], [250, 92, 0.8], [30, 212, 0.7]] as const;
  for (const [x, y, size] of clouds) {
    const drift = r.reducedMotion ? 0 : Math.sin(now * 0.05 + x) * 8;
    r.rect(x + drift - 36 * size, y, 72 * size, 9 * size, p.cloudDark, { radius: 5 * size });
    r.rect(x + drift - 24 * size, y - 7 * size, 50 * size, 12 * size, p.cloud, { radius: 6 * size });
  }
  for (const [x, radius, i] of [[20, 58, 0], [330, 76, 0], [350, 44, 1], [6, 30, 1]] as const) r.circle(x, HORIZON + radius * 0.35, radius, p.hills[i]);
  const bands2 = 16;
  for (let i = 0; i < bands2; i++) {
    const height = (VIEW.height - HORIZON) / bands2;
    r.rect(0, HORIZON + i * height, VIEW.width, height + 1, along(p.water, i / (bands2 - 1)));
  }
  for (let i = 0; i < 22; i++) {
    const y = HORIZON + 4 + i * 8;
    const width = 10 + ((i * 37) % 23) + i;
    const slide = r.reducedMotion ? 0 : Math.sin(now * 0.9 + i * 1.7) * 6;
    r.rect(92 - width / 2 + slide, y, width, 2, withAlpha(p.glitter, 0.75 - i * 0.025), { radius: 1 });
    r.rect(((i * 97) % 340) + slide, y + 3, 18 + (i % 4) * 5, 1.6, withAlpha(p.foam, 0.3), { radius: 1 });
  }
}

function drawPalm(r: Renderer, p: Palette, x: number, y: number, side: number, sway: number): void {
  let [px, py] = [x, y];
  for (let i = 1; i <= 5; i++) {
    const nx = x + side * i * i * 1.3;
    const ny = y - i * 13;
    r.line(px, py, nx, ny, 7 - i * 0.6, p.trunk);
    [px, py] = [nx, ny];
  }
  for (let leaf = 0; leaf < 6; leaf++) {
    const angle = -Math.PI * (0.02 + (leaf * 0.96) / 5) + sway * 0.06;
    const [mx, my] = [px + Math.cos(angle) * 18, py + Math.sin(angle) * 13 - 2];
    const color = leaf % 2 ? p.leaf : p.leafLight;
    r.line(px, py, mx, my, 6, color);
    r.line(mx, my, px + Math.cos(angle) * 33, py + Math.sin(angle) * 8 + 9, 4.5, color);
  }
}

/** The coral rock that holds the bubbles, `y` units lower than at low tide. */
function drawReef(r: Renderer, p: Palette, y: number): void {
  r.rect(LEFT - 26, TOP - 90 + y, WIDTH * UNIT + 52, 84, p.rock, { radius: 16 });
  for (let i = 0; i < 9; i++) r.circle(LEFT - 12 + i * 34.5, TOP - 13 + y, 13 + (i % 3) * 2, i % 2 ? p.rock : p.rockLight);
  for (let i = 0; i < 12; i++) {
    const x = LEFT - 14 + i * 25;
    const color = p.corals[i % p.corals.length];
    const top = TOP - 24 - ((i * 7) % 9) + y;
    if (i % 3 === 0) for (const arm of [-6, 0, 6]) r.line(x, top + 8, x + arm, top - 7 + Math.abs(arm) * 0.5, 4, color);
    else if (i % 3 === 1) r.circle(x, top, 7, color);
    else r.line(x - 5, top + 2, x + 5, top - 2, 9, color);
  }
  r.rect(LEFT, TOP - 4 + y, WIDTH * UNIT, 4, p.sand, { radius: 2 });
}

/** Two bamboo poles: the sides that send the bubbles back. They shine where one was hit. */
function drawPoles(r: Renderer, p: Palette, effects: Effects): void {
  for (const [x, side] of [[LEFT - 5, 0], [RIGHT + 5, WIDTH]] as const) {
    r.line(x, TOP - 10, x, flatY(11.4), 10, p.pole);
    for (let y = TOP + 14; y < flatY(11.2); y += 44) r.line(x - 5, y, x + 5, y, 3, p.poleBand);
    if (r.reducedMotion) continue;
    for (const bump of effects.bumps) {
      if (Math.abs(bump.x - side) > 1) continue;
      const t = progress(effects.now - bump.at, BUMP_TIME);
      r.line(x, flatY(bump.y) - 16, x, flatY(bump.y) + 16, 10, withAlpha(p.gold, 1 - t));
      r.circle(x, flatY(bump.y), 10 + 16 * t, withAlpha(p.white, 0.8 * (1 - t)), { stroke: 2.5 });
    }
  }
}

function drawCurrents(r: Renderer, p: Palette, state: GameState, now: number): void {
  for (const { top, bottom, push } of state.currents) {
    r.rect(LEFT, flatY(top), WIDTH * UNIT, (bottom - top) * UNIT, p.current, { radius: 6 });
    const side = Math.sign(push);
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 5; i++) {
        const slide = r.reducedMotion ? 0 : now * 0.9;
        const place = (((i + row * 0.5 + slide * side) % 5) + 5) % 5;
        const x = LEFT + 14 + place * ((WIDTH * UNIT - 28) / 5) + 12;
        const y = flatY(top + ((bottom - top) * (row + 0.5)) / 2);
        const color = withAlpha(p.currentMark, 0.85);
        r.line(x - 5 * side, y - 7, x + 3 * side, y, 3, color);
        r.line(x - 5 * side, y + 7, x + 3 * side, y, 3, color);
      }
    }
  }
}

/** No bubble may hang below this line. */
function drawLine(r: Renderer, p: Palette, now: number): void {
  for (let i = 0; i < 14; i++) {
    const x = LEFT + 4 + i * 18;
    const wave = r.reducedMotion ? 0 : Math.sin(now * 2 + i) * 1.4;
    r.line(x, flatY(LINE) + wave, x + 9, flatY(LINE) - wave, 3, withAlpha(p.foam, 0.9));
  }
}

function drawBubbles(r: Renderer, p: Palette, state: GameState, effects: Effects): void {
  const { cells, parity } = state.board;
  const still = r.reducedMotion;
  const slide = still ? 0 : slideOf(effects, state);
  const sway = { x: 0, y: 0 };
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < columnsOf(parity, row); column++) {
      const kind = cells[row * WIDTH + column];
      if (kind === EMPTY) continue;
      const x = cellX(parity, row, column);
      const y = cellY(row) + state.reef;
      if (!still) swayOf(effects, row, column, x, y, sway);
      const phase = effects.now * 2.2 + row * 1.7 + column * 2.3;
      const size = still ? 1 : arrivalOf(effects, row);
      drawBubble(r, p, kind, flatX(x + sway.x), flatY(y + slide + sway.y), UNIT * size, still ? 0 : Math.sin(phase), !still && Math.sin(phase * 0.31) > 0.985);
    }
  }
}

/** Bubbles that burst, creatures that leap, and rings where they reach the water. */
function drawFlyers(r: Renderer, p: Palette, effects: Effects): void {
  const each = (flyer: Flyer) => {
    const age = effects.now - flyer.at;
    const { x, y, kind } = flyer.place;
    if (age < 0) {
      drawBubble(r, p, kind, flatX(x), flatY(y), UNIT);
      return;
    }
    if (flyer.freed && age < BURST_TIME) {
      const t = progress(age, BURST_TIME);
      r.circle(flatX(x), flatY(y), UNIT * (0.48 + 0.3 * t), withAlpha(CREATURES[kind].rim, 1 - t), { stroke: 3 * (1 - t) + 0.5 });
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3 + x;
        const way = UNIT * (0.45 + 0.6 * easeOut(t));
        r.circle(flatX(x) + Math.cos(angle) * way, flatY(y) + Math.sin(angle) * way, 3.4 * (1 - t), i % 2 ? p.white : CREATURES[kind].body);
      }
    }
    const fall = (WATER - flatY(y)) / UNIT;
    const end = waterTime(flyer, fall);
    const px = flatX(x + flyer.vx * Math.min(age, end));
    if (age < end) {
      const py = flatY(y - climbOf(flyer, age));
      if (flyer.freed) drawCreature(r, p, kind, px, py, UNIT, Math.sin(age * 20));
      else drawBubble(r, p, kind, px, py, UNIT);
      return;
    }
    drawSplash(r, p, px, WATER, age - end);
  };
  effects.flyers.forEach(each);
}

function drawSplash(r: Renderer, p: Palette, x: number, y: number, age: number): void {
  if (age > SPLASH_TIME) return;
  const t = progress(age, SPLASH_TIME);
  const width = 16 + 34 * easeOut(t);
  r.rect(x - width / 2, y - width * 0.16, width, width * 0.32, withAlpha(p.foam, 0.8 * (1 - t)), { radius: width * 0.16, stroke: 2.4 });
  for (let i = -2; i <= 2; i++) r.circle(x + i * 9 * t, y - (30 - Math.abs(i) * 7) * Math.sin(Math.PI * t), 3 * (1 - t) + 0.6, p.foam);
}

/** Lontra: a hat of straw, a red scarf, and one hand on the band of the slingshot. */
function drawOtter(r: Renderer, p: Palette, effects: Effects, pull: { x: number; y: number }): void {
  const still = r.reducedMotion;
  const joy = still ? 0 : arch(effects.now - effects.joyAt, JOY_TIME) * Math.abs(Math.sin((effects.now - effects.joyAt) * 9));
  const sad = effects.now - effects.sadAt < 1.6;
  const breath = still ? 0 : Math.sin(effects.now * 2.4) * 0.8;
  const x = 252;
  const y = 478 - joy * 16;
  r.line(x + 14, y + 26, x + 44, y + 12 - joy * 8, 11, p.furDark);
  r.rect(x - 19, y - 14, 38, 54, p.fur, { radius: 18 });
  r.rect(x - 12, y - 4, 24, 40, p.furLight, { radius: 12 });
  // The hand near the slingshot holds the band; the other one waves when the shot was good.
  r.line(x - 14, y + 2, pull.x + 12, pull.y + 2, 9, p.fur);
  r.line(x + 14, y + 2, x + 28, joy > 0 ? y - 24 : y + 16, 9, p.fur);
  const hy = y - 32 + breath;
  for (const side of [-1, 1]) r.circle(x + side * 16, hy - 9, 6, p.furDark);
  r.circle(x, hy, 21, p.fur);
  r.rect(x - 19, hy + 13, 38, 9, p.scarf, { radius: 4.5 });
  r.poly([x + 8, hy + 18, x + 20, hy + 34, x + 4, hy + 30], p.scarf);
  r.rect(x - 14, hy - 1, 28, 16, p.furLight, { radius: 8 });
  for (const side of [-1, 1]) {
    const blink = !still && Math.sin(effects.now * 1.3) > 0.985;
    if (blink || joy > 0.2) r.line(x + side * 8 - 3, hy - 6, x + side * 8 + 3, hy - 6, 2.4, p.ink);
    else {
      r.circle(x + side * 8, hy - 6, 3.6, p.ink);
      r.circle(x + side * 8 - 1, hy - 7.2, 1.2, p.white);
    }
    r.line(x + side * 8, hy + 6, x + side * 20, hy + 4 + side, 1, p.furDark);
  }
  r.rect(x - 4.5, hy, 9, 6, p.ink, { radius: 3 });
  r.line(x - 4, hy + (sad ? 11 : 9), x, hy + (sad ? 9 : 11), 1.6, p.ink);
  r.line(x, hy + (sad ? 9 : 11), x + 4, hy + (sad ? 11 : 9), 1.6, p.ink);
  r.rect(x - 26, hy - 19, 52, 7, p.straw, { radius: 3.5 });
  r.rect(x - 14, hy - 31, 28, 15, p.straw, { radius: 6 });
  r.rect(x - 14, hy - 21, 28, 4, p.scarf);
}

function drawBoat(r: Renderer, p: Palette): void {
  r.poly([0, 486, 60, 468, 300, 468, 360, 486, 360, 528, 0, 528], p.wood);
  r.line(0, 486, 60, 468, 8, p.woodLight);
  r.line(60, 468, 300, 468, 8, p.woodLight);
  r.line(300, 468, 360, 486, 8, p.woodLight);
  for (const y of [492, 510]) r.line(0, y, 360, y, 2, p.woodDark);
}

export interface View {
  draw(r: Renderer): void;
}

export function createView(state: GameState, effects: Effects, aim: Aim, paletteFor: (r: Renderer) => Palette): View {
  return {
    draw(r) {
      const p = paletteFor(r);
      const { now } = effects;
      const still = r.reducedMotion;
      r.clear(p.sky[0]);
      drawSky(r, p, now);
      const sway = still ? 0 : Math.sin(now * 1.1);
      r.rect(-20, HORIZON + 26, 62, 12, p.sand, { radius: 6 });
      drawPalm(r, p, 12, HORIZON + 30, 1, sway);
      r.rect(322, HORIZON + 40, 60, 12, p.sand, { radius: 6 });
      drawPalm(r, p, 350, HORIZON + 44, -1, sway);
      // A quiet pane behind the board: the bubbles stand out on any sky.
      r.rect(LEFT, TOP - 8, WIDTH * UNIT, flatY(LINE) - TOP + 8, withAlpha(mix(p.ink, p.sky[4], 0.4), 0.22), { radius: 8 });
      drawPoles(r, p, effects);
      drawCurrents(r, p, state, now);
      drawLine(r, p, now);
      drawBubbles(r, p, state, effects);
      // After the bubbles: the new rows of the endless mode come out from behind it.
      drawReef(r, p, state.mode === 'sansfin' ? 0 : (state.reef + (still ? 0 : slideOf(effects, state))) * UNIT);
      drawBoat(r, p);
      if (!still) drawFlyers(r, p, effects);

      // Slingshot, basket, otter.
      const recoil = still ? 0 : arch(now - effects.shotAt, RECOIL_TIME);
      const back = aim.held && state.phase === 'aim' ? 9 : 0;
      const pouch = { x: SLING.x - Math.sin(state.angle) * back, y: SLING.y + Math.cos(state.angle) * back - recoil * 8 };
      r.line(SLING.x, 500, SLING.x, 470, 9, p.woodDark);
      for (const side of [-1, 1]) r.line(SLING.x, 472, SLING.x + side * 23, 444, 8, p.woodDark);
      for (const side of [-1, 1]) r.line(SLING.x + side * 23, 444, pouch.x, pouch.y + 6, 4, p.scarf);
      const [bx, by] = [BASKET.x + BASKET.width / 2, BASKET.y + 38];
      const swap = still ? 1 : easeOut(progress(now - effects.swappedAt, 0.2));
      if (state.next !== EMPTY) drawBubble(r, p, state.next, bx + (pouch.x - bx) * (1 - swap), by + (pouch.y - by) * (1 - swap), UNIT * 1.05);
      r.rect(bx - 30, by + 12, 60, 30, p.basket, { radius: 9 });
      for (const y of [20, 28]) r.line(bx - 27, by + y, bx + 27, by + y, 2.4, p.basketDark);
      if (state.loaded !== EMPTY && state.phase !== 'over') {
        const grow = still ? 1 : easeOut(progress(now - Math.max(effects.shotAt, effects.changedAt), 0.18));
        drawBubble(r, p, state.loaded, pouch.x + (bx - pouch.x) * (1 - swap), pouch.y + (by - pouch.y) * (1 - swap), UNIT * grow);
      }
      drawOtter(r, p, effects, pouch);
      if (state.phase === 'flight') {
        const { x, y } = flightAt(state);
        if (!still) for (let i = 1; i <= 3; i++) {
          const j = Math.max(0, Math.round(state.flown / 0.05) - i * 7);
          r.circle(flatX(state.path.x[j]), flatY(state.path.y[j]), UNIT * (0.4 - i * 0.09), withAlpha(p.white, 0.4 - i * 0.1));
        }
        drawBubble(r, p, state.flying, flatX(x), flatY(y), UNIT);
      }
    },
  };
}

/** From a finger to metres of the board. */
export const pointFlat = (x: number, y: number, out: { x: number; y: number }): void => {
  out.x = (x - LEFT) / UNIT;
  out.y = (y - TOP) / UNIT;
};
