import { drawRaceMachine, slideMotion, type Action } from '../../games/degringolade/kartMachines';
import { KARTS, LEVELS, stageOf, type Kart, type Race } from '../../games/degringolade/state';
import { placeAt, read, type Track } from '../../games/degringolade/track';
import type { Renderer3D } from '../../gl3d/types';
import type { TileScene } from './renderer';

export function drawPilotKart(scene: Renderer3D, kart: Pick<Kart, 'kart' | 'pilot'>, light: boolean) {
  drawRaceMachine(scene, kart.kart, kart.pilot, { action: 'rest', age: 0, clock: 0, speed: 0, stage: 0, charge: 0,
    steer: 0, calm: scene.reducedMotion }, { spin: 0, steer: 0, bounce: () => 0 }, light);
}

export function drawGrid(scene: TileScene, track: Track, { karts, time, level }: Race, spins: readonly number[], veils?: ReadonlyMap<number, number>,
  solo?: number) {
  const p = { x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 };
  for (const [i, kart] of karts.entries()) {
    if (solo !== undefined && i !== solo) continue;
    scene.kartOpacity = veils?.get(i) ?? 1;
    placeAt(p, track, kart.s, kart.d, kart.y);
    const steer = Math.max(-0.42, Math.min(0.42, 13 * (kart.curve - read(track.bend, kart.s))));
    const yaw = Math.atan2(-p.wayX, -p.wayZ) - Math.atan2(kart.vd, Math.max(5, kart.vs)) - kart.slide * 0.32;
    scene.push();
    scene.translate(p.x, p.y, p.z);
    scene.rotateY(yaw);
    scene.shadow(0, 0.008, 0, 2.34, 3.25);
    const stage = kart.slide ? stageOf(kart.charge) : 0;
    const action: Action = kart.stun ? 'hit' : kart.air ? 'jump' : kart.boost ? 'boost'
      : kart.slide ? (stage ? `slide ${stage}` : 'slide') : kart.vs > 1 ? 'speed' : 'rest';
    const speed = Math.min(1.5, kart.vs / (LEVELS[level].top * KARTS[kart.kart].top));
    const clock = Math.max(0, time);
    const age = action === 'boost' ? Math.max(0, 0.5 - kart.boost) : 0.2;
    drawRaceMachine(scene, kart.kart, kart.pilot, { action, age, clock, speed, stage,
      ...slideMotion(action, stage, age, kart.slide, false), calm: false, drum: spins[i] },
    { spin: spins[i], steer: -steer, bounce: () => 0 }, true);
    scene.pop();
  }
  scene.kartOpacity = 1;
}
