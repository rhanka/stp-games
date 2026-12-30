/** Whom one raced last time: the best race, read from its trace and drawn as clear glass. In later.ts: a race begins without it. */
import { bake } from '../../gl3d/bake';
import type { Renderer3D } from '../../gl3d/types';
import { buildGhostMachine } from './kartMachines';
import { type Best, type Mark, MARK, MIDDLE, ZERO } from './memory';
import { SIZE, stand } from './show';
import type { Kart, KartId, PilotId } from './state';
import { read, type Track } from './track';

const bakeGhost = (batches: Parameters<typeof bake>[0]) => bake(batches, 0.32);

/** The best race of before: its machine as clear glass, without its driver. */
function createGhost(kart: KartId, pilot: PilotId): (r3: Renderer3D) => void {
  return (r3) => r3.still(`ghost-${kart}-${pilot}`, bakeGhost, (into) => buildGhostMachine(into, kart, pilot), 0, true);
}

/** Reads it back: one table, and at each frame the place between two marks. */
export function readTrace(text: string): (out: Mark, time: number) => boolean {
  const count = Math.floor(text.length / 3);
  const marks = new Float64Array(count * 3);
  let s = 0;
  for (let i = 0; i < count; i++) {
    s += text.charCodeAt(i * 3) - ZERO;
    marks[i * 3] = s / 10;
    marks[i * 3 + 1] = (text.charCodeAt(i * 3 + 1) - ZERO - MIDDLE) / 10;
    marks[i * 3 + 2] = (text.charCodeAt(i * 3 + 2) - ZERO) / 10;
  }
  return (out, time) => {
    const at = time / MARK;
    const i = Math.floor(at);
    if (i < 0 || i + 1 >= count) return false;
    const part = (k: number) => marks[i * 3 + k] + (marks[i * 3 + 3 + k] - marks[i * 3 + k]) * (at - i);
    out.s = part(0);
    out.d = part(1);
    out.y = part(2);
    return true;
  };
}

function drawGhost(r3: Renderer3D, track: Track, mark: { readonly s: number; readonly d: number; readonly y: number }, own: Kart, ghost: (r3: Renderer3D) => void): void {
  const gap = mark.s - own.s;
  if (gap < 1.5 || gap > 160) return;
  r3.push();
  stand(r3, track, mark.s, mark.d, mark.y);
  r3.rotateX(Math.atan(read(track.slope, mark.s)));
  r3.scale(SIZE);
  ghost(r3);
  r3.pop();
}


export function followGhost({ kart, pilot, trace }: Best, track: Track): (r3: Renderer3D, time: number, own: Kart) => void {
  const [replay, mark] = [readTrace(trace), { s: 0, d: 0, y: 0 }];
  const ghost = createGhost(kart, pilot);
  return (r3, time, own) => {
    if (replay(mark, time)) drawGhost(r3, track, mark, own, ghost);
  };
}
