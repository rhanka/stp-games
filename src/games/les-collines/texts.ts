/** Every text of the game, in French and in English: the words shared by the patiences are in src/patience/texts.ts. */
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Les collines',
  summary: 'Dégage deux collines de cartes : une de plus ou une de moins, et le chemin fleurit.',
  learning: 'Connaître l’ordre des cartes dans les deux sens et prévoir la suite.',
  rules: [
    'Touche une carte libre qui vaut juste un de plus ou un de moins que la carte ouverte : elle va dessus.',
    'L’ordre fait le tour : 10, valet (V), dame (D), roi (R), as (A), 2. Le roi et l’as sont donc voisins.',
    'Une carte est libre quand plus aucune carte ne la couvre.',
    'Aucune carte ne va ? Touche la pioche : elle ouvre une nouvelle carte. La pioche ne passe qu’une fois.',
    'Chaque carte posée à la suite marque un point au bas de la table, et la musique monte. La pioche commence une nouvelle suite.',
    'En mode facile, un panneau montre les deux valeurs à chercher, et les collines sont plus petites.',
    'La partie est gagnée quand les deux collines sont dégagées, même s’il reste des cartes dans la pioche.',
  ],
  meadow: 'Dans la prairie',
  start: 'Pose sur la carte ouverte une carte voisine.',
  won: 'Les deux collines sont dégagées !',
  wonIn: (_: number, row: number) => `Bravo, les collines sont dégagées ! Ta plus belle suite : ${row} cartes.`,
  to: { open: () => 'Pas encore de carte ouverte' },
  ranks: { 1: 'as', 11: 'valet', 12: 'dame', 13: 'roi' } as Readonly<Record<number, string>>,
  or: (a: string, b: string) => `${a} ou ${b}`,
  look: (what: string) => `Cherche : ${what}.`,
  row: (count: number) => `${count} à la suite !`,
  needs: (what: string) => `Il faut une carte voisine : ${what}.`,
  tutorial: [
    ['Touche le 6, un voisin du 7 : une fleur pousse.', 'Choisis le 6, un voisin du 7 : une fleur pousse.'],
    ['Le roi et l’as sont voisins aussi : touche le roi.', 'Le roi et l’as sont voisins aussi : choisis le roi.'],
    ['Pas de 2 ni de 4 libre : touche la pioche.', 'Pas de 2 ni de 4 libre : choisis la pioche.'],
  ],
};

export const en: typeof fr = {
  title: 'The Hills',
  summary: 'Clear two hills of cards: one more or one less, and the path comes into flower.',
  learning: 'Knowing the order of the cards both ways and thinking ahead.',
  rules: [
    'Tap a free card that is worth just one more or one less than the open card: it goes on top of it.',
    'The order goes round: 10, jack (J), queen (Q), king (K), ace (A), 2. So the king and the ace are neighbours.',
    'A card is free once no other card lies on it.',
    'No card fits? Tap the stock: it opens a new card. You go through the stock only once.',
    'Each card played in a row scores a point at the foot of the table, and the music climbs. The stock starts a new row.',
    'In an easy deal, a sign shows the two values to look for, and the hills are smaller.',
    'You win when both hills are clear, even if cards are left in the stock.',
  ],
  meadow: 'In the meadow',
  start: 'Put a neighbour on the open card.',
  won: 'Both hills are clear!',
  wonIn: (_, row) => `Well done, the hills are clear! Your best row: ${row} cards.`,
  to: { open: () => 'No open card yet' },
  ranks: { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' },
  or: (a, b) => `${a} or ${b}`,
  look: (what) => `Look for: ${what}.`,
  row: (count) => `${count} in a row!`,
  needs: (what) => `It takes a neighbour: ${what}.`,
  tutorial: [
    ['Tap the 6, a neighbour of the 7: a flower grows.', 'Choose the 6, a neighbour of the 7: a flower grows.'],
    ['The king and the ace are neighbours too: tap the king.', 'The king and the ace are neighbours too: choose the king.'],
    ['No free 2 or 4: tap the stock.', 'No free 2 or 4: choose the stock.'],
  ],
};

// This very form: the build then puts each language in a file of its own (src/shell/build/languages.ts), and the index checks the words.
export const texts = spoken({ fr, en });
