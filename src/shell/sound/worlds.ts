import type { WorldId } from '../../audio/worlds';

/** The music of each game: one line for each, and one for each place of a game that has its own. A game that is not here is silent, and shows no button for the sound. */
const WORLDS: Readonly<Record<string, WorldId>> = {
  // Quiet, for a board to look at.
  echecs: 'jardin',
  dames: 'jardin',
  'aligne-4': 'jardin',
  reversi: 'jardin',
  // A light clockwork, for words, numbers and ways to find.
  sudoku: 'horloge',
  demineur: 'horloge',
  'tableau-cache': 'horloge',
  'un-chat-par-jardin': 'jardin',
  'mot-mystere': 'horloge',
  'jardin-des-nombres': 'horloge',
  labyrinthe: 'horloge',
  'dix-par-boite': 'horloge',
  'ecris-et-hop': 'horloge',
  cube: 'horloge',
  'sur-la-glace': 'ruisseau',
  'bloc-qui-roule': 'jardin',
  'dernier-pion': 'coin-du-feu',
  'caisses-au-quai': 'ruisseau', // the water under the planks
  // The calm of cards by the fire.
  solitaire: 'coin-du-feu',
  paires: 'coin-du-feu',
  mahjong: 'coin-du-feu',
  cascade: 'coin-du-feu',
  'a-sa-place': 'coin-du-feu', // a text to read, in a quiet room
  // Running water, for the games of skill.
  'petit-saut': 'ruisseau',
  'petit-saut/marche': 'fanfare', // a market has its band, in the rain too
  'bond-par-bond': 'ruisseau', // numbers, but on the stones of a pond
  asteroides: 'ruisseau',
  briques: 'ruisseau',
  bulles: 'ruisseau',
  envahisseurs: 'ruisseau',
  serpent: 'ruisseau',
  verger: 'ruisseau',
  // A small fair.
  flipper: 'fanfare',
  // The race: electric, then one for each landscape.
  course: 'neons',
  degringolade: 'neons',
  'course/plage': 'rivage',
  'course/montagne': 'canyon',
  'poudre-d-escampette': 'fanfare', // the band of the village waits at the finish
};

/** `place`: where the round takes place, as the game says it. Without a line of its own, it has the music of the game. */
export function worldOf(id: string, place?: string): WorldId | undefined {
  const line = place !== undefined && Object.hasOwn(WORLDS, `${id}/${place}`) ? `${id}/${place}` : id;
  return Object.hasOwn(WORLDS, line) ? WORLDS[line] : undefined;
}
