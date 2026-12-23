/** The same night, seen from above: flat paper shapes on the lanes of the bay. Also the picture of the catalogue. */
import type { Color, Renderer, Theme } from '../../gl/types';
import { drawLantern, drawPowerSign } from './hud';
import { FLAT, flatX, flatY, VIEW } from './layout';
import { createPalette, type Palette } from './palette';
import {
  BLOCK, BOUQUET_REACH, BOUQUET_TIME, type Game, HALF, LANES, laneX, type Ship, SHELTER_COLUMNS, SHELTER_D, SHELTERS,
} from './rules';
import { isGiant, LEAVE_TIME, RECOIL_TIME, type Show, SQUASH_TIME } from './show';

const S = FLAT.across;

export interface FlatView {
  draw(r: Renderer): void;
  palette(theme: Theme): Palette;
}

export function createFlatView(game: Game, show: Show): FlatView {
  let theme: Theme | null = null;
  let c: Palette;
  const palette = (now: Theme) => {
    if (now !== theme) {
      theme = now;
      c = createPalette(now);
    }
    return c;
  };

  return {
    palette,
    draw(r) {
      palette(r.theme);
      const still = r.reducedMotion;
      const time = still ? 0 : game.time;
      drawSea(r, c, game, time);
      const { giant } = game;
      if (giant) for (const lane of giant.lanes) drawWarning(r, c, laneX(lane), giant.d);
      for (const ship of game.ships) {
        if (ship.mode === 'warn' && ship.kind === 'diver') drawWarning(r, c, ship.x, ship.d);
        if (ship.blow > 0 || ship.mode === 'dive') drawLanding(r, c, ship.x);
      }
      for (const { x } of game.puffs) drawLanding(r, c, x);
      drawShelters(r, c, game);
      drawAim(r, c, game);
      if (giant) drawGiant(r, c, game, time);
      for (const ship of game.ships) if (ship.hits > 0) drawShip(r, c, game, show, ship, time);
      for (const { x, d, vx, vd } of game.rockets) {
        const length = Math.hypot(vx, vd);
        const backX = (-vx / length) * 12;
        const backY = (vd / length) * 12;
        if (!still) r.line(flatX(x), flatY(d), flatX(x) + backX * 1.6, flatY(d) + backY * 1.6, 5, c.trail[2]);
        r.line(flatX(x), flatY(d), flatX(x) + backX * 0.7, flatY(d) + backY * 0.7, 4.5, vd < 0 ? c.lampPale : c.danger);
        r.circle(flatX(x), flatY(d), 2.6, c.rocket);
      }
      for (const { x, d } of game.puffs) {
        r.circle(flatX(x), flatY(d), 10, c.windPale);
        r.circle(flatX(x), flatY(d) + 1, 3.4, c.papers.diver.body);
        for (let i = 0; i < 3; i++) r.line(flatX(x) - 7 + i * 7, flatY(d) - 13, flatX(x) - 7 + i * 7 + 3 * Math.sin(time * 9 + i), flatY(d) - 20, 2.6, c.wind);
      }
      for (const { x, d, power } of game.drops) {
        const [cx, cy] = [flatX(x), flatY(d)];
        r.poly([cx - 15, cy - 13, cx, cy - 23, cx + 15, cy - 13], c.lampPale);
        r.rect(cx - 11, cy - 10, 22, 21, c.lampPale, { radius: 5 });
        drawPowerSign(r, c, power, cx, cy, 0.9);
      }
      drawCart(r, c, game, show, still);
      const { bouquet } = game;
      if (bouquet) {
        const reach = BOUQUET_REACH * (still ? 1 : Math.min(1, bouquet.timer / (BOUQUET_TIME * 0.7)));
        r.circle(flatX(bouquet.x), flatY(bouquet.d), reach * S * 0.8, c.bouquet);
        for (let i = 0; i < 16; i++) {
          const angle = (i / 16) * 2 * Math.PI;
          const [dx, dy] = [Math.cos(angle) * reach * S * 0.8, Math.sin(angle) * reach * S * 0.8];
          r.line(flatX(bouquet.x) + dx * 0.55, flatY(bouquet.d) + dy * 0.55, flatX(bouquet.x) + dx, flatY(bouquet.d) + dy, 4, c.confetti[i % c.confetti.length]);
        }
      }
      drawLeavers(r, c, show, still);
      if (still) return;
      for (const bit of show.bits) {
        if (bit.life <= 0) continue;
        const size = bit.size * S * Math.min(1, (bit.life / bit.span) * 2.5);
        r.rect(flatX(bit.x) - size / 2, flatY(bit.d) - bit.y * S * 0.6 - size / 2, size * 1.3, size, c.confetti[bit.tone % c.confetti.length], { rotation: bit.turn });
      }
    },
  };
}

