/** What the voice says: what to do now. The notes are never said. docs/VOICE.md */
import type { Spoken } from '../../voice/texts';
import { createVoice } from '../../voice/voice';
import type { State } from './rules';

const START: Spoken = {
  fr: ['Saute quand la corde arrive aux pieds.', 'Chaque saut joue une note.'],
  en: ['Jump when the rope comes to the feet.', 'Each jump plays a note.'],
};
const NEXT: Spoken = { fr: ['Bravo ! Un ami arrive pour le prochain air.'], en: ['Well done! A friend is coming for the next tune.'] };
export const taskOf = ({ step }: Pick<State, 'step'>): Spoken => (step === 'sung' || step === 'done' ? NEXT : START);
export const voice = { create: createVoice, start: START };
