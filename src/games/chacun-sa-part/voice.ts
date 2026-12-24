/** What the voice says: what is to be shared now, then what to do. Never the fraction. docs/VOICE.md */
import type { Spoken } from '../../voice/texts';
import { createVoice } from '../../voice/voice';
import { type Food, pageOf } from './rules';
import type { Shown } from './scene';
import { orderAloud } from './texts';

// "Choisis", not "touche": the same words for a finger, a mouse and the keys.
// One sentence when a round begins: the paper of the scene says how to do it. On a phone on its side, more words would cover the order.
const START: Spoken = { fr: ['Chaque ami veut la même part.'], en: ['Each friend wants the same share.'] };
const CUT = { fr: 'Coupe, puis donne la même part à chacun.', en: 'Cut, then give everyone the same share.' };
const SERVE = { fr: 'Tout est donné. Choisis le bouton pour servir.', en: 'All is given. Choose the button to serve.' };
const ASK: Readonly<Record<Food, Readonly<Record<keyof Spoken, string>>>> = {
  pain: { fr: 'Quelle part d’un pain entier a chaque ami ?', en: 'How much of a whole loaf does each friend have?' },
  tarte: { fr: 'Quelle part d’une tarte entière a chaque ami ?', en: 'How much of a whole tart does each friend have?' },
  chocolat: { fr: 'Quelle part d’une tablette entière a chaque ami ?', en: 'How much of a whole bar does each friend have?' },
};
const WRITE = { fr: 'Choisis le nombre du haut, puis celui du bas.', en: 'Choose the number above, then the one below.' };
const AGAIN = { fr: 'Écris la même part avec d’autres nombres.', en: 'Write the same share with other numbers.' };
const GLAD: Spoken = { fr: ['Bravo ! Chacun a la même part.'], en: ['Well done! Everyone has the same share.'] };

export function taskOf({ state, phase }: Pick<Shown, 'state' | 'phase'>): Spoken {
  const page = pageOf(state);
  if (phase === 'write') {
    const [ask, then] = [ASK[page.food], state.step === 'other' ? AGAIN : WRITE];
    return { fr: [ask.fr, then.fr], en: [ask.en, then.en] };
  }
  if (phase !== 'share') return GLAD;
  const then = state.board.table.length === 0 ? SERVE : CUT;
  return { fr: [orderAloud(page, 'fr'), then.fr], en: [orderAloud(page, 'en'), then.en] };
}

export const voice = { create: createVoice, start: START };
