/** The voice of the device says what the paper shows, in the same words: the sentences of texts.ts are written for it. docs/VOICE.md */
import type { Spoken } from '../../voice/texts';
import { createVoice } from '../../voice/voice';
import { en, fr, type Say, type Texts } from './texts';

/** A message kept as a way to make it, so that it exists in both languages at any time. */
export type Message = (t: Texts) => Say;
export const spokenOf = (message: Message): Spoken => ({ fr: message(fr), en: message(en) });

const START: Spoken = {
  fr: ['Donne une seule couleur à chaque face.', 'Glisse sur le cube pour tourner une rangée.'],
  en: ['Give each face a single colour.', 'Slide on the cube to turn a row.'],
};
/** The first words of a round, on the paper too. */
export const goal: Message = (t) => (t === en ? START.en : START.fr);

export const voice = { create: createVoice, start: START };
