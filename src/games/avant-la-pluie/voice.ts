/** What the voice says: a child who does not read plays with it alone. docs/VOICE.md */
import type { Spoken } from '../../voice/texts';
import { createVoice } from '../../voice/voice';
import { BLANKET, FOLDED, type Sky, rowOf } from './rules';

const START: Spoken = {
  fr: ['Choisis un jouet, on rentre tout !', 'Le nuage qui tremble va grossir.'],
  en: ['Pick a toy, we bring them all in!', 'The cloud that shakes will grow.'],
};
const NAMES = {
  fr: ['au lapin', 'à l’ours', 'au chat', 'au canard'],
  en: ['the rabbit', 'the bear', 'the cat', 'the duck'],
} as const;
const UNDER = { fr: 'Un nuage tremble. Regarde ce qui est dessous.', en: 'A cloud shakes. Look at what is under it.' };
const CALM = { fr: 'Le vent se repose. Choisis ce que tu veux.', en: 'The wind is resting. Choose what you like.' };
const EMPTY = { fr: 'Le vent souffle là où tout est rentré.', en: 'The wind blows where everything is already in.' };
const BIG = { fr: 'La couverture demande deux tours : plie, puis rentre.', en: 'The blanket takes two turns: fold it, then bring it in.' };
const FOLD = { fr: 'La couverture est pliée. Rentre ce qui est sous le nuage.', en: 'The blanket is folded. Bring in what is under the cloud.' };
const SWAP = { fr: 'Deux nuages vont changer de place.', en: 'Two clouds will change places.' };
const BOTH = { fr: 'Un nuage tremble, et deux vont changer de place.', en: 'A cloud shakes, and two will change places.' };
const WON: Spoken = { fr: ['Bravo ! Tout est rentré.'], en: ['Well done! Everything is in.'] };
const LOST: Spoken = { fr: ['Voilà la pluie ! Tout va sécher, on recommence ?'], en: ['Here comes the rain! It will all dry. Try again?'] };

/** `helper`: whose turn it is. It never says which thing to take. */
export function taskOf(sky: Sky, helper: number, end: 'won' | 'lost' | null): Spoken {
  if (end) return end === 'won' ? WON : LOST;
  const shaken = sky.things.filter((thing, place) => thing !== '.' && sky.wind.includes(rowOf(place)));
  // Two sentences at most: what changes comes before what is always so.
  const then = sky.swap >= 0 ? (shaken.length > 0 ? BOTH : SWAP) : shaken.includes(BLANKET) ? BIG : shaken.includes(FOLDED) ? FOLD : shaken.length > 0 ? UNDER : sky.wind.length > 0 ? EMPTY : CALM;
  return { fr: [`C’est ${NAMES.fr[helper]} de jouer.`, then.fr], en: [`It is the turn of ${NAMES.en[helper]}.`, then.en] };
}

/** A phone held flat, so low that the words of the voice lie over the first row. */
const LOW = '(max-height: 339px) and (orientation: landscape)';
/** There, the first touch on the garden closes them, and plays: elsewhere they stay for one more. */
const create: typeof createVoice = (init) => {
  const told = createVoice(init);
  return {
    ...told,
    acted() {
      told.acted();
      if (window.matchMedia(LOW).matches) told.close();
    },
  };
};

export const voice = { create, start: START };
