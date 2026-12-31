import { effect } from '@preact/signals';
import { startLoop } from './loop';
import type { Session } from './session';

/**
 * Runs the frame loop while the round is played, and draws once more the state that ended it. The game goes on without a picture while the
 * renderer is not `ready` for one.
 */
export function followSession(session: Pick<Session, 'state' | 'tick'>, draw: () => void, ready = () => true, beforeTick?: () => void): () => void {
  const playing = () => session.state.peek().phase === 'playing';
  let stopLoop = () => {};
  let phase: string | null = null;
  const stopEffect = effect(() => {
    const next = session.state.value.phase;
    if (next === phase) return;
    phase = next;
    stopLoop();
    stopLoop = () => {};
    if (next === 'playing') {
      stopLoop = startLoop((elapsed) => {
        beforeTick?.();
        if (playing()) session.tick(elapsed);
        if (playing() && ready()) draw();
        return playing();
      });
    } else if (next === 'ended') {
      draw();
    }
  });
  return () => {
    stopEffect();
    stopLoop();
  };
}
