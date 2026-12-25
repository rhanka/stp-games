/**
 * Every sentence of the game but the words to find, in French and in English.
 * Every status line is at most 38 characters, so it fits on one line at 360 px.
 */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  mode: string;
  modes: { deviner: string; ordonner: string };
  lang: string;
  langs: { fr: string; en: string };
  age: string;
  ages: { b57: string; b810: string; b11: string; adulte: string; tous: string };
  view: string;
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
  title: 'Le mot mystère',
  summary: 'Devine un mot lettre par lettre, ou remets ses lettres dans l’ordre, pendant que les pétales tombent doucement.',
  learning: 'Lire et écrire des mots, reconnaître les lettres et leurs accents, et enrichir son vocabulaire en français et en anglais.',
  rules: [
    'Devine le mot caché en proposant des lettres, une à une.',
    'Bonne lettre : elle apparaît. Mauvaise lettre : un pétale tombe.',
    'Chaque lettre trouve aussi toutes ses formes accentuées, comme ç avec C ou ê avec E.',
    'Huit pétales tombés et la fleur est dénudée : la partie se termine.',
    ['Touche une lettre pour la proposer.', 'Au clavier : flèches pour viser, Entrée pour proposer.'],
    ['En mode Remettre en ordre, touche les lettres du plateau dans le bon ordre.', 'En mode Remettre en ordre, Retour arrière retire la dernière lettre.'],
    'À la fin, le mot, son indice et une phrase avec le mot s’affichent.',
  ],
  mode: 'Mode',
  modes: { deviner: 'Deviner le mot', ordonner: 'Remettre en ordre' },
  lang: 'Langue des mots',
  langs: { fr: 'Français', en: 'Anglais' },
  age: 'Âge',
  ages: { b57: '5-7 ans', b810: '8-10 ans', b11: '11 ans et plus', adulte: 'Adultes', tous: 'Tous' },
  view: 'Vue',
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
  clueLabel: 'Indice :',
  wordLabel: 'Le mot :',
  sentenceLabel: 'Phrase :',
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
  title: 'The Mystery Word',
  summary: 'Guess a word letter by letter, or put its letters back in order, while the petals fall softly.',
  learning: 'Reading and spelling words, knowing the letters and the French accents, and learning new words in English and in French.',
  rules: [
    'Guess the hidden word: try letters, one at a time.',
    'Right letter: it appears. Wrong letter: a petal falls.',
    'In French words, each letter also finds its forms with an accent, such as ç with C or ê with E.',
    'When eight petals have fallen, the flower is bare and the round ends.',
    ['Tap a letter to try it.', 'With the keyboard: arrow keys to aim, Enter to try.'],
    ['In Put in order, tap the letters on the board in the right order.', 'In Put in order, Backspace takes away the last letter.'],
    'At the end, you see the word, its clue and a sentence with the word.',
  ],
  mode: 'Game',
  modes: { deviner: 'Guess the word', ordonner: 'Put in order' },
  lang: 'Language of the words',
  langs: { fr: 'French', en: 'English' },
  age: 'Age',
  ages: { b57: '5 to 7', b810: '8 to 10', b11: '11 and over', adulte: 'Adults', tous: 'All ages' },
  view: 'View',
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
  clueLabel: 'Clue:',
  wordLabel: 'The word:',
  sentenceLabel: 'Sentence:',
  undoLast: 'Remove the last letter',
  soundFound: 'Right letter',
  keysHint: ['Tap a letter', 'Arrow keys and Enter'],
  petalsLeft: (left, total) => (left === 1 ? `Petal left: 1/${total}.` : `Petals left: ${left}/${total}.`),
  placedCount: (placed, total) => `Letters placed: ${placed}/${total}.`,
  wonGuessMessage: (word) => `Well done! You found the word “${word}”.`,
  lostGuessMessage: (word) => `No petals left: the word was “${word}”.`,
  wonOrderMessage: (word) => `Well done! You put “${word}” back in order.`,
};

export const texts = spoken({ fr, en });
