/** What is heard of a round. The rails are silent: the ball touches them all the time. */
import type { GameContext, SoundEffect } from '../../core/contract';
import { createCues } from '../../core/cues';
import type { BrickEvent } from './rules';

const NOTED: Partial<Record<Extract<BrickEvent, { type: 'noted' }>['what'], SoundEffect>> = { launched: 'flip', 'ball-lost': 'error', cleared: 'step' };

function effectOf(event: BrickEvent): SoundEffect | undefined {
  if (event.type === 'noted') return NOTED[event.what];
  if (event.type === 'hit') return event.what === 'paddle' ? 'flip' : undefined;
  return 'bump';
}

export function createSounds(sound: GameContext['sound']) {
  const cues = createCues(sound);
  return { hear: (event: BrickEvent): void => cues.add(effectOf(event)), play: cues.play };
}
