/** What is written and touched over both views: the crystals to bring, the shield, the hull and the button of the line. */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import type { Controls } from './controls';
import type { Effects } from './effects';
import { BUTTON, GAUGE, VIEW } from './layout';
import { type Game, lineUse, type Point, sectorCount } from './rules';
import type { Texts } from './texts';

const TOP = { x: 8, y: 6, width: VIEW.width - 16, height: 30 };
/** No sector asks for more. */
const MOST = 12;

export interface Hud {
  /** `show` gives the place on the screen of a place of the field. */
  draw(r: Renderer, controls: Pick<Controls, 'touch' | 'pressed'>, bar: boolean, show: (x: number, y: number) => Point): void;
}

export function createHud(game: Game, fx: Effects, texts: Texts): Hud {
  let theme: Theme | null = null;
  let panel: Color;
  let pill: Color;
  let veil: Color;

  /** A crystal: brought when full, on the line with a dot, still to find when it is only an outline. */
  function drawDiamond(r: Renderer, x: number, y: number, state: 'brought' | 'towed' | 'missing') {
    const size = 8.5;
    const wide = 6.5;
    const { theme } = r;
    const shape = (k: number) => [x, y - size * k, x + wide * k, y, x, y + size * k, x - wide * k, y];
    r.poly(shape(1), state === 'missing' ? theme.borderStrong : theme.text);
    if (state !== 'brought') r.poly(shape(0.74), theme.raised);
    if (state === 'towed') r.poly(shape(0.42), theme.accent);
    if (state === 'brought') r.poly(shape(0.74), theme.pieces[5]);
  }

  function drawTop(r: Renderer) {
    const { theme } = r;
    const count = sectorCount(game);
    r.rect(TOP.x, TOP.y, TOP.width, TOP.height, panel, { radius: 13 });
    const middle = TOP.y + TOP.height / 2;
    r.text(count === null ? String(game.index + 1) : `${game.index + 1}/${count}`, TOP.x + 27, middle, 16, theme.text, { weight: 'bold' });
    r.line(TOP.x + 52, TOP.y + 7, TOP.x + 52, TOP.y + TOP.height - 7, 1.5, theme.borderStrong);
    const goal = Math.min(MOST, game.sector.goal);
    const towed = game.line.filter(({ what }) => what === 'crystal').length;
    const left = TOP.x + 58;
    const step = Math.min(26, (TOP.x + TOP.width - 6 - left) / goal);
    const start = (left + TOP.x + TOP.width - 6 - step * (goal - 1)) / 2;
    for (let i = 0; i < goal; i++) drawDiamond(r, start + i * step, middle, i < game.brought ? 'brought' : i < game.brought + towed ? 'towed' : 'missing');
  }

  function drawGauge(r: Renderer) {
    const { theme } = r;
    const { x, y, width, height } = GAUGE;
    const { ship, rules } = game;
    r.rect(x, y, width, height, panel, { radius: 14 });
    r.text(texts.shield, x + 42, y + 14, 13, theme.text);
    r.text(texts.hull, x + 128, y + 14, 13, theme.text);
    const [cx, cy] = [x + 42, y + 35];
    const outline = (k: number) => [cx - 11 * k, cy - 11 * k, cx + 11 * k, cy - 11 * k, cx + 10 * k, cy + 2 * k, cx, cy + 12 * k, cx - 10 * k, cy + 2 * k];
    r.poly(outline(1), ship.shield ? theme.accent : theme.borderStrong);
    if (!ship.shield) {
      r.poly(outline(0.76), theme.raised);
      // It fills up while it comes back.
      const share = Math.min(1, Math.max(0, 1 - ship.recharge / rules.recharge));
      if (share > 0.05) r.poly(outline(0.76 * share), theme.accent);
    } else {
      r.line(cx - 4, cy - 1, cx - 1, cy + 3, 2.5, theme.accentText);
      r.line(cx - 1, cy + 3, cx + 5, cy - 5, 2.5, theme.accentText);
    }
    const plate = 20;
    const left = x + 128 - (rules.hull * plate + (rules.hull - 1) * 4) / 2;
    for (let i = 0; i < rules.hull; i++) {
      const px = left + i * (plate + 4);
      const whole = i < ship.hull;
      r.rect(px, y + 27, plate, 16, whole ? theme.text : theme.borderStrong, { radius: 4 });
      r.rect(px + 2, y + 29, plate - 4, 12, whole ? theme.pieces[2] : theme.raised, { radius: 2.5 });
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
    r.rect(x, y + 3, width, height - 3, theme.borderStrong, { radius: 14 });
    r.rect(x, top, width, height - 3, face, { radius: 14 });
    if (!ready && !pressed) r.rect(x, top, width, height - 3, theme.borderStrong, { radius: 14, stroke: 1.5 });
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
      for (let i = 0; i < 6; i++) {
        const [a, b] = [(i * Math.PI) / 5 - 0.1, ((i + 1) * Math.PI) / 5 - 0.1];
        r.line(left + 1 + Math.cos(a) * 9, middle + 4 + Math.sin(a) * 9, left + 1 + Math.cos(Math.min(b, 3.2)) * 9, middle + 4 + Math.sin(Math.min(b, 3.2)) * 9, 3, ink);
      }
    }
    r.text(use === 'throw' ? texts.throw : use === 'grab' ? texts.grab : texts.line, x + 96, middle, 18, ink, { weight: 'bold' });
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
        r.rect(touch.from.x - 58, touch.from.y - 12, 116, 24, veil, { radius: 12 });
        r.circle(x, touch.from.y, 15, theme.raised);
        r.circle(x, touch.from.y, 15, theme.accent, { stroke: 3 });
      }
      for (const { x, y, text, life } of fx.labels) {
        const at = show(x, y);
        const width = r.measureText(text, 18, { weight: 'bold' }) + 20;
        const height = at.y - 14 - (r.reducedMotion ? 0 : (1 - life) * 22);
        r.rect(at.x - width / 2, height - 14, width, 28, pill, { radius: 14 });
        r.text(text, at.x, height, 18, theme.textInverse, { weight: 'bold' });
      }
      drawTop(r);
      drawGauge(r);
      drawButton(r, pressed);
      const { phase } = game;
      if (phase === 'clear' || phase === 'winning' || phase === 'losing') {
        const width = r.measureText(texts.banners[phase], 24, { weight: 'bold' }) + 44;
        r.rect((VIEW.width - width) / 2, 48, width, 48, pill, { radius: 18 });
        r.text(texts.banners[phase], VIEW.width / 2, 72, 24, theme.textInverse, { weight: 'bold' });
      }
    },
  };
}
