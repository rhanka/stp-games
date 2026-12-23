/** Texts and buttons, the same over both views. Every text lies on its own panel, so the sky never decides if it can be read. */
import { withAlpha } from '../../gl/color';
import type { Renderer } from '../../gl/types';
import { BUTTON, VIEW } from './layout';
import type { Palette } from './palette';
import { type Game, POWER_TIME, type Power } from './rules';
import type { Texts } from './texts';
import { waveCount } from './waves';

/** Smallest text of the canvas, in CSS px on a phone. */
export const SMALL = 13;

export function drawHud(r: Renderer, c: Palette, game: Game, texts: Texts, pressed: boolean): void {
  const { theme } = r;
  const panel = withAlpha(theme.raised, 0.9);
  const { lanterns, rules } = game;

  r.rect(6, 6, 14 + rules.lanterns * 17, 28, panel, { radius: 14 });
  for (let i = 0; i < rules.lanterns; i++) drawLantern(r, c, 21 + i * 17, 20, i < lanterns);

  const wave = texts.wave(game.waveIndex + 1, waveCount(game.night));
  const score = String(game.score);
  const wide = r.measureText(wave, 14, { weight: 'bold' }) + 20;
  r.rect(VIEW.width / 2 + 14 - wide / 2, 6, wide, 28, panel, { radius: 14 });
  r.text(wave, VIEW.width / 2 + 14, 20.5, 14, theme.text, { weight: 'bold' });
  const scoreWide = r.measureText(score, 14, { weight: 'bold' }) + 20;
  r.rect(VIEW.width - 6 - scoreWide, 6, scoreWide, 28, panel, { radius: 14 });
  r.text(score, VIEW.width - 6 - scoreWide / 2, 20.5, 14, theme.text, { weight: 'bold' });

  if (game.power) drawPower(r, c, game.power, game.powerTimer / POWER_TIME, texts);
  drawButton(r, c, game, pressed);
  if (game.phase === 'announce') {
    // Only the name of the wave: the status line says the rest.
    const name = texts.waves[game.wave.name];
    const title = name.charAt(0).toUpperCase() + name.slice(1);
    const size = 20;
    const width = Math.min(VIEW.width - 24, r.measureText(title, size, { weight: 'bold' }) + 40);
    r.rect((VIEW.width - width) / 2, 268, width, 42, withAlpha(theme.inverse, 0.88), { radius: 21 });
    r.text(title, VIEW.width / 2, 289.5, size, theme.textInverse, { weight: 'bold' });
  }
}

/** A lit lantern has a flame and its tassel; one that is out is an empty ring with a bar. */
export function drawLantern(r: Renderer, c: Palette, x: number, y: number, lit: boolean, size = 1): void {
  if (lit) {
    r.rect(x - 2.5 * size, y - 9 * size, 5 * size, 3 * size, c.woodDark);
    r.circle(x, y, 6.6 * size, c.lamp);
    r.circle(x, y + 0.5 * size, 3.2 * size, c.lampPale);
    r.rect(x - 1 * size, y + 6 * size, 2 * size, 4 * size, c.danger);
  } else {
    r.circle(x, y, 6 * size, c.out, { stroke: 1.6 * size });
    r.line(x - 3.5 * size, y + 3.5 * size, x + 3.5 * size, y - 3.5 * size, 1.6 * size, c.out);
  }
}

function drawPower(r: Renderer, c: Palette, power: Power, share: number, texts: Texts): void {
  const { theme } = r;
  const label = texts.powers[power];
  const width = r.measureText(label, 14, { weight: 'bold' }) + 50;
  r.rect(8, 442, width, 40, withAlpha(theme.raised, 0.92), { radius: 12 });
  drawPowerSign(r, c, power, 27, 459, 1);
  r.text(label, 42, 458, 14, theme.text, { align: 'left', weight: 'bold' });
  r.rect(16, 471, width - 16, 5, theme.border, { radius: 2.5 });
  r.rect(16, 471, Math.max(5, (width - 16) * share), 5, theme.accent, { radius: 2.5 });
}

/** One drawing for each rocket: three ways, a broken line, or drops. */
export function drawPowerSign(r: Renderer, c: Palette, power: Power, x: number, y: number, size: number): void {
  const { danger } = c;
  const line = (x1: number, y1: number, x2: number, y2: number) => r.line(x + x1 * size, y + y1 * size, x + x2 * size, y + y2 * size, 2.4 * size, danger);
  if (power === 'fan') {
    line(0, 7, 0, -7);
    line(0, 7, -7, -4);
    line(0, 7, 7, -4);
  } else if (power === 'bounce') {
    line(-6, 7, 5, 1);
    line(5, 1, -4, -3);
    line(-4, -3, 4, -8);
  } else {
    line(-6, -6, 6, -6);
    line(-5, -1, -5, 3);
    line(0, 1, 0, 6);
    line(5, -1, 5, 3);
  }
}

function drawButton(r: Renderer, c: Palette, game: Game, pressed: boolean): void {
  const { theme } = r;
  const { x, y, width, height } = BUTTON;
  const share = game.gauge / game.rules.gauge;
  const full = share >= 1;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const swell = full && !r.reducedMotion ? 1 + 0.04 * Math.sin(game.time * 5) : pressed ? 0.94 : 1;
  const radius = (width / 2) * swell;
  r.circle(cx, cy, radius, withAlpha(theme.raised, 0.94));
  // The gauge is a crown of twelve beads: it can be counted, and does not rest on a colour.
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * 2 * Math.PI;
    const lit = share * 12 >= i + 1 - 1e-6;
    r.circle(cx + Math.sin(angle) * (radius - 6), cy - Math.cos(angle) * (radius - 6), lit ? 3.4 : 1.8, lit ? theme.accent : theme.borderStrong);
  }
  const color = full ? theme.accent : theme.textMuted;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * 2 * Math.PI;
    const from = full ? 4 : 5;
    const to = full ? 15 : 10;
    r.line(cx + Math.sin(angle) * from, cy - Math.cos(angle) * from, cx + Math.sin(angle) * to, cy - Math.cos(angle) * to, 2.6, color);
  }
  if (full) r.circle(cx, cy, 3.5, c.danger);
}
