/** Every sentence of the game, in French and in English with the same keys. The site speaks French for now: `texts` is what to change. */
import type { Words } from '../../core/words';
import { englishWords, frenchWords } from './numbers';
import type { Form, Stock } from './rules';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  optionLevel: string;
  levels: { 20: string; 50: string; 100: string };
  optionView: string;
  /** The order, as it is said in each form. */
  orderSaid: (n: number, form: Form) => string;
  next: (orders: readonly number[]) => string;
  asked: string;
  given: string;
  /** What is asked for, as its bubble says it, and what to do with it. The figures are never here when the bubble has words. */
  order: (n: number, form: Form) => string;
  exact: (given: Stock, n: number) => string;
  otherWay: (given: Stock, n: number) => string;
  reversed: (given: number, asked: number) => string;
  tens: string;
  ones: string;
  other: (given: number, asked: number) => string;
  packed: string;
  opened: string;
  cannotPack: string;
  cannotOpen: string;
  noBox: string;
  fewMarbles: string;
  trayFull: string;
  counterFull: string;
  takenBack: string;
  delivery: (n: number) => string;
  waiting: string;
  hintOpen: string;
  /** What is on the counter, in tens and ones: short enough to be read with the sentence of the moment. Then the box to open, when marbles are missing. */
  counted: (n: number, opens: boolean) => string;
  undo: string;
  one: string;
  five: string;
  pack: string;
  open: string;
  give: string;
  /** What the arrows of the keyboard point at. Never how many: this is what the player counts. */
  at: Readonly<Record<'pile' | 'boxes' | 'loose', string>>;
  atButton: (name: string) => string;
  /** `stars` out of the `orders` served. */
  won: (stars: number, orders: number, left: Stock) => string;
  tutorial: readonly { readonly text: string; readonly keys: string }[];
}

const frBoxes = (n: number) => `${n} ${n > 1 ? 'boîtes' : 'boîte'}`;
const frMarbles = (n: number) => `${n} ${n > 1 ? 'billes' : 'bille'}`;
const frOnes = (n: number) => `${n} ${n > 1 ? 'unités' : 'unité'}`;
/** "Vingt-et-une billes": marbles are feminine. */
const frWordedMarbles = (n: number) => `${frenchWords(n).replace(/un$/, 'une')} billes`;
const frTens = (n: number) => `${n} ${n > 1 ? 'dizaines' : 'dizaine'}`;
const enBoxes = (n: number) => `${n} ${n === 1 ? 'box' : 'boxes'}`;
const enMarbles = (n: number) => `${n} ${n === 1 ? 'marble' : 'marbles'}`;
const enOnes = (n: number) => `${n} ${n === 1 ? 'one' : 'ones'}`;
const enTens = (n: number) => `${n} ${n === 1 ? 'ten' : 'tens'}`;
/** What is worth nothing is left out: "1 boîte", never "1 boîte et 0". */
const both = (parts: readonly string[], and: string) => parts.filter((part) => !/^0( |$)/.test(part)).join(and);

/** `ones` first in the fourth form; in the fifth, one ten stays among the ones. A hundred is ten whole tens. */
const said = (n: number, form: Form, words: (n: number) => string, marbles: (n: number) => string, ones: (n: number) => string, tens: (n: number) => string, and: string) => {
  const ten = Math.floor(n / 10);
  if (form <= 2) return marbles(n);
  if (form === 3) return words(n);
  if (form === 4 || n === 100) return both([ones(n % 10), tens(ten)], and);
  return ten === 0 ? ones(n) : both([tens(ten - 1), ones((n % 10) + 10)], and);
};

/** Letters of a status. */
const LONGEST = 38;
/** The second step gives way to a long number: "Donner" is always in sight, and no day begins with such an order. */
const task = (first: string, second: string) => (first.length + second.length < LONGEST ? `${first}${second}.` : `${first}.`);

