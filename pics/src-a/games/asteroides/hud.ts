/** What is written and touched over both views: the crystals to bring, the shield, the hull and the button of the line. */
import { mix, withAlpha } from '../../gl/color';
import { BRASS, EDGE, IVORY } from '../../gl/ivory';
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
const PANEL_RING = { radius: 13, stroke: 2 };
const ROUND_RING = { radius: 14, stroke: 2 };
const PLATE = { radius: 4 };
const PLATE_FACE = { radius: 2.5 };
const SLIDE = { radius: 12 };
const KNOB = { stroke: 3 };
const BANNER = { radius: 18 };
/** Around the middle of a diamond, then of a shield. */
const DIAMOND = [0, -8.5, 6.5, 0, 0, 8.5, -6.5, 0];
const SHIELD = [-11, -11, 11, -11, 10, 2, 0, 12, -10, 2];
/** The hook on the button: a line through these places. */
const HOOK = Array.from({ length: 7 }, (_, i) => Math.min((i * Math.PI) / 5 - 0.1, 3.2)).map((angle) => ({ x: 1 + Math.cos(angle) * 9, y: 4 + Math.sin(angle) * 9 }));

/** The pieces of docs/design/GAME_THEME.md: panels of ivory in a ring of wood, planks of wood for the hull, brass for what is won or ready. */
export interface HudColors {
  ivory: Color;
  /** Around ivory, and what is missing on it. */
  ring: Color;
  ink: Color;
  /** Of the hull; it always has an outline of ink. */
  wood: Color;
  brass: Color;
  /** Brass that shows on ivory without an outline. */
  brassDeep: Color;
  /** Under the names of the moment, over the sky. */
  board: Color;
  boardInk: Color;
  veil: Color;
  /** Of the button of the line, when there is something to do with it: its edge is brassDeep. */
  brassPressed: Color;
  /** Of what is written on the same button when there is nothing to do. */
  pale: Color;
}

export function hudColors({ dark, pageButtons }: Pick<Theme, 'dark' | 'pageButtons'>): HudColors {
  const [ivory, brass] = pageButtons ? [pageButtons.ivory, pageButtons.brass] : dark ? [IVORY.evening, BRASS.evening] : [IVORY.day, BRASS.day];
  return {
    ivory: mix(ivory.light, ivory.dark, 0.3), ring: ivory.ring, ink: ivory.text, wood: ivory.edge, brass: mix(brass.light, brass.dark, 0.45), brassDeep: brass.edge,
    board: withAlpha(ivory.text, 0.92), boardInk: ivory.light, veil: withAlpha(ivory.light, 0.35),
    brassPressed: mix(mix(brass.light, brass.dark, 0.45), brass.edge, 0.25), pale: mix(ivory.text, ivory.light, 0.3),
  };
}

export interface Hud {
  /** `show` gives the place on the screen of a place of the field, always in the same object. */
  draw(r: Renderer, controls: Pick<Controls, 'touch' | 'pressed'>, bar: boolean, show: (x: number, y: number) => Point): void;
}

