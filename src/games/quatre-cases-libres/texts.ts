/** Every text of the game, in French and in English: the words shared by the patiences are in src/patience/texts.ts. */
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Quatre cases libres',
  summary: 'Sept colonnes, et toutes les cartes sont visibles : fais de la place, et range les quatre familles.',
  learning: 'Prévoir plusieurs coups et garder de la place libre.',
  rules: [
    'Range chaque famille sur sa pile, de l’as (A) au roi (R). V est le valet et D la dame.',
    'Dans les sept colonnes, pose les cartes en descendant : une rouge sur une noire, une noire sur une rouge.',
    'Une case libre garde une seule carte. Une colonne vide prend n’importe quelle carte.',
    'Une suite de cartes se déplace d’un coup s’il reste assez de places libres.',
    'Touche une carte pour l’envoyer à sa meilleure place, ou fais-la glisser où tu veux.',
  ],
  start: 'Touche une carte pour la jouer.',
  won: 'Tout est rangé, et le renard se réveille !',
  real: { won: 'Tout est rangé !' },
  porch: 'Nuit de neige',
  wonIn: (moves: number) => `Bravo, les quatre familles sont rangées en ${moves} coups.`,
  to: {
    cell: (what: string) => `${what} dans une case libre`,
    family: (what: string) => `${what} dans sa famille`,
    column: (what: string) => `${what} sur la colonne vide`,
  },
  empty: { cell: 'Case libre', family: 'Famille vide : elle attend un as', column: 'Colonne vide' },
  tutorial: [
    ['Sept colonnes : touche le valet, il va sur la dame noire.', 'Prends le valet rouge et pose-le sur la dame noire.'],
    ['Ce roi gêne : touche-le, il attend dans une case libre.', 'Ce roi gêne : envoie-le dans une case libre.'],
    ['Le 10 est libre : touche-le, il rejoint sa famille.', 'Le 10 est libre : envoie-le dans sa famille.'],
  ],
};

export const en: typeof fr = {
  title: 'Four Free Cells',
  summary: 'Seven columns, and every card is showing: make some room, and sort the four suits.',
  learning: 'Planning several moves and keeping some room.',
  rules: [
    'Build each suit on its own pile, from the ace (A) to the king (K). J is the jack and Q the queen.',
    'In the seven columns, place the cards in descending order: a red one on a black one, a black one on a red one.',
    'A free cell keeps one card only. An empty column takes any card.',
    'Cards in order move together when enough places are free.',
    'Tap a card to send it to its best place, or drag it where you like.',
  ],
  start: 'Tap a card to play it.',
  won: 'All sorted, and the fox wakes up!',
  real: { won: 'All sorted!' },
  porch: 'Snowy night',
  wonIn: (moves) => `Well done! All four suits are complete in ${moves} moves.`,
  to: {
    cell: (what) => `${what} to a free cell`,
    family: (what) => `${what} to its suit`,
    column: (what) => `${what} to the empty column`,
  },
  empty: { cell: 'Free cell', family: 'Empty suit: it waits for an ace', column: 'Empty column' },
  tutorial: [
    ['Seven columns: tap the red jack, it goes on a black queen.', 'Pick up the red jack and put it on the black queen.'],
    ['This king is in the way: tap it, it waits in a free cell.', 'This king is in the way: send it to a free cell.'],
    ['The 10 is free: tap it, it joins its suit.', 'The 10 is free: send it to its suit.'],
  ],
};

// This very form: the build then puts each language in a file of its own (src/shell/build/languages.ts), and the index checks the words.
export const texts = spoken({ fr, en });
