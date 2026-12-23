/** Every sentence of the game, in French and in English with the same keys. */
import { language, spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Thought } from './rules';
import { storyOf } from './book';
import type { FirstId, Lang, Thing } from './words';

export interface Texts {
  lang: Lang;
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  optionLevel: string;
  levels: { images: string; libre: string; deux: string };
  optionLang: string;
  langs: Readonly<Record<Lang, string>>;
  optionView: string;
  obstacles: Readonly<Record<FirstId, string>>;
  /** `lang` is the one of the word: a word of the other language is quoted, without an article. */
  helps: (thing: Thing, lang: Lang) => string;
  /** Once the bubble is open, for a screen reader: the page shows the question alone, and the scene draws the thing. */
  thinks: (question: string, thing: Thing, lang: Lang) => string;
  /** After it, for a screen reader too: the boxes to fill. */
  boxes: (count: number) => string;
  /** The open bubble was touched, and nothing else would help. */
  only: string;
  appears: (thing: Thing, lang: Lang) => string;
  real: string;
  rare: string;
  nothing: string;
  backwards: string;
  again: string;
  accent: (word: string) => string;
  empty: string;
  /** For one piece that is a word, the first time. */
  alone: string;
  full: string;
  second: string;
  /** The same for a story of the book: it is told again, with another word. */
  other: string;
  arrived: string;
  hint: string;
  /** On the closed bubble. */
  idea: string;
  clear: string;
  go: string;
  /** What the arrows of the keyboard point at: a piece by its letters, as they are seen, never what it could make. */
  atPiece: (piece: string, placed: boolean) => string;
  atButton: (name: string) => string;
  atThought: string;
  /** `stars` out of the `obstacles` passed. */
  won: (words: readonly string[], stars: number, obstacles: number) => string;
  /** `tray`: the position to play, in the language of the sentence: "obstacle|pieces in the order of the screen|pieces already picked", then "|closed" when the bubble is. */
  tutorial: readonly { readonly text: string; readonly keys: string; readonly tray: string }[];
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);
/** Enough for a sentence; the last picture shows them all. */
const SAID = 6;
const listed = (words: readonly string[]) => `${words.slice(0, SAID).join(', ')}${words.length > SAID ? '…' : '.'}`;

