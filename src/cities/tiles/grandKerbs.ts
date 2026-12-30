import { clamp } from '../../games/degringolade/maths';
import { read, sideAt, type Track } from '../../games/degringolade/track';

const BODY = 1.25;
const ROUGH = BODY + 0.2;

export function surveyedKerbs(left: Float64Array, right: Float64Array) {
  const kerb = (s: number, side: number) => read(side < 0 ? left : right, s);
  return { kerb, pickupAcross: (s: number, across: number, inset: number) => across * Math.max(0, kerb(s, across) - inset) };
}

export function edgeAt(track: Track, s: number, side: number): number {
  return track.circuit.kerb?.(s, side) ?? read(track.half, s);
}

/** How far a kart overlaps either rough strip on a surveyed road. Positive means rough ground. */
export function kerbRoughDepth(track: Track, s: number, d: number): number {
  return Math.max(ROUGH - sideAt(track, s, -1) - d, d - sideAt(track, s, 1) + ROUGH);
}

export function insideKerbs(track: Track, s: number, d: number): number {
  const low = BODY - sideAt(track, s, -1), high = sideAt(track, s, 1) - BODY;
  return low <= high ? clamp(d, low, high) : (low + high) / 2;
}

/** Draw and collect a box in the same lane, with room for it to spin inside the kerb. */
export function boxAcross(track: Track, s: number, lane: number): number {
  const width = edgeAt(track, s, lane);
  return Math.sign(lane) * Math.min(Math.abs(lane) * width, Math.max(0, width - 0.8));
}
