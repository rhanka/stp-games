/** What is written and touched over both views: the crystals to bring, the shield, the hull and the button of the line. */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import type { Controls } from './controls';
import type { Effects } from './effects';
import { BUTTON, GAUGE, VIEW } from './layout';
import { type Game, isCrystal, lineUse, type Point, sectorCount } from './rules';
import type { Texts } from './texts';

const TOP = { x: 8, y: 6, width: VIEW.width - 16, height: 30 };
/** No sector asks for more. */
const MOST = 12;

// The styles and the points of the shapes are made once: a frame makes no object.
const BOLD = { weight: 'bold' } as const;
const ROUND = { radius: 14 };
const PANEL = { radius: 13 };
const PLATE = { radius: 4 };
const PLATE_FACE = { radius: 2.5 };
const OUTLINE = { radius: 14, stroke: 1.5 };
const SLIDE = { radius: 12 };
const KNOB = { stroke: 3 };
const BANNER = { radius: 18 };
/** Around the middle of a diamond, then of a shield. */
const DIAMOND = [0, -8.5, 6.5, 0, 0, 8.5, -6.5, 0];
const SHIELD = [-11, -11, 11, -11, 10, 2, 0, 12, -10, 2];
/** The hook on the button: a line through these places. */
const HOOK = Array.from({ length: 7 }, (_, i) => Math.min((i * Math.PI) / 5 - 0.1, 3.2)).map((angle) => ({ x: 1 + Math.cos(angle) * 9, y: 4 + Math.sin(angle) * 9 }));

export interface Hud {
  /** `show` gives the place on the screen of a place of the field, always in the same object. */
  draw(r: Renderer, controls: Pick<Controls, 'touch' | 'pressed'>, bar: boolean, show: (x: number, y: number) => Point): void;
}

