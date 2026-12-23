/** What both views write over the scene: the name of the reef, the shells that count the shots, the basket and the way of the shot. */
import { withAlpha } from '../../gl/color';
import type { Renderer } from '../../gl/types';
import { arch, bannerAge, type Effects, LABEL_TIME, progress } from './effects';
import { BASKET, VIEW } from './layout';
import type { Palette } from './palette';
import { BUOYS, descentAt, type GameState, isHigh, type Path, STRIDE } from './rules';
import type { Texts } from './texts';

/** Where a point of the board, in metres, is drawn, and the size of one metre there. */
export type Locate = (x: number, y: number) => { x: number; y: number; scale: number };

const PILL = 28;
const SMALL = 13.5;

function pill(r: Renderer, p: Palette, x: number, y: number, width: number, height = PILL) {
  r.rect(x, y, width, height, p.panel, { radius: Math.min(height / 2, 14) });
}

/** The name of the reef and the steps of the voyage, on the left. */
function drawPlace(r: Renderer, p: Palette, state: GameState, texts: Texts): void {
  pill(r, p, 6, 6, 98, state.mode === 'voyage' ? 38 : PILL);
  if (state.mode !== 'voyage') {
    r.text(texts.endless, 55, 20, 15, p.text, { weight: 'bold' });
    return;
  }
  r.text(texts.place(state.level + 1), 55, 19, 15, p.text, { weight: 'bold' });
  const count = state.last - state.first + 1;
  for (let i = 0; i < count; i++) {
    const x = 55 + (i - (count - 1) / 2) * 14;
    const done = state.first + i < state.level || state.phase === 'cleared' || state.won;
    if (state.first + i < state.level || (state.first + i === state.level && done)) r.circle(x, 34, 4.5, p.gold);
    else r.circle(x, 34, state.first + i === state.level ? 4.5 : 3.5, state.first + i === state.level ? p.text : withAlpha(p.text, 0.6), { stroke: 1.6 });
  }
}

/** Lifebuoys: the tries left. */
function drawBuoys(r: Renderer, p: Palette, state: GameState): void {
  const most = BUOYS[state.difficulty];
  const width = most * 24 + 10;
  const left = VIEW.width - 6 - width;
  pill(r, p, left, 6, width);
  for (let i = 0; i < most; i++) {
    const x = left + 17 + i * 24;
    if (i >= state.buoys) {
      r.circle(x, 20, 8, withAlpha(p.text, 0.4), { stroke: 1.5 });
      continue;
    }
    r.circle(x, 20, 9, p.white, { stroke: 5 });
    for (let k = 0; k < 4; k++) {
      const angle = (k * Math.PI) / 2 + Math.PI / 4;
      r.line(x + Math.cos(angle) * 5.6, 20 + Math.sin(angle) * 5.6, x + Math.cos(angle) * 7.4, 20 + Math.sin(angle) * 7.4, 3.4, p.scarf);
    }
  }
}

function drawShell(r: Renderer, p: Palette, x: number, y: number, full: boolean): void {
  const color = full ? p.gold : withAlpha(p.text, 0.45);
  if (!full) {
    r.circle(x, y, 4.4, color, { stroke: 1.5 });
    return;
  }
  r.poly([x, y + 5, x - 6, y - 2, x - 3.4, y - 5, x, y - 6, x + 3.4, y - 5, x + 6, y - 2], color);
  for (const rib of [-2.6, 0, 2.6]) r.line(x + rib * 0.3, y + 3, x + rib, y - 3.4, 1, p.wood);
}

/** The rhythm of the tide, or of the endless reef: one shell for each shot left before it moves, and what comes then. */
function drawDial(r: Renderer, p: Palette, state: GameState, texts: Texts): void {
  const { tide } = state;
  if (!tide && state.mode === 'voyage') return;
  const high = tide !== null && isHigh(tide);
  const most = tide ? (high ? tide.high : tide.low) : descentAt(state.difficulty, state.level);
  const left = tide ? (high ? tide.low + tide.high : tide.low) - tide.at : state.descent;
  const label = tide ? (high ? texts.dial.low : texts.dial.high) : texts.dial.reef;
  const width = Math.max(112, most * 13.5 + 14);
  const x0 = VIEW.width / 2 - width / 2;
  pill(r, p, x0, 6, width, 38);
  for (let i = 0; i < most; i++) drawShell(r, p, VIEW.width / 2 + (i - (most - 1) / 2) * 13.5, 17, i < left);
  r.text(label, VIEW.width / 2 + 7, 34, SMALL, p.text);
  // An arrow doubles the words: the reef comes nearer, or moves away.
  const down = !high;
  const [ax, ay] = [VIEW.width / 2 - r.measureText(label, SMALL) / 2 - 4, 34];
  const tip = down ? 5 : -5;
  r.line(ax, ay - tip, ax, ay + tip * 0.3, 2.4, p.gold);
  r.poly([ax, ay + tip, ax - 5, ay, ax + 5, ay], p.gold);
}

