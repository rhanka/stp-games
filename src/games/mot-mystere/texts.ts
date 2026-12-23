/**
 * UI sentences in French and English. The game uses `fr` for now (the shell is French);
 * `en` keeps the same keys so a future language switch only changes this import.
 * Every status line is at most 38 characters, so it fits on one line at 360 px.
 */
import type { Words } from '../../core/words';

export interface Texts {
  startGuess: string;
  startOrder: string;
  found: (letter: string) => string;
  missed: (letter: string, left: number) => string;
  already: (letter: string) => string;
  invalid: string;
  wonGuess: string;
  lostGuess: string;
  placed: string;
  removed: string;
  cleared: string;
  wrongOrder: string;
  wrongWord: string;
  wonOrder: string;
  clueLabel: string;
  wordLabel: string;
  sentenceLabel: string;
  undoLast: string;
  soundFound: string;
  /** Under the letters, until the first one. */
  keysHint: Words;
  petalsLeft: (left: number, total: number) => string;
  placedCount: (placed: number, total: number) => string;
  wonGuessMessage: (word: string) => string;
  lostGuessMessage: (word: string) => string;
  wonOrderMessage: (word: string) => string;
}

export const MAX_STATUS = 38;

export const fr: Texts = {
  startGuess: 'Devine le mot, lettre par lettre.',
  startOrder: 'Remets les lettres dans l’ordre.',
  found: (letter) => `Oui ! ${letter} est dans le mot.`,
  missed: (letter, left) => (left === 1 ? `Non, pas de ${letter}. 1 pétale.` : `Non, pas de ${letter}. ${left} pétales.`),
  already: (letter) => `Tu as déjà essayé le ${letter}.`,
  invalid: 'Choisis une des lettres.',
  wonGuess: 'Bravo ! Tu as trouvé le mot.',
  lostGuess: 'La fleur a perdu ses pétales.',
  placed: 'Lettre placée. Continue dans l’ordre.',
  removed: 'Lettre retirée.',
  cleared: 'Tout est retiré. Recommence.',
  wrongOrder: 'Pas le bon ordre : retire une lettre.',
  wrongWord: 'C’est un mot, pas celui de l’indice.',
  wonOrder: 'Bravo ! Le mot est dans l’ordre.',
  clueLabel: 'Indice',
  wordLabel: 'Le mot',
  sentenceLabel: 'Phrase',
  undoLast: 'Effacer la dernière lettre',
  soundFound: 'Lettre juste',
  keysHint: ['Touche une lettre', 'Flèches et Entrée au clavier'],
  petalsLeft: (left, total) => (left === 1 ? `Pétale restant : 1/${total}.` : `Pétales restants : ${left}/${total}.`),
  placedCount: (placed, total) => `Lettres placées : ${placed}/${total}.`,
  wonGuessMessage: (word) => `Bravo ! Tu as trouvé le mot « ${word} ».`,
  lostGuessMessage: (word) => `Plus de pétales : le mot était « ${word} ».`,
  wonOrderMessage: (word) => `Bravo ! Tu as remis « ${word} » en ordre.`,
};

export const en: Texts = {
  startGuess: 'Guess the word, letter by letter.',
  startOrder: 'Put the letters back in order.',
  found: (letter) => `Yes! ${letter} is in the word.`,
  missed: (letter, left) => (left === 1 ? `No, no ${letter}. 1 petal left.` : `No, no ${letter}. ${left} petals left.`),
  already: (letter) => `You already tried ${letter}.`,
  invalid: 'Pick one of the letters.',
  wonGuess: 'Well done! You found the word.',
  lostGuess: 'The flower lost all its petals.',
  placed: 'Letter placed. Keep going in order.',
  removed: 'Letter removed.',
  cleared: 'All removed. Start again.',
  wrongOrder: 'Wrong order: remove a letter.',
  wrongWord: 'A real word, but not the clue word.',
  wonOrder: 'Well done! The word is in order.',
  clueLabel: 'Clue',
  wordLabel: 'The word',
  sentenceLabel: 'Sentence',
  undoLast: 'Remove the last letter',
  soundFound: 'Right letter',
  keysHint: ['Tap a letter', 'Arrow keys and Enter'],
  petalsLeft: (left, total) => (left === 1 ? `Petal left: 1/${total}.` : `Petals left: ${left}/${total}.`),
  placedCount: (placed, total) => `Letters placed: ${placed}/${total}.`,
  wonGuessMessage: (word) => `Well done! You found the word “${word}”.`,
  lostGuessMessage: (word) => `No petals left: the word was “${word}”.`,
  wonOrderMessage: (word) => `Well done! You put “${word}” back in order.`,
};
