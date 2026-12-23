/** Texts, map and buttons, the same over both views. */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { FIELD_HEIGHT, type Pad, padBox, PADS, VIEW } from './layout';
import { paletteOf } from './palette';
import { type Bonus, lapOf, LAPS, type Race } from './rules';
import type { Texts } from './texts';

const BOXES = PADS.map(padBox);
const MAP = { x: VIEW.width - 88, y: 8, size: 80 };

export interface Hud {
  /** `cheer` goes from 1 to 0 after a tap, once the race is over. */
  draw(r: Renderer, pressed: Readonly<Record<Pad, boolean>>, cheer: number): void;
}

export function createHud(race: Race, texts: Texts): Hud {
  const { track, karts } = race;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < track.count; i++) {
    left = Math.min(left, track.x[i]);
    right = Math.max(right, track.x[i]);
    top = Math.min(top, track.z[i]);
    bottom = Math.max(bottom, track.z[i]);
  }
  const zoom = (MAP.size - 16) / Math.max(right - left, bottom - top);
  const mapX = (x: number) => MAP.x + MAP.size / 2 + (x - (left + right) / 2) * zoom;
  const mapY = (z: number) => MAP.y + MAP.size / 2 + (z - (top + bottom) / 2) * zoom;

  const paletteFor = paletteOf(track.scenery);
  // Mixed once for each theme.
  let theme: Theme | null = null;
  let veil: Color;
  let panel: Color;

  function drawMap(r: Renderer): void {
    const { theme } = r;
    r.rect(MAP.x, MAP.y, MAP.size, MAP.size, veil, { radius: 14 });
    const step = 5;
    for (let i = 0; i < track.count; i += step) {
      const j = Math.min(i + step, track.count) % track.count;
      r.line(mapX(track.x[i]), mapY(track.z[i]), mapX(track.x[j]), mapY(track.z[j]), 4, theme.borderStrong);
    }
    for (let i = karts.length - 1; i > 0; i--) r.circle(mapX(karts[i].x), mapY(karts[i].z), 2.6, theme.text);
    // The player is larger, with a ring.
    const x = mapX(karts[0].x);
    const y = mapY(karts[0].z);
    r.circle(x, y, 6.5, theme.raised);
    r.circle(x, y, 6.5, theme.accent, { stroke: 2 });
    r.circle(x, y, 3, theme.accent);
  }

  function drawPlace(r: Renderer): void {
    const { theme } = r;
    const kart = karts[0];
    r.rect(8, 8, 98, 62, veil, { radius: 14 });
    const rank = texts.rank(kart.rank);
    r.text(rank, 18, 29, 26, theme.text, { align: 'left', weight: 'bold' });
    r.text(texts.of(karts.length), 22 + r.measureText(rank, 26, { weight: 'bold' }), 32, 13, theme.textSecondary, { align: 'left' });
    r.text(texts.lap(lapOf(kart), LAPS), 18, 56, 14, theme.text, { align: 'left', weight: 'bold' });
  }

  function drawCountdown(r: Renderer): void {
    const { theme } = r;
    const go = race.phase === 'race';
    const value = go ? texts.go : String(Math.max(1, Math.ceil(-race.clock)));
    const width = go ? 150 : 84;
    r.rect((VIEW.width - width) / 2, 92, width, 76, panel, { radius: 24 });
    r.rect((VIEW.width - width) / 2, 92, width, 76, theme.accent, { radius: 24, stroke: 3 });
    r.text(value, VIEW.width / 2, 130, go ? 28 : 46, theme.text, { weight: 'bold' });
  }

  return {
    draw(r, pressed, cheer) {
      if (r.theme !== theme) {
        theme = r.theme;
        veil = withAlpha(theme.raised, 0.88);
        panel = withAlpha(theme.raised, 0.94);
      }
      if (race.phase !== 'podium' && race.phase !== 'over') {
        drawPlace(r);
        drawMap(r);
        if (race.phase === 'countdown' || (race.phase === 'race' && race.clock < 0.8)) drawCountdown(r);
      }
      // The ground of the track goes on under the buttons, down to the foot of the screen.
      r.rect(0, FIELD_HEIGHT, VIEW.width, VIEW.height - FIELD_HEIGHT, paletteFor(theme).ground[0]);
      if (isDriving(race)) drawPads(r, karts[0].bonus, texts, pressed);
      else drawResult(r, race, texts, cheer, panel);
    },
  };
}

/** False once the player has arrived: the kart rolls on by itself and the buttons go away. */
export const isDriving = (race: Race): boolean => race.phase === 'countdown' || race.phase === 'race';

function drawResult(r: Renderer, race: Race, texts: Texts, cheer: number, panel: Color): void {
  const { theme } = r;
  const middle = (FIELD_HEIGHT + VIEW.height) / 2;
  const { rank, finish } = race.karts[0];
  const text = cheer > 0 ? texts.hooray : finish === null && race.phase === 'arrival' ? texts.timeUp : texts.arrived(texts.rank(rank));
  const width = Math.min(VIEW.width - 16, r.measureText(text, 24, { weight: 'bold' }) + 40);
  r.rect((VIEW.width - width) / 2, middle - 24, width, 48, panel, { radius: 24 });
  r.text(text, VIEW.width / 2, middle, 24, theme.text, { weight: 'bold' });
}

