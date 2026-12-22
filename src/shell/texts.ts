import { language, type Text, type Translated } from '../core/i18n';

const fr = {
  appTitle: 'Jeux en famille',
  lead: 'Des jeux libres et gratuits, sans publicité ni compte.',
  noGame: 'Aucun jeu n’est disponible pour le moment.',
  players: { 1: '1 joueur', 2: '2 joueurs', '1-2': '1 ou 2 joueurs' },
  notFound: 'Jeu introuvable',
  seeAll: 'Voir tous les jeux',
  language: 'Langue',

  allGames: 'Tous les jeux',
  onlyFrench: 'Ce jeu est en français pour le moment.',
  play: 'Jouer',
  rules: 'Règles',
  learning: 'Ce que l’on apprend',
  failed: 'Ce jeu a rencontré un problème et la partie s’est arrêtée.',

  board: (title: string) => `Plateau du jeu ${title}`,
  displayLost: 'L’affichage du jeu a été interrompu. La partie est en pause jusqu’à son retour.',
  noDisplay: 'Ce navigateur ne peut pas afficher le jeu : WebGL2 n’est pas disponible.',
  score: (points: string) => `Score : ${points}`,
  pause: 'Pause',
  resume: 'Reprendre',
  restart: 'Recommencer',
  leave: 'Quitter la partie',

  results: { won: 'Gagné', lost: 'Perdu', draw: 'Égalité', finished: 'Partie terminée' },
  again: 'Rejouer',
  options: 'Options',
  otherGames: 'Autres jeux',
};

export const texts: Translated<typeof fr> = {
  fr,
  en: {
    appTitle: 'Family games',
    lead: 'Free and open games, with no ads and no account.',
    noGame: 'There are no games here for now.',
    players: { 1: '1 player', 2: '2 players', '1-2': '1 or 2 players' },
    notFound: 'Game not found',
    seeAll: 'See all the games',
    language: 'Language',

    allGames: 'All games',
    onlyFrench: 'This game is in French for now.',
    play: 'Play',
    rules: 'Rules',
    learning: 'What you learn',
    failed: 'Something went wrong in this game, so the round has stopped.',

    board: (title) => `${title} game board`,
    displayLost: 'The game cannot be drawn right now. The round is paused until it comes back.',
    noDisplay: 'This browser cannot show the game: WebGL2 is not available.',
    score: (points) => `Score: ${points}`,
    pause: 'Pause',
    resume: 'Resume',
    restart: 'Start again',
    leave: 'Leave the game',

    results: { won: 'Game won', lost: 'Game lost', draw: 'It’s a draw', finished: 'Game over' },
    again: 'Play again',
    options: 'Options',
    otherGames: 'Other games',
  },
};

/** Texts of the shell in the current language. A component that calls it follows a change of language. */
export const t = () => texts[language.value];

/** One text in every language, for what is kept and shown later. */
export const inEveryLanguage = (pick: (texts: typeof fr) => string): Text => ({ fr: pick(texts.fr), en: pick(texts.en) });
