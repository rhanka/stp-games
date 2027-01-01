import type { Circuit, Line } from '../../track';
import { hex } from '../../solid';

/** Per-round only. Never use a saved ghost to time a new route. */
export function dial({ x, z, length }: Line): NonNullable<Circuit['streets']>['hud'] {
  const west = Math.min(...x), north = Math.min(...z);
  const scale = 67 / Math.max(Math.max(...x) - west, Math.max(...z) - north);
  const ax = x.map(v => 40 + (v - (west + Math.max(...x)) / 2) * scale);
  const az = z.map(v => 40 + (v - (north + Math.max(...z)) / 2) * scale);
  const white = hex(0xfff9ee), gold = hex(0xffc53d), blue = hex(0x93d7ee), ink = hex(0x122039, 0.76);
  return (r, free, race, seat, splits) => {
    const l = free.x + free.width - 90, t = free.y + 66;
    const kart = race.karts[seat];
    const time = kart.finish ?? Math.max(0, race.time);
    const lap = time - (splits.at(-1) ?? 0);
    r.rect(l, t, 80, 100, ink, { radius: 11 });
    for (let i = 0; i < length; i += 10) {
      const j = (i + 10) % length;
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
    r.text(Math.floor(elapsed / 60) + ':' + (elapsed % 60).toFixed(2).padStart(5, '0'), l + 40, t + 87, 14, white, { align: 'center', weight: 'label' });
  };
}