function drawSea(r: Renderer, c: Palette, game: Game, time: number): void {
  r.clear(c.sea[2]);
  const bands = c.sea.length;
  const height = (FLAT.quay + 14) / bands;
  for (let i = 0; i < bands; i++) r.rect(0, i * height, VIEW.width, height + 1, c.sea[bands - 1 - i]);
  for (let lane = 0; lane < LANES; lane += 2) r.rect(flatX(laneX(lane) - 1), 0, 2 * S, FLAT.quay, c.lane);
  r.rect(flatX(game.cart) - 9, 0, 18, FLAT.quay, c.aim);
  for (let i = 0; i < 18; i++) {
    const y = 48 + ((i * 83) % 340);
    const x = ((i * 61) % 320) + Math.sin(time * 0.8 + i) * 6;
    r.line(x, y, x + 12 + (i % 3) * 5, y, 1.6, c.ripple);
  }
  r.rect(0, FLAT.quay + 12, VIEW.width, VIEW.height - FLAT.quay, c.plank[0]);
  for (let i = 1; i < 6; i++) r.rect(0, FLAT.quay + 12 + i * 15, VIEW.width, 1.5, c.plank[2]);
  r.rect(0, FLAT.quay + 10, VIEW.width, 5, c.woodLight);
}

function drawLanding(r: Renderer, c: Palette, x: number): void {
  const [cx, cy] = [flatX(x), flatY(-0.4)];
  r.circle(cx, cy, 22, c.dangerSoft);
  r.circle(cx, cy, 22, c.danger, { stroke: 2 });
}

function drawWarning(r: Renderer, c: Palette, x: number, d: number): void {
  r.rect(flatX(x) - 17, flatY(d), 34, flatY(0) - flatY(d), c.dangerSoft);
  for (let at = 3; at < d; at += 3) {
    r.line(flatX(x) - 8, flatY(at) - 5, flatX(x), flatY(at) + 3, 3, c.danger);
    r.line(flatX(x) + 8, flatY(at) - 5, flatX(x), flatY(at) + 3, 3, c.danger);
  }
  drawLanding(r, c, x);
}

function drawAim(r: Renderer, c: Palette, { cart, ships, giant, phase }: Game): void {
  if (phase !== 'announce' && phase !== 'wave') return;
  let target: Ship | null = null;
  for (const ship of ships) if (Math.abs(ship.x - cart) < HALF[ship.kind] && ship.d > 1 && (!target || ship.d < target.d)) target = ship;
  const end = target ? target.d - 1 : giant ? giant.d - 2 : 25;
  for (let d = 2.4; d < end; d += 1.2) r.circle(flatX(cart), flatY(d), 1.7, c.dot);
  if (!target) return;
  const reach = HALF[target.kind] * S + 6;
  const [x, y] = [flatX(target.x), flatY(target.d)];
  for (let side = -1; side <= 1; side += 2) {
    for (let up = -1; up <= 1; up += 2) {
      r.line(x + side * reach, y + up * reach, x + side * (reach - 7), y + up * reach, 2, c.lampPale);
      r.line(x + side * reach, y + up * reach, x + side * reach, y + up * (reach - 7), 2, c.lampPale);
    }
  }
}

