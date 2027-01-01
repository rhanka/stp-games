// Turns what happens in a round into sound: its music, its pauses and its end.
import { effect } from '@preact/signals';
import type { GameInstance } from '../../core/contract';
import type { MusicId } from '../../core/look';
import type { Session } from '../../core/session';
import type { Sound } from './sound';

/** Follows every round of the session, from its start to its end, each with the music of its place. Returns the end of it all. */
export function followRound(session: Pick<Session, 'state' | 'pause'>, worldIn: (game: GameInstance) => MusicId | undefined, sound: Sound): () => void {
  let current: GameInstance | null = null;
  let paused = false;

  const stopRounds = effect(() => {
    const state = session.state.value;
    if (state.phase === 'playing') {
      // A round that starts again comes from its pause or from its end. A game made again in the middle of a round, because its 3D view has
      // failed, is still the same round: its music goes on.
      if (!current || (paused && state.game !== current)) sound.open(worldIn(state.game), session.pause, state.game.instrument);
      current = state.game;
      paused = false;
      sound.setPulse(current.pulse ?? null);
      sound.go();
    } else if (state.phase === 'paused') {
      if (!current) sound.open(worldIn(state.game), session.pause, state.game.instrument);
      current = state.game;
      paused = true;
      sound.setPulse(current.pulse ?? null);
      sound.rest();
    } else {
      if (current && state.phase === 'ended') sound.finish(state.outcome.result);
      else if (current) sound.close();
      current = null;
      paused = false;
    }
  });
  const stopTension = effect(() => {
    const state = session.state.value;
    if ('game' in state) sound.setTension(state.game.tension?.value ?? 0);
  });
  return () => {
    stopRounds();
    stopTension();
    if (current) sound.close();
    sound.releaseInstrument();
  };
}

/** Calls this when the page is hidden, frozen or left: it can also be frozen or left without having been told hidden before. */
export function whenHidden(call: () => void, signal: AbortSignal) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) call();
  }, { signal });
  document.addEventListener('freeze', call, { signal });
  window.addEventListener('pagehide', call, { signal });
}

/** Silence as soon as the page is hidden, frozen or left: the screen of the round pauses it. Every gesture may help the sound to start. Returns the removal. */
export function followPage(sound: Sound): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;
  whenHidden(sound.hide, signal);
  for (const type of ['pointerup', 'keydown']) window.addEventListener(type, sound.touch, { capture: true, signal });
  return () => listeners.abort();
}
