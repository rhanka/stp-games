import type { WorldId } from '../../audio/worlds';

/** The music of each game: one line for each. A game that is not here is silent, and shows no button for the sound. */
const WORLDS: Readonly<Record<string, WorldId>> = {
  // Quiet, for a board to look at.
  echecs: 'jardin',
  dames: 'jardin',
  'aligne-4': 'jardin',
  reversi: 'jardin',
  // A light clockwork, for words, numbers and ways to find.
  sudoku: 'horloge',
  demineur: 'horloge',
  'mot-mystere': 'horloge',
  'jardin-des-nombres': 'horloge',
  labyrinthe: 'horloge',
  'dix-par-boite': 'horloge',
  'ecris-et-hop': 'horloge',
  // The calm of cards by the fire.
  solitaire: 'coin-du-feu',
  paires: 'coin-du-feu',
  mahjong: 'coin-du-feu',
  cascade: 'coin-du-feu',
  'a-sa-place': 'coin-du-feu', // a text to read, in a quiet room
  // Running water, for the games of skill.
  'petit-saut': 'ruisseau',
  'bond-par-bond': 'ruisseau', // numbers, but on the stones of a pond
  asteroides: 'ruisseau',
  briques: 'ruisseau',
  bulles: 'ruisseau',
  envahisseurs: 'ruisseau',
  serpent: 'ruisseau',
  verger: 'ruisseau',
  // A small fair.
  flipper: 'fanfare',
  course: 'fanfare',
};

export const worldOf = (id: string): WorldId | undefined => (Object.hasOwn(WORLDS, id) ? WORLDS[id] : undefined);
