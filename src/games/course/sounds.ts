/** What is heard of a race: the kart of the player only, until it arrives. */
import type { GameContext, SoundEffect } from '../../core/contract';
import { createCues } from '../../core/cues';
import type { Race, RaceEvent } from './rules';

const HEARD: Partial<Record<RaceEvent['type'], SoundEffect>> = {
  count: 'tap', bump: 'tap', edge: 'tap', go: 'step', lap: 'step', finish: 'step', found: 'pickup', used: 'hop', dash: 'hop', tricked: 'error', empty: 'error',
  straight: 'error',
};

/** Call the result after each update of the race. */
export function createSounds(sound: GameContext['sound'], race: Pick<Race, 'events' | 'phase'>): () => void {
  const cues = createCues(sound);
  let arrived = false;
  return () => {
    for (const event of race.events) {
      if (arrived) break;
      if ('kart' in event && event.kart !== 0) continue;
      // The karts wait for the start: a hand that tries the button is not told off.
      if (event.type === 'empty' && race.phase === 'countdown') continue;
      cues.add(HEARD[event.type]);
      // After the line, the kart drives by itself.
      arrived = event.type === 'finish' || event.type === 'late';
    }
    cues.play();
  };
}
