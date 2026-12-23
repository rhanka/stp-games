/** Every text of the game, in French and in English. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export const fr = {
  title: 'Jardin des nombres',
  summary: 'Trace des chemins de tuiles voisines pour atteindre chaque cible et faire fleurir le jardin.',
  learning: 'Addition jusqu’à 20 et multiplication par le calcul mental, en suivant des chemins de tuiles voisines.',
  rules: [
    'Un chemin de tuiles voisines, au moins deux, sans repasser par la même tuile.',
    'Additionne les tuiles pour atteindre la cible, ou multiplie-les au niveau Multiplication.',
    'Quand le total égale la cible, les tuiles fleurissent et de nouvelles tuiles tombent.',
    'Termine dix cibles pour finir la partie, sans compte à rebours.',
    ['Trois boutons t’aident : Indice, Annuler et Effacer.', 'Au clavier : flèches, Entrée et Retour arrière ; sans tuile choisie, Retour arrière donne un indice.'],
  ] as Words[],
  level: 'Niveau',
  levels: { add10: 'Addition jusqu’à 10', add20: 'Addition jusqu’à 20', mult: 'Multiplication' },

  target: (target: number, multiplies: boolean): string => `Cible : ${target}. ${multiplies ? 'Multiplie' : 'Ajoute'} au moins 2 tuiles qui se touchent.`,
  found: (equation: string) => `Bravo ! ${equation}.`,
  done: (flowers: number) => `Partie terminée : ${flowers} fleurs cueillies.`,
  two: 'Il faut au moins deux tuiles.',
  over: 'Trop grand : annule une tuile.',
  neighbour: 'Choisis une tuile voisine.',
  hinted: (row: number, column: number) => `Indice : ligne ${row}, colonne ${column}.`,

  // On the canvas
  tooMuch: (equation: string) => `${equation} — trop grand`,
  falling: 'De nouvelles tuiles tombent.',
  /** In the place of the sum, as long as no tile is chosen. */
  start: 'Au moins deux tuiles qui se touchent',
  hint: 'Indice',
  clear: 'Effacer',
  /** Under the buttons. */
  help: [
    ['Glisse pour tracer un chemin,', 'Flèches : tracer un chemin.'],
    ['ou touche les tuiles une à une.', 'Entrée : choisir · Retour arrière : annuler.'],
  ] as Words[],
};

export const en: typeof fr = {
  title: 'Number Garden',
  summary: 'Trace paths of neighbouring tiles to reach each target and make the garden bloom.',
  learning: 'Adding up to 20 and multiplying in your head, along paths of neighbouring tiles.',
  rules: [
    'A path has at least two neighbouring tiles, and never uses the same tile twice.',
    'Add the tiles to reach the target, or multiply them at the Multiplication level.',
    'When the total equals the target, the tiles bloom and new tiles fall.',
    'Reach ten targets to finish the round. There is no countdown.',
    ['Three buttons help you: Hint, Undo and Clear.', 'With the keyboard: arrow keys, Enter and Backspace; with no tile chosen, Backspace gives a hint.'],
  ],
  level: 'Level',
  levels: { add10: 'Adding up to 10', add20: 'Adding up to 20', mult: 'Multiplication' },

  target: (target, multiplies) => `Target: ${target}. ${multiplies ? 'Multiply' : 'Add'} at least 2 tiles that touch.`,
  found: (equation) => `Well done! ${equation}.`,
  done: (flowers) => `Round finished: ${flowers} flowers picked.`,
  two: 'You need at least two tiles.',
  over: 'Too big: undo a tile.',
  neighbour: 'Choose a neighbouring tile.',
  hinted: (row, column) => `Hint: row ${row}, column ${column}.`,

  tooMuch: (equation) => `${equation} — too big`,
  falling: 'New tiles are falling.',
  start: 'At least two tiles that touch',
  hint: 'Hint',
  clear: 'Clear',
  help: [
    ['Swipe to trace a path,', 'Arrows: trace a path.'],
    ['or tap the tiles one by one.', 'Enter: choose · Backspace: undo.'],
  ],
};

export const texts = spoken({ fr, en });
