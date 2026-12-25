/** Every text of the game, in French and in English. Each status fits on one line at 360 px: 38 characters at most. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

const cards = (count: number): string => `${count} carte${count > 1 ? 's' : ''}`;

export const fr = {
  title: 'Solitaire',
  summary: 'Range les cinquante-deux cartes par famille, de l’as au roi, à ton rythme.',
  learning: 'Ordonner les nombres, repérer les familles, anticiper plusieurs coups et revenir sur un choix.',
  rules: [
    'Range chaque famille sur sa pile, de l’as (A) au roi (R). V est le valet et D la dame.',
    'Dans les colonnes, pose les cartes en descendant : une rouge sur une noire, une noire sur une rouge.',
    'Seul un roi, avec sa suite, peut aller sur une colonne vide.',
    'Touche une carte pour l’envoyer à sa meilleure place, ou fais-la glisser où tu veux.',
    'Touche la pioche pour retourner des cartes. Quand elle est vide, touche-la pour la refaire.',
    'Annuler revient en arrière autant de fois que tu veux, et Indice propose un coup.',
    ['', 'Au clavier : flèches et Entrée pour prendre une carte, choisir sa place et la poser ; X pour annuler.'],
    'En 3D, fais glisser le tapis pour tourner autour de la table. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  draw: { label: 'Pioche', one: 'Une carte', three: 'Trois cartes' },
  deal: { label: 'Donne', chance: 'Au hasard', winnable: 'Toujours gagnable' },
  set: { label: 'Décor', classic: 'Plateau de bois', real: 'Tapis et lampe' },
  view: 'Vue',

  // Names of the cards, with the letters written on them: their outlines for the 3D view are in letters.ts.
  /** In the order of the suits: see rules.ts. */
  suits: ['pique', 'cœur', 'trèfle', 'carreau'] as readonly string[],
  figures: { 1: 'as', 11: 'valet', 12: 'dame', 13: 'roi' } as Record<number, string>,
  letters: { 1: 'A', 11: 'V', 12: 'D', 13: 'R' } as Record<number, string>,
  card: (rank: string, suit: string) => `${rank} de ${suit}`,

  // What a move does. `what` is a card or a number of cards.
  cards,
  toSuit: (what: string) => `${what} vers sa famille`,
  toEmpty: (what: string) => `${what} sur la colonne vide`,
  toCard: (what: string, card: string) => `${what} sur ${card}`,
  recycled: 'La pioche est refaite.',
  drawn: (card: string) => `Pioche : ${card}`,

  // What the cursor is on
  button: (label: string) => `Bouton ${label}`,
  emptyColumn: (column: number) => `Colonne ${column} : vide`,
  column: (column: number, count: number, card: string) => `Colonne ${column}${count > 1 ? `, ${count} cartes` : ''} : ${card}`,
  stock: (count: number): string => (count > 0 ? `Pioche : ${cards(count)}` : 'Pioche vide'),
  waste: (card: string | null): string => (card === null ? 'Aucune carte retournée' : `Carte retournée : ${card}`),
  suit: (suit: string, count: number) => `Famille de ${suit} : ${cards(count)}`,

  start: 'Touche une carte ou la pioche.',
  stuck: 'Plus de coup utile. Annule ou arrête.',
  ready: 'Tout est visible : touche « Ranger ».',
  won: 'Toutes les familles sont rangées !',
  wonIn: (moves: number) => `Bravo, les quatre familles sont rangées en ${moves} coups.`,
  nothingToUndo: 'Rien à annuler.',
  undone: 'Coup annulé.',
  noPlace: (card: string) => `Pas de place pour : ${card}`,
  noStock: 'La pioche est vide.',
  /** A move that is proposed, or a place that is looked at. */
  idea: (move: string) => `${move} ?`,
  searching: 'Je cherche une idée…',
  noIdea: 'Pas d’idée ici : essaie « Annuler ».',
  ideaStock: 'Idée : touche la pioche.',
  tidying: 'Les cartes se rangent toutes seules.',
  stopped: (placed: number) => `Cette donne était coincée, cela arrive souvent. Cartes rangées : ${placed}.`,
  thanks: 'Merci pour cette partie !',

  buttons: { undo: 'Annuler', finish: 'Ranger', stop: 'Arrêter', hint: 'Indice' },
  help: 'Glisse la table pour tourner autour.',
};

const some = (count: number): string => `${count} card${count > 1 ? 's' : ''}`;

export const en: typeof fr = {
  title: 'Solitaire',
  summary: 'Sort the fifty-two cards by suit, from ace to king, and take your time.',
  learning: 'Putting numbers in order, telling suits apart, planning several moves and changing your mind.',
  rules: [
    'Build each suit on its own pile, from the ace (A) to the king (K). J is the jack and Q the queen.',
    'In the columns, place the cards in descending order: a red one on a black one, a black one on a red one.',
    'Only a king, with the cards that follow it, can go to an empty column.',
    'Tap a card to send it to its best place, or drag it where you like.',
    'Tap the stock to turn over cards. When it is empty, tap it to start it again.',
    'Undo goes back as many times as you like, and Hint suggests a move.',
    ['', 'With the keyboard: arrow keys and Enter to pick up a card, choose its place and put it down; X to undo.'],
    'In 3D, drag the cloth to turn around the table. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  draw: { label: 'Draw', one: 'One card', three: 'Three cards' },
  deal: { label: 'Deal', chance: 'Any deal', winnable: 'Always winnable' },
  set: { label: 'Look', classic: 'Wooden tray', real: 'Baize and lamp' },
  view: 'View',

  suits: ['spades', 'hearts', 'clubs', 'diamonds'],
  figures: { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' },
  letters: { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' },
  card: (rank, suit) => `${rank} of ${suit}`,

  cards: some,
  toSuit: (what) => `${what} to its suit`,
  toEmpty: (what) => `${what} to empty column`,
  toCard: (what, card) => `${what} on ${card}`,
  recycled: 'The stock starts again.',
  drawn: (card) => `Drawn: ${card}`,

  button: (label) => `${label} button`,
  emptyColumn: (column) => `Column ${column}: empty`,
  column: (column, count, card) => `Column ${column}${count > 1 ? `, ${count} cards` : ''}: ${card}`,
  stock: (count) => (count > 0 ? `Stock: ${some(count)}` : 'Empty stock'),
  waste: (card) => (card === null ? 'No card turned over' : `Face up: ${card}`),
  suit: (suit, count) => `Pile of ${suit}: ${some(count)}`,

  start: 'Tap a card or the stock.',
  stuck: 'No useful move left. Undo or stop.',
  ready: 'All cards are showing: tap “Finish”.',
  won: 'All four suits are complete!',
  wonIn: (moves) => `Well done! All four suits are complete in ${moves} moves.`,
  nothingToUndo: 'Nothing to undo.',
  undone: 'Move undone.',
  noPlace: (card) => `No place for: ${card}`,
  noStock: 'The stock is empty.',
  idea: (move) => `${move}?`,
  searching: 'Looking for an idea…',
  noIdea: 'No idea here: try “Undo”.',
  ideaStock: 'Idea: tap the stock.',
  tidying: 'The cards sort themselves.',
  stopped: (placed) => `This deal was stuck, it often happens. Cards on the piles: ${placed}.`,
  thanks: 'Thank you for playing!',

  buttons: { undo: 'Undo', finish: 'Finish', stop: 'Stop', hint: 'Hint' },
  help: 'Drag the table to turn around it.',
};

export const texts = spoken({ fr, en });
