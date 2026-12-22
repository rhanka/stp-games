import { formats, type Translated } from '../../core/i18n';
import type { Garden } from './rules';

const fr = {
  gardens: {
    tulip: 'La tulipe',
    sun: 'Le soleil',
    butterfly: 'Le papillon',
    wateringCan: 'L’arrosoir',
    bee: 'L’abeille',
    appleTree: 'Le pommier',
  } satisfies Record<Garden, string>,
  level: (level: number, garden: string) => `Niveau ${level} — ${garden}`,

  /** With `level`, each status fits on one line at 360 px: 38 characters. */
  status: {
    intro: (level: string) => `${level}. Lancez !`,
    ballLost: (left: number) => `Balle perdue ! Il reste ${formats.fr.count(left, { one: 'balle', other: 'balles' })}.`,
    noBall: 'Plus de balles : la partie est finie.',
    levelClear: 'Motif terminé ! Niveau suivant…',
    allClear: 'Bravo ! Les six jardins sont finis !',
  },
  won: 'Bravo ! Vous avez terminé les six jardins.',
  lost: 'Partie terminée. Vous pouvez commencer une nouvelle partie.',

  score: (points: number) => `Score ${formats.fr.number(points)}`,
  launch: 'Lancer la balle',
  clearTitle: 'Motif terminé !',
  wonTitle: 'Bravo !',
  wonDetail: 'Vous avez terminé les six jardins.',
  lostTitle: 'Plus de balles',
  lostDetail: 'La partie est terminée.',
};

export type Texts = typeof fr;

export const texts: Translated<Texts> = {
  fr,
  en: {
    gardens: {
      tulip: 'Tulip',
      sun: 'Sun',
      butterfly: 'Butterfly',
      wateringCan: 'Watering can',
      bee: 'Bee',
      appleTree: 'Apple tree',
    },
    level: (level, garden) => `Level ${level}: ${garden}`,

    status: {
      intro: (level) => `${level}. Launch!`,
      ballLost: (left) => `Ball lost! ${formats.en.count(left, { one: 'ball', other: 'balls' })} left.`,
      noBall: 'No balls left: the game is over.',
      levelClear: 'Garden cleared! Next level…',
      allClear: 'Well done! All six gardens are clear!',
    },
    won: 'Well done! You cleared all six gardens.',
    lost: 'Game over. You can start a new game if you like.',

    score: (points) => `Score ${formats.en.number(points)}`,
    launch: 'Launch the ball',
    clearTitle: 'Garden cleared!',
    wonTitle: 'Well done!',
    wonDetail: 'You cleared all six gardens.',
    lostTitle: 'No balls left',
    lostDetail: 'The game is over.',
  },
};
