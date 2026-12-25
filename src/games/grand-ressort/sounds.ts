import type { GameContext, SoundEffect } from '../../core/contract';
import { createCues } from '../../core/cues';
import type { PlatformEvent } from '../../platform';

const HEARD: Partial<Record<PlatformEvent['type'], SoundEffect>> = { spring: 'spring', bump: 'bump', hop: 'pop', down: 'error' };

/** What is heard. Of the effects of one step, the strongest alone; the jump, the lamp and a heavy fall have a sound of their own. */
export function createSounds({ sound }: Pick<GameContext, 'sound'>) {
  const cues = createCues(sound);
  return {
    hear({ type, name, speed = 0 }: PlatformEvent, wound: number): void {
      // The more it is wound, the higher the note: one hears how far it will go.
      if (type === 'jump') sound?.('hop', 0, wound > 0.5 ? 2 : 0);
      else if (type === 'land') { if (speed > 15) sound?.('thud'); else cues.add('flip'); }
      else if (type === 'won' || (type === 'mark' && name === 'lamp')) sound?.('bell');
      else if (type === 'mark') cues.add(name === 'piece' ? 'pickup' : name === 'key' ? 'crank' : undefined);
      else cues.add(HEARD[type]);
    },
    play: cues.play,
  };
}