function drawHead(r: Renderer, c: Palette, x: number, y: number, size: number): void {
  r.line(x - 3 * size, y - 5 * size, x - 6 * size, y - 12 * size, 1.6 * size, c.skinDark);
  r.line(x + 3 * size, y - 5 * size, x + 6 * size, y - 12 * size, 1.6 * size, c.skinDark);
  r.circle(x - 6 * size, y - 12 * size, 2 * size, c.lamp);
  r.circle(x + 6 * size, y - 12 * size, 2 * size, c.lamp);
  r.circle(x, y, 8 * size, c.skin);
  r.circle(x - 3 * size, y, 2 * size, c.eye);
  r.circle(x + 3 * size, y, 2 * size, c.eye);
}

function drawShip(r: Renderer, c: Palette, game: Game, show: Show, ship: Ship, time: number): void {
  const paper = c.papers[ship.kind];
  const age = show.squash.get(ship.id);
  const squash = age === undefined || r.reducedMotion ? 0 : 1 - Math.min(1, age / SQUASH_TIME);
  const k = 1 + (ship.blow > 0 ? 0.32 * Math.min(1, 1.15 * (1 - ship.blow / game.rules.inhale)) : 0) - 0.15 * squash;
  let x = flatX(ship.x);
  const y = flatY(ship.d);
  if (ship.mode === 'warn') x += ship.kind === 'dancer' ? 5 : 3 * Math.sin(time * 34);
  const lampion = (cx: number, radius: number, color: Color = paper.body) => {
    r.circle(cx, y, radius * k, color);
    r.circle(cx, y + 1, radius * 0.62 * k, paper.light);
    r.rect(cx - radius * 0.45, y + radius * 0.82 * k, radius * 0.9, 3.4, paper.dark, { radius: 1.5 });
  };
  switch (ship.kind) {
    case 'plain':
      lampion(x, 15);
      drawHead(r, c, x, y - 11 * k, 0.9);
      break;
    case 'shield':
      lampion(x, 14);
      drawHead(r, c, x, y - 11 * k, 0.9);
      if (ship.hits > 1) {
        r.poly([x - 21, y + 7, x + 21, y + 7, x + 12, y + 17, x, y + 20, x - 12, y + 17], paper.dark);
        r.poly([x - 18, y + 7, x + 18, y + 7, x + 10, y + 14, x, y + 17, x - 10, y + 14], paper.pale);
      }
      break;
    case 'diver':
      for (let side = -1; side <= 1; side += 2) {
        r.poly([x, y - 6 * k, x + side * 20 * k, y - 13 * k, x + side * 7 * k, y + 6], paper.body);
        r.poly([x, y - 6, x + side * 9, y - 22, x + side * 2, y - 8], paper.dark);
      }
      r.poly([x - 8 * k, y - 4, x + 8 * k, y - 4, x, y + 17 * k], paper.light);
      drawHead(r, c, x, y - 4, 0.8);
      break;
    case 'twin':
      lampion(x - 10, 10);
      lampion(x + 10, 10);
      r.rect(x - 3.5, y - 3.5, 7, 7, c.brass, { rotation: Math.PI / 4 });
      drawHead(r, c, x - 10, y - 9, 0.66);
      drawHead(r, c, x + 10, y - 9, 0.66);
      break;
    case 'half':
      lampion(x, 10);
      drawHead(r, c, x, y - 9, 0.66);
      break;
    case 'dancer':
      r.poly([x - 7 * k, y - 6, x + 7 * k, y - 6, x + 17 * k, y + 13, x - 17 * k, y + 13], paper.body);
      for (let i = -1; i <= 1; i++) r.circle(x + i * 11 * k, y + 13, 4, paper.pale);
      r.rect(x - 9, y - 9, 18, 9, paper.light, { radius: 3 });
      drawHead(r, c, x, y - 14, 0.8);
      break;
    case 'big':
      r.circle(x, y, 32 * k, paper.body);
      r.circle(x, y + 2, 23 * k, paper.light);
      r.circle(x - 9, y - 4, 4, c.eye);
      r.circle(x + 9, y - 4, 4, c.eye);
      r.rect(x - 6, y + 4, 12, 3, c.eye, { radius: 1.5 });
      for (let i = 0; i < 6; i++) r.circle(x - 20 + i * 8, y + 17, 3.2, i < ship.hits ? c.lampPale : paper.dark);
      drawHead(r, c, x, y - 30 * k, 0.9);
      break;
    case 'golden':
      r.poly([x - 24, y, x + 24, y, x + 14, y + 11, x - 14, y + 11], paper.body);
      r.poly([x, y - 22, x + 17, y - 3, x, y - 3], paper.pale);
      r.line(x, y - 23, x, y, 2, c.wood);
      drawHead(r, c, x - 11, y - 6, 0.7);
      break;
  }
}

