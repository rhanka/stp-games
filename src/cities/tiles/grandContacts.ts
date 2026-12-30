import type { Race } from '../../games/degringolade/state';
import { placeAt, type Track } from '../../games/degringolade/track';
import type { Renderer3D } from '../../gl3d/types';
import { GRAND_PLAYER } from './grandRace';

const SPARK_LIFE = 0.26;
const SPARKS = 7;
const MAX_BURSTS = 3;
export const sparkCost = { triangles: MAX_BURSTS * SPARKS * 12, drawCalls: 1 };

interface Burst { x: number; y: number; z: number; time: number; strength: number; player: boolean }

export class GrandContacts {
  private readonly touching = new Map<number, number>();
  private readonly bursts: Burst[] = [];
  private readonly position = { x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 };
  private audio?: AudioContext;
  readonly buffer: { time: number; gain: number; player: boolean }[] = [];

  listen() {
    try {
      this.audio ??= new AudioContext();
      void this.audio.resume().catch(() => {});
    } catch {
      // The effect is optional on devices with no available audio context.
    }
  }

  reset() {
    this.touching.clear();
    this.bursts.length = 0;
    this.buffer.length = 0;
  }

  dispose() {
    const audio = this.audio;
    this.audio = undefined;
    if (audio && audio.state !== 'closed') void audio.close().catch(() => {});
    this.reset();
  }

  touch(race: Race, track: Track, a: number, b: number, recording: boolean, playerSeat = GRAND_PLAYER) {
    const { time, karts } = race;
    const key = a * karts.length + b;
    const last = this.touching.get(key) ?? -Infinity;
    this.touching.set(key, time);
    if (time - last < 0.12) return;
    const [first, second] = [karts[a], karts[b]];
    const s = (first.s + second.s) / 2, d = (first.d + second.d) / 2;
    const separation = Math.hypot(karts[playerSeat].s - s, karts[playerSeat].d - d);
    if (separation > 55) return;
    const player = a === playerSeat || b === playerSeat;
    placeAt(this.position, track, s, d, (first.y + second.y) / 2 + 0.54);
    const { x, y, z } = this.position;
    const strength = Math.min(1, 0.24 + 0.075 * Math.hypot(first.vs - second.vs, first.vd - second.vd));
    this.bursts.push({ x, y, z, time, strength, player });
    if (this.bursts.length > MAX_BURSTS) {
      const distant = this.bursts.findIndex((burst) => !burst.player);
      this.bursts.splice(Math.max(0, distant), 1);
    }
    const gain = (0.07 + strength * 0.11) * (player ? 1 : 0.50 * Math.max(0, 1 - separation / 36) ** 2);
    if (gain < 0.001) return;
    if (recording) this.buffer.push({ time, gain, player });
    else if (this.audio?.state === 'running') contactSound(this.audio, this.audio.currentTime, gain);
  }

  draw(scene: Renderer3D, time: number) {
    for (const burst of this.bursts) {
      const age = time - burst.time;
      if (age >= SPARK_LIFE) continue;
      for (let i = 0; i < SPARKS; i++) {
        const yaw = burst.time * 17 + i * 2.4, speed = 3.8 + i * 0.65;
        const life = 1 - age / SPARK_LIFE;
        const length = (0.34 + burst.strength * 0.32) * life;
        const width = 0.018 + 0.036 * life;
        scene.push();
        scene.translate(burst.x + Math.sin(yaw) * speed * age, burst.y + age * (3.1 + i * 0.31 - 7 * age),
          burst.z + Math.cos(yaw) * speed * age);
        scene.rotateY(yaw);
        scene.rotateX(-0.22 - 0.09 * i);
        scene.glow(0.9 + life);
        scene.box(0, 0, 0, width, width, length, [1, 0.52 + life * 0.36, 0.14 + life * 0.35, 1], 0);
        scene.pop();
      }
    }
  }
}

export function contactSound(audio: BaseAudioContext, at: number, volume: number) {
  const hit = audio.createOscillator(), level = audio.createGain();
  hit.type = 'triangle';
  hit.frequency.setValueAtTime(660, at);
  hit.frequency.exponentialRampToValueAtTime(118, at + 0.056);
  level.gain.setValueAtTime(0.0001, at);
  level.gain.linearRampToValueAtTime(volume, at + 0.003);
  level.gain.exponentialRampToValueAtTime(0.0001, at + 0.087);
  hit.connect(level).connect(audio.destination);
  hit.start(at);
  hit.stop(at + 0.09);
}
