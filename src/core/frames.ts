import { effect } from '@preact/signals';
import { startLoop } from './loop';
import type { Session } from './session';

/** Runs the frame loop while the round is played, and draws once more the state that ended it. */
export function followSession(session: Pick<Session, 'state' | 'tick'>, draw: () => void): () => void {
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
        session.tick(elapsed);
        if (playing()) draw();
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