function drawGiant(r: Renderer, c: Palette, game: Game, time: number): void {
  const giant = game.giant!;
  const x = flatX(giant.x);
  const y = flatY(giant.d + 0.5);
  if (giant.kind === 'carp') {
    const swing = Math.sin(time * 2.4) * 6;
    r.poly([x - 92, y, x - 128, y - 26 + swing, x - 114, y + swing * 0.4], c.papers.dancer.body);
    r.poly([x - 92, y, x - 114, y + swing * 0.4, x - 128, y + 26 + swing], c.papers.dancer.body);
    r.rect(x - 104, y - 34, 208, 68, c.papers.plain.body, { radius: 34 });
    for (let i = 0; i < 6; i++) r.circle(x - 78 + i * 25, y - 26, 9, i % 2 === 0 ? c.papers.plain.pale : c.papers.plain.dark);
    r.circle(x + 92, y, 32, c.papers.shield.body);
    r.circle(x + 98, y - 12, 9, c.lampPale);
    r.circle(x + 100, y - 12, 4.5, c.eye);
    r.circle(x + 122, y + 6, giant.blow > 0 ? 9 : 5, c.danger);
  } else if (giant.kind === 'carousel') {
    r.circle(x, y, 100, c.papers.diver.body);
    r.circle(x, y, 90, c.papers.twin.body);
    for (let i = 0; i < 8; i++) {
      const angle = giant.points[0].angle + (i / 8) * 2 * Math.PI;
      r.line(x, y, x + Math.sin(angle) * 88, y + Math.cos(angle) * 88 * 0.94, 3, c.brass);
    }
    r.circle(x, y, 16, c.danger);
    r.circle(x, y, 8, c.lamp);
  } else {
    r.circle(x, y - 26, 104, c.moon);
    for (let side = -1; side <= 1; side += 2) {
      r.rect(x + side * 36 - 13, y - 66, 26, 4, c.eye, { radius: 2 });
      r.circle(x + side * 62, y - 48, 9, c.papers.dancer.light);
    }
    r.circle(x, y + 46, giant.blow > 0 ? 12 : 8, c.danger);
  }
  for (const point of giant.points) {
    const px = x + point.offset * S;
    const py = giant.kind === 'carousel' ? y + Math.cos(point.angle) * 62 : y;
    const size = giant.heart ? 24 : 17;
    r.circle(px, py, size, point.hits > 0 ? c.brass : c.woodDark);
    if (point.hits <= 0) {
      r.rect(px - 8, py - 2, 16, 4, c.lampPale, { radius: 2 });
    } else if (point.open) {
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * 2 * Math.PI + time;
        r.circle(px + Math.cos(angle) * (size + 4), py + Math.sin(angle) * (size + 4), 4, c.danger);
      }
      r.circle(px, py, size - 3, c.lampPale);
    } else {
      r.circle(px, py, size - 4, c.woodDark);
      if (point.hint > 0) r.rect(px - 11 * point.hint, py - 3, 22 * point.hint, 6, c.lamp, { radius: 3 });
      else {
        r.line(px - 7, py - 7, px + 7, py + 7, 3, c.woodLight);
        r.line(px + 7, py - 7, px - 7, py + 7, 3, c.woodLight);
      }
    }
  }
}