export const fr: Texts = {
  title: 'Dix par boîte',
  summary: 'Sers le nombre exact de billes : range-les par dix, ou ouvre une boîte quand il le faut.',
  learning: 'Comprendre les dizaines et les unités, et échanger une dizaine contre dix unités, comme dans une soustraction.',
  rules: [
    'Une boîte contient toujours dix billes.',
    'Mets sur le comptoir le nombre demandé, puis donne.',
    'Il manque des billes seules ? Ouvre une boîte. Le plateau est plein ? Range dix billes.',
    'Chaque commande vaut une étoile, tant que le jeu ne compte pas les billes pour toi.',
    ['', 'Au clavier : flèches et Entrée pour choisir, Retour arrière pour annuler.'],
  ],
  optionLevel: 'Nombres',
  levels: { 20: 'Jusqu’à 20', 50: 'Jusqu’à 50', 100: 'Jusqu’à 100' },
  optionView: 'Vue',
  orderSaid: (n, form) => said(n, form, frenchWords, frMarbles, frOnes, frTens, ' et '),
  next: (orders) => orders.map((n) => `puis ${n}`).join(', '),
  asked: 'On veut',
  given: 'Tu donnes',
  order: (n, form) => task(`Mets ${said(n, form, frWordedMarbles, frMarbles, frOnes, frTens, ' et ')}`, ', puis donne'),
  exact: ({ boxes, loose }, n) => `Exact : ${both([frBoxes(boxes), frMarbles(loose)], ' et ')}${boxes ? `, ${n}` : ''} !`,
  otherWay: ({ boxes, loose }, n) => (boxes === 0 ? `Exact : ${loose} billes, ou ${both([frBoxes(1), String(loose - 10)], ' et ')}.` : `Exact : ${frBoxes(boxes)} et ${loose}, ${boxes > 1 ? '' : 'c’est '}${n} aussi.`),
  reversed: (given, asked) => `${given < 10 ? `${frOnes(given)}, sans boîte` : `${given}, c’est ${frTens(Math.floor(given / 10))}`}. On veut ${asked}.`,
  tens: 'Billes : c’est bon. Et les boîtes ?',
  ones: 'Boîtes : c’est bon. Et les billes ?',
  other: (given, asked) => `Tu donnes ${given}. On veut ${asked}.`,
  packed: 'Dix billes, une boîte.',
  opened: 'Une boîte ouverte : dix billes.',
  cannotPack: 'Il faut dix billes pour une boîte.',
  cannotOpen: 'Le plateau est trop plein pour ouvrir.',
  noBox: 'Il n’y a plus de boîte.',
  fewMarbles: 'Pas assez de billes seules ici.',
  trayFull: 'Plateau plein : range 10 billes.',
  counterFull: 'Le comptoir est plein de billes.',
  takenBack: 'Annulé. Et maintenant ?',
  delivery: (n) => `Livraison : ${n} billes de plus.`,
  waiting: 'La livraison attend : range 10 billes.',
  hintOpen: 'Pas assez de billes seules ? Une boîte peut s’ouvrir.',
  counted: (n, opens) => `Comptoir : ${both([frTens(Math.floor(n / 10)), frOnes(n % 10)], ', ')}.${opens ? ' Une boîte peut s’ouvrir.' : ''}`,
  undo: 'Annuler',
  one: '1 bille',
  five: '5 billes',
  pack: 'Ranger 10',
  open: 'Ouvrir',
  give: 'Donner',
  at: { pile: 'La pile de boîtes.', boxes: 'Les boîtes du comptoir.', loose: 'Les billes du comptoir.' },
  atButton: (name) => `Bouton ${name}.`,
  won: (stars, orders, { boxes, loose }) => {
    const left = boxes * 10 + loose;
    const how = stars === 0 ? 'Tout le monde est servi.' : `Tout le monde est servi : ${stars} ${stars > 1 ? 'étoiles' : 'étoile'} sur ${orders}.`;
    if (left === 0) return `${how} Il ne te reste plus une bille !`;
    return `${how} Il te reste ${frMarbles(left)}${boxes ? ` : ${both([frBoxes(boxes), String(loose)], ' et ')}` : ''}.`;
  },
  tutorial: [
    { text: 'On veut 12 billes : touche la pile de boîtes.', keys: 'Au clavier : flèches jusqu’à la pile, puis Entrée.' },
    { text: 'Il y a 11 billes : ajoute celle qui manque.', keys: 'Au clavier : flèches jusqu’à « 1 bille », puis Entrée.' },
    { text: 'Le compte y est : touche « Donner ».', keys: 'Au clavier : flèches jusqu’à « Donner », puis Entrée.' },
    { text: 'Il faut 5 billes seules : ouvre une boîte.', keys: 'Au clavier : flèches jusqu’à « Ouvrir », puis Entrée.' },
  ],
};

