/** What the voice says: what to do now, never the word. docs/VOICE.md */
import type { Spoken } from '../../voice/texts';
import { createVoice } from '../../voice/voice';
import { isDone, type State, thoughtOf } from './rules';
import type { ObstacleId } from './words';

// "Choisis", not "touche": the same words for a finger, a mouse and the keys.
const START: Spoken = {
  fr: ['Aide l’escargot : écris ce qu’il a dans sa bulle.', 'Choisis les morceaux du mot, puis le grand bouton.'],
  en: ['Help the snail: write what is in its bubble.', 'Choose the pieces of the word, then the big button.'],
};

const PROBLEM: Readonly<Record<ObstacleId, Readonly<Record<keyof Spoken, string>>>> = {
  riviere: { fr: 'L’escargot veut traverser la rivière.', en: 'The snail wants to cross the river.' },
  mur: { fr: 'L’escargot veut passer le mur.', en: 'The snail wants to get over the wall.' },
  nuit: { fr: 'L’escargot est dans le noir.', en: 'The snail is in the dark.' },
  pluie: { fr: 'L’escargot est sous la pluie.', en: 'The snail is in the rain.' },
  ours: { fr: 'L’ours a faim, et il barre le chemin.', en: 'The bear is hungry, and it is in the way.' },
  route: { fr: 'L’escargot a une longue route à faire.', en: 'The snail has a long way to go.' },
};
const NEXT: Spoken = {
  fr: ['Écris ce qu’il a dans sa bulle.', 'Continue le mot, puis choisis le grand bouton.'],
  en: ['Write what is in its bubble.', 'Go on with the word, then choose the big button.'],
};
/** Every box is full. The word may still be wrong: nothing here says so. */
const FULL = { fr: 'Relis ton mot, puis choisis le grand bouton.', en: 'Read your word again, then choose the big button.' };
const PASSING: Spoken = { fr: ['Bravo ! L’escargot passe.'], en: ['Well done! The snail gets past.'] };
const ARRIVED: Spoken = { fr: ['L’escargot est arrivé ! Regarde son jardin.'], en: ['The snail is home! Look at its garden.'] };

/** `used`: a word has just helped, and the snail is on its way. */
export function taskOf({ state, used }: { readonly state: State; readonly used: unknown }): Spoken {
  if (isDone(state)) return ARRIVED;
  if (used) return PASSING;
  const problem = PROBLEM[state.round.trays[state.at].obstacle];
  const { length } = state.picked;
  if (length >= thoughtOf(state).pieces) return { fr: [problem.fr, FULL.fr], en: [problem.en, FULL.en] };
  const next = length > 0 ? 1 : 0;
  return { fr: [problem.fr, NEXT.fr[next]], en: [problem.en, NEXT.en[next]] };
}

export const voice = { create: createVoice, start: START };
