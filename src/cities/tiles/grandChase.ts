import type { Kart } from '../../games/degringolade/state';
import { placeAt, type Track } from '../../games/degringolade/track';
import { GRAND_PLAYER } from './grandRace';

export const CHASE_BACK = 6.8;
export const CHASE_UP = 2.5;
const place = () => ({ x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 });

export class GrandChase {
  readonly player = place();
  private readonly ahead = place();
  private readonly rival = place();
  readonly cuts = new Set<number>();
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
      const sightY = this.player.y + 0.66 + along * (CHASE_UP - 0.66) / CHASE_BACK;
      const margin = this.cuts.has(seat) ? 0.24 : 0;
      // Include the body corners and driver above the chassis. A wider exit
      // margin keeps a rival from flickering at the edge of the sightline.
      if (along > 0.5 - margin && along < CHASE_BACK + 0.5 && across < 1.65 + margin &&
          sightY - this.rival.y < 1.88 + margin && sightY - this.rival.y > 0.12) this.cuts.add(seat);
      else this.cuts.delete(seat);
    }
  }
}
