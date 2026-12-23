/** Every sentence of the game. What all the games of tiles say is in src/tiles/texts.ts. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  chapters: readonly string[];
  counted: string;
  aim: string;
  advice: readonly string[];
  tutorial: readonly { text: string; keys?: string }[];
}

export const fr: Texts = {
  title: 'Le bloc qui roule',
  summary: 'Fais basculer le bloc de dalle en dalle, et plante-le debout dans le pot.',
  learning: 'Se représenter un objet qui tourne, et prévoir comment il retombe.',
  rules: [
    ['Glisse le doigt : le bloc bascule de ce côté.', 'Les flèches font basculer le bloc de ce côté.'],
    'Le bloc finit debout sur le pot fleuri. Couché dessus, cela ne compte pas.',
    'Il ne tombe jamais : au bord du vide, il refuse de basculer.',
    'Une dalle d’argile casse sous le bloc debout. Couché, il y passe.',
    'Le bouton rouge ouvre ou replie tous les ponts rouges.',
  ],
  chapters: ['Les premières dalles', 'Les dalles d’argile', 'Les ponts rouges', 'Le grand jardin'],
  counted: 'Bascules',
  aim: 'Amène le bloc debout dans le pot.',
  advice: [
    'Deux bascules, tout droit.', 'Trois cases plus loin, le bloc est de nouveau debout.', 'Couché, il peut rouler d’une seule case.', 'Au-dessus du vide, il ne bascule pas.', 'Cherche où il peut se redresser.',
    'Jamais debout sur l’argile.', 'Passe couché sur l’argile.', 'Le bouton rouge ouvre le pont.', 'Appuie, puis traverse.', 'Le bouton et l’argile ensemble.',
  ],
  tutorial: [
    { text: 'Glisse vers la droite : le bloc bascule et se couche.', keys: 'Appuie sur la flèche droite : le bloc se couche.' },
    { text: 'Glisse encore à droite : il se dresse dans le pot.', keys: 'Encore la flèche droite : il se dresse dans le pot.' },
    { text: 'Touche Annuler pour reprendre une bascule.' },
    { text: 'Touche Indice : une flèche montre de quel côté basculer.' },
  ],
};

export const en: Texts = {
  title: 'The Tumbling Block',
  summary: 'Tip the block from slab to slab, and plant it upright in the pot.',
  learning: 'Picturing an object that turns, and foreseeing how it will land.',
  rules: [
    ['Slide your finger: the block tips that way.', 'The arrow keys tip the block that way.'],
    'The block ends upright on the flower pot. Lying on it does not count.',
    'It never falls: at the edge of a gap, it refuses to tip.',
    'A clay slab breaks under the upright block. Lying down, it may pass.',
    'The red button opens or folds every red bridge.',
  ],
  chapters: ['The first slabs', 'The clay slabs', 'The red bridges', 'The big garden'],
  counted: 'Tips',
  aim: 'Bring the block upright into the pot.',
  advice: [
    'Tip it twice, straight on.', 'Three tiles further, the block is upright again.', 'Lying down, it can roll by a single tile.', 'Over a gap, it does not tip.', 'Look for a place where it can stand up.',
    'Never upright on clay.', 'Cross the clay lying down.', 'The red button opens the bridge.', 'Press, then cross.', 'The button and the clay together.',
  ],
  tutorial: [
    { text: 'Swipe right: the block tips over and lies down.', keys: 'Press the right arrow: the block lies down.' },
    { text: 'Swipe right again: it stands up in the pot.', keys: 'The right arrow again: it stands up in the pot.' },
    { text: 'Tap Undo to take one tip back.' },
    { text: 'Tap Hint to see which way to tip.' },
  ],
};

export const texts = spoken({ fr, en });
