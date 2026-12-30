import type { Kart } from '../../games/degringolade/state';
import { placeAt, type Track } from '../../games/degringolade/track';
import { GRAND_PLAYER } from './grandRace';
import { OPERA_VIEW_TARGET } from './opera';

export const CHASE_BACK = 6.8;
export const CHASE_UP = 2.5;
export const KART_OPACITY_FLOOR = 0.28;
const FADE_TIME = 0.2;
const MIN_HORIZONTAL_FOV = 39 * Math.PI / 180;
const place = () => ({ x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 });
const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

// Capucines opens across the square. Auber opens again on the way to Halévy.
// Turn the chase camera through those openings while the IGN blocks stay put.
export function garnierView(station: number, chase: GrandChase, pitch: number, fov: number) {
  const square = station < 600;
  // A cut keeps the Auber camera clear of the block between the approach
  // and the street opening.
  const amount = square ? smooth((station - 317) / 25) * smooth((489 - station) / 26)
    : Number(station >= 775 && station < 922);
  const height = chase.player.y + CHASE_UP;
  if (amount === 0) return { x: chase.x, z: chase.z, yaw: chase.yaw, pitch, fov, height };
  const [targetX, , targetZ] = OPERA_VIEW_TARGET;
  const { x, z } = chase.player;
  // Hold the wider view across the mouth of Capucines as the kart crosses it.
  const dollyX = square ? 23 + (x - 23) * 0.48 : -2 + (x + 15) * 0.10;
  const camZ = square ? Math.min(-278, z + 8.0) : -305 + (z + 349) * 0.15;
  const aimed = Math.atan2(dollyX - targetX, camZ - targetZ);
  const yaw = chase.yaw + Math.atan2(Math.sin(aimed - chase.yaw), Math.cos(aimed - chase.yaw)) * amount;
  return {
    x: chase.x + (dollyX - chase.x) * amount,
    z: chase.z + (camZ - chase.z) * amount,
    yaw, pitch: pitch * (1 - amount) - (square ? 2 : 2.5) * amount,
    fov: fov + (square ? 10 : 29) * amount,
    height: height + (square ? 0.55 : 7.2) * amount,
  };
}

export function raceVerticalFov(vertical: number, aspect: number) {
  return Math.max(vertical, 2 * Math.atan(Math.tan(MIN_HORIZONTAL_FOV / 2) / aspect));
}

export class GrandChase {
  readonly player = place();
  private readonly ahead = place();
  private readonly rival = place();
  readonly veils = new Map<number, number>();
  x = 0;
  z = 0;
  yaw = 0;

  follow(track: Track, karts: readonly Kart[], dt: number) {
    const me = karts[GRAND_PLAYER];
    placeAt(this.player, track, me.s, me.d, me.y);
    placeAt(this.ahead, track, me.s + 5 + me.vs * 0.18, me.d * 0.88);
    const target = Math.atan2(this.player.x - this.ahead.x, this.player.z - this.ahead.z);
    const difference = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
    this.yaw += difference * (1 - Math.exp(-dt * 8));
    const backX = Math.sin(this.yaw), backZ = Math.cos(this.yaw);
    this.x = this.player.x + CHASE_BACK * backX;
    this.z = this.player.z + CHASE_BACK * backZ;
    for (const [seat, kart] of karts.entries()) {
      if (seat === GRAND_PLAYER) continue;
      placeAt(this.rival, track, kart.s, kart.d, kart.y);
      const dx = this.rival.x - this.player.x, dz = this.rival.z - this.player.z;
      const along = dx * backX + dz * backZ;
      const across = Math.abs(dx * backZ - dz * backX);
      const sightY = this.player.y + 0.68 + along * (CHASE_UP - 0.68) / CHASE_BACK;
      const before = this.veils.get(seat) ?? 1;
      const projectedHalfWidth = 1.02 + 0.39 * (1 - along / CHASE_BACK);
      const blocks = along > 0.62 && along < CHASE_BACK && across < projectedHalfWidth &&
        sightY - this.rival.y < 1.59 && sightY - this.rival.y > 0.18;
      const change = dt * (1 - KART_OPACITY_FLOOR) / FADE_TIME;
      const opacity = blocks ? Math.max(KART_OPACITY_FLOOR, before - change) : Math.min(1, before + change);
      if (opacity < 1) this.veils.set(seat, opacity);
      else this.veils.delete(seat);
    }
  }
}
