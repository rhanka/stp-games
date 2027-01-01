/** Every text of the catalogue screens, in French and in English. texts.test.ts compares both. */
import { spoken } from '../../core/i18n';

export const fr = {
  home: 'Jeux en famille',
  lead: 'Des jeux libres et gratuits, sans publicité ni compte.',
  featured: 'À l’affiche',
  play: 'Jouer',
  last: 'Dernier jeu',
  playAgain: 'Rejouer',
  parents: 'Parents',
  none: 'Aucun jeu n’est disponible pour le moment.',

  // Shelves
  newGames: 'Nouveautés',
  isNew: 'Nouveau',
  pinned: 'Épinglés',
  /** Said to a screen reader when the other boxes have come. */
  allHere: (count: number) => `Tous les jeux sont là : ${count}.`,
  seeAll: (count: number) => `Tout voir (${count})`,
  pin: 'Épingler',
  pinGame: (game: string) => `Épingler ${game}`,
  pinnedNow: 'Épinglé',
  order: 'Changer l’ordre',
  orderDone: 'Terminé',
  isPinned: (game: string) => `${game} : épinglé.`,
  isUnpinned: (game: string) => `${game} : épingle retirée.`,

  // Ages. A shelf, never a verdict: no word says that a game is for the small ones
  age: 'Jeux pour…',
  allAges: 'Tous les âges',
  allShort: 'Tous',
  teens: 'Ados',
  adults: '15 ans et +', // one line beside « Tout voir » on the narrowest phone
  ages: (from: string, to?: string) => (to ? `De ${from} à ${to} ans` : `À partir de ${from} ans`),
  ageShown: (age: string, count: string) => `${age} : ${count}.`,

  // Search
  search: 'Rechercher',
  allGames: 'Tous les jeux',
  sort: 'Trier par',
  ourOrder: 'Notre choix',
  sorts: { name: 'Nom', recent: 'Joués récemment', category: 'Catégorie' },
  otherGames: 'Autres jeux',
  /** In display order. The last two come from the number of players, and from a game without a category. */
  categories: { escape: 'Escape games', reflexion: 'Réflexion', grilles: 'Grilles et mots', plateaux: 'Jeux de plateau', pousser: 'Pousser, glisser, tourner', sport: 'Courses et sports', adresse: 'Adresse', memoire: 'Mémoire', calcul: 'Calcul', cartes: 'Cartes', two: 'À deux', others: 'Autres' },
  players: { 1: '1 joueur', 2: '2 joueurs', '1-2': '1 ou 2 joueurs', '1-4': '1 à 4 joueurs' },
  filters: 'Montrer seulement',
  count: (count: number) => (count === 0 ? 'Aucun jeu trouvé' : `${count} ${count > 1 ? 'jeux' : 'jeu'}`),
  nothing: (query: string) => `Aucun jeu ne correspond à « ${query} ». Essaie un mot plus court, ou une catégorie comme « mémoire ».`,
  nothingHere: 'Aucun jeu ne correspond à ces choix.',
  showAll: 'Voir tous les jeux',

  // What stays on the device
  kept: 'Tes choix restent sur cet appareil',
  keptDetail: 'Les épingles, leur ordre, le tri, le choix « Jeux pour… » et la date de la dernière partie de chaque jeu. Aucun score, aucun envoi.',
  erase: 'Effacer mes choix',
  erased: 'Tes choix sont effacés de cet appareil.',
};

export type Texts = typeof fr;

export const en: Texts = {
  home: 'Family games',
  lead: 'Free games for the whole family, with no ads.',
  featured: 'Featured',
  play: 'Play',
  last: 'Last game',
  playAgain: 'Play again',
  parents: 'Parents',
  none: 'No game is available for now.',

  newGames: 'New',
  isNew: 'New',
  pinned: 'Pinned',
  allHere: (count) => `All the games are here: ${count}.`,
  seeAll: (count) => `See all (${count})`,
  pin: 'Pin',
  pinGame: (game) => `Pin ${game}`,
  pinnedNow: 'Pinned',
  order: 'Change the order',
  orderDone: 'Done',
  isPinned: (game) => `${game}: pinned.`,
  isUnpinned: (game) => `${game}: no longer pinned.`,

  age: 'Games for…',
  allAges: 'All ages',
  allShort: 'All',
  teens: 'Teens',
  adults: '15 and over',
  ages: (from, to) => (to ? `Ages ${from} to ${to}` : `Ages ${from} and up`),
  ageShown: (age, count) => `${age}: ${count}.`,

  search: 'Search',
  allGames: 'All games',
  sort: 'Sort by',
  ourOrder: 'Our choice',
  sorts: { name: 'Name', recent: 'Recently played', category: 'Category' },
  otherGames: 'Other games',
  categories: { escape: 'Escape rooms', reflexion: 'Thinking', grilles: 'Grids and words', plateaux: 'Board games', pousser: 'Push, slide, turn', sport: 'Races and sports', adresse: 'Skill', memoire: 'Memory', calcul: 'Numbers', cartes: 'Cards', two: 'For two players', others: 'Others' },
  players: { 1: '1 player', 2: '2 players', '1-2': '1 or 2 players', '1-4': '1 to 4 players' },
  filters: 'Show only',
  count: (count) => (count === 0 ? 'No game found' : `${count} ${count > 1 ? 'games' : 'game'}`),
  nothing: (query) => `No game matches “${query}”. Try a shorter word, or a category such as “memory”.`,
  nothingHere: 'No game matches these choices.',
  showAll: 'Show all games',

  kept: 'Your choices stay on this device',
  keptDetail: 'The pins, their order, the sort, the choice “Games for…” and the date of the last round of each game. No score, nothing sent.',
  erase: 'Erase my choices',
  erased: 'Your choices are erased from this device.',
};

export const texts = spoken({ fr, en });