export const fr: Texts = {
  lang: 'fr',
  title: 'Écris, et hop !',
  summary: 'Assemble des morceaux de mots : ce que tu écris apparaît et aide l’escargot à passer.',
  learning: 'En français, lire et assembler des syllabes ; en anglais, le premier son d’un mot et le reste. Écrire des mots, puis se relire.',
  rules: [
    'Regarde ce qui bloque l’escargot : quelle chose peut l’aider ?',
    'Écris cette chose : un morceau dans chaque case.',
    ['Touche « Indice », ou attends dix secondes : sa bulle montre une chose qui l’aide.', 'Monte avec les flèches jusqu’à « Indice », puis presse Entrée, ou attends dix secondes : sa bulle montre une chose qui l’aide.'],
    ['Touche la bulle ouverte : il pense à une autre chose qui l’aide.', 'Monte avec les flèches jusqu’à la bulle ouverte, puis presse Entrée : il pense à une autre chose qui l’aide.'],
    'Un mot plus court ou plus long peut aider aussi : un troisième morceau ouvre une case de plus.',
    ['Touche « Hop ! » : la chose apparaît.', 'Va avec les flèches jusqu’à « Hop ! », puis presse Entrée : la chose apparaît.'],
    'Passe un obstacle sans te tromper de mot : tu gagnes une étoile. Deux étoiles, et c’est gagné !',
    ['', 'Au clavier : flèches et Entrée pour choisir un morceau, Retour arrière pour le reprendre.'],
  ],
  optionLevel: 'Niveau',
  levels: { images: 'Image et mot', libre: 'Image seule', deux: 'Image seule, plus de morceaux' },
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
  thinks: (question, { article, word }, lang) => (lang === 'fr' ? `${question} L’escargot pense à ${article.toLowerCase()} ${word}.` : `${question} L’escargot pense à « ${word} ».`),
  appears: ({ article, word }, lang) => (lang === 'fr' ? `${article} ${word} ! Mais pour passer ?` : `« ${word} » ! Mais pour passer ?`),
  boxes: (count) => `${count === 2 ? 'Deux' : 'Trois'} morceaux.`,
  only: 'Il n’a pas d’autre idée.',
  real: 'Vrai mot, mais je n’ai pas le dessin.',
  rare: 'Ce mot existe, mais il est rare.',
  nothing: 'Rien n’apparaît. Lis-le tout haut.',
  backwards: 'À l’envers ! On lit vers la droite.',
  again: 'C’est déjà là. Essaie autre chose.',
  accent: (word) => `${capital(word)} : il lui fallait son accent.`,
  empty: 'Choisis d’abord des morceaux.',
  alone: 'Il me faut deux ou trois morceaux.',
  full: 'Trois morceaux, pas plus.',
  second: 'Encore un ! Il lui faut autre chose.',
  other: 'Le deuxième a une autre idée !',
  arrived: 'L’escargot est arrivé !',
  hint: 'Lis les morceaux tout haut, puis colle-les.',
  idea: 'Indice',
  clear: 'Effacer',
  go: 'Hop !',
  atPiece: (piece, placed) => `Morceau « ${piece} »${placed ? ', déjà dans le mot' : ''}.`,
  atButton: (name) => `Bouton ${name}${name.endsWith('!') ? '' : '.'}`,
  atThought: 'Sa bulle : une autre idée ?',
  won: (words, stars, obstacles) => `L’escargot est arrivé !${stars ? ` ${stars} ${stars > 1 ? 'étoiles' : 'étoile'} sur ${obstacles}.` : ''} Tu as écrit ${words.length} mots : ${listed(words)}`,
  tutorial: [
    { text: 'Touche « Indice » : l’escargot montre une chose qui l’aide.', keys: 'Au clavier : flèche du haut jusqu’à « Indice », puis Entrée.', tray: 'riviere|cha,ba,ra,ca,teau,not,peau,deau|0|closed' },
    { text: 'L’escargot pense à un bateau : touche « ba ».', keys: 'Au clavier : flèches jusqu’à « ba », puis Entrée.', tray: 'riviere|cha,ba,ra,ca,teau,not,peau,deau|0' },
    { text: 'Et maintenant, touche « teau ».', keys: 'Au clavier : flèches jusqu’à « teau », puis Entrée.', tray: 'riviere|cha,ba,ra,ca,teau,not,peau,deau|1' },
    { text: 'Tu as écrit bateau : touche « Hop ».', keys: 'Au clavier : flèches jusqu’à « Hop », puis Entrée.', tray: 'riviere|cha,ba,ra,ca,teau,not,peau,deau|1,4' },
    { text: 'Une échelle a trois cases : pour finir, touche « le ».', keys: 'Au clavier : flèches jusqu’à « le », puis Entrée.', tray: 'mur|cor,é,sa,pin,chel,de,le,la|1,4' },
    { text: 'Touche la bulle : il pense à autre chose qui l’aide.', keys: 'Au clavier : flèche du haut jusqu’à la bulle, puis Entrée.', tray: 'riviere|cha,ba,ra,ca,teau,not,peau,deau|0' },
  ],
};

