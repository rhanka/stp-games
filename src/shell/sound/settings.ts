// What the player chose for the sound. It stays on this device: one versioned entry, no network.
import { deviceKey, localStore } from '../../core/storage';
import { signal, type ReadonlySignal } from '@preact/signals';

export const STORAGE_KEY = deviceKey('sound');
const VERSION = 1;

/**
 * Music, effects and voice are on or off: the device has its own volume. `muted` silences all, and keeps the choices. The voice came later, in the
 * same version of the entry: an older page reads the rest of it, and an entry without a voice leaves the voice on.
 */
export interface SoundSettings {
  readonly muted: boolean;
  readonly music: boolean;
  readonly effects: boolean;
  readonly voice: boolean;
}
export type SoundPart = 'music' | 'effects' | 'voice';

/** At the first visit. This line alone decides: with `muted: true`, a round is silent until the player asks for the sound. */
export const DEFAULTS: SoundSettings = { muted: false, music: true, effects: true, voice: true };

/** `speaks`: the game has a voice. In the others, a voice that is on is not heard. */
export const isHeard = ({ muted, music, effects, voice }: SoundSettings, speaks = true) => !muted && (music || effects || (speaks && voice));
export const hearsMusic = ({ muted, music }: SoundSettings) => !muted && music;
export const hearsEffects = ({ muted, effects }: SoundSettings) => !muted && effects;
export const hearsVoice = ({ muted, voice }: SoundSettings) => !muted && voice;

/**
 * An entry that cannot be read, or that another version wrote, may have held the choice of silence: it means silence. It stays as it is on the
 * device until the player chooses.
 */
export function parseSettings(text: string | null): SoundSettings {
  if (text === null) return DEFAULTS;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  const { version, muted, music, effects, voice } = (data ?? {}) as Record<string, unknown>;
  if (version !== VERSION) return { ...DEFAULTS, muted: true };
  return {
    muted: typeof muted === 'boolean' ? muted : true,
    music: typeof music === 'boolean' ? music : DEFAULTS.music,
    effects: typeof effects === 'boolean' ? effects : DEFAULTS.effects,
    voice: typeof voice === 'boolean' ? voice : DEFAULTS.voice,
  };
}

/** What both allow. */
const quieter = (a: SoundSettings, b: SoundSettings): SoundSettings =>
  ({ muted: a.muted || b.muted, music: a.music && b.music, effects: a.effects && b.effects, voice: a.voice && b.voice });

export interface SettingsStore {
  readonly state: ReadonlySignal<SoundSettings>;
  /** All off, or back as it was. In a game without a voice, something else than the voice comes back. */
  toggleAll(speaks?: boolean): void;
  /** One of them alone. After silence, only the one that is asked for comes back. */
  toggle(name: SoundPart): void;
  /** Takes the text written by another tab. It can only add silence here: sound comes back from a gesture in this tab. */
  receive(text: string | null): void;
}

/** `storage` is a function because reading `localStorage` can throw. Without it, choices last for the visit. */
export function createSettings(storage: () => Storage): SettingsStore {
  const read = () => {
    try {
      return storage().getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  };
  const state = signal(parseSettings(read()));
  const set = (next: SoundSettings) => {
    state.value = next;
    try {
      storage().setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, ...next }));
    } catch {
      // Nothing to keep it in.
    }
  };
  /** This tab may have slept while another one chose silence. Nothing kept is not a choice: the one of this tab stays. */
  const latest = () => {
    const kept = read();
    return kept === null ? state.peek() : quieter(state.peek(), parseSettings(kept));
  };
  return {
    state,
    toggleAll(speaks = true) {
      const now = latest();
      const back = { ...now, muted: false };
      if (isHeard(state.peek(), speaks)) set({ ...now, muted: true });
      else if (isHeard(back, speaks)) set(back);
      else set({ ...DEFAULTS, muted: false, voice: speaks ? DEFAULTS.voice : now.voice });
    },
    toggle(name) {
      const [seen, now] = [state.peek(), latest()];
      if (!seen.muted && seen[name]) set({ ...now, [name]: false });
      else if (now.muted) set({ muted: false, music: name === 'music', effects: name === 'effects', voice: name === 'voice' });
      else set({ ...now, [name]: true });
    },
    receive(text) {
      // The whole storage was cleared, not the choice of this tab.
      if (text === null) {
        if (state.peek() !== DEFAULTS && read() === null) set(state.peek());
        return;
      }
      state.value = quieter(state.peek(), parseSettings(text));
    },
  };
}

export const settings = createSettings(localStore);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    // The key is null when another tab cleared the whole storage.
    if (event.key === STORAGE_KEY || event.key === null) settings.receive(event.newValue);
  });
}
