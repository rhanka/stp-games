import { computed } from '@preact/signals';
import { language } from '../../core/i18n';
import { clipFile, servedPath } from '../../voice/hop';
import { voicePreferences } from '../../voice/preferences';
import type { RecordingEvents, RecordingPlayer } from '../../voice/voice';

const CLIP_PROGRESS_MS = 1200;

export function createRecordingPlayer(address: (sentence: string, voice: 'julien' | 'lea') => string | undefined): RecordingPlayer {
  const french = language === 'fr';
  const enabled = computed(() => french && voicePreferences.state.value.voice !== 'device');
  let player: HTMLAudioElement | null = null;
  let cancel: (() => void) | null = null;
  const stop = () => {
    cancel?.();
    if (!player?.src) return;
    player.pause();
    player.removeAttribute('src');
    player.load();
  };

  const play = (sentence: string, choice: 'julien' | 'lea', speed: number, limit: number, events: RecordingEvents) => {
    const path = address(sentence, choice);
    if (!path || typeof Audio === 'undefined') return events.fallback();
    // The first play runs in the Listen gesture. Keep that element for every later play on this page.
    const clip = (player ??= new Audio());
    let deadline = Infinity;
    let position = 0;
    let timeout: ReturnType<typeof setTimeout>;
    const clean = () => {
      clearTimeout(timeout);
      clip.onended = clip.onerror = clip.onpause = clip.ontimeupdate = null;
      cancel = null;
    };
    const interrupt = () => {
      if (cancel !== clean || !clip.paused || clip.ended || clip.error) return false;
      events.interrupt();
      return true;
    };
    const fail = () => {
      if (cancel !== clean) return;
      stop();
      events.fallback(deadline !== Infinity);
    };
    const watchProgress = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        // A system pause can take effect before the media event reaches the page.
        if (!interrupt()) fail();
      }, Math.min(CLIP_PROGRESS_MS, deadline - Date.now()));
    };
    watchProgress();
    cancel = clean;
    clip.onerror = fail;
    clip.onpause = interrupt;
    clip.ontimeupdate = () => {
      if (cancel !== clean || deadline === Infinity || clip.currentTime <= position) return;
      position = clip.currentTime;
      watchProgress();
    };
    clip.onended = () => {
      if (cancel !== clean) return;
      clean();
      events.end();
    };
    try {
      clip.src = path;
      clip.preservesPitch = true;
      clip.playbackRate = speed;
      void clip.play().then(() => {
        if (cancel !== clean || interrupt()) return;
        deadline = Date.now() + limit;
        position = clip.currentTime;
        watchProgress();
        events.start();
      }, (error: DOMException) => {
        if (error?.name !== 'AbortError' || !interrupt()) fail();
      });
    } catch {
      fail();
    }
  };

  return {
    enabled,
    stop,
    onHide(stop, signal) {
      document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }, { signal });
      document.addEventListener('freeze', stop, { signal });
      window.addEventListener('pagehide', stop, { signal });
    },
    plan(requested) {
      const { voice, speed: rate } = voicePreferences.state.peek();
      if (!requested || !french || voice === 'device') return { rate };
      return { rate, play: (sentence, limit, events) => play(sentence, voice, rate, limit, events) };
    },
  };
}

export { RecordingChoices } from './RecordingChoices';

/** This game's task and start strings are editorial, including the words from its trays. */
export const recordingsForHop = () =>
  createRecordingPlayer((sentence, voice) => `./${servedPath}/${clipFile(sentence, voice)}`);