export function createHud(game: Game, fx: Effects, texts: Texts): Hud {
  let theme: Theme | null = null;
  let c: HudColors;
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

  /** A crystal: brought when full and cut, on the line with a dot, still to find when it is only an outline. */
  function drawDiamond(r: Renderer, x: number, y: number, state: 'brought' | 'towed' | 'missing') {
    drawShape(r, DIAMOND, diamond, x, y, 1, state === 'missing' ? c.ring : c.ink);
    drawShape(r, DIAMOND, diamond, x, y, 0.74, state === 'brought' ? c.brass : c.ivory);
    if (state === 'towed') drawShape(r, DIAMOND, diamond, x, y, 0.42, c.brassDeep);
    if (state === 'brought') r.line(x - 4, y - 1.5, x + 4, y - 1.5, 1.5, c.ink);
  }

  function drawTop(r: Renderer) {
    if (written !== game.index) {
      const count = sectorCount(game);
      written = game.index;
      number = count === null ? String(game.index + 1) : `${game.index + 1}/${count}`;
    }
    r.rect(TOP.x, TOP.y, TOP.width, TOP.height, c.ivory, PANEL);
    r.rect(TOP.x, TOP.y, TOP.width, TOP.height, c.ring, PANEL_RING);
    const middle = TOP.y + TOP.height / 2;
    r.text(number, TOP.x + 27, middle, 16, c.ink, BOLD);
    r.line(TOP.x + 52, TOP.y + 7, TOP.x + 52, TOP.y + TOP.height - 7, 1.5, c.ring);
    const goal = Math.min(MOST, game.sector.goal);
    let towed = 0;
    for (let i = 0; i < game.line.length; i++) if (isCrystal(game.line[i])) towed++;
    const left = TOP.x + 58;
    const step = Math.min(26, (TOP.x + TOP.width - 6 - left) / goal);
    const start = (left + TOP.x + TOP.width - 6 - step * (goal - 1)) / 2;
    for (let i = 0; i < goal; i++) drawDiamond(r, start + i * step, middle, i < game.brought ? 'brought' : i < game.brought + towed ? 'towed' : 'missing');
  }

  function drawGauge(r: Renderer) {
    const { x, y, width, height } = GAUGE;
    const { ship, rules } = game;
    r.rect(x, y, width, height, c.ivory, ROUND);
    r.rect(x, y, width, height, c.ring, ROUND_RING);
    r.text(texts.shield, x + 42, y + 14, 13, c.ink, BOLD);
    r.text(texts.hull, x + 128, y + 14, 13, c.ink, BOLD);
    const cx = x + 42;
    const cy = y + 35;
    drawShape(r, SHIELD, shield, cx, cy, 1, ship.shield ? c.ink : c.ring);
    if (!ship.shield) {
      drawShape(r, SHIELD, shield, cx, cy, 0.8, c.ivory);
      // It fills up while it comes back.
      const share = Math.min(1, Math.max(0, 1 - ship.recharge / rules.recharge));
      if (share > 0.05) drawShape(r, SHIELD, shield, cx, cy, 0.8 * share, c.brassDeep);
    } else {
      drawShape(r, SHIELD, shield, cx, cy, 0.8, c.brass);
      r.line(cx - 4, cy - 1, cx - 1, cy + 3, 2.5, c.ink);
      r.line(cx - 1, cy + 3, cx + 5, cy - 5, 2.5, c.ink);
    }
    const plate = 20;
    const left = x + 128 - (rules.hull * plate + (rules.hull - 1) * 4) / 2;
    for (let i = 0; i < rules.hull; i++) {
      const px = left + i * (plate + 4);
      const whole = i < ship.hull;
      r.rect(px, y + 27, plate, 16, whole ? c.ink : c.ring, PLATE);
      r.rect(px + 2, y + 29, plate - 4, 12, whole ? c.wood : c.ivory, PLATE_FACE);
      if (whole) r.line(px + 4.5, y + 35, px + plate - 4.5, y + 35, 1.5, c.ink);
      else r.line(px + 6, y + 39, px + plate - 6, y + 31, 2, c.ring);
    }
  }

  function drawButton(r: Renderer, pressed: boolean) {
    const { x, y, width, height } = BUTTON;
    const use = lineUse(game);
    // A piece of brass on its edge when it can do something, else a flat one of ivory. Same drawing as src/gl/ivory.ts, which makes objects.
    const ready = use !== 'none';
    const tall = height - EDGE;
    const top = ready && !pressed ? y : y + EDGE;
    if (top === y) r.rect(x, y + EDGE, width, tall, c.brassDeep, ROUND);
    r.rect(x, top, width, tall, !ready ? c.ivory : pressed ? c.brassPressed : c.brass, ROUND);
    r.rect(x, top, width, tall, ready ? c.brassDeep : c.ring, ROUND_RING);
    const ink = ready || pressed ? c.ink : c.pale;
    const middle = top + tall / 2;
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
        c = hudColors(theme);
      }
      if (bar && touch && game.phase === 'play') {
        const x = touch.from.x + Math.max(-46, Math.min(46, touch.at.x - touch.from.x));
        r.rect(touch.from.x - 58, touch.from.y - 12, 116, 24, c.veil, SLIDE);
        r.circle(x, touch.from.y, 15, c.ivory);
        r.circle(x, touch.from.y, 15, c.brassDeep, KNOB);
      }
      for (let i = 0; i < fx.labels.length; i++) {
        const { x, y, text, life } = fx.labels[i];
        const at = show(x, y);
        const width = r.measureText(text, 18, BOLD) + 20;
        const height = at.y - 14 - (r.reducedMotion ? 0 : (1 - life) * 22);
        r.rect(at.x - width / 2, height - 14, width, 28, c.board, ROUND);
        r.text(text, at.x, height, 18, c.boardInk, BOLD);
      }
      drawTop(r);
      drawGauge(r);
      drawButton(r, pressed);
      const { phase } = game;
      if (phase === 'clear' || phase === 'winning' || phase === 'losing') {
        const width = r.measureText(texts.banners[phase], 24, BOLD) + 44;
        r.rect((VIEW.width - width) / 2, 48, width, 48, c.board, BANNER);
        r.text(texts.banners[phase], VIEW.width / 2, 72, 24, c.boardInk, BOLD);
      }
    },
  };
}
