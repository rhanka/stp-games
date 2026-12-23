import type { Language } from '../core/i18n';

export type Lang = Language;

/** What a voice says: one or two short sentences in each language, that name neither the answer nor a piece of a word. docs/VOICE.md, and check.ts. */
export type Spoken = Readonly<Record<Lang, readonly string[]>>;

const fr = {
  listen: 'Écouter',
  close: 'Fermer',
  /** Written on the paper, and in the name of the button. */
  none: 'Cet appareil n’a pas de voix française.',
  off: 'La voix est coupée dans les réglages.',
};
export type VoiceTexts = typeof fr;

const en: VoiceTexts = {
  listen: 'Listen',
  close: 'Close',
  none: 'This device has no English voice.',
  off: 'The voice is off in the settings.',
};

export const texts: Readonly<Record<Lang, VoiceTexts>> = { fr, en };
