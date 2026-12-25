/** The machines of the music box in plain shapes. */
import type { Later } from './part';
import { INK } from './theme';
import { barOf, type ToyLevel } from './toy';
import { isBlade, isDamper, isDrum, isLid, isPin, isTray } from './music';

export const flat: Later['flat'] = (r, level, state, one, box, px, py, tile) => {
  const [x, y, w, h] = [box[0], box[1], box[2], box[3]];
  if (isDrum(one)) {
    const [cx, cy, radius] = [x + w / 2, y + h - one.dome, one.dome];
    r.circle(px(cx), py(cy), radius * tile, INK.brass);
    r.circle(px(cx), py(cy), (radius - 0.35) * tile, INK.panel);
    const turned = ((state.steps / 60) * -one.spin!) / radius;
    for (let i = 0; i < 24; i++) { const a = turned + (i * Math.PI) / 12; r.line(px(cx + Math.cos(a) * (radius - 0.5)), py(cy + Math.sin(a) * (radius - 0.5)), px(cx + Math.cos(a) * (radius - 1.6)), py(cy + Math.sin(a) * (radius - 1.6)), 0.12 * tile, INK.brass); }
    return true;
  }
  if (isPin(level, one)) {
    const [mx, my] = [x + w / 2, y + h / 2];
    const far = Math.hypot(mx - one.x, my - one.y);
    r.line(px(mx), py(my), px(one.x + ((mx - one.x) * (far - 2)) / far), py(one.y + ((my - one.y) * (far - 2)) / far), 0.24 * tile, INK.steel);
    r.rect(px(x), py(y + h), w * tile, h * tile, INK.stripe, { radius: 0.1 * tile });
    return true;
  }
  if (isBlade(one)) { // its bar, and as many marks as it throws high
    r.rect(px(x - 0.2), py(y - 0.1), (w + 0.4) * tile, 0.5 * tile, INK.brass);
    r.rect(px(x), py(y + h), w * tile, 0.24 * tile, INK.steel, { radius: 0.08 * tile });
    for (let i = 0; i < Math.round(one.bounce) - 1; i++) r.circle(px(x + 0.4 + i * 0.4), py(y - 0.35), 0.1 * tile, INK.eye);
    return true;
  }
  if (isDamper(one)) {
    r.rect(px(x + 0.1), py(y + h), (w - 0.2) * tile, h * tile, INK.body, { radius: 0.2 * tile });
    r.rect(px(x), py(y + 0.8), w * tile, 0.8 * tile, INK.danger, { radius: 0.3 * tile });
    return true;
  }
  if (isLid(one)) {
    r.rect(px(x), py(y + h), w * tile, h * tile, INK.body, { radius: 0.2 * tile });
    r.rect(px(x), py(y + 0.5), w * tile, 0.5 * tile, INK.danger);
    return true;
  }
  if (isTray(one)) {
    r.line(px(one.x), py(one.y - 1.2), px(x + w / 2), py(y + h / 2), 0.14 * tile, INK.iron);
    r.rect(px(x), py(y + h), w * tile, h * tile, INK.stripe, { radius: 0.15 * tile });
    return true;
  }
  return false;
};
/** The clocks of the silence: seven lights that fill during the music and go out during the silence. */
export const over: Later['over'] = (r, level, state, px, py, tile) => {
  const { hush } = level as ToyLevel;
  if (!hush) return;
  const [bar, music] = [barOf(hush, state.steps), hush.music / hush.every];
  const quiet = bar >= music;
  const left = quiet ? (1 - bar) / (1 - music) : bar / music;
  for (const [x, y] of hush.shown) {
    const swing = quiet ? 0 : 0.5 * Math.sin((bar / music) * Math.PI * 9);
    r.line(px(x), py(y), px(x + 2.4 * Math.sin(swing)), py(y + 2.4 * Math.cos(swing)), 0.14 * tile, INK.brass);
    for (let i = 0; i < 7; i++) { const a = Math.PI * (0.86 - (0.72 * i) / 6); const on = left * 7 > i; r.circle(px(x + Math.cos(a) * 1.9), py(y + 1.9 + Math.sin(a) * 2.2), (on ? 0.22 : 0.1) * tile, on ? (quiet ? INK.lamp : INK.belt) : INK.off); }
  }
};