/** How many bubbles are left, and the two arrows of the exchange, over the basket. */
function drawBasket(r: Renderer, p: Palette, state: GameState): void {
  const { x, y, width, height } = BASKET;
  const middle = x + width / 2;
  if (state.left !== null) {
    pill(r, p, middle - 26, y + height - 25, 52, 24);
    r.text(`× ${state.left}`, middle, y + height - 13, 16, p.text, { weight: 'bold' });
  } else {
    pill(r, p, middle - 26, y + height - 25, 52, 24);
    r.text('∞', middle, y + height - 13, 18, p.text, { weight: 'bold' });
  }
  if (state.next < 0) return;
  // Two arrows that turn: this bubble can take the place of the other one.
  const [cx, cy] = [x + width - 12, y + 16];
  r.circle(cx, cy, 11, p.panel);
  r.line(cx - 5, cy - 3, cx + 2, cy - 3, 2, p.gold);
  r.poly([cx + 6, cy - 3, cx + 1, cy - 7, cx + 1, cy + 0.5], p.gold);
  r.line(cx + 5, cy + 4, cx - 2, cy + 4, 2, p.gold);
  r.poly([cx - 6, cy + 4, cx - 1, cy + 0.5, cx - 1, cy + 8], p.gold);
}

export function drawHud(r: Renderer, p: Palette, state: GameState, texts: Texts): void {
  drawPlace(r, p, state, texts);
  drawDial(r, p, state, texts);
  if (state.mode === 'voyage') drawBuoys(r, p, state);
  drawBasket(r, p, state);
}

/** Metres between two dots, and the length shown at the hardest level. */
const DOT_GAP = 0.42;
const SHORT_WAY = 6.5;

/** Points of the path that are shown: the hardest level hides the end of the way. */
export const shownPoints = (path: Path, difficulty: GameState['difficulty']): number =>
  (difficulty === 'difficile' ? Math.min(path.count, Math.round(SHORT_WAY / STRIDE)) : path.count);

/** The way that the loaded bubble will follow, exactly: the points are those of the shot. Then the place where it will hang. */
export function drawWay(r: Renderer, p: Palette, state: GameState, path: Path, spot: { x: number; y: number }, now: number, locate: Locate): void {
  const count = shownPoints(path, state.difficulty);
  const gap = DOT_GAP / STRIDE;
  const start = 0.75 / STRIDE + (r.reducedMotion ? 0 : (now * 1.6 % DOT_GAP) / STRIDE);
  for (let exact = start; exact < count - 1; exact += gap) {
    const i = Math.floor(exact);
    const t = exact - i;
    const jump = path.bounces.includes(i + 1);
    const { x, y, scale } = locate(
      jump ? path.x[i] : path.x[i] + (path.x[i + 1] - path.x[i]) * t,
      jump ? path.y[i] : path.y[i] + (path.y[i + 1] - path.y[i]) * t,
    );
    r.circle(x, y, scale * 0.105 + 1, withAlpha(p.ink, 0.5));
    r.circle(x, y, scale * 0.105, p.white);
  }
  if (count < path.count) return;
  const { x, y, scale } = locate(spot.x, spot.y);
  r.circle(x, y, scale * 0.5, withAlpha(p.ink, 0.45), { stroke: 4.5 });
  r.circle(x, y, scale * 0.49, p.white, { stroke: 2.4 });
}

/** Points that rise from where they were won, then the word of the end of a reef. */
export function drawNews(r: Renderer, p: Palette, state: GameState, effects: Effects, texts: Texts, locate: Locate): void {
  for (const { x, y, points, strong, at } of effects.labels) {
    const age = effects.now - at;
    if (age < 0) continue;
    const t = progress(age, LABEL_TIME);
    const place = locate(x, y);
    const rise = r.reducedMotion ? 14 : 30 * t;
    const size = strong ? 24 : 17;
    const fade = Math.min(1, (1 - t) * 3);
    const px = Math.min(VIEW.width - 44, Math.max(44, place.x));
    const text = `+${points}`;
    const width = r.measureText(text, size, { weight: 'bold' }) + 14;
    r.rect(px - width / 2, place.y - rise - size * 0.65, width, size * 1.3, withAlpha(p.ink, 0.62 * fade), { radius: size * 0.6 });
    r.text(text, px, place.y - rise, size, withAlpha(strong ? p.gold : p.text, fade), { weight: 'bold' });
  }
  const over = state.phase === 'over';
  if (state.phase !== 'cleared' && state.phase !== 'failed' && !over) return;
  const age = bannerAge(effects);
  const good = state.phase === 'cleared' || state.won;
  const last = good ? state.level === state.last : state.buoys === 0;
  const { banner } = texts;
  const text = good ? (last && state.level > 0 ? banner.won : banner.cleared) : last ? banner.over : banner.retry;
  const grow = r.reducedMotion || age < 0 ? 1 : 1 + 0.12 * arch(age, 0.35);
  const width = (r.measureText(text, 26, { weight: 'bold' }) + 48) * grow;
  r.rect(VIEW.width / 2 - width / 2, 226 - 27 * grow, width, 54 * grow, p.panel, { radius: 27 * grow });
  r.text(text, VIEW.width / 2, 227, 26 * grow, good ? p.gold : p.text, { weight: 'bold' });
}
