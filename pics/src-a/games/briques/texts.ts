/** Every text of the game, in French and in English. Each status fits on one line at 360 px. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export const fr = {
  title: 'Briques du jardin',
  summary: 'Un casse-briques paisible : suis la balle, casse six motifs du jardin et ne perds pas tes trois balles.',
  learning: 'Estimer un angle de rebond selon le point d’impact pour viser les briques.',
  rules: [
    ['Déplace la raquette avec le doigt ou la souris.', 'Déplace la raquette avec les flèches gauche et droite.'],
    ['Pour lancer, relâche le doigt.', 'Pour lancer, appuie sur Espace.'],
    'Le point d’impact oriente la balle : au centre elle monte tout droit, sur les côtés elle part en diagonale.',
    'Les briques à pois se cassent en un coup ; les briques rayées demandent deux coups.',
    'Tu as trois balles par partie. Termine les six motifs de jardin pour gagner.',
  ] as Words[],
  paddle: { label: 'Raquette', classic: 'Classique', wide: 'Large (plus facile)' },
  view: 'Vue',

  /** In the order of the levels. */
  gardens: ['La tulipe', 'Le soleil', 'Le papillon', 'L’arrosoir', 'L’abeille', 'Le pommier'],
  level: (level: number, garden: string) => `Niveau ${level} — ${garden}`,
  start: (level: string) => `${level}. Lance la balle !`,
  ballLost: (left: number) => `Balle perdue ! Il reste ${left} ${left === 1 ? 'balle' : 'balles'}.`,
  noBall: 'Plus de balles. La partie est terminée…',
  allClear: 'Bravo ! Tous les jardins sont terminés !',
  clear: 'Motif terminé ! Niveau suivant…',
  won: 'Bravo ! Tu as terminé les six jardins.',
  lost: 'Partie terminée. Tu peux commencer une nouvelle partie.',

  // On the canvas
  launch: 'Lancer la balle',
  clearTitle: 'Motif terminé !',
  wonTitle: 'Bravo !',
  wonDetail: 'Tu as terminé les six jardins.',
  lostTitle: 'Plus de balles',
  lostDetail: 'La partie est terminée.',
};

export const en: typeof fr = {
  title: 'Garden Bricks',
  summary: 'A calm game of ball and bricks: clear six garden pictures and don’t lose your three balls.',
  learning: 'Guessing how a ball will bounce, to aim at the bricks you want.',
  rules: [
    ['Move the paddle with your finger or the mouse.', 'Move the paddle with the left and right arrow keys.'],
    ['To launch the ball, lift your finger.', 'To launch the ball, press Space.'],
    'The middle of the paddle sends the ball straight up. The sides send it off at an angle.',
    'Dotted bricks break in one hit. Striped bricks need two.',
    'You have three balls. Clear all six garden pictures to win.',
  ],
  paddle: { label: 'Paddle', classic: 'Classic', wide: 'Wide (easier)' },
  view: 'View',

  gardens: ['Tulip', 'Sun', 'Butterfly', 'Watering can', 'Bee', 'Apple tree'],
  level: (level, garden) => `Level ${level} — ${garden}`,
  start: (level) => `${level}. Launch the ball!`,
  ballLost: (left) => `Ball lost! ${left} ${left === 1 ? 'ball' : 'balls'} left.`,
  noBall: 'No balls left. The game is over…',
  allClear: 'Well done! All six gardens are clear!',
  clear: 'Garden cleared! Next level…',
  won: 'Well done! You cleared all six gardens.',
  lost: 'The game is over. You can start a new one.',

  launch: 'Launch the ball',
  clearTitle: 'Garden cleared!',
  wonTitle: 'Well done!',
  wonDetail: 'You cleared all six gardens.',
  lostTitle: 'No balls left',
  lostDetail: 'The game is over.',
};

export const texts = spoken({ fr, en });
