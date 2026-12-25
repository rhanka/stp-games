/** What is heard: only what is seen. */
import type { GameContext, SoundEffect } from '../../core/contract';
import { createCues } from '../../core/cues';
import type { News } from './world';

const HEARD: Partial<Record<News, SoundEffect>> = { jump: 'hop', grab: 'tap', sign: 'creak', flame: 'pickup', oil: 'pickup', out: 'puff', life: 'error', loose: 'bump', over: 'tap', hop: 'bump', land: 'flip' };
/** These have a voice of their own, over the others. */
const APART: Partial<Record<News, SoundEffect>> = { act: 'thud', lit: 'bell', swell: 'splash', splash: 'splash', gust: 'gust', done: 'step' };

export function createSounds(sound: GameContext['sound']): (news: readonly News[]) => void {
  const cues = createCues(sound);
  return (news) => {
    for (const one of news) {
      cues.add(HEARD[one]);
      const apart = APART[one];
      if (apart) sound?.(apart);
    }
    cues.play();
  };
}
