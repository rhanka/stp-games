import { formats, type Translated } from '../../core/i18n';

/** What stopped the snake. */
type Cause = 'wall' | 'self';

const fr = {
  /** Each status fits on one line at 360 px: 38 characters. */
  status: {
    closed: 'Bords fermés : flèche ou Entrée.',
    open: 'Bords traversants : flèche ou Entrée.',
    started: 'C’est parti ! Mangez les fruits.',
    refused: 'Demi-tour refusé : on continue.',
    facingRight: 'Pas à gauche : le serpent va à droite.',
    eaten: (fruits: string) => `Bravo ! ${fruits}.`,
    won: 'Grille remplie : quelle belle partie !',
    stopped: (cause: Cause): string => (cause === 'self' ? 'Le serpent s’est arrêté sur son corps.' : 'Le serpent s’est arrêté contre un mur.'),
  },
  fruits: (count: number) => (count === 0 ? 'aucun fruit mangé' : formats.fr.count(count, { one: 'fruit mangé', other: 'fruits mangés' })),
  won: (fruits: string) => `Grille remplie : ${fruits}. Quelle belle partie !`,
  lost: (cause: Cause, fruits: string) =>
    `Le serpent s’est arrêté ${cause === 'self' ? 'sur son propre corps' : 'contre un mur'}. Bien joué : ${fruits}.`,

  fruitLabel: (count: number) => `Fruits : ${count}`,
  lengthLabel: (count: number) => `Longueur : ${count}`,
  startTitle: 'À vous de guider le serpent !',
  startTouch: 'Glissez ou touchez les flèches.',
  startKeys: 'Flèches du clavier acceptées aussi.',
  endWon: 'Grille remplie !',
  endWonDetail: (fruits: string) => `Formidable : ${fruits}.`,
  endLost: 'Le serpent s’est arrêté',
  endLostDetail: (cause: Cause, fruits: string) => `${cause === 'self' ? 'Son corps touché' : 'Mur touché'} — ${fruits}.`,
  endAgain: 'Recommencez quand vous voulez.',
};

export type Texts = typeof fr;

export const texts: Translated<Texts> = {
  fr,
  en: {
    status: {
      closed: 'Closed edges: press an arrow to go.',
      open: 'Open edges: press an arrow to go.',
      started: 'Off you go! Eat the fruit.',
      refused: 'No U-turns: the snake keeps going.',
      facingRight: 'Not left: the snake is facing right.',
      eaten: (fruits) => `Yum! ${fruits}.`,
      won: 'The grid is full: what a great game!',
      stopped: (cause) => (cause === 'self' ? 'The snake bumped into itself.' : 'The snake bumped into a wall.'),
    },
    fruits: (count) => (count === 0 ? 'no fruit eaten' : formats.en.count(count, { one: 'fruit eaten', other: 'fruits eaten' })),
    won: (fruits) => `The grid is full: ${fruits}. What a great game!`,
    lost: (cause, fruits) => `The snake bumped into ${cause === 'self' ? 'itself' : 'a wall'}. Well played: ${fruits}.`,

    fruitLabel: (count) => `Fruit: ${count}`,
    lengthLabel: (count) => `Length: ${count}`,
    startTitle: 'Your turn to guide the snake!',
    startTouch: 'Swipe, or tap the arrows.',
    startKeys: 'The arrow keys work too.',
    endWon: 'The grid is full!',
    endWonDetail: (fruits) => `Amazing: ${fruits}.`,
    endLost: 'The snake has stopped',
    endLostDetail: (cause, fruits) => `${cause === 'self' ? 'It bumped into itself' : 'It bumped into a wall'}: ${fruits}.`,
    endAgain: 'Play again whenever you like.',
  },
};
