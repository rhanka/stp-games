/** What lasts in a race, from the seat of the player: the motor, the tyres and the wind, told at each step. It only reads the race. */
import type { GameContext } from '../../core/contract';
import { type Kart, KARTS, LEVELS, type Level, stageOf } from './state';

export function createHum(hold: NonNullable<GameContext['hold']>, level: Level, kart: Kart) {
  // A light machine has a high voice.
  const voice = (180 / KARTS[kart.kart].mass) ** 0.6;
  let known = 0;
  /** `revs`: a finger is down before the start. `rush`: how far the eye is in a boost. */
  return (revs: boolean, rush: number, dt: number) => {
    const speed = Math.max(revs ? 0.4 : 0, kart.vs / LEVELS[level].top);
    // It is heard when it pulls. At a steady speed, it goes back behind the music.
    known += (speed - known) * (1 - Math.exp(-dt / 1.2));
    hold('motor', 0.4 + Math.min(0.6, Math.max(0, speed - known) * 3), voice * (0.7 + 0.9 * speed));
    hold('tyres', kart.slide !== 0 && !kart.air ? 0.5 + 0.5 * kart.deep : 0, 0.9 + 0.08 * stageOf(kart.charge));
    hold('wind', rush, 0.8 + 0.5 * rush);
  };
}
