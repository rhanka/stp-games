/** The voice of the device says what the paper shows, in the same words: the sentences of texts.ts are written for it. docs/VOICE.md */
import type { Spoken } from '../../voice/texts';
import { createVoice } from '../../voice/voice';
import { en, fr, type Say, type Texts } from './texts';

/** A message kept as a way to make it, so that it exists in both languages at any time. */
export type Message = (t: Texts) => Say;
export const spokenOf = (message: Message): Spoken => ({ fr: message(fr), en: message(en) });

export const voice = { create: createVoice, start: spokenOf(({ goal }) => goal) };
