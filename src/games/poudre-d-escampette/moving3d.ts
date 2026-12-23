/** What moves on the mountain, or can go away: gates, snowmen, chamois, the chairs of the lift, a balloon. Each kind is one model, drawn many times. */
import type { Renderer3D } from '../../gl3d/types';
import type { Eye } from './eye';
import type { Ride } from './rules';
import { cableAt, chamoisX, liftX, PIECE } from './slope';
import type { Hour } from './sky';
import { MODELS } from './works3d';

const nothing = () => {};
const put = (r3: Renderer3D, name: keyof typeof MODELS) => r3.still(name, MODELS[name], nothing);
/** Pieces in which they are seen. */
const SEEN = 4;
const CHAIRS = { apart: 17, pace: 3.2 };
const FLAME = [1, 0.52, 0.14, 0.75] as const;

/** `since`: seconds since the last gate, and whether it was passed. */
export function drawMoving(r3: Renderer3D, ride: Ride, eye: Eye, hour: Hour, clock: number, since: number, passed: boolean): void {
  const { slope, rider, gone, time } = ride;
  const here = Math.floor(rider.s / PIECE);
  // With less motion, only what the rules move goes on: the chamois cross, without a hop.
  const calm = r3.reducedMotion;
  if (calm) clock = 0;
  for (let k = Math.max(0, here - 1); k <= here + SEEN; k++) {
    const { gate, things, herd } = slope.piece(k);
    if (gate) for (const side of [-1, 1]) {
      const x = gate.x + side * gate.half;
      r3.push();
      r3.translate(x, slope.soil(x, gate.s), -gate.s);
      if (side < 0) r3.rotateY(Math.PI);
      // Passed, it nods; missed, it hangs its head.
      if (k === ride.door - 1) r3.rotateZ(passed ? calm ? 0 : Math.sin(since * 17) * 0.55 * Math.exp(-since * 2.6) : -0.5 * (calm ? 1 : Math.min(1, since * 4)));
      put(r3, k % 2 ? 'red' : 'blue');
      r3.pop();
    }
    for (let i = 0; i < things.length; i++) {
      const thing = things[i];
      if (thing.kind === 'torch') {
        const flicker = 1 + 0.16 * Math.sin(clock * 13 + thing.s * 3 + thing.x);
        if (-thing.s < eye.z - 2) r3.halo(thing.x, slope.soil(thing.x, thing.s) + 2.15, -thing.s, 2.4 * flicker, FLAME);
      }
      if (thing.kind !== 'snowman' || gone.has(thing)) continue;
      r3.push();
      r3.translate(thing.x, slope.soil(thing.x, thing.s) - 0.1, -thing.s);
      r3.rotateY(Math.PI + thing.tone - 0.5);
      r3.rotateZ(Math.sin(clock * 3 + thing.tone * 6) * 0.05);
      r3.scale(thing.size);
      put(r3, 'snowman');
      r3.pop();
    }
    for (let i = 0; i < herd.length; i++) {
      const one = herd[i];
      const x = chamoisX(one, time);
      const way = Math.cos(time * one.pace + one.turn);
      const hop = calm ? 0 : Math.abs(Math.sin(time * 5 + i));
      r3.push();
      r3.translate(x, slope.soil(x, one.s) + hop * 0.75, -one.s);
      if (way < 0) r3.rotateY(Math.PI);
      if (!calm) r3.rotateZ(Math.cos(time * 5 + i) * Math.sign(Math.sin(time * 5 + i)) * 0.3);
      put(r3, 'chamois');
      r3.pop();
    }
  }
  // The chairs go up, those who come down are empty of course: nobody takes a lift to come down.
  const shift = (clock * CHAIRS.pace) % CHAIRS.apart;
  const first = Math.floor((rider.s - 6) / CHAIRS.apart);
  for (let i = first; i < first + 9; i++) {
    const s = (i + 1) * CHAIRS.apart - shift;
    if (s < 0) continue;
    r3.push();
    r3.translate(liftX(slope, s) + 1.5, cableAt(slope, s), -s);
    r3.rotateY(Math.PI);
    r3.rotateX(Math.sin(clock * 1.3 + i * 2) * 0.06);
    put(r3, 'chair');
    r3.pop();
  }
  if (hour === 'storm') return;
  r3.push();
  r3.translate(eye.x * 0.6 - 78 + 6 * Math.sin(clock * 0.05), eye.y + 30 + 2 * Math.sin(clock * 0.4), eye.z - 215);
  put(r3, 'balloon');
  r3.pop();
}
