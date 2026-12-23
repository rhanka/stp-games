// What the player chose for the sound. It stays on this device: one versioned entry, no network.
import { signal, type ReadonlySignal } from '@preact/signals';

export const STORAGE_KEY = 'stp-games.sound';
const VERSION = 1;

/** Music and effects are on or off: the device has its own volume. `muted` silences both, and keeps the two choices. */
export interface SoundSettings {
  readonly muted: boolean;
  readonly music: boolean;
  readonly effects: boolean;
}

/** At the first visit. This line alone decides: with `muted: true`, a round is silent until the player asks for the sound. */
export const DEFAULTS: SoundSettings = { muted: false, music: true, effects: true };

export const isHeard = ({ muted, music, effects }: SoundSettings) => !muted && (music || effects);
export const hearsMusic = ({ muted, music }: SoundSettings) => !muted && music;
export const hearsEffects = ({ muted, effects }: SoundSettings) => !muted && effects;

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
  const { version, muted, music, effects } = (data ?? {}) as Record<string, unknown>;
  if (version !== VERSION) return { ...DEFAULTS, muted: true };
  return {
    muted: typeof muted === 'boolean' ? muted : true,
    music: typeof music === 'boolean' ? music : DEFAULTS.music,
    effects: typeof effects === 'boolean' ? effects : DEFAULTS.effects,
  };
}

/** What both allow. */
const quieter = (a: SoundSettings, b: SoundSettings): SoundSettings =>
  ({ muted: a.muted || b.muted, music: a.music && b.music, effects: a.effects && b.effects });

export interface SettingsStore {
  readonly state: ReadonlySignal<SoundSettings>;
  /** Music and effects off, or back as they were. */
  toggleAll(): void;
  /** Music or effects alone. After silence, only the one that is asked for comes back. */
  toggle(name: 'music' | 'effects'): void;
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
    toggleAll() {
      const now = latest();
      if (isHeard(state.peek())) set({ ...now, muted: true });
      else set({ muted: false, music: now.music || !now.effects, effects: now.effects || !now.music });
    },
    toggle(name) {
      const [seen, now] = [state.peek(), latest()];
      if (!seen.muted && seen[name]) set({ ...now, [name]: false });
      else if (now.muted) set({ muted: false, music: name === 'music', effects: name === 'effects' });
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

export const settings = createSettings(() => window.localStorage);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    // The key is null when another tab cleared the whole storage.
    if (event.key === STORAGE_KEY || event.key === null) settings.receive(event.newValue);
  });
}