function drawPads(r: Renderer, bonus: Bonus | null, texts: Texts, pressed: Readonly<Record<Pad, boolean>>): void {
  const { theme } = r;
  for (let i = 0; i < PADS.length; i++) {
    const pad = PADS[i];
    const { x, y, width, height } = BOXES[i];
    const down = pressed[pad];
    const full = pad === 'bonus' && bonus !== null;
    const top = down ? y + 3 : y;
    const face = down ? theme.inverse : full ? theme.accent : theme.raised;
    const ink = down ? theme.textInverse : full ? theme.accentText : theme.text;
    r.rect(x, y + 3, width, height - 3, theme.borderStrong, { radius: 14 });
    r.rect(x, top, width, height - 3, face, { radius: 14 });
    if (!full && !down) r.rect(x, top, width, height - 3, theme.borderStrong, { radius: 14, stroke: 1.5 });
    const cx = x + width / 2;
    const cy = top + (height - 3) / 2;
    if (pad === 'left' || pad === 'right') {
      const hand = pad === 'left' ? -1 : 1;
      r.line(cx - hand * 13, cy, cx + hand * 4, cy, 6, ink);
      r.poly([cx + hand * 18, cy, cx + hand * 2, cy - 14, cx + hand * 2, cy + 14], ink);
    } else if (pad === 'drift') {
      drawDrift(r, cx, cy - 9, ink);
      r.text(texts.drift, cx, cy + 20, 13, ink, { weight: 'bold' });
    } else {
      const paint = bonus ? ink : theme.textMuted;
      if (bonus) drawBonus(r, bonus, cx, cy - 9, paint, face);
      else drawLantern(r, cx, cy - 9, paint);
      r.text(bonus ? texts.bonuses[bonus][0] : texts.noBonus, cx, cy + 20, 13, bonus || down ? ink : theme.textSecondary, { weight: 'bold' });
    }
  }
}

/** Two curved tracks that leave a petal behind them. */
function drawDrift(r: Renderer, x: number, y: number, ink: Color): void {
  for (let shift = 0; shift <= 9; shift += 9) {
    r.line(x - 15 + shift, y + 12, x - 11 + shift, y, 3.5, ink);
    r.line(x - 11 + shift, y, x + 1 + shift, y - 10, 3.5, ink);
  }
  r.circle(x + 13, y + 7, 3.5, ink);
  r.circle(x + 7, y + 11, 3.5, ink);
  r.circle(x + 14, y + 14, 2.5, ink);
}

function drawLantern(r: Renderer, x: number, y: number, ink: Color): void {
  r.rect(x - 10, y - 9, 20, 20, ink, { radius: 7, stroke: 2.5 });
  r.line(x - 6, y - 12, x + 6, y - 12, 3, ink);
  r.line(x - 5, y + 14, x + 5, y + 14, 3, ink);
}

/** `ink` draws the shape and `hole` what lies inside it. */
function drawBonus(r: Renderer, bonus: Bonus, x: number, y: number, ink: Color, hole: Color): void {
  if (bonus === 'vent') {
    r.line(x - 7, y - 14, x - 7, y + 13, 3, ink);
    r.poly([x - 4, y - 13, x + 13, y + 1, x - 4, y + 6], ink);
    r.line(x + 2, y + 12, x + 15, y + 12, 2.5, ink);
    r.line(x + 9, y + 7, x + 18, y + 7, 2.5, ink);
  } else if (bonus === 'trampoline') {
    r.rect(x - 17, y + 2, 34, 6, ink, { radius: 3 });
    r.line(x - 12, y + 8, x - 14, y + 14, 3, ink);
    r.line(x + 12, y + 8, x + 14, y + 14, 3, ink);
    r.line(x, y - 3, x, y - 9, 3.5, ink);
    r.poly([x, y - 16, x - 7, y - 8, x + 7, y - 8], ink);
  } else if (bonus === 'carre') {
    r.rect(x - 12, y - 12, 24, 24, ink, { radius: 3 });
    r.rect(x - 7, y - 7, 14, 14, hole, { radius: 2 });
    r.circle(x, y, 3.5, ink);
  } else if (bonus === 'fanfare') {
    r.line(x - 15, y + 2, x + 4, y + 2, 4, ink);
    r.poly([x + 2, y + 1, x + 15, y - 8, x + 15, y + 12, x + 2, y + 5], ink);
    r.line(x - 7, y - 4, x - 7, y + 2, 3, ink);
    r.line(x, y - 4, x, y + 2, 3, ink);
    r.circle(x - 9, y - 11, 3, ink);
    r.line(x - 6.5, y - 11, x - 6.5, y - 17, 2, ink);
  } else {
    r.poly([x + 4, y - 16, x + 14, y - 3, x + 4, y + 9, x - 6, y - 3], ink);
    r.line(x + 4, y - 14, x + 4, y + 7, 1.5, hole);
    r.line(x - 4, y - 3, x + 12, y - 3, 1.5, hole);
    r.line(x + 4, y + 9, x - 4, y + 13, 2, ink);
    r.line(x - 4, y + 13, x - 12, y + 10, 2, ink);
  }
}