export function createHud(game: Game, fx: Effects, texts: Texts): Hud {
  let theme: Theme | null = null;
  let panel: Color;
  let pill: Color;
  let veil: Color;
  /** Points of the shape being drawn, by length. */
  const diamond = DIAMOND.map(() => 0.5);
  const shield = SHIELD.map(() => 0.5);
  /** "2/5", written again when the sector changes. */
  let written = -1;
  let number = '';

  function drawShape(r: Renderer, shape: readonly number[], points: number[], x: number, y: number, scale: number, color: Color) {
    for (let i = 0; i < shape.length; i += 2) {
      points[i] = x + shape[i] * scale;
      points[i + 1] = y + shape[i + 1] * scale;
    }
    r.poly(points, color);
  }

  /** A crystal: brought when full, on the line with a dot, still to find when it is only an outline. */
  function drawDiamond(r: Renderer, x: number, y: number, state: 'brought' | 'towed' | 'missing') {
    const { theme } = r;
    drawShape(r, DIAMOND, diamond, x, y, 1, state === 'missing' ? theme.borderStrong : theme.text);
    drawShape(r, DIAMOND, diamond, x, y, 0.74, state === 'brought' ? theme.pieces[5] : theme.raised);
    if (state === 'towed') drawShape(r, DIAMOND, diamond, x, y, 0.42, theme.accent);
  }

  function drawTop(r: Renderer) {
    const { theme } = r;
    if (written !== game.index) {
      const count = sectorCount(game);
      written = game.index;
      number = count === null ? String(game.index + 1) : `${game.index + 1}/${count}`;
    }
    r.rect(TOP.x, TOP.y, TOP.width, TOP.height, panel, PANEL);
    const middle = TOP.y + TOP.height / 2;
    r.text(number, TOP.x + 27, middle, 16, theme.text, BOLD);
    r.line(TOP.x + 52, TOP.y + 7, TOP.x + 52, TOP.y + TOP.height - 7, 1.5, theme.borderStrong);
    const goal = Math.min(MOST, game.sector.goal);
    let towed = 0;
    for (let i = 0; i < game.line.length; i++) if (isCrystal(game.line[i])) towed++;
    const left = TOP.x + 58;
    const step = Math.min(26, (TOP.x + TOP.width - 6 - left) / goal);
    const start = (left + TOP.x + TOP.width - 6 - step * (goal - 1)) / 2;
    for (let i = 0; i < goal; i++) drawDiamond(r, start + i * step, middle, i < game.brought ? 'brought' : i < game.brought + towed ? 'towed' : 'missing');
  }

  function drawGauge(r: Renderer) {
    const { theme } = r;
    const { x, y, width, height } = GAUGE;
    const { ship, rules } = game;
    r.rect(x, y, width, height, panel, ROUND);
    r.text(texts.shield, x + 42, y + 14, 13, theme.text);
    r.text(texts.hull, x + 128, y + 14, 13, theme.text);
    const cx = x + 42;
    const cy = y + 35;
    drawShape(r, SHIELD, shield, cx, cy, 1, ship.shield ? theme.accent : theme.borderStrong);
    if (!ship.shield) {
      drawShape(r, SHIELD, shield, cx, cy, 0.76, theme.raised);
      // It fills up while it comes back.
      const share = Math.min(1, Math.max(0, 1 - ship.recharge / rules.recharge));
      if (share > 0.05) drawShape(r, SHIELD, shield, cx, cy, 0.76 * share, theme.accent);
    } else {
      r.line(cx - 4, cy - 1, cx - 1, cy + 3, 2.5, theme.accentText);
      r.line(cx - 1, cy + 3, cx + 5, cy - 5, 2.5, theme.accentText);
    }
    const plate = 20;
    const left = x + 128 - (rules.hull * plate + (rules.hull - 1) * 4) / 2;
    for (let i = 0; i < rules.hull; i++) {
      const px = left + i * (plate + 4);
      const whole = i < ship.hull;
      r.rect(px, y + 27, plate, 16, whole ? theme.text : theme.borderStrong, PLATE);
      r.rect(px + 2, y + 29, plate - 4, 12, whole ? theme.pieces[2] : theme.raised, PLATE_FACE);
      if (!whole) r.line(px + 6, y + 39, px + plate - 6, y + 31, 2, theme.borderStrong);
    }
  }

  function drawButton(r: Renderer, pressed: boolean) {
    const { theme } = r;
    const { x, y, width, height } = BUTTON;
    const use = lineUse(game);
    const ready = use !== 'none';
    const top = pressed ? y + 3 : y;
    const face = pressed ? theme.inverse : ready ? theme.accent : theme.raised;
    const ink = pressed ? theme.textInverse : ready ? theme.accentText : theme.textSecondary;
    r.rect(x, y + 3, width, height - 3, theme.borderStrong, ROUND);
    r.rect(x, top, width, height - 3, face, ROUND);
    if (!ready && !pressed) r.rect(x, top, width, height - 3, theme.borderStrong, OUTLINE);
    const middle = top + (height - 3) / 2;
    const left = x + 32;
    if (use === 'throw') {
      // A ball that leaves
      r.circle(left + 7, middle - 6, 7, ink);
      r.line(left - 11, middle + 12, left - 4, middle + 5, 3, ink);
      r.line(left - 13, middle + 2, left - 8, middle - 3, 3, ink);
      r.line(left - 1, middle + 14, left + 4, middle + 9, 3, ink);
    } else {
      // A hook at the end of its line
      r.line(left, middle - 15, left, middle + 3, 3, ink);
      r.circle(left, middle - 13, 3.5, ink);
      for (let i = 1; i < HOOK.length; i++) r.line(left + HOOK[i - 1].x, middle + HOOK[i - 1].y, left + HOOK[i].x, middle + HOOK[i].y, 3, ink);
    }
    r.text(use === 'throw' ? texts.throw : use === 'grab' ? texts.grab : texts.line, x + 96, middle, 18, ink, BOLD);
  }

  return {
    draw(r, { touch, pressed }, bar, show) {
      if (r.theme !== theme) {
        theme = r.theme;
        panel = withAlpha(theme.raised, 0.94);
        pill = withAlpha(theme.inverse, 0.9);
        veil = withAlpha(theme.raised, 0.35);
      }
      if (bar && touch && game.phase === 'play') {
        const x = touch.from.x + Math.max(-46, Math.min(46, touch.at.x - touch.from.x));
        r.rect(touch.from.x - 58, touch.from.y - 12, 116, 24, veil, SLIDE);
        r.circle(x, touch.from.y, 15, theme.raised);
        r.circle(x, touch.from.y, 15, theme.accent, KNOB);
      }
      for (let i = 0; i < fx.labels.length; i++) {
        const { x, y, text, life } = fx.labels[i];
        const at = show(x, y);
        const width = r.measureText(text, 18, BOLD) + 20;
        const height = at.y - 14 - (r.reducedMotion ? 0 : (1 - life) * 22);
        r.rect(at.x - width / 2, height - 14, width, 28, pill, ROUND);
        r.text(text, at.x, height, 18, theme.textInverse, BOLD);
      }
      drawTop(r);
      drawGauge(r);
      drawButton(r, pressed);
      const { phase } = game;
      if (phase === 'clear' || phase === 'winning' || phase === 'losing') {
        const width = r.measureText(texts.banners[phase], 24, BOLD) + 44;
        r.rect((VIEW.width - width) / 2, 48, width, 48, pill, BANNER);
        r.text(texts.banners[phase], VIEW.width / 2, 72, 24, theme.textInverse, BOLD);
      }
    },
  };
}
