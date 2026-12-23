/** What is heard of a round. The hammer strikes by itself: only a comet that cracks is heard, not the blows. */
import type { GameContext, SoundEffect } from '../../core/contract';
import { createCues } from '../../core/cues';
import type { GameEvent } from './rules';

const HEARD: Partial<Record<GameEvent['type'], SoundEffect>> = {
  cracked: 'bump', hooked: 'pickup', opened: 'pickup', caught: 'pickup', smuggler: 'warn', hit: 'error', cut: 'error', stolen: 'error', nothing: 'error',
  clear: 'step', winning: 'step',
};

export function createSounds(sound: GameContext['sound']) {
  const cues = createCues(sound);
  return {
    // A row of crystals comes home in one sound: the first one.
    hear: (event: GameEvent): void => cues.add(event.type === 'delivered' && event.row === 1 ? 'pickup' : HEARD[event.type]),
    play: cues.play,
  };
}
