import { language } from '../../../../core/i18n';
import type { Renderer } from '../../../../gl/types';
import type { Area } from '../../../../gl3d/types';
import type { Race } from '../../state';
import type { Circuit, Line } from '../../track';
import { ETOILE } from '../../preview';
import { texts } from '../../texts';
import { hex } from '../../solid';

/** Per-round only. Never use a saved ghost to time a new route. */
export function dial({ x, z, length }: Line, turns: NonNullable<Circuit['streets']>['turns'], race: Race, seat: number, splits: number[]) {
  const etoile = race.circuit === ETOILE;
  const french = etoile && language === 'fr';
  const west = Math.min(...x), north = Math.min(...z);
  const east = Math.max(...x), south = Math.max(...z);
  const scale = 67 / Math.max(east - west, south - north);
  const ax = x.map(v => 40 + (v - (west + east) / 2) * scale);
  const az = z.map(v => 40 + (v - (north + south) / 2) * scale);
  // Project once. On the 67 px map, join straight stretches only if every
  // metre stays within a fifth of a pixel of the chord. Dots keep metre precision.
  const route = [0];
  function span(a: number, b: number) {
    const dx = ax[b % length] - ax[a], dz = az[b % length] - az[a];
    for (let i = a + 1; i < b; i++) {
      const t = (i - a) / (b - a);
      if (Math.hypot(ax[a] + t * dx - ax[i], az[a] + t * dz - az[i]) <= .2) continue;
      const mid = Math.floor((a + b) / 2);
      span(a, mid);
      span(mid, b);
      return;
    }
    route.push(b % length);
  }
  if (etoile) span(0, length);
  else {
    for (let i = 10; i < length; i += 10) route.push(i);
    route.push(0);
  }
  const white = hex(0xfff9ee), gold = hex(0xffc53d), blue = hex(0x93d7ee), ink = hex(0x122039, 0.76);
  return (r: Renderer, free: Area) => {
    const l = free.x + free.width - 90, t = free.y + 66;
    const kart = race.karts[seat];
    const time = kart.finish ?? Math.max(0, race.time);
    const lap = time - (splits.at(-1) ?? 0);
    r.rect(l, t, 80, 100, ink, { radius: 11 });
    for (let k = 1; k < route.length; k++) {
      const i = route[k - 1], j = route[k];
      r.line(l + ax[i], t + az[i], l + ax[j], t + az[j], 2, white);
    }
    const dot = (s: number, mine: boolean) => {
      const i = (Math.round(s) + length) % length;
      r.circle(l + ax[i], t + az[i], mine ? 4 : 2.3, mine ? gold : blue);
    };
    for (const k of race.karts) dot(k.s, false);
    dot(kart.s, true);
    const last = splits.length - 1;
    const elapsed = last >= 0 && (kart.finish || lap < 4) ? splits[last] - (splits[last - 1] ?? 0) : lap;
    const ticks = Math.round(elapsed * 100);
    const seconds = (ticks % 6000 / 100).toFixed(2).padStart(5, '0');
    const stopwatch = Math.floor(ticks / 6000) + (french ? ' : ' + seconds.replace('.', ',') : ':' + seconds);
    r.text(stopwatch, l + 40, t + 87, 14, white, { align: 'center', weight: 'label' });
    if (kart.finish !== null) return;
    for (const [s, side, street] of turns) {
      const ahead = (s - kart.s % length + length) % length;
      if (ahead > 76) continue;
      const name = etoile ? texts.streets.directions[street] ?? street : street;
      const text = r.measureText(name, 13) || 1, w = Math.min(156, text);
      const x = l + 52 - w, y = t + 118;
      r.rect(x - 16, y - 13, w + 44, 26, ink, { radius: 9 });
      const colour = ahead < 30 ? gold : white;
      r.line(x - side * 7, y, x + side * 7, y, 3, colour);
      for (const d of [-6, 6]) r.line(x, y + d, x + side * 7, y, 3, colour);
      r.text(name, x + 16, y, 13 * w / text, white, { align: 'left' });
      break;
    }
  };
}
