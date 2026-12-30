/**
 * The engine of sounds joined with the effects and the worlds of this site: what `src/shell/sound/` loads, apart, once a round with some sound is there.
 *
 * The engine is the package `@sentropic/sound`, an exact dependency: its files know nothing of this site. This door, `effects`, `held`, `pitched`,
 * `platform`, `guitar-amp`, `recorded` (with `recorded-loops.ts`, made by `scripts/music/loops.mjs`) and `worlds/` stay here and import from the
 * package only the six entries it gives — `engine`, `instruments`, `notes`, `score`, `synthesis`, `testing`; `samples`, `mixer`, `player` and
 * `random` are private to it. `door.test.ts` checks that no file of the site imports a private entry, and that the version in `package.json` is
 * exact. The package `connectEffect` returns the function that detaches the route, and `pitched` calls it for its shared outputs when it drops
 * them on a cut, and when the instrument is released (`releaseInstrument` here), as when its engine is replaced on the same context. A recorded
 * loop is not a score, so the package cannot play it: `recorded.ts` owns its chain and this door joins it to the engine — open, volumes, ducking
 * under the effects that duck, pause, end and close. Make future changes in the package first.
 * `src/core/random.ts` stays the generator of the rounds: the noise of the sounds has its own copy, inside the package.
 */
import { createEngine as createSoundEngine, type Ending, type Engine as SoundEngine } from '@sentropic/sound/engine';
import type { Piece } from '@sentropic/sound/score';
import type { HeldSound, Outcome, PitchedEffect, SoundEffect } from '../core/contract';
import type { MusicId } from '../core/look';
import { EFFECTS } from './effects';
import { HELD } from './held';
import { createPitchedEffects } from './pitched';
import type { RecordingState } from './recorded-file';
import { isRecorded } from './recorded-ids';
import { loadWorld, type WorldId } from './worlds';

export type { WorldId } from './worlds';
export type { RecordedId } from './recorded-ids';

type Result = Outcome['result'];

export interface Engine extends Omit<SoundEngine<Exclude<SoundEffect, PitchedEffect>, WorldId, HeldSound>, 'end' | 'effect' | 'connectEffect' | 'open'> {
  /** Opens the music of a round: a score world, or a recorded loop of `recorded.ts`. */
  open(piece: MusicId): void;
  /** Ends the music with a short phrase. Without any music, an effect takes its place. */
  end(result: Result): void;
  effect(name: SoundEffect | Ending, after?: number, note?: number, force?: number): void;
  prepareInstrument?(name: PitchedEffect): void;
  /** Forgets the game page's instrument buffers, cancels its downloads and detaches its shared outputs. */
  releaseInstrument?(): void;
  note?(name: PitchedEffect, pitch: number): (() => void) | undefined;
}

/** Each world is a file of its own, asked for when a round opens it. `load` fetches and decodes a recorded
 *  file; the tests supply it, along with `worlds` for the scores and `player` for the recorded module. */
export function createEngine(
  context: BaseAudioContext,
  worlds: (id: WorldId) => Piece | Promise<Piece> = loadWorld,
  load?: (file: string, signal: AbortSignal) => Promise<AudioBuffer>,
  player: () => Promise<typeof import('./recorded-file')> = () => import('./recorded-file'),
): Engine {
  const engine = createSoundEngine(context, { effects: EFFECTS, held: HELD, pieces: worlds });
  const pitched = createPitchedEffects(context, engine.connectEffect);
  const playback: RecordingState = { going: false, volume: 1 };
  // Identifies the selected recording through both loading and playback.
  let recording: AbortController | null = null;
  let effectsVolume = 1;
  const cancel = () => {
    recording?.abort();
    recording = null;
  };
  return {
    ...engine,
    get beat() { return engine.beat; },
    get voices() { return engine.voices + pitched.voices + (playback.player?.voices ?? 0); },
    open(piece) {
      cancel();
      playback.player?.close(0.4);
      if (!isRecorded(piece)) {
        engine.open(piece);
        return;
      }
      engine.close();
      const { signal } = (recording = new AbortController());
      void player().then(({ openRecording }) => openRecording(context, piece, signal, load, playback)).catch((error) => {
        if (signal.aborted) return;
        recording = null;
        console.warn('The music cannot be loaded.', error);
        engine.open('fanfare');
        if (playback.going) engine.play();
      });
    },
    prepareInstrument: pitched.prepare,
    releaseInstrument: pitched.unload,
    note: (name, pitch) => pitched.strike(name, pitch, 0, true),
    play() {
      playback.going = true;
      engine.play();
      playback.player?.play();
    },
    effect(name, after = 0, note, force) {
      const delay = Number.isFinite(after) ? Math.max(0, after) : 0;
      switch (name) {
        case 'piano-note':
        case 'guitar-note':
        case 'electric-guitar-note':
          pitched.strike(name, note ?? 64, delay);
          break;
        default:
          engine.effect(name, delay, note, force);
          // The recording follows the same effect settings. The score engine handles its own ducking.
          if (recording && effectsVolume > 0) playback.player?.duck(context.currentTime + delay, EFFECTS[name]?.duck, force);
      }
    },
    pause(cut) {
      playback.going = false;
      pitched.stop(cut);
      playback.player?.pause(cut);
      engine.pause(cut);
    },
    close() {
      playback.going = false;
      cancel();
      pitched.stop();
      playback.player?.close();
      engine.close();
    },
    end(result) {
      playback.going = false;
      pitched.stop();
      if (recording) {
        cancel();
        engine.close();
        const after = playback.player?.end() ?? 0;
        engine.effect(result === 'won' ? 'win' : 'end', after);
      } else {
        engine.end(result === 'won' || result === 'lost' ? result : 'done');
      }
    },
    setVolumes(music, effects) {
      playback.volume = music;
      effectsVolume = effects;
      pitched.setMuted(effects <= 0);
      playback.player?.setVolume(music);
      engine.setVolumes(music, effects);
    },
  };
}
