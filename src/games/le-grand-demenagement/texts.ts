/** Every text of Le grand déménagement, in French and in English. */
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Le grand démé\u00adnagement',
  summary: 'Sept colonnes avec cartes cachées, sans pioche : retourne-les, déplace des tas entiers et range les quatre familles.',
  learning: 'Déplacer des blocs sans bloquer les petites cartes.',
  rules: [
    'Range chaque famille sur sa pile, de l’as (A) au roi (R). V est le valet et D la dame.',
    'Dans les sept colonnes, pose une carte sur celle du rang juste au-dessus, de l’autre couleur.',
    'Chaque carte visible emporte toutes celles posées dessus, dans l’ordre ou non.',
    'Une carte cachée se retourne dès qu’elle n’est plus couverte.',
    'Une colonne vide n’accepte qu’un roi, seul ou avec son tas.',
    'Touche une carte pour l’envoyer à sa meilleure place, ou fais-la glisser où tu veux.',
  ],
  start: 'Touche une carte pour la jouer.',
  won: 'Tout est rangé dans les cartons !',
  wonIn: (moves: number) => `Bravo, les cartons sont prêts en ${moves} coups.`,
  to: {
    family: (what: string) => `${what} dans sa famille`,
    column: (what: string) => `${what} sur la colonne vide`,
  },
  empty: {
    family: 'Famille vide : elle attend un as',
    column: 'Colonne vide : elle attend un roi',
  },
  tutorial: [
    ['Touche le valet rouge : il va sur la dame noire.', 'Prends le valet rouge et pose-le sur la dame noire.'],
    ['Touche le valet : le roi posé dessus le suit !', 'Monte sur le valet : tout le tas le suit.'],
    ['Colonne vide : touche le roi pour l’y poser.', 'Pose le roi sur la colonne vide.'],
    ['Le 10 est libre : touche-le, il rejoint sa famille.', 'Le 10 est libre : envoie-le dans sa famille.'],
  ],
};

export const en: typeof fr = {
  title: 'The Big Move',
  summary: 'Seven columns with hidden cards, no stock: flip them, move whole stacks and sort the four suits.',
  learning: 'Moving whole stacks without burying low cards.',
  rules: [
    'Build each suit on its own pile, from the ace (A) to the king (K). J is the jack and Q the queen.',
    'In the seven columns, place a card on the next higher rank of the other colour.',
    'Any face-up card carries all the cards resting on top of it, in order or not.',
    'A face-down card flips over as soon as nothing covers it.',
    'An empty column accepts only a king, alone or with its stack.',
    'Tap a card to send it to its best place, or drag it where you like.',
  ],
  start: 'Tap a card to play it.',
  won: 'All packed in the boxes!',
  wonIn: (moves) => `Well done! Every box is packed in ${moves} moves.`,
  to: {
    family: (what) => `${what} to its suit`,
    column: (what) => `${what} to the empty column`,
  },
  empty: {
    family: 'Empty suit: it waits for an ace',
    column: 'Empty column: it waits for a king',
  },
  tutorial: [
    ['Tap the red jack: it moves onto the black queen.', 'Pick up the red jack and put it on the black queen.'],
    ['Tap the jack: the king on top rides along!', 'Step up to the jack: the whole stack follows.'],
    ['Empty column: tap the king to move it there.', 'Put the king on the empty column.'],
    ['The 10 is free: tap it to send it to its suit.', 'The 10 is free: send it to its suit.'],
  ],
};

export const texts = spoken({ fr, en });