function drawShelters(r: Renderer, c: Palette, game: Game): void {
  SHELTERS.forEach((x, s) => {
    const y = flatY(SHELTER_D);
    r.rect(flatX(x - 1.2), y + 10, 2.4 * S, 5, c.woodDark, { radius: 2 });
    game.shelters[s].forEach((blocks, i) => {
      const left = flatX(x + (i - SHELTER_COLUMNS / 2) * BLOCK) + 0.6;
      const side = BLOCK * S - 1.2;
      for (let row = 0; row < blocks; row++) r.rect(left, y - row * 11, side, 10, c.screen[(s + i + row) % c.screen.length], { radius: 2 });
      if (blocks < 2) r.poly([left, y + 10 - blocks * 11, left + side / 2, y + 5 - blocks * 11, left + side, y + 10 - blocks * 11], c.screenEdge);
    });
  });
}

function drawCart(r: Renderer, c: Palette, game: Game, show: Show, still: boolean): void {
  const x = flatX(game.cart);
  const recoil = still ? 0 : Math.max(0, 1 - show.launched / RECOIL_TIME) * 4;
  const y = FLAT.quay + 12;
  const tubes = game.power === 'fan' ? 3 : 1;
  for (let i = 0; i < tubes; i++) {
    const lean = i - (tubes - 1) / 2;
    r.line(x + lean * 7, y - 4 + recoil, x + lean * 15, y - 21 + recoil, tubes === 3 ? 6 : 9, c.danger);
  }
  // The driver looks over the box, ears up.
  r.circle(x, y + 21, 12, c.fur);
  r.circle(x - 9, y + 12, 5, c.furPale);
  r.circle(x + 9, y + 12, 5, c.furPale);
  r.circle(x + 13, y + 31, 6, c.fur);
  r.circle(x + 19, y + 34, 5, c.furPale);
  r.rect(x - 22, y - 7, 44, 19, c.wood, { radius: 5 });
  r.rect(x - 19, y - 4, 38, 3, c.brass);
  for (const side of [-1, 1]) {
    r.circle(x + side * 16, y + 13, 7, c.woodDark);
    r.circle(x + side * 16, y + 13, 3.5, c.brass);
  }
  const { lanterns, most } = { lanterns: game.lanterns, most: game.rules.lanterns };
  for (let i = 0; i < most; i++) drawLantern(r, c, x + (i - (most - 1) / 2) * 10, y + 4, i < lanterns, 0.62);
  if (game.safe > 0) r.circle(x, y + 6, 33, c.lampPale, { stroke: 2 });
}

function drawLeavers(r: Renderer, c: Palette, show: Show, still: boolean): void {
  for (const { kind, x, d, age } of show.leavers) {
    if (isGiant(kind)) continue;
    const t = still ? 0.2 : age / LEAVE_TIME;
    const away = Math.max(0, t - 0.45) / 0.55;
    const [cx, cy] = [flatX(x), flatY(d) - away * away * 60];
    const size = 1 - away * 0.6;
    const bow = Math.sin(Math.PI * Math.min(1, t / 0.45)) * 5;
    if (t > 0.35) {
      r.line(cx + 8 * size, cy, cx + 8 * size, cy - 18 * size, 1.6, c.woodLight);
      r.poly([cx - 6 * size, cy - 16 * size, cx + 8 * size, cy - 26 * size, cx + 22 * size, cy - 16 * size], c.papers[kind].light);
    }
    r.circle(cx, cy + 8 * size, 6 * size, c.papers[kind].body);
    drawHead(r, c, cx, cy + bow, 0.8 * size);
  }
}
