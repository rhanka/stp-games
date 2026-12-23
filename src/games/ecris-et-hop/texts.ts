/** Every sentence of the game, in French and in English with the same keys. The site speaks French for now: `texts` is what to change. */
import type { Words } from '../../core/words';
import type { Lang, ObstacleId, Thing } from './words';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  optionLevel: string;
  levels: { images: string; libre: string; deux: string };
  optionLang: string;
  langs: Readonly<Record<Lang, string>>;
  optionView: string;
  obstacles: Readonly<Record<ObstacleId, string>>;
  /** `lang` is the one of the word: a word of the other language is quoted, without an article. */
  helps: (thing: Thing, lang: Lang) => string;
  appears: (thing: Thing, lang: Lang) => string;
  real: string;
  rare: string;
  nothing: string;
  backwards: string;
  again: string;
  accent: (word: string) => string;
  empty: string;
  full: string;
  second: string;
  arrived: string;
  hint: string;
  clear: string;
  go: string;
  won: (words: readonly string[]) => string;
  tutorial: readonly { readonly text: string; readonly keys: string }[];
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);
/** Enough for a sentence; the last picture shows them all. */
const SAID = 6;
const listed = (words: readonly string[]) => `${words.slice(0, SAID).join(', ')}${words.length > SAID ? '…' : '.'}`;

export const fr: Texts = {
  title: 'Écris, et hop !',
  summary: 'Assemble des morceaux de mots : ce que tu écris apparaît et aide l’escargot à passer.',
  learning: 'Lire et assembler des syllabes, écrire des mots, et relire ce que l’on a écrit.',
  rules: [
    'Regarde ce qui bloque l’escargot.',
    'Assemble deux ou trois morceaux pour écrire une chose utile.',
    ['Touche « Hop ! » : la chose apparaît.', 'Va avec les flèches jusqu’à « Hop ! », puis presse Entrée : la chose apparaît.'],
    ['', 'Au clavier : flèches et Entrée pour choisir un morceau, Retour arrière pour le reprendre.'],
  ],
  optionLevel: 'Niveau',
  levels: { images: 'Avec des images', libre: 'Sans image', deux: 'Deux mots par obstacle' },
  optionLang: 'Langue des mots',
  langs: { fr: 'Français', en: 'Anglais' },
  optionView: 'Vue',
  obstacles: {
    riviere: 'Une rivière ! Comment traverser ?',
    mur: 'Un mur ! Comment grimper ?',
    nuit: 'Il fait noir ! Qu’est-ce qui éclaire ?',
    pluie: 'Il pleut ! Où s’abriter ?',
    ours: 'Un ours affamé ! Que lui donner ?',
    route: 'Longue route ! Sur quoi rouler ?',
  },
  helps: ({ article, word }, lang) => (lang === 'fr' ? `${article} ${word} ! Ça marche.` : `« ${word} » ! Ça marche.`),
  appears: ({ article, word }, lang) => (lang === 'fr' ? `${article} ${word} ! Mais pour passer ?` : `« ${word} » ! Mais pour passer ?`),
  real: 'Vrai mot, mais je n’ai pas le dessin.',
  rare: 'Ce mot existe, mais il est rare.',
  nothing: 'Rien n’apparaît. Lis-le tout haut.',
  backwards: 'À l’envers ! On lit vers la droite.',
  again: 'Il est déjà là. Essaie autre chose.',
  accent: (word) => `${capital(word)} : il lui fallait son accent.`,
  empty: 'Choisis d’abord des morceaux.',
  full: 'Trois morceaux, pas plus.',
  second: 'Encore un ! Il lui faut autre chose.',
  arrived: 'L’escargot est arrivé !',
  hint: 'Lis les morceaux tout haut, puis colle-les.',
  clear: 'Effacer',
  go: 'Hop !',
  won: (words) => `L’escargot est arrivé ! Tu as écrit ${words.length} mots : ${listed(words)}`,
  tutorial: [
    { text: 'Une rivière : touche « ba », puis « teau ».', keys: 'Au clavier : flèches jusqu’au morceau, puis Entrée.' },
    { text: 'Tu as écrit bateau : touche « Hop ».', keys: 'Au clavier : flèches jusqu’à « Hop », puis Entrée.' },
    { text: 'Et voici un mur : touche « é », puis « chelle ».', keys: 'Au clavier : flèches jusqu’au morceau, puis Entrée.' },
  ],
};

export const en: Texts = {
  title: 'Write It, Poof!',
  summary: 'Join pieces of words: what you write appears and helps the snail to get across.',
  learning: 'Reading word parts, building words with them, and reading again what you wrote.',
  rules: [
    'Look at what stops the snail.',
    'Join two or three pieces to write something useful.',
    ['Tap “Poof!”: the thing appears.', 'Go with the arrows to “Poof!”, then press Enter: the thing appears.'],
    ['', 'Keyboard: arrows and Enter to choose a piece, Backspace to take it back.'],
  ],
  optionLevel: 'Level',
  levels: { images: 'With pictures', libre: 'Without pictures', deux: 'Two words for each obstacle' },
  optionLang: 'Language of the words',
  langs: { fr: 'French', en: 'English' },
  optionView: 'View',
  obstacles: {
    riviere: 'A river! How to get across?',
    mur: 'A wall! How to climb it?',
    nuit: 'It is dark! What gives light?',
    pluie: 'It is raining! How to stay dry?',
    ours: 'A hungry bear! What to feed it?',
    route: 'A long road! What can you ride?',
  },
  helps: ({ article, word }, lang) => (lang === 'en' ? `${article} ${word}! It works.` : `“${capital(word)}”! It works.`),
  appears: ({ article, word }, lang) => (lang === 'en' ? `${article} ${word}! But to get across?` : `“${capital(word)}”! But to get across?`),
  real: 'A real word, but I cannot draw it.',
  rare: 'This word exists, but it is rare.',
  nothing: 'Nothing appears. Read it aloud.',
  backwards: 'Backwards! We read to the right.',
  again: 'It is already here. Try another.',
  accent: (word) => `${capital(word)}: it needed its accent.`,
  empty: 'Choose some pieces first.',
  full: 'Three pieces, no more.',
  second: 'One more! It needs another thing.',
  arrived: 'The snail made it!',
  hint: 'Read the pieces aloud, then join them.',
  clear: 'Clear',
  go: 'Poof!',
  won: (words) => `The snail made it! You wrote ${words.length} words: ${listed(words)}`,
  tutorial: [
    { text: 'A river: tap “b”, then “oat”.', keys: 'Keyboard: arrows to the piece, then Enter.' },
    { text: 'You wrote boat: tap “Poof”.', keys: 'Keyboard: arrows to “Poof”, then Enter.' },
    { text: 'Here is a wall: tap “r”, then “ope”.', keys: 'Keyboard: arrows to the piece, then Enter.' },
  ],
};

export const texts: Texts = fr;
