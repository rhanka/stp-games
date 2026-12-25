/** Every text of the game, in French and in English: the words shared by the patiences are in src/patience/texts.ts. */
import { spoken } from '../../core/i18n';
import { type Card, rankOf } from '../../patience/cards';
import type { PatienceWords } from '../../patience/game';

const sum = (a: Card, b: Card) => `${rankOf(a)} + ${rankOf(b)} = ${rankOf(a) + rankOf(b)}`;

export const fr = {
  title: 'La pyramide de treize',
  summary: 'Démonte la pyramide : deux cartes libres qui font 13 s’en vont ensemble.',
  learning: 'Trouver vite les paires qui font 13 et choisir la bonne.',
  rules: [
    'Deux cartes libres qui font 13 s’en vont. L’as vaut 1, le valet (V) 11, la dame (D) 12.',
    'Le roi (R) vaut 13 : il s’en va tout seul.',
    'Dans la pyramide, une carte est libre quand plus aucune carte ne la couvre.',
    'Touche la pioche pour retourner une carte. En mode facile, la pioche passe deux fois ; sinon, une seule.',
    'La pierre garde une carte de côté, une seule à la fois.',
    'La dernière carte piochée est libre aussi, et la carte de la pierre se reprend quand tu veux.',
    'La partie est gagnée quand la pyramide a disparu, même s’il reste des cartes dans la pioche.',
  ],
  start: 'Trouve deux cartes libres qui font 13.',
  won: 'La pyramide a disparu !',
  camp: 'Dans le désert',
  wonIn: (moves: number) => `Bravo, la pyramide a disparu en ${moves} coups.`,
  to: {
    away: (what: string) => `${what} : 13 à lui tout seul`,
    stone: (what: string) => `${what} attend sur la pierre`,
    waste: () => 'Pas encore de carte piochée',
  },
  pair: (a: string, b: string) => `${a} et ${b}`,
  noPair: (a: Card, b: Card) => `${sum(a, b)}. Il faut 13.`,
  chosen: (card: Card) => `${rankOf(card)} + … = 13`,
  tutorial: [
    ['Touche le 8 : il cherche une carte pour faire 13.', 'Choisis le 8 : il cherche une carte pour faire 13.'],
    ['8 + 5 = 13 : glisse le 5 sur le 8.', '8 + 5 = 13 : choisis le 5, puis le 8.'],
    ['Le roi vaut 13 : touche-le, il s’en va tout seul.', 'Le roi vaut 13 : choisis-le, il s’en va tout seul.'],
    ['Sans paire à faire, touche la pioche.', 'Sans paire à faire, choisis la pioche.'],
    ['La pierre garde une carte : glisse la dame dessus.', 'La pierre garde une carte : mets la dame dessus.'],
  ],
};

export const en: typeof fr = {
  title: 'Pyramid of Thirteen',
  summary: 'Take the pyramid apart: two free cards that make 13 leave together.',
  learning: 'Finding quickly the pairs that make 13 and choosing the right one.',
  rules: [
    'Two free cards that make 13 leave. The ace is worth 1, the jack (J) 11, the queen (Q) 12.',
    'The king (K) is worth 13: it leaves alone.',
    'In the pyramid, a card is free once no other card lies on it.',
    'Tap the stock to turn over a card. In an easy deal you go through the stock twice, otherwise once.',
    'The stone keeps one card aside, only one at a time.',
    'The last card drawn is free too, and you can take the card on the stone back whenever you like.',
    'You win when the pyramid is gone, even if cards are left in the stock.',
  ],
  start: 'Find two free cards that make 13.',
  won: 'The pyramid is gone!',
  camp: 'In the desert',
  wonIn: (moves) => `Well done! The pyramid is gone in ${moves} moves.`,
  to: {
    away: (what) => `${what}: 13 all alone`,
    stone: (what) => `${what} waits on the stone`,
    waste: () => 'No card drawn yet',
  },
  pair: (a, b) => `${a} and ${b}`,
  noPair: (a, b) => `${sum(a, b)}. It must be 13.`,
  chosen: (card) => `${rankOf(card)} + … = 13`,
  tutorial: [
    ['Tap the 8: it looks for a card to make 13.', 'Choose the 8: it looks for a card to make 13.'],
    ['8 + 5 = 13: drag the 5 onto the 8.', '8 + 5 = 13: choose the 5, then the 8.'],
    ['The king is worth 13: tap it, it leaves alone.', 'The king is worth 13: choose it, it leaves alone.'],
    ['With no pair to make, tap the stock.', 'With no pair to make, choose the stock.'],
    ['The stone keeps one card: drag the queen onto it.', 'The stone keeps one card: put the queen on it.'],
  ],
};

export const texts: typeof fr & PatienceWords = spoken({ fr, en });
