/** For a game where several things can happen at the same time: only the strongest is heard. */
import type { GameContext, SoundEffect } from './contract';

const ORDER: readonly SoundEffect[] = ['step', 'error', 'pickup', 'warn', 'creak', 'puff', 'crank', 'spring', 'pop', 'bump', 'hop', 'card', 'move', 'tap', 'flip', 'capture', 'low', 'middle', 'high'];

/** Call `add` for each thing that happens, then `play` once at the end of the update. */
export function createCues(play: GameContext['sound']) {
  let strongest = ORDER.length;
  return {
    add(effect: SoundEffect | undefined): void {
      if (effect) strongest = Math.min(strongest, ORDER.indexOf(effect));
    },
    play(): void {
      if (strongest < ORDER.length) play?.(ORDER[strongest]);
      strongest = ORDER.length;
    },
  };
}
