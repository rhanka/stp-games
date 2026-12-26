/** Every text of Les quatre escaliers, in French and in English. */
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Les quatre escaliers',
  summary: 'Quatre escaliers qui montent de 1, 2, 3 et 4 jusqu’au roi, sans tenir compte des couleurs.',
  learning: 'Compter par bonds modulo 13 et garder les petites cartes accessibles.',
  rules: [
    'Chaque escalier monte sans tenir compte de la couleur : +1, +2, +3 ou +4 en revenant après le roi (R = 13).',
    'Le rang attendu est toujours écrit sous chaque escalier. V vaut 11, D vaut 12 et R vaut 13.',
    'La pioche retourne une carte à la fois. Pose-la sur un escalier ou sur une des quatre piles d’attente.',
    'Seule la carte du dessus d’une pile d’attente ou de la défausse peut partir vers un escalier.',
    'Facile montre les trois prochaines cartes et offre un second tour ; moyen en montre une ; difficile aucune.',
    'Touche une carte pour l’envoyer à sa meilleure place, ou fais-la glisser où tu veux.',
  ],
  start: 'Touche la pioche ou une carte pour jouer.',
  won: 'Les quatre escaliers atteignent le roi !',
  wonIn: (moves: number) => `Bravo, les quatre escaliers sont complets en ${moves} coups.`,
  to: {
    stair: (what: string) => `${what} sur un escalier`,
    wait: (what: string) => `${what} sur une pile d’attente`,
    waste: (what: string) => `${what} sur la défausse`,
  },
  empty: {
    stair: 'Escalier vide',
    wait: 'Pile d’attente vide',
    waste: 'Défausse vide',
  },
  tutorial: [
    ['Touche la pioche pour retourner une carte.', 'Appuie sur Entrée sur la pioche pour piocher.'],
    ['Le 2 va sur le premier escalier : touche-le.', 'Envoie le 2 sur le premier escalier.'],
    ['Ce roi ne va nulle part : pose-le en attente.', 'Pose ce roi sur une pile d’attente.'],
    ['Le 4 attend en haut : envoie-le sur +2.', 'Envoie le 4 de la pile sur l’escalier +2.'],
  ],
};

export const en: typeof fr = {
  title: 'Four Staircases',
  summary: 'Four staircases that climb by 1, 2, 3 and 4 up to the king, regardless of suit.',
  learning: 'Counting by steps modulo 13 and keeping low cards within reach.',
  rules: [
    'Each staircase climbs regardless of suit: +1, +2, +3 or +4, wrapping after the king (K = 13).',
    'The next rank needed is always shown under each staircase. J is 11, Q is 12 and K is 13.',
    'The stock turns one card at a time. Place it on a staircase or on one of four waiting piles.',
    'Only the top card of a waiting pile or the waste pile can leave for a staircase.',
    'Easy previews the next three cards and gives a second pass; medium previews one; hard none.',
    'Tap a card to send it to its best place, or drag it where you like.',
  ],
  start: 'Tap the stock or a card to play.',
  won: 'All four staircases reach the king!',
  wonIn: (moves) => `Well done! Every staircase is complete in ${moves} moves.`,
  to: {
    stair: (what) => `${what} onto a staircase`,
    wait: (what) => `${what} onto a waiting pile`,
    waste: (what) => `${what} onto the waste pile`,
  },
  empty: {
    stair: 'Empty staircase',
    wait: 'Empty waiting pile',
    waste: 'Empty waste pile',
  },
  tutorial: [
    ['Tap the stock to turn a card.', 'Press Enter on the stock to draw a card.'],
    ['The 2 fits the first staircase: tap it.', 'Send the 2 onto the first staircase.'],
    ['This king has no staircase yet: park it.', 'Park this king on a waiting pile.'],
    ['The 4 sits on top: send it to +2.', 'Send the 4 from the pile to +2.'],
  ],
};

export const texts = spoken({ fr, en });
