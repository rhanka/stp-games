/** Every text of the game, in French and in English. Each status fits on one line at 360 px. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

/** What stopped the snake. */
type Cause = 'wall' | 'self';

export const fr = {
  title: 'Serpent',
  summary: 'Guide le serpent pour manger les fruits, grandir et remplir la grille.',
  learning: 'Repérage dans un quadrillage, anticipation et douceur dans les gestes.',
  rules: [
    ['Glisse le doigt sur la grille ou touche les flèches de la croix directionnelle.', 'Au clavier : utilise les touches fléchées, ou Entrée pour partir.'],
    'Chaque fruit mangé allonge le serpent d’une case.',
    'En bords fermés, les murs arrêtent le serpent ; en bords traversants, ils le font réapparaître de l’autre côté.',
    'Toucher un mur en bords fermés, ou son propre corps, arrête le serpent.',
    'Le demi-tour est refusé. La grille entièrement remplie est une victoire.',
  ] as Words[],
  walls: { label: 'Les bords de la grille', stop: 'Bords fermés', wrap: 'Bords traversants' },
  speed: { label: 'Vitesse', slow: 'Lente', medium: 'Moyenne', fast: 'Rapide' },

  invites: {
    stop: ['Bords fermés : glisse pour partir.', 'Bords fermés : flèche ou Entrée pour partir.'] as Words,
    wrap: ['Bords traversants : glisse pour partir.', 'Bords traversants : flèche ou Entrée.'] as Words,
  },
  started: 'C’est parti ! Mange les fruits.',
  refused: 'Demi-tour refusé : le serpent continue.',
  facingRight: 'Cap à droite : choisis une autre flèche.',
  eaten: (fruits: string) => `Bravo ! ${fruits}.`,
  full: 'Grille remplie : quelle belle partie !',
  stopped: (cause: Cause): string => (cause === 'self' ? 'Le serpent s’est arrêté sur son corps.' : 'Le serpent s’est arrêté contre un mur.'),

  fruits: (count: number): string => (count === 0 ? 'aucun fruit mangé' : count === 1 ? '1 fruit mangé' : `${count} fruits mangés`),
  won: (fruits: string) => `Grille remplie : ${fruits}. Quelle belle partie !`,
  lost: (cause: Cause, fruits: string) => `Le serpent s’est arrêté ${cause === 'self' ? 'sur son propre corps' : 'contre un mur'}. Bien joué : ${fruits}.`,

  // On the grid
  fruitCount: (count: number) => `Fruits : ${count}`,
  length: (count: number) => `Longueur : ${count}`,
  guide: 'À toi de guider le serpent !',
  /** Under the name of the game. */
  help: ['Glisse ou touche les flèches.', 'Flèches du clavier, ou Entrée.'] as Words,
  endWon: 'Grille remplie !',
  endWonDetail: (fruits: string) => `Formidable : ${fruits}.`,
  endLost: 'Le serpent s’est arrêté',
  endLostDetail: (cause: Cause, fruits: string) => `${cause === 'self' ? 'Son corps touché' : 'Mur touché'} — ${fruits}.`,
  again: 'Recommence quand tu veux.',
};

export type Texts = typeof fr;

export const en: Texts = {
  title: 'Hungry Snake',
  summary: 'Guide the snake to the fruit, grow longer and longer, and fill the whole grid.',
  learning: 'Finding your way on a grid, thinking ahead and moving gently.',
  rules: [
    ['Swipe on the grid, or tap the arrow buttons.', 'With the keyboard: use the arrow keys, or Enter to set off.'],
    'Each fruit makes the snake one square longer.',
    'With closed edges, the walls stop the snake. With open edges, it comes back on the other side.',
    'The round ends when the snake bumps into a wall or into its own body.',
    'The snake cannot turn straight back. Fill the whole grid and you win!',
  ],
  walls: { label: 'Edges of the grid', stop: 'Closed edges', wrap: 'Open edges' },
  speed: { label: 'Speed', slow: 'Slow', medium: 'Medium', fast: 'Fast' },

  invites: {
    stop: ['Closed edges: swipe to set off.', 'Closed edges: arrow or Enter to set off.'],
    wrap: ['Open edges: swipe to set off.', 'Open edges: arrow or Enter to set off.'],
  },
  started: 'Off you go! Eat the fruit.',
  refused: 'No turning back: the snake keeps going.',
  facingRight: 'It is facing right: pick another arrow.',
  eaten: (fruits) => `Yum! ${fruits}.`,
  full: 'The grid is full: what a great game!',
  stopped: (cause) => (cause === 'self' ? 'The snake bumped into itself.' : 'The snake bumped into a wall.'),

  fruits: (count) => (count === 0 ? 'no fruit eaten' : count === 1 ? '1 fruit eaten' : `${count} fruits eaten`),
  won: (fruits) => `The grid is full: ${fruits}. What a great game!`,
  lost: (cause, fruits) => `The snake bumped into ${cause === 'self' ? 'itself' : 'a wall'}. Well played: ${fruits}.`,

  fruitCount: (count) => `Fruit: ${count}`,
  length: (count) => `Length: ${count}`,
  guide: 'The snake is all yours!',
  help: ['Swipe, or tap the arrows.', 'Arrow keys, or Enter.'],
  endWon: 'The grid is full!',
  endWonDetail: (fruits) => `Amazing: ${fruits}.`,
  endLost: 'The snake has stopped',
  endLostDetail: (cause, fruits) => `${cause === 'self' ? 'It bumped into itself' : 'It bumped into a wall'} — ${fruits}.`,
  again: 'Play again whenever you like.',
};

export const texts = spoken({ fr, en });
