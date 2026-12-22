/** Every text of the ratings, in French and in English. The shell uses `fr` for now. texts.test.ts compares both. */
import { MAX_COMMENT } from './store';

export const fr = {
  mine: 'Ma note',
  sort: 'Mes notes',
  stars: (count: number) => `${count} ${count < 2 ? 'étoile' : 'étoiles'} sur 5`,

  // Invitation at the end of a round
  rate: 'Noter ce jeu',
  noThanks: 'Non merci',
  later: 'D’accord. Vous pourrez noter ce jeu sur sa page.',

  // Editor
  rateTitle: (game: string) => `Noter ${game}`,
  howMany: 'Combien d’étoiles ?',
  missing: 'Choisissez d’abord de 1 à 5 étoiles.',
  comment: 'Commentaire (facultatif)',
  personal: 'N’écrivez pas de nom, d’adresse ni d’autre information personnelle.',
  counter: (count: number) => `${count} ${count < 2 ? 'caractère' : 'caractères'} sur ${MAX_COMMENT}`,
  full: `Le commentaire a atteint la limite de ${MAX_COMMENT} caractères.`,
  save: 'Enregistrer',
  cancel: 'Annuler',
  privacy:
    'Cette note reste dans ce navigateur, sur cet appareil : elle n’est jamais envoyée. Toute personne qui utilise cet appareil '
    + 'peut la lire, la modifier ou la supprimer. Elle peut disparaître, par exemple quand on efface les données du navigateur.',

  // Changes
  change: 'Modifier',
  remove: 'Supprimer',
  saved: 'Note enregistrée.',
  removed: 'Note supprimée.',
  undo: 'Annuler ce changement',
  undone: 'Changement annulé.',
  notKept: 'Ce navigateur n’a pas pu garder ce changement : il sera perdu à la fermeture de la page.',

  // Catalogue
  notErasedHere: 'Vos notes ne sont pas effacées ici : chacune se supprime sur la page de son jeu.',
};

export type Texts = typeof fr;

export const en: Texts = {
  mine: 'My rating',
  sort: 'My ratings',
  stars: (count) => `${count} ${count === 1 ? 'star' : 'stars'} out of 5`,

  rate: 'Rate this game',
  noThanks: 'No thanks',
  later: 'All right. You can rate this game on its page.',

  rateTitle: (game) => `Rate ${game}`,
  howMany: 'How many stars?',
  missing: 'First choose from 1 to 5 stars.',
  comment: 'Comment (optional)',
  personal: 'Do not write a name, an address or any other personal information.',
  counter: (count) => `${count} of ${MAX_COMMENT} characters`,
  full: `The comment has reached the limit of ${MAX_COMMENT} characters.`,
  save: 'Save',
  cancel: 'Cancel',
  privacy:
    'This rating stays in this browser, on this device: it is never sent. Anyone who uses this device can read it, change it '
    + 'or delete it. It can disappear, for example when the browser’s data is cleared.',

  change: 'Change',
  remove: 'Delete',
  saved: 'Rating saved.',
  removed: 'Rating deleted.',
  undo: 'Undo this change',
  undone: 'Change undone.',
  notKept: 'This browser could not keep this change: it will be lost when the page is closed.',

  notErasedHere: 'Your ratings are not erased here: delete each one on the page of its game.',
};

/** The language shown. */
export const texts: Texts = fr;
