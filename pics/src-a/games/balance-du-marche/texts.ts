/** Every sentence of the game, in French and in English with the same keys. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export type FruitName = 'apple' | 'pear' | 'pineapple' | 'grapes' | 'lemon';
interface Texts {
  title: string; summary: string; learning: string; rules: Words[];
  level: string; levels: Record<'facile' | 'moyen' | 'difficile', string>; view: string;
  fruits: Record<FruitName, string>;
  start: string; stall: (n: number, of: number) => string;
  thing: (thing: string) => string; chosen: (thing: string) => string; weight: (n: number) => string;
  /** The state of the scales, for who does not see them. */
  left: string; right: string; balanced: string; empty: string;
  full: string; none: string; nothing: string;
  ask: (fruit: string) => string; known: (fruit: string, n: number) => string;
  less: (fruit: string, n: number) => string; more: (fruit: string, n: number) => string; exact: (fruit: string, n: number) => string;
  told: (fruit: string) => string; shown: string; choosePan: string; write: string;
  clear: string; hint: string; close: string;
  pans: Record<'left' | 'right', string>; tag: (fruit: string) => string; atButton: (name: string) => string;
  damaged: string; goOn: string; stallDone: (star: boolean) => string; won: (stars: number, of: number) => string;
  tutorial: { text: string; keys: string }[];
}
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

