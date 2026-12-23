/** What is heard of a round. A shot and a creature that joins the reef are silent: they come every time. */
import type { GameContext, SoundEffect } from '../../core/contract';
import { createCues } from '../../core/cues';
import type { GameEvent } from './rules';

const HEARD: Partial<Record<GameEvent['type'], SoundEffect>> = { popped: 'pop', fell: 'pickup', cleared: 'step', descended: 'warn', retry: 'error' };

export function createSounds(sound: GameContext['sound']) {
  const cues = createCues(sound);
  return { hear: ({ type }: GameEvent): void => cues.add(HEARD[type]), play: cues.play };
}
