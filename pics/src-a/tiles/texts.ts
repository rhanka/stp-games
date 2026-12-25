/** What every game of tiles says in the same words. The names, the rules and the aim of a level are in the texts of each game. */
import { spoken } from '../core/i18n';

export interface TileTexts {
  /** Before "3/60", at the top of the page: the only place that says the level. */
  level: string;
  day: string;
  modes: { label: string; path: string; day: string };
  view: string;
  /** Of the buttons: 9 letters at most. */
  buttons: { undo: string; hint: string; again: string; map: string; next: string; retry: string; back: string };
  best: (count: number) => string;
  searching: string;
  /** The number of moves, after each of them. */
  counted: (name: string, count: number) => string;
  /** The arrow of a hint in words: its way, then where it begins. */
  shown: (dir: 0 | 1 | 2 | 3, row: number, column: number) => string;
  /** The tile under the arrow keys. */
  aimed: (row: number, column: number, what: string) => string;
  lost: string;
  stuck: string;
  nothing: string;
  solved: readonly [one: string, two: string, three: string];
  helped: string;
  chapter: (name: string, stars: number, most: number) => string;
  closed: string;
  /** For the keyboard and the screen readers. */
  chosen: (name: string) => string;
  mapLevel: (number: number, stars: number) => string;
  stage: (stars: number, most: number) => string;
  dayDone: (stars: number) => string;
  saved: string;
}

export const fr: TileTexts = {
  level: 'Niveau',
  day: 'Niveau du jour',
  modes: { label: 'Partie', path: 'Le chemin', day: 'Du jour' },
  view: 'Vue',
  buttons: { undo: 'Annuler', hint: 'Indice', again: 'Au début', map: 'Plan', next: 'Suivant', retry: 'Refaire', back: 'Retour' },
  best: (count) => `Trois étoiles : ${count} ou moins.`,
  searching: 'Je cherche le chemin…',
  counted: (name, count) => `${name} : ${count}.`,
  shown: (dir, row, column) => `Suis la flèche ${['vers le haut', 'vers la droite', 'vers le bas', 'vers la gauche'][dir]} : ligne ${row}, colonne ${column}.`,
  aimed: (row, column, what) => `Ligne ${row}, colonne ${column} : ${what}.`,
  lost: 'D’ici, ce n’est plus possible.',
  stuck: 'Annule pour revenir en arrière.',
  nothing: 'Rien à annuler.',
  solved: ['Réussi !', 'Bien joué !', 'Parfait !'],
  helped: 'Avec un indice, deux étoiles au plus.',
  chapter: (name, stars, most) => `${name} : ${stars}/${most}`,
  closed: 'Finis d’abord les niveaux d’avant.',
  chosen: (name) => `Bouton : ${name}.`,
  mapLevel: (number, stars) => `Niveau ${number}, ${stars === 0 ? 'pas encore réussi' : stars === 1 ? 'une étoile' : `${stars} étoiles`}.`,
  stage: (stars, most) => `Étape réussie : ${stars} étoiles sur ${most}.`,
  dayDone: (stars) => `Niveau du jour réussi : ${stars === 1 ? 'une étoile' : `${stars} étoiles`}.`,
  saved: 'Ta partie t’attendait.',
};

export const en: TileTexts = {
  level: 'Level',
  day: 'Level of the day',
  modes: { label: 'Round', path: 'The path', day: 'Today' },
  view: 'View',
  buttons: { undo: 'Undo', hint: 'Hint', again: 'Restart', map: 'Map', next: 'Next', retry: 'Try again', back: 'Back' },
  best: (count) => `Three stars: ${count} or fewer.`,
  searching: 'Looking for the way…',
  counted: (name, count) => `${name}: ${count}.`,
  shown: (dir, row, column) => `Follow the arrow ${['up', 'right', 'down', 'left'][dir]}: row ${row}, column ${column}.`,
  aimed: (row, column, what) => `Row ${row}, column ${column}: ${what}.`,
  lost: 'It cannot be done from here.',
  stuck: 'Undo to go back.',
  nothing: 'Nothing to undo.',
  solved: ['Done!', 'Well played!', 'Perfect!'],
  helped: 'With a hint, two stars at most.',
  chapter: (name, stars, most) => `${name}: ${stars}/${most}`,
  closed: 'Finish the levels before it first.',
  chosen: (name) => `Button: ${name}.`,
  mapLevel: (number, stars) => `Level ${number}, ${stars === 0 ? 'not done yet' : stars === 1 ? 'one star' : `${stars} stars`}.`,
  stage: (stars, most) => `Stage done: ${stars} stars out of ${most}.`,
  dayDone: (stars) => `Level of the day done: ${stars === 1 ? 'one star' : `${stars} stars`}.`,
  saved: 'Your round was waiting for you.',
};

export const texts = spoken({ fr, en });
