import type { Race } from '../../games/degringolade/state';
import { placeAt, type Track } from '../../games/degringolade/track';
import type { Renderer3D } from '../../gl3d/types';
import { GRAND_PLAYER } from './grandRace';

const SPARK_LIFE = 0.19;
const SPARKS = 4;
const MAX_BURSTS = 3;
export const sparkCost = { triangles: MAX_BURSTS * SPARKS * 12, drawCalls: 1 };

interface Burst { x: number; y: number; z: number; time: number; strength: number }

export class GrandContacts {
  private readonly touching = new Map<number, number>();
  private readonly bursts: Burst[] = [];
  private readonly position = { x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 };
  private audio?: AudioContext;
  readonly buffer: { time: number; gain: number }[] = [];

  listen() {
    this.audio ??= new AudioContext();
    void this.audio.resume().catch(() => {});
  }

  reset() {
    this.touching.clear();
    this.bursts.length = 0;
    this.buffer.length = 0;
  }

  touch(race: Race, track: Track, a: number, b: number, recording: boolean) {
    const { time, karts } = race;
    const key = a * karts.length + b;
    const last = this.touching.get(key) ?? -Infinity;
    this.touching.set(key, time);
    if (time - last < 0.12) return;
    const [first, second] = [karts[a], karts[b]];
    const s = (first.s + second.s) / 2, d = (first.d + second.d) / 2;
    const separation = Math.hypot(karts[GRAND_PLAYER].s - s, karts[GRAND_PLAYER].d - d);
    if (separation > 55) return;
    placeAt(this.position, track, s, d, (first.y + second.y) / 2 + 0.32);
    const { x, y, z } = this.position;
    const strength = Math.min(1, 0.24 + 0.075 * Math.hypot(first.vs - second.vs, first.vd - second.vd));
    this.bursts.push({ x, y, z, time, strength });
    if (this.bursts.length > MAX_BURSTS) this.bursts.shift();
    const gain = (0.025 + strength * 0.042) * Math.max(0, 1 - separation / 38) ** 2;
    if (gain < 0.001) return;
    if (recording) this.buffer.push({ time, gain });
    else if (this.audio?.state === 'running') contactSound(this.audio, this.audio.currentTime, gain);
  }

  draw(scene: Renderer3D, time: number) {
    for (const burst of this.bursts) {
      const age = time - burst.time;
      if (age >= SPARK_LIFE) continue;
      for (let i = 0; i < SPARKS; i++) {
        const yaw = burst.time * 17 + i * 2.4, speed = 2.3 + i * 0.55;
        const length = (0.26 + burst.strength * 0.18) * (1 - age / SPARK_LIFE);
        scene.push();
        scene.translate(burst.x + Math.sin(yaw) * speed * age, burst.y + age * (1.9 + i * 0.38 - 7 * age),
          burst.z + Math.cos(yaw) * speed * age);
        scene.rotateY(yaw);
        scene.glow(1.1);
        scene.box(0, 0, 0, 0.036, 0.037, length, [1, 0.61, 0.21, 1], 0);
        scene.pop();
      }
    }
  }
}

export function contactSound(audio: BaseAudioContext, at: number, volume: number) {
  const hit = audio.createOscillator(), level = audio.createGain();
  hit.type = 'triangle';
  hit.frequency.setValueAtTime(490, at);
  hit.frequency.exponentialRampToValueAtTime(104, at + 0.052);
  level.gain.setValueAtTime(0.0001, at);
  level.gain.linearRampToValueAtTime(volume, at + 0.004);
  level.gain.exponentialRampToValueAtTime(0.0001, at + 0.087);
  hit.connect(level).connect(audio.destination);
  hit.start(at);
  hit.stop(at + 0.09);
}
