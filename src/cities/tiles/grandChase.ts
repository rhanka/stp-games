import type { Kart } from '../../games/degringolade/state';
import { placeAt, type Track } from '../../games/degringolade/track';
import { GRAND_PLAYER } from './grandRace';
import { OPERA_VIEW_TARGET } from './opera';

export const CHASE_BACK = 6.8;
export const CHASE_UP = 2.5;
const MAX_LIFT = 1.65;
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
  const amount = square ? smooth((station - 317) / 25) * smooth((513 - station) / 34)
    : Number(station >= 775 && station < 922);
  const height = chase.player.y + CHASE_UP + chase.lift;
  const aimedPitch = pitch + Math.atan2(chase.lift, CHASE_BACK + 9) * 180 / Math.PI;
  if (amount === 0) return { x: chase.x, z: chase.z, yaw: chase.yaw, pitch: aimedPitch, fov, height };
  const [targetX, , targetZ] = OPERA_VIEW_TARGET;
  const { x, z } = chase.player;
  // Hold the wider view across the mouth of Capucines as the kart crosses it.
  const dollyX = square ? Math.max(12, 23 + (x - 23) * 0.48) : -2 + (x + 15) * 0.10;
  const camZ = square ? Math.min(-283, z + 8.0) : -305 + (z + 349) * 0.15;
  const aimed = Math.atan2(dollyX - targetX, camZ - targetZ);
  const yaw = chase.yaw + Math.atan2(Math.sin(aimed - chase.yaw), Math.cos(aimed - chase.yaw)) * amount;
  return {
    x: chase.x + (dollyX - chase.x) * amount,
    z: chase.z + (camZ - chase.z) * amount,
    yaw, pitch: aimedPitch * (1 - amount) - (square ? 2 : 2.5) * amount,
    fov: fov + (square ? 10 : 29) * amount,
    height: height + (square ? 1.15 : 7.2) * amount,
  };
}

export function raceVerticalFov(vertical: number, aspect: number) {
  if (!(aspect > 0) || !Number.isFinite(aspect)) return vertical;
  return Math.max(vertical, 2 * Math.atan(Math.tan(MIN_HORIZONTAL_FOV / 2) / aspect));
}

export class GrandChase {
  readonly player = place();
  private readonly ahead = place();
  private readonly rival = place();
  lift = 0;
  x = 0;
  z = 0;
  yaw = 0;

  follow(track: Track, karts: readonly Kart[], dt: number, playerSeat = GRAND_PLAYER) {
    const me = karts[playerSeat];
    placeAt(this.player, track, me.s, me.d, me.y);
    placeAt(this.ahead, track, me.s + 5 + me.vs * 0.18, me.d * 0.88);
    const target = Math.atan2(this.player.x - this.ahead.x, this.player.z - this.ahead.z);
    const difference = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
    this.yaw += difference * (1 - Math.exp(-dt * 8));
    const backX = Math.sin(this.yaw), backZ = Math.cos(this.yaw);
    this.x = this.player.x + CHASE_BACK * backX;
    this.z = this.player.z + CHASE_BACK * backZ;
    let lift = 0;
    for (let seat = 0; seat < karts.length; seat++) {
      if (seat === playerSeat) continue;
      const kart = karts[seat];
      placeAt(this.rival, track, kart.s, kart.d, kart.y);
      const dx = this.rival.x - this.player.x, dz = this.rival.z - this.player.z;
      const along = dx * backX + dz * backZ;
      const across = Math.abs(dx * backZ - dz * backX);
      if (along <= 0.5 || along >= CHASE_BACK + 2.2 || across >= 2.25) continue;
      const sightY = this.player.y + 0.8 + along * (CHASE_UP - 0.8) / CHASE_BACK;
      const overlap = smooth((along - 0.5) / 1.35) * smooth((CHASE_BACK + 2.2 - along) / 2.2) * smooth((2.25 - across) / 1.1);
      const clear = Math.min(MAX_LIFT, Math.max(0.85 * smooth((along - 2) / 2), (this.rival.y + 1.92 - sightY) * CHASE_BACK / along));
      lift = Math.max(lift, overlap * clear);
    }
    this.lift += (lift - this.lift) * (1 - Math.exp(-dt * (lift > this.lift ? 9 : 4)));
  }
}