export const fr: Texts = {
  title: 'La balance du marché',
  summary: 'Pèse les fruits et trouve le nombre caché de chacun.',
  learning: 'Comprendre que « égal » dit la même chose des deux côtés, et trouver un nombre inconnu : le premier pas vers l’algèbre.',
  rules: [
    'La balance dit seulement quel côté est le plus lourd.',
    'Pose des fruits et des poids sur les deux plateaux, comme tu veux.',
    'Quand les plateaux sont égaux, cherche ce que pèse le fruit, puis écris-le sur son étiquette.',
    'Tu peux aussi essayer un nombre : la balance montre s’il est trop grand ou trop petit.',
    'La première étiquette fausse d’un étal ne coûte rien. La deuxième, ou un indice, enlève son étoile.',
    ['', 'Au clavier : flèches et Entrée pour choisir et poser, Retour arrière pour enlever.'],
  ],
  level: 'Niveau',
  levels: { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' },
  view: 'Vue',
  fruits: { apple: 'la pomme', pear: 'la poire', pineapple: 'l’ananas', grapes: 'le raisin', lemon: 'le citron' },
  start: 'Combien pèse chaque fruit ?',
  stall: (n, of) => `Étal ${n} sur ${of} : combien pèse chaque fruit ?`,
  chosen: (thing) => `${capital(thing)} : sur quel plateau ?`,
  thing: (thing) => `${capital(thing)}.`,
  weight: (n) => `le poids ${n}`,
  left: 'Le côté gauche est plus lourd.',
  right: 'Le côté droit est plus lourd.',
  balanced: 'Égal : les deux côtés pèsent pareil.',
  empty: 'La balance est vide.',
  full: 'Ce plateau est plein.',
  none: 'Il n’y en a plus à poser.',
  nothing: 'Choisis d’abord un fruit ou un poids.',
  ask: (fruit) => `Combien pèse ${fruit} ?`,
  known: (fruit, n) => `${capital(fruit)} pèse ${n}.`,
  less: (fruit, n) => `Pas ${n} : ${fruit} pèse plus.`,
  more: (fruit, n) => `Pas ${n} : ${fruit} pèse moins.`,
  exact: (fruit, n) => `Oui, ${fruit} pèse ${n} !`,
  told: (fruit) => `Égal ! Alors combien pèse ${fruit} ?`,
  shown: 'Voilà une pesée utile. Que dit-elle ?',
  choosePan: 'Touche un fruit ou un poids, puis un plateau.',
  write: 'Touche le « ? » sous le fruit pour écrire son nombre.',
  clear: 'Vider',
  hint: 'Indice',
  close: 'Fermer',
  pans: { left: 'Plateau gauche.', right: 'Plateau droit.' },
  tag: (fruit) => `L’étiquette : ${fruit}.`,
  atButton: (name) => `Bouton ${name}.`,
  damaged: 'Ta partie était abîmée. On en commence une neuve !',
  goOn: 'Touche le jeu pour continuer.',
  stallDone: (star) => (star ? 'Étal fini : une étoile !' : 'Étal fini, tout est juste !'),
  won: (stars, of) => (stars === 0 ? 'Tous les fruits sont pesés.' : `Tous les fruits sont pesés : ${stars} ${stars > 1 ? 'étoiles' : 'étoile'} sur ${of}.`),
  tutorial: [
    { text: 'Touche la pomme pour la prendre.', keys: 'Au clavier : flèches jusqu’à la pomme, puis Entrée.' },
    { text: 'Pose-la sur le plateau gauche.', keys: 'Au clavier : flèches jusqu’au plateau, puis Entrée.' },
    { text: 'Elle pèse autant que 5 et 2 : touche son étiquette.', keys: 'Au clavier : flèches jusqu’à l’étiquette, puis Entrée.' },
    { text: '5 et 2 font 7 : écris 7.', keys: 'Au clavier : flèches jusqu’à 7, puis Entrée.' },
  ],
};

export const en: Texts = {
  title: 'The Market Scales',
  summary: 'Weigh the fruits and find the hidden number of each one.',
  learning: 'Understanding that “equals” says the same thing on both sides, and finding an unknown number: the first step to algebra.',
  rules: [
    'The scales only say which side is heavier.',
    'Put fruits and weights on both pans, as you like.',
    'When the pans are level, work out what the fruit weighs, then write it on its tag.',
    'You can also try a number: the scales show if it is too big or too small.',
    'The first wrong tag of a stall costs nothing. The second one, or a hint, takes its star.',
    ['', 'Keyboard: arrows and Enter to choose and put, Backspace to take back.'],
  ],
  level: 'Level',
  levels: { facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  view: 'View',
  fruits: { apple: 'the apple', pear: 'the pear', pineapple: 'the pineapple', grapes: 'the bunch of grapes', lemon: 'the lemon' },
  start: 'How much does each fruit weigh?',
  stall: (n, of) => `Stall ${n} of ${of}: how much does each fruit weigh?`,
  chosen: (thing) => `${capital(thing)}: on which pan?`,
  thing: (thing) => `${capital(thing)}.`,
  weight: (n) => `the weight ${n}`,
  left: 'The left side is heavier.',
  right: 'The right side is heavier.',
  balanced: 'Level: both sides weigh the same.',
  empty: 'The scales are empty.',
  full: 'This pan is full.',
  none: 'There are no more of these.',
  nothing: 'First choose a fruit or a weight.',
  ask: (fruit) => `How much does ${fruit} weigh?`,
  known: (fruit, n) => `${capital(fruit)} weighs ${n}.`,
  less: (fruit, n) => `Not ${n}: ${fruit} weighs more.`,
  more: (fruit, n) => `Not ${n}: ${fruit} weighs less.`,
  exact: (fruit, n) => `Yes, ${fruit} weighs ${n}!`,
  told: (fruit) => `Level! So how much is ${fruit}?`,
  shown: 'Here is a useful weighing. What does it say?',
  choosePan: 'Tap a fruit or a weight, then a pan.',
  write: 'Tap the “?” under the fruit to write its number.',
  clear: 'Clear',
  hint: 'Hint',
  close: 'Close',
  pans: { left: 'Left pan.', right: 'Right pan.' },
  tag: (fruit) => `The tag: ${fruit}.`,
  atButton: (name) => `${name} button.`,
  damaged: 'Your round was damaged. Here is a new one!',
  goOn: 'Tap the game to go on.',
  stallDone: (star) => (star ? 'Stall done: a star!' : 'Stall done, all correct!'),
  won: (stars, of) => (stars === 0 ? 'All the fruits are weighed.' : `All the fruits are weighed: ${stars} ${stars === 1 ? 'star' : 'stars'} out of ${of}.`),
  tutorial: [
    { text: 'Tap the apple to pick it up.', keys: 'Keyboard: arrows to the apple, then Enter.' },
    { text: 'Put it on the left pan.', keys: 'Keyboard: arrows to the pan, then Enter.' },
    { text: 'It weighs the same as 5 and 2: tap its tag.', keys: 'Keyboard: arrows to the tag, then Enter.' },
    { text: '5 and 2 make 7: write 7.', keys: 'Keyboard: arrows to 7, then Enter.' },
  ],
};

export const texts = spoken({ fr, en });