export const en: Texts = {
  lang: 'en',
  title: 'Write It, Ta-da!',
  summary: 'Join pieces of words: what you write appears and helps the snail to get across.',
  learning: 'In English, joining the first sound of a word and the rest; in French, syllables. Writing words, then reading them again.',
  rules: [
    'Look at what stops the snail: which thing can help it?',
    'Write that thing: one piece in each box.',
    ['Tap “Hint”, or wait ten seconds: its bubble shows a thing that helps.', 'Go up with the arrows to “Hint”, then press Enter, or wait ten seconds: its bubble shows a thing that helps.'],
    ['Tap the open bubble: it thinks of another thing that helps.', 'Go up with the arrows to the open bubble, then press Enter: it thinks of another thing that helps.'],
    'A shorter or a longer word can help too: a third piece opens one more box.',
    ['Tap “Ta-da!”: the thing appears.', 'Go with the arrows to “Ta-da!”, then press Enter: the thing appears.'],
    'Pass an obstacle without a wrong word: you earn a star. Two stars win the round!',
    ['', 'Keyboard: arrows and Enter to choose a piece, Backspace to take it back.'],
  ],
  optionLevel: 'Level',
  levels: { images: 'Picture and word', libre: 'Picture only', deux: 'Picture only, more pieces' },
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
  thinks: (question, { article, word }, lang) => (lang === 'en' ? `${question} The snail thinks of ${article.toLowerCase()} ${word}.` : `${question} The snail thinks of “${word}”.`),
  appears: ({ article, word }, lang) => (lang === 'en' ? `${article} ${word}! But to get across?` : `“${capital(word)}”! But to get across?`),
  boxes: (count) => `${count === 2 ? 'Two' : 'Three'} pieces.`,
  only: 'It has no other idea.',
  real: 'A real word, but I cannot draw it.',
  rare: 'This word exists, but it is rare.',
  nothing: 'Nothing appears. Read it aloud.',
  backwards: 'Backwards! We read to the right.',
  again: 'It is already here. Try another.',
  accent: (word) => `${capital(word)}: it needed its accent.`,
  empty: 'Choose some pieces first.',
  alone: 'I need two or three pieces.',
  full: 'Three pieces, no more.',
  second: 'One more! It needs another thing.',
  other: 'The next snail has another idea!',
  arrived: 'The snail made it!',
  hint: 'Read the pieces aloud, then join them.',
  idea: 'Hint',
  clear: 'Clear',
  go: 'Ta-da!',
  atPiece: (piece, placed) => `Piece “${piece}”${placed ? ', already in the word' : ''}.`,
  atButton: (name) => `${name} button.`,
  atThought: 'Its bubble: another idea?',
  won: (words, stars, obstacles) => `The snail made it!${stars ? ` ${stars} ${stars > 1 ? 'stars' : 'star'} out of ${obstacles}.` : ''} You wrote ${words.length} words: ${listed(words)}`,
  tutorial: [
    { text: 'Tap “Hint”: the snail shows a thing that helps.', keys: 'Keyboard: up arrow to “Hint”, then Enter.', tray: 'riviere|r,b,c,g,oat,aft,br,idge|0|closed' },
    { text: 'The snail thinks of a boat: tap “b”.', keys: 'Keyboard: arrows to “b”, then Enter.', tray: 'riviere|r,b,c,g,oat,aft,br,idge|0' },
    { text: 'And now, tap “oat”.', keys: 'Keyboard: arrows to “oat”, then Enter.', tray: 'riviere|r,b,c,g,oat,aft,br,idge|1' },
    { text: 'You wrote boat: tap “Ta-da”.', keys: 'Keyboard: arrows to “Ta-da”, then Enter.', tray: 'riviere|r,b,c,g,oat,aft,br,idge|1,4' },
    { text: 'It thinks of a rope: after “r”, tap “ope”.', keys: 'Keyboard: arrows to “ope”, then Enter.', tray: 'mur|st,r,ch,l,amp,air,ope|1' },
    { text: 'Tap the bubble: it thinks of another thing that helps.', keys: 'Keyboard: up arrow to the bubble, then Enter.', tray: 'riviere|r,b,c,g,oat,aft,br,idge|0' },
  ],
};

export const texts = spoken({ fr, en });
/** What is asked in front of an obstacle, or in a story. `next`: by the second snail. */
export function questionOf(id: string, next = false): string {
  const told = storyOf(id)?.told[language];
  return told ? (next ? texts.other : `${told[0]} ${told[1]}`) : next ? texts.second : texts.obstacles[id as FirstId];
}
/** The question of the obstacle, what the snail thinks of, and the boxes to fill. */
export const asked = (question: string, { thing, pieces }: Thought, lang: Lang): string => `${texts.thinks(question, thing, lang)} ${texts.boxes(pieces)}`;