export const en: Texts = {
  title: 'Ten to a Box',
  summary: 'Serve the exact number of marbles: pack them in tens, or open a box when you must.',
  learning: 'Understanding tens and ones, and trading one ten for ten ones, as in a subtraction.',
  rules: [
    'A box always holds ten marbles.',
    'Put the number asked for on the counter, then give.',
    'Not enough loose marbles? Open a box. The tray is full? Pack ten marbles.',
    'Each order is worth a star, as long as the game does not count the marbles for you.',
    ['', 'Keyboard: arrows and Enter to choose, Backspace to undo.'],
  ],
  optionLevel: 'Numbers',
  levels: { 20: 'Up to 20', 50: 'Up to 50', 100: 'Up to 100' },
  optionView: 'View',
  orderSaid: (n, form) => said(n, form, englishWords, enMarbles, enOnes, enTens, ' and '),
  next: (orders) => orders.map((n) => `then ${n}`).join(', '),
  asked: 'Wanted',
  given: 'You give',
  order: (n, form) => task(`Put ${said(n, form, (words) => `${englishWords(words)} marbles`, enMarbles, enOnes, enTens, ' and ')}`, ', then give'),
  exact: ({ boxes, loose }, n) => `Exactly: ${both([enBoxes(boxes), enMarbles(loose)], ' and ')}${boxes ? `, ${n}` : ''}!`,
  otherWay: ({ boxes, loose }, n) => (boxes === 0 ? `Exactly: ${loose} marbles, or ${both([enBoxes(1), String(loose - 10)], ' and ')}.` : `Exactly: ${enBoxes(boxes)} and ${loose} is ${n} too.`),
  reversed: (given, asked) => `${given < 10 ? `${enOnes(given)}, and no box` : `${given} has ${enTens(Math.floor(given / 10))}`}. We want ${asked}.`,
  tens: 'The marbles are right. The boxes?',
  ones: 'The boxes are right. The marbles?',
  other: (given, asked) => `You give ${given}. We want ${asked}.`,
  packed: 'Ten marbles, one box.',
  opened: 'One box opened: ten marbles.',
  cannotPack: 'A box needs ten marbles.',
  cannotOpen: 'The tray is too full to open a box.',
  noBox: 'There are no boxes left.',
  fewMarbles: 'Not enough loose marbles here.',
  trayFull: 'The tray is full: pack ten marbles.',
  counterFull: 'The counter is full of marbles.',
  takenBack: 'Undone. What now?',
  delivery: (n) => `Delivery: ${n} more marbles.`,
  waiting: 'The delivery waits: pack ten marbles.',
  hintOpen: 'Not enough loose marbles? A box can be opened.',
  counted: (n, opens) => `Counter: ${both([enTens(Math.floor(n / 10)), enOnes(n % 10)], ', ')}.${opens ? ' A box can be opened.' : ''}`,
  undo: 'Undo',
  one: '1 marble',
  five: '5 marbles',
  pack: 'Pack 10',
  open: 'Open',
  give: 'Give',
  at: { pile: 'The pile of boxes.', boxes: 'The boxes on the counter.', loose: 'The marbles on the counter.' },
  atButton: (name) => `${name} button.`,
  won: (stars, orders, { boxes, loose }) => {
    const left = boxes * 10 + loose;
    const how = stars === 0 ? 'Everyone is served.' : `Everyone is served: ${stars} ${stars === 1 ? 'star' : 'stars'} out of ${orders}.`;
    if (left === 0) return `${how} You have no marbles left!`;
    return `${how} You have ${enMarbles(left)} left${boxes ? `: ${both([enBoxes(boxes), String(loose)], ' and ')}` : ''}.`;
  },
  tutorial: [
    { text: 'We want 12 marbles: tap the pile of boxes.', keys: 'Keyboard: arrows to the pile, then Enter.' },
    { text: 'There are 11 marbles: add the missing one.', keys: 'Keyboard: arrows to “1 marble”, then Enter.' },
    { text: 'That makes it: tap “Give”.', keys: 'Keyboard: arrows to “Give”, then Enter.' },
    { text: 'We need 5 loose marbles: open a box.', keys: 'Keyboard: arrows to “Open”, then Enter.' },
  ],
};

export const texts: Texts = fr;
