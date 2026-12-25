/** The texts that every patience shares, in French and in English. A game adds its own. */
import { spoken } from '../core/i18n';
import type { Words } from '../core/words';

export const fr = {
  /** They end the rules of each game. */
  rules: [
    'Annuler revient en arrière autant de fois que tu veux, et Indice propose un coup.',
    ['', 'Au clavier : flèches et Entrée pour choisir ; X pour annuler.'],
    'En 3D, fais glisser le tapis pour tourner autour de la table.',
    ['', 'La vue au clavier : Maj et flèches pour tourner, Début (Home) pour revenir, V pour passer en 2D.'],
  ] as Words[],
  view: 'Vue',
  set: 'Décor',
  lamp: 'Tapis et lampe',
  level: { label: 'Niveau', names: ['Facile', 'Moyen', 'Difficile'] },

  suits: ['pique', 'cœur', 'trèfle', 'carreau'],
  figures: { 1: 'as', 11: 'valet', 12: 'dame', 13: 'roi' } as Readonly<Record<number, string>>,
  /** On the cards. */
  letters: { 1: 'A', 11: 'V', 12: 'D', 13: 'R' } as Readonly<Record<number, string>>,
  card: (rank: string, suit: string): string => `${rank} de ${suit}`,

  cards: (count: number): string => `${count} cartes`,
  onCard: (what: string, card: string): string => `${what} sur ${card}`,
  button: (label: string) => `Bouton ${label}`,
  under: (card: string): string => `${card}, sous une autre carte`,
  home: (card: string): string => `${card}, à sa place`,
  stock: (count: number, again: boolean): string => (count > 0 ? `Pioche : ${count} carte${count > 1 ? 's' : ''}` : again ? 'Pioche vide : elle peut recommencer' : 'Pioche vide'),
  drawn: (card: string) => `Carte piochée : ${card}`,
  recycled: 'La pioche recommence.',
  noStock: 'La pioche est finie.',

  stuck: 'Plus de chemin d’ici. Annule ou arrête.',
  ready: 'C’est gagné d’avance : touche « Ranger ».',
  damaged: 'Ta partie était abîmée. On en commence une neuve !',
  earlier: 'Ta partie reprend un peu plus tôt.',
  nothingToUndo: 'Rien à annuler.',
  undone: 'Coup annulé.',
  noPlace: (card: string) => `Pas de place pour : ${card}`,
  covered: 'Cette carte est encore sous une autre.',
  idea: (move: string) => `${move} ?`,
  searching: 'Je cherche une idée…',
  noIdea: 'Pas d’idée sûre ici : essaie « Annuler ».',
  ideaStock: 'Idée : touche la pioche.',
  tidying: 'Les cartes se rangent toutes seules.',
  stopped: (placed: number) => `Cette partie était coincée. Cartes réussies : ${placed}.`,

  buttons: { undo: 'Annuler', finish: 'Ranger', stop: 'Arrêter', hint: 'Indice' },
};

export const en: typeof fr = {
  rules: [
    'Undo goes back as many times as you like, and Hint suggests a move.',
    ['', 'With the keyboard: arrow keys and Enter to choose; X to undo.'],
    'In 3D, drag the cloth to turn around the table.',
    ['', 'The view with the keyboard: Shift and arrow keys to turn, Home to come back, V for 2D.'],
  ],
  view: 'View',
  set: 'Look',
  lamp: 'Baize and lamp',
  level: { label: 'Level', names: ['Easy', 'Medium', 'Hard'] },

  suits: ['spades', 'hearts', 'clubs', 'diamonds'],
  figures: { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' },
  letters: { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' },
  card: (rank, suit) => `${rank} of ${suit}`,

  cards: (count) => `${count} cards`,
  onCard: (what, card) => `${what} on ${card}`,
  button: (label) => `${label} button`,
  under: (card) => `${card}, under another card`,
  home: (card) => `${card}, in its place`,
  stock: (count, again) => (count > 0 ? `Stock: ${count} card${count > 1 ? 's' : ''}` : again ? 'Empty stock: it can start again' : 'Empty stock'),
  drawn: (card) => `Drawn: ${card}`,
  recycled: 'The stock starts again.',
  noStock: 'The stock is empty.',

  stuck: 'No way out from here. Undo or stop.',
  ready: 'You have won already: tap “Finish”.',
  damaged: 'Your game was damaged. Let’s start a new one!',
  earlier: 'Your game picks up a little earlier.',
  nothingToUndo: 'Nothing to undo.',
  undone: 'Move undone.',
  noPlace: (card) => `No place for: ${card}`,
  covered: 'This card still lies under another one.',
  idea: (move) => `${move}?`,
  searching: 'Looking for an idea…',
  noIdea: 'No sure idea here: try “Undo”.',
  ideaStock: 'Idea: tap the stock.',
  tidying: 'The cards sort themselves.',
  stopped: (placed) => `This round was stuck. Cards that made it: ${placed}.`,

  buttons: { undo: 'Undo', finish: 'Finish', stop: 'Stop', hint: 'Hint' },
};

export const texts = spoken({ fr, en });
