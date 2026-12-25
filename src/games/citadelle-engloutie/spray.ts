import type { Color } from '../../gl/types';
import { breath, intake, type Jet, RADIUS } from './breath';
import { INK } from './theme';

/** The cut in the wall and its wet counterpart are behind her. The warning and the stream cross the front of the path. */
type Stroke = (x: number, y: number, end: number, top: number, width: number, color: Color) => void;
type Bubble = (x: number, y: number, radius: number) => void;
export const LIGHT = 1.2;

export function vents(jets: readonly Jet[], back: Stroke): void {
  for (const jet of jets) {
    const { mouth, fan, y } = jet;
    const sign = Math.sign(fan - mouth);
    back(mouth, intake(jet), mouth, y + 0.36, 0.42, INK.bronze);
    back(mouth, intake(jet) + 0.06, mouth, y + 0.24, 0.23, INK.outline);
    for (const side of [-1, 0, 1]) {
      back(fan - sign * 0.45, y + side * 0.12, fan, y + side * 0.48, 0.1, INK.ledgeWet);
    }
  }
}

export function spray(jets: readonly Jet[], steps: number, sea: number, time: number, front: Stroke, bubble: Bubble): void {
  for (const jet of jets) {
    const { mouth, fan, y } = jet;
    const sign = Math.sign(fan - mouth);
    const phase = breath(steps, sea, jet);
    if (phase === 'bubbles') {
      for (let i = 0; i < 4; i++) {
        const rise = (time * 1.6 + i / 4) % 1;
        bubble(mouth + sign * (0.28 + i * 0.46), y + rise * 0.48, 0.13 + 0.03 * rise);
      }
    } else if (phase === 'blow') {
      front(mouth, y, fan, y, RADIUS * 2 + 0.18, INK.outline);
      front(mouth, y, fan, y, RADIUS * 2, INK.jet);
      for (let i = 0; i < 3; i++) {
        const x = mouth + sign * (Math.abs(fan - mouth) - 0.55) * ((time * 2 + i / 3) % 1);
        front(x, y, x + sign * 0.55, y, 0.08, INK.waterDeep);
      }
    }
  }
}
