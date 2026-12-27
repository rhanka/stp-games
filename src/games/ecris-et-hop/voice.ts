/** What the voice says: what to do now. It names the thing of the thought once the bubble shows it, and never before. docs/VOICE.md */
import type { Spoken } from '../../voice/texts';
import { createVoice } from '../../voice/voice';
import { boxesOf, isDone, isOpen, type State, thoughtOf } from './rules';
import { storyOf } from './book';
import type { FirstId, Thing } from './words';

// "Choisis", not "touche": the same words for a finger, a mouse and the keys.
const START: Spoken = {
  fr: ['Écris le nom d’une chose qui aide l’escargot.', 'Choisis les morceaux du mot, puis le grand bouton.'],
  en: ['Write the name of a thing that helps the snail.', 'Choose the pieces of the word, then the big button.'],
};

const PROBLEM: Readonly<Record<FirstId, Readonly<Record<keyof Spoken, string>>>> = {
  riviere: { fr: 'L’escargot veut traverser la rivière.', en: 'The snail wants to cross the river.' },
  mur: { fr: 'L’escargot veut passer le mur.', en: 'The snail wants to get over the wall.' },
  nuit: { fr: 'L’escargot est dans le noir.', en: 'The snail is in the dark.' },
  pluie: { fr: 'L’escargot est sous la pluie.', en: 'The snail is in the rain.' },
  ours: { fr: 'Un ours affamé barre le chemin de l’escargot.', en: 'A hungry bear is in the way of the snail.' },
  route: { fr: 'L’escargot a une longue route à faire.', en: 'The snail has a long way to go.' },
};
/** The first piece, before the hint: any word that helps is good. */
const FREE = { fr: 'Écris un mot qui l’aide, ou choisis l’indice.', en: 'Write a word that helps it, or choose the hint.' };
/** With the bubble open, when the word is not of the language of the voice: it would say it badly. */
const NEXT: Spoken = {
  fr: ['Écris ce qu’il a dans sa bulle.', 'Continue le mot, puis choisis le grand bouton.'],
  en: ['Write what is in its bubble.', 'Go on with the word, then choose the big button.'],
};
/** Every box is full. The word may still be wrong: nothing here says so. */
const FULL = { fr: 'Relis ton mot, puis choisis le grand bouton.', en: 'Read your word again, then choose the big button.' };
/** With the bubble open: the thing, then what to do. */
const THINKS: Readonly<Record<keyof Spoken, (thing: Thing) => string>> = {
  fr: ({ article, word }) => `Il pense à ${article.toLowerCase()} ${word}`,
  en: ({ article, word }) => `It thinks of ${article.toLowerCase()} ${word}`,
};
const THEN = {
  fr: ['écris ce mot.', 'continue le mot.', 'relis, puis choisis le grand bouton.'],
  en: ['write this word.', 'go on with the word.', 'read it, then choose the big button.'],
} as const;
const PASSING: Spoken = { fr: ['Bravo ! L’escargot passe.'], en: ['Well done! The snail gets past.'] };
const ARRIVED: Spoken = { fr: ['L’escargot est arrivé ! Regarde son jardin.'], en: ['The snail is home! Look at its garden.'] };

type Step = 0 | 1 | 2;
const thoughtLine = (lang: keyof Spoken, thing: Thing, step: Step) =>
  `${THINKS[lang](thing)}${lang === 'fr' ? ' ' : ''}: ${THEN[lang][step]}`;

/** Editorial sources for the recording inventory. */
export const frenchLines = () => ({
  fixed: [...START.fr, ...Object.values(PROBLEM).map(({ fr }) => fr), FREE.fr, ...NEXT.fr, FULL.fr, ...PASSING.fr, ...ARRIVED.fr],
  thought: (thing: Thing) => ([0, 1, 2] as const).map((step) => thoughtLine('fr', thing, step)),
});

/** `used`: a word has just helped, and the snail is on its way. */
export function taskOf({ state, used }: { readonly state: State; readonly used: unknown }): Spoken {
  if (isDone(state)) return ARRIVED;
  if (used) return PASSING;
  const { obstacle } = state.round.trays[state.at];
  const story = storyOf(obstacle);
  const problem = story ? { fr: story.told.fr[0], en: story.told.en[0] } : PROBLEM[obstacle as FirstId];
  const { length } = state.picked;
  const step = length >= boxesOf(state) ? 2 : length > 0 ? 1 : 0;
  const open = isOpen(state);
  const said = (lang: keyof Spoken) => {
    if (open && lang === state.round.lang) return thoughtLine(lang, thoughtOf(state).thing, step);
    return step === 2 ? FULL[lang] : step === 0 && !open ? FREE[lang] : NEXT[lang][step];
  };
  return { fr: [problem.fr, said('fr')], en: [problem.en, said('en')] };
}

export const voice = { create: createVoice, start: START };
