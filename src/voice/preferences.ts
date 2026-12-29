import { deviceKey, localStore } from '../core/storage';
import { signal, type ReadonlySignal } from '@preact/signals';

export const VOICES = ['julien', 'lea', 'device'] as const;
export type VoiceChoice = typeof VOICES[number];
export const SPEEDS = [0.8, 1, 1.25, 1.5] as const;
export type VoiceSpeed = typeof SPEEDS[number];

type Preferences = { voice: VoiceChoice; speed: VoiceSpeed };
const key = deviceKey('voice-playback');
const defaults: Preferences = { voice: 'julien', speed: 1 };

function read(): Preferences {
  try {
    const saved = JSON.parse(localStore().getItem(key) ?? 'null');
    return {
      voice: VOICES.find((voice) => voice === saved?.voice) ?? defaults.voice,
      speed: SPEEDS.find((speed) => speed === saved?.speed) ?? defaults.speed,
    };
  } catch {
    return defaults;
  }
}

const selected = signal(read());
export const voicePreferences = {
  state: selected as ReadonlySignal<Preferences>,
  set<Preference extends keyof Preferences>(name: Preference, value: Preferences[Preference]) {
    selected.value = { ...selected.peek(), [name]: value };
    try {
      localStore().setItem(key, JSON.stringify(selected.peek()));
    } catch {
      // The choice still applies in this tab.
    }
  },
};
