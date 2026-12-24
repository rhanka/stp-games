/** What the voice says: a child who does not read plays with it alone. docs/VOICE.md */
import type { Spoken } from '../../voice/texts';
import { createVoice } from '../../voice/voice';
import { BLANKET, FOLDED, type Sky, rowOf } from './rules';

const START: Spoken = {
  fr: ['Tous ensemble, on rentre les jouets avant la pluie !', 'Choisis un jouet. Le nuage qui tremble va grossir.'],
  en: ['All together, bring the toys in before the rain!', 'Choose a toy. The cloud that shakes will grow.'],
};
const NAMES = {
  fr: ['au lapin', 'à l’ours', 'au chat', 'au canard'],
  en: ['the rabbit', 'the bear', 'the cat', 'the duck'],
} as const;
const UNDER = { fr: 'Un nuage tremble. Regarde ce qui est dessous.', en: 'A cloud shakes. Look at what is under it.' };
const CALM = { fr: 'Le vent se repose. Choisis ce que tu veux.', en: 'The wind is resting. Choose what you like.' };
const BIG = { fr: 'La couverture demande deux tours : plie, puis rentre.', en: 'The blanket takes two turns: fold it, then bring it in.' };
const WON: Spoken = { fr: ['Bravo ! Tout est rentré.'], en: ['Well done! Everything is in.'] };
const LOST: Spoken = { fr: ['Voilà la pluie ! Tout va sécher, on recommence ?'], en: ['Here comes the rain! It will all dry. Try again?'] };

/** `helper`: whose turn it is. It never says which thing to take. */
export function taskOf(sky: Sky, helper: number, end: 'won' | 'lost' | null): Spoken {
  if (end) return end === 'won' ? WON : LOST;
  const shaken = sky.things.filter((thing, place) => thing !== '.' && sky.wind.includes(rowOf(place)));
  const then = shaken.some((thing) => thing === BLANKET || thing === FOLDED) ? BIG : shaken.length > 0 ? UNDER : CALM;
  return { fr: [`C’est ${NAMES.fr[helper]} de jouer.`, then.fr], en: [`It is the turn of ${NAMES.en[helper]}.`, then.en] };
}

export const voice = { create: createVoice, start: START };
