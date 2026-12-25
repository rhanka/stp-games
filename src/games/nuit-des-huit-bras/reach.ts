/** The shape of an arm now, the same for both views and for what it hits. */
import { type ArmState, shareOf } from './arms';
import { heightOn, type Place } from './place';

/** Points of an arm from its root to its tip: x, y (down), z (to the player), radius. */
export const JOINTS = 30;
export const createReach = (): Float32Array => new Float32Array(JOINTS * 4);

/** Middle and radius of the tower, then how far its axis is behind the ledges. */
export const girth = ({ screen: { id } }: Place): readonly [middle: number, radius: number, back: number] => (id === 'crane' ? [5.4, 4, -5.15] : id === 'scaffold' ? [8, 5, -6.15] : [8, 8.4, -9.55]);

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const ease = (t: number) => t * t * (3 - 2 * t);

/** Where the tip of a sweep is along its ledge. */
export function sweepAt(state: ArmState): number {
  const { from, columns: [first, last] } = state.arm;
  const share = state.phase === 'act' ? shareOf(state) : 0;
  const [left, right] = [first - 0.4, last + 1.4];
  return from === 'right' ? right + (left - right) * share : left + (right - left) * share;
}

const height = ({ ledges }: Place, row: number, x: number) => {
  let best = row;
  for (const ledge of ledges) if (Math.abs(ledge.row - row) <= 1 && x >= ledge.left && x <= ledge.right && Math.abs(heightOn(ledge, x) - row) <= 1.01) best = heightOn(ledge, x);
  return best;
};
export const floorUnder = height;

/** Writes the arm, and says whether it is seen. `clock` only makes it quiver. */
export function reachOf(out: Float32Array, place: Place, state: ArmState, clock: number): boolean {
  const { arm, phase } = state;
  if (phase === 'away' || (phase === 'gone' && shareOf(state) >= 1)) return false;
  const share = shareOf(state);
  const { from, columns: [first, last], row } = arm;
  const middle = (first + last + 1) / 2;
  const side = from === 'left' ? -1 : 1;
  const [axis, wide, back] = girth(place);
  /** From behind the tower, round its side, to a point in front: how it comes in. `s` from 0 to 1. */
  const round = (s: number, x: number, y: number, z: number) => {
    const [a, b, c] = [(1 - s) ** 2, 2 * s * (1 - s), s * s];
    const turn = axis + side * (wide + 2.4);
    return [a * (axis + side * wide * 0.8) + b * (side > 0 ? Math.max(turn, x + 2) : Math.min(turn, x - 2)) + c * x, a * (y - 2) + b * (y - 0.2) + c * y, a * back + b * -3 + c * z] as const;
  };
  /** During its sign only a part of it has come round the tower. */
  const grown = phase === 'sign' ? 0.3 + 0.35 * ease(clamp(state.time)) : phase === 'act' ? 0.65 + 0.35 * ease(clamp(state.time / 0.35)) : 1 - 0.9 * ease(share);
  /** How far it has come: a tip that shows during the sign, then all of it. */
  const come = phase === 'sign' ? 0.22 + 0.06 * Math.sin(clock * 17) : phase === 'act' ? 0.3 + 0.7 * ease(clamp(state.time / 0.35)) : 1 - ease(share);
  const put = (i: number, x: number, y: number, z: number, radius: number) => out.set([x, y, z, radius], i * 4);
  const ladder = arm.kind === 'wind' ? place.ladders.find((one) => one.column === first && one.row === row) : undefined;
  for (let i = 0; i < JOINTS; i++) {
    const t = i / (JOINTS - 1);
    // Thin at its tip, with a slow breath that runs along it.
    const thick = (0.5 * (1 - t) ** 0.8 + 0.09) * (1 + 0.07 * Math.sin(clock * 1.7 - t * 9) + 0.05 * Math.sin(t * 23));
    const wave = Math.sin(clock * 2.1 + t * 11) * 0.17;
    if (arm.kind === 'sweep') {
      // It lies behind the ledge, and only its tip comes over it.
      const tip = phase === 'sign' ? (from === 'left' ? first - 0.2 : from === 'right' ? last + 1.2 : middle) : sweepAt(state);
      const floor = height(place, row, clamp(tip, first, last + 1));
      const curl = clamp((t - 0.62) / 0.38);
      const [x, y, z] = from === 'window' ? [middle + (tip - middle) * clamp(t / 0.72) + Math.sin(t * 5) * 0.35, floor + 0.5 - 3 * (1 - t), -1.7 + t * 0.4] : round(clamp(t / 0.72) * grown, tip, floor + 0.5, -1.3);
      put(i, x + Math.sin(curl * 4) * 0.25, y - 0.95 * Math.sin(curl * Math.PI * 0.72) * (0.55 + 0.45 * come) + wave * (1 - curl), z + curl * 1.7 * come, thick);
    } else if (ladder) {
      const around = clamp((t - 0.35) / 0.65) * come;
      const turn = around * Math.PI * 5;
      const near = clamp(t / 0.35);
      const y = ladder.bottom - 0.4 - around * (ladder.bottom - ladder.top - 1);
      const [x, at, z] = from === 'window' ? [ladder.x + 1.4 * (1 - near), y, -1.5 + near * 1.9] : round(near * grown, ladder.x, y, 0.4);
      put(i, x + Math.sin(turn) * 0.5 * near, at + wave * (1 - near), z + (Math.cos(turn) * 0.42 - 0.1) * near, thick * 0.86);
    } else {
      // From under the gangway, over its right end, which it pulls.
      const over = clamp((t - 0.4) / 0.6) * come;
      const x = middle + (last + 0.7 - middle) * clamp(t / 0.4) - over * 1.6;
      put(i, x, row + 2.4 - 2 * clamp(t / 0.4) * come - Math.sin(over * Math.PI) * 0.7 + wave, -1.7 + clamp(t / 0.4) * 1.2 + over * 1, thick);
    }
  }
  if (phase === 'sign') for (let i = 6; i < JOINTS; i++) out[i * 4 + 1] += Math.sin(clock * 41 + i * 1.3) * 0.07;
  // The tip of a sweep rolls up, and unrolls to feel its way.
  if (arm.kind === 'sweep') {
    const pivot = Math.floor(JOINTS * 0.74);
    const [px, py] = [out[pivot * 4], out[pivot * 4 + 1]];
    const turn = (from === 'right' ? 1 : -1) * ((from === 'window' ? 1.1 : 1.9) + 0.7 * Math.sin(clock * 2.6));
    for (let i = pivot + 1; i < JOINTS; i++) {
      const angle = turn * ((i - pivot) / (JOINTS - 1 - pivot)) ** 1.6;
      const [dx, dy, cos, sin] = [out[i * 4] - px, out[i * 4 + 1] - py, Math.cos(angle), Math.sin(angle)];
      out[i * 4] = px + dx * cos - dy * sin;
      out[i * 4 + 1] = py + dx * sin + dy * cos;
    }
  }
  return true;
}
