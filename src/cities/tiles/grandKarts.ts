import { drawMachine, drawWheel, WHEELS } from '../../games/degringolade/karts3d';
import type { Kart } from '../../games/degringolade/state';
import { placeAt, read, type Track } from '../../games/degringolade/track';
import type { Renderer3D } from '../../gl3d/types';
import type { TileScene } from './renderer';

export function drawPilotKart(scene: Renderer3D, kart: Pick<Kart, 'kart' | 'pilot'>, light: boolean, spin = 0, steer = 0) {
  drawMachine(scene, kart.kart, kart.pilot);
  for (const { x, z, r, wide } of WHEELS) {
    scene.push();
    scene.translate(x, r, z);
    if (z < 0) scene.rotateY(steer);
    scene.rotateX(spin);
    scene.scale(wide, r, r);
    drawWheel(scene, light);
    scene.pop();
  }
}

export function drawGrid(scene: TileScene, track: Track, karts: readonly Kart[], spins: readonly number[], veils?: ReadonlyMap<number, number>,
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
    drawPilotKart(scene, kart, true, spins[i], -steer);
    scene.pop();
  }
  scene.kartOpacity = 1;
}
