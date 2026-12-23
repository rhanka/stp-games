// Every text of the time limits, in French and in English. Texts for a child say "tu", texts for an adult say "vous".
import type { Energy } from '../../core/energy';
import type { Amount, LimitReason, Preset } from './limits';

const minutesFr = (count: number) => `${count} ${count < 2 ? 'minute' : 'minutes'}`;
const minutesEn = (count: number) => `${count} ${count === 1 ? 'minute' : 'minutes'}`;

/** A time of the day, given in minutes after midnight. */
const clockFr = (time: number) => `${Math.floor(time / 60)} h${time % 60 === 0 ? '' : ` ${String(time % 60).padStart(2, '0')}`}`;
const clockEn = (time: number) => `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`;

const fr = {
  minutes: minutesFr,
  clock: clockFr,

  /** When an endless round is stopped. */
  stopped: 'La partie s’arrête ici. Ce n’est pas une partie perdue.',

  // Between two rounds, never during one
  last: {
    game: 'Dernière partie de ce jeu pour aujourd’hui.',
    together: 'Dernière partie de ce jeu pour aujourd’hui.',
    break: 'Dernière partie avant la pause.',
    evening: 'Dernière partie de ce jeu pour ce soir.',
  } satisfies Record<LimitReason, string>,
  left: {
    game: (minutes: number) => `Il te reste environ ${minutesFr(minutes)} de ce jeu pour aujourd’hui.`,
    together: (minutes: number) => `Il te reste environ ${minutesFr(minutes)} de jeux très toniques pour aujourd’hui.`,
    break: (minutes: number) => `Il te reste environ ${minutesFr(minutes)} avant une pause.`,
  },
  leftEvening: (time: number) => `Ce jeu est ouvert jusqu’à ${clockFr(time)}.`,
  leftGift: (minutes: number) => `Il te reste environ ${minutesFr(minutes)} données par un adulte.`,
  long: 'Tu joues depuis un bon moment. Une petite pause fait du bien : le jeu t’attend.',

  // On the catalogue
  wait: {
    closed: 'Fermé pour le moment :',
    minutes: 'Minutes à gagner',
    from: (time: number) => `Dès ${clockFr(time)}`,
    tomorrow: 'Demain',
  },
  now: {
    break: (time: number) => `C’est la pause des jeux toniques, jusqu’à ${clockFr(time)}.`,
    evening: (time: number) => `C’est l’heure calme : les jeux toniques reviennent à ${clockFr(time)}.`,
    night: (time: number) => `Les jeux se reposent pour la nuit. Ils reviennent à ${clockFr(time)}.`,
  },

  // In place of a game that waits
  closed: {
    title: {
      game: 'C’est fini pour aujourd’hui',
      together: 'C’est fini pour aujourd’hui',
      break: 'C’est l’heure d’une pause',
      evening: 'C’est l’heure des jeux calmes',
    } satisfies Record<LimitReason, string>,
    /** When the evening closes the calm games too. */
    night: 'Les jeux se reposent pour la nuit',
    game: (game: string) => `Tu as bien profité de ce jeu aujourd’hui. ${game} t’attend demain.`,
    together: (game: string) => `Tu as bien profité des jeux très toniques aujourd’hui. ${game} t’attend demain.`,
    break: (game: string, time: number) => `Tu as bien joué. ${game} t’attend à partir de ${clockFr(time)}.`,
    evening: (game: string, time: number, tomorrow: boolean) => `${game} t’attend ${tomorrow ? 'demain ' : ''}à partir de ${clockFr(time)}.`,
    minutes: (perRound: number) => `Il faudra aussi des minutes : une vraie partie d’un jeu éducatif en ajoute ${perRound}.`,
    idea: {
      game: 'C’est aussi un bon moment pour bouger, boire un verre d’eau ou regarder dehors.',
      together: 'C’est aussi un bon moment pour bouger, boire un verre d’eau ou regarder dehors.',
      break: 'Va boire un verre d’eau et raconte ta partie à quelqu’un.',
      evening: 'C’est un bon moment pour lire, dessiner ou se reposer.',
    } satisfies Record<LimitReason, string>,
    games: 'Ces jeux calmes sont ouverts',
  },

  // Settings
  energy: { calm: 'Calme', lively: 'Tonique', 'very-lively': 'Très tonique' } satisfies Record<Energy, string>,
  about: {
    calm: 'Le jeu attend. On peut s’arrêter à tout moment.',
    lively: 'Le jeu avance tout seul.',
    'very-lively': 'Le jeu avance tout seul et pousse à recommencer.',
  } satisfies Record<Energy, string>,
  title: 'Temps de jeu',
  intro: 'Des limites de temps pour les jeux toniques, avec ou sans le mode éducatif.',
  on: 'Activer les limites de temps',
  proposals: 'Ces minutes sont nos choix prudents, pas une règle médicale. C’est vous qui décidez.',
  guide: 'Repère : au Québec, on conseille moins d’une heure d’écran de loisir par jour de 2 à 5 ans, et pas plus de deux heures de 6 à 12 ans, tous les écrans compris.',
  presets: 'Choix tout prêt',
  preset: { flexible: 'Souple', balanced: 'Équilibré', strict: 'Strict' } satisfies Record<Preset, string>,
  custom: 'Vos réglages ne suivent aucun des trois choix.',
  bed: 'Heure du coucher',
  noBed: 'Ne pas en tenir compte',
  calmToo: 'Le soir, fermer aussi les jeux calmes',
  adjust: 'Ajuster et voir le temps de chaque jeu',
  summary: {
    goVery: (minutes: number) => `Jeux très toniques : ${minutesFr(minutes)} d’affilée au plus.`,
    goLively: (minutes: number) => `Jeux toniques : ${minutesFr(minutes)} d’affilée au plus.`,
    rest: (minutes: number) => `Ensuite, une pause de ${minutesFr(minutes)}. Les jeux calmes restent ouverts.`,
    very: (minutes: number) => `Chaque jeu très tonique : ${minutesFr(minutes)} par jour au plus.`,
    lively: (minutes: number) => `Chaque jeu tonique : ${minutesFr(minutes)} par jour au plus.`,
    together: (minutes: number) => `Tous les jeux très toniques ensemble : ${minutesFr(minutes)} par jour au plus.`,
    evening: (from: number, to: number) => `Pas de jeu tonique ni très tonique de ${clockFr(from)}, une heure avant le coucher, à ${clockFr(to)}.`,
    night: (from: number, to: number) => `Aucun jeu de ${clockFr(from)}, une heure avant le coucher, à ${clockFr(to)}.`,
    none: 'Aucune limite générale : le temps est seulement compté.',
    calm: 'Jeux calmes : aucune limite de durée, juste un mot gentil après 30 minutes.',
    own: (count: number) => (count < 2 ? 'Un jeu a son propre réglage.' : `${count} jeux ont leur propre réglage.`),
  },

  // The page to adjust
  page: {
    title: 'Ajuster le temps de jeu',
    back: 'Revenir aux réglages',
    amounts: 'Limites générales',
    amount: {
      goVery: 'D’affilée, jeux très toniques',
      goLively: 'D’affilée, jeux toniques',
      rest: 'Durée de la pause ensuite',
      very: 'Par jour, pour chaque jeu très tonique',
      lively: 'Par jour, pour chaque jeu tonique',
      together: 'Par jour, pour tous les jeux très toniques ensemble',
      morning: 'Réouverture le matin',
    } satisfies Record<Exclude<Amount, 'bed'>, string>,
    none: 'Sans limite',
    how: [
      'Seul le temps vraiment joué compte, sans les pauses. La page « Comment jouer » ne compte pas.',
      'La limite est regardée entre deux parties : une partie commencée va jusqu’à sa fin.',
      'L’enfant est prévenu avant sa dernière partie, jamais pendant.',
      'Le temps d’affilée repart de zéro quand les jeux toniques sont laissés de côté aussi longtemps qu’une pause.',
      'Avec le mode éducatif, la règle la plus stricte s’applique.',
    ],
    endless: (games: string) => `Jeux sans vraie fin (${games}) : la partie dure au plus cinq minutes de plus, puis s’arrête à un moment calme. Elle n’est pas comptée comme perdue.`,
    games: 'Jeu par jeu',
    gamesHelp: 'Un changement d’énergie vaut pour le temps à venir. À vitesse constante, Cascade est un jeu tonique.',
    today: (time: string) => `Aujourd’hui : ${time}`,
    level: 'Énergie',
    proposed: (level: string) => `${level} (proposé)`,
    perDay: 'Par jour',
    byLevel: (minutes: number | null) => `Selon l’énergie (${minutes === null ? 'sans limite' : minutesFr(minutes)})`,
    week: 'Les sept derniers jours',
    weekHelp: 'Le temps est compté seulement quand les limites sont activées. Les minutes données par un adulte sont comprises.',
    day: 'Jour',
    time: 'Temps',
    most: 'Jeux',
    date: (time: number) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(time),
    nothing: 'Aucun jeu',
    little: 'moins d’une minute',
  },
};

export type LimitTexts = typeof fr;

export const texts: Readonly<Record<'fr' | 'en', LimitTexts>> = {
  fr,
  en: {
    minutes: minutesEn,
    clock: clockEn,

    stopped: 'The round stops here. You did not lose it.',

    last: {
      game: 'Last round of this game for today.',
      together: 'Last round of this game for today.',
      break: 'Last round before the break.',
      evening: 'Last round of this game for this evening.',
    },
    left: {
      game: (minutes) => `You have about ${minutesEn(minutes)} of this game left for today.`,
      together: (minutes) => `You have about ${minutesEn(minutes)} of very lively games left for today.`,
      break: (minutes) => `You have about ${minutesEn(minutes)} left before a break.`,
    },
    leftEvening: (time) => `This game is open until ${clockEn(time)}.`,
    leftGift: (minutes) => `You have about ${minutesEn(minutes)} given by an adult left.`,
    long: 'You have been playing for a good while. A little break feels good: the game will wait for you.',

    wait: {
      closed: 'Closed for now:',
      minutes: 'Earn minutes',
      from: (time) => `From ${clockEn(time)}`,
      tomorrow: 'Tomorrow',
    },
    now: {
      break: (time) => `The lively games are having a break, until ${clockEn(time)}.`,
      evening: (time) => `It is quiet time: the lively games come back at ${clockEn(time)}.`,
      night: (time) => `The games are resting for the night. They come back at ${clockEn(time)}.`,
    },

    closed: {
      title: {
        game: 'That’s all for today',
        together: 'That’s all for today',
        break: 'Time for a break',
        evening: 'Time for the calm games',
      },
      night: 'The games are resting for the night',
      game: (game) => `You had a good time with this game today. ${game} will wait for you until tomorrow.`,
      together: (game) => `You had a good time with the very lively games today. ${game} will wait for you until tomorrow.`,
      break: (game, time) => `You played well. ${game} will be ready for you from ${clockEn(time)}.`,
      evening: (game, time, tomorrow) => `${game} will be ready for you ${tomorrow ? 'tomorrow ' : ''}from ${clockEn(time)}.`,
      minutes: (perRound) => `You will need minutes too: a real round of an educational game adds ${perRound}.`,
      idea: {
        game: 'It is also a good time to move around, drink some water or look outside.',
        together: 'It is also a good time to move around, drink some water or look outside.',
        break: 'Go and have a glass of water, and tell someone about your game.',
        evening: 'It is a good time to read, draw or rest.',
      },
      games: 'These calm games are open',
    },

    energy: { calm: 'Calm', lively: 'Lively', 'very-lively': 'Very lively' },
    about: {
      calm: 'The game waits. You can stop at any moment.',
      lively: 'The game moves on by itself.',
      'very-lively': 'The game moves on by itself, and makes you want to start again.',
    },
    title: 'Play time',
    intro: 'Time limits for the lively games, with or without the educational mode.',
    on: 'Turn on the time limits',
    proposals: 'These minutes are our careful choices, not a medical rule. The decision is yours.',
    guide: 'A guide: Quebec advises less than one hour of leisure screen time a day from 2 to 5, and no more than two hours from 6 to 12, all screens together.',
    presets: 'Ready choice',
    preset: { flexible: 'Flexible', balanced: 'Balanced', strict: 'Firm' },
    custom: 'Your settings follow none of the three choices.',
    bed: 'Bedtime',
    noBed: 'Leave it out',
    calmToo: 'In the evening, close the calm games too',
    adjust: 'Adjust, and see the time of each game',
    summary: {
      goVery: (minutes) => `Very lively games: ${minutesEn(minutes)} in one go at most.`,
      goLively: (minutes) => `Lively games: ${minutesEn(minutes)} in one go at most.`,
      rest: (minutes) => `Then a break of ${minutesEn(minutes)}. The calm games stay open.`,
      very: (minutes) => `Each very lively game: ${minutesEn(minutes)} a day at most.`,
      lively: (minutes) => `Each lively game: ${minutesEn(minutes)} a day at most.`,
      together: (minutes) => `All very lively games together: ${minutesEn(minutes)} a day at most.`,
      evening: (from, to) => `No lively or very lively games from ${clockEn(from)}, one hour before bedtime, to ${clockEn(to)}.`,
      night: (from, to) => `No games from ${clockEn(from)}, one hour before bedtime, to ${clockEn(to)}.`,
      none: 'No general limit: the time is only counted.',
      calm: 'Calm games: no limit of length, only a kind word after 30 minutes.',
      own: (count) => (count === 1 ? 'One game has its own setting.' : `${count} games have their own setting.`),
    },

    page: {
      title: 'Adjust the play time',
      back: 'Back to the settings',
      amounts: 'General limits',
      amount: {
        goVery: 'In one go, very lively games',
        goLively: 'In one go, lively games',
        rest: 'Length of the break that follows',
        very: 'A day, for each very lively game',
        lively: 'A day, for each lively game',
        together: 'A day, for all very lively games together',
        morning: 'Open again in the morning',
      },
      none: 'No limit',
      how: [
        'Only the time really played counts, without the pauses. The page “How to play” does not count.',
        'The limit is looked at between two rounds: a round that has started goes to its end.',
        'The child is told before the last round, never during it.',
        'The time in one go starts again from zero when the lively games are left alone for as long as a break.',
        'With the educational mode, the strictest rule applies.',
      ],
      endless: (games) => `Games without a real end (${games}): the round lasts five more minutes at most, then stops at a quiet moment. It does not count as lost.`,
      games: 'Game by game',
      gamesHelp: 'A change of energy applies to the time to come. At a constant speed, Cascade is a lively game.',
      today: (time) => `Today: ${time}`,
      level: 'Energy',
      proposed: (level) => `${level} (proposed)`,
      perDay: 'A day',
      byLevel: (minutes) => `By energy (${minutes === null ? 'no limit' : minutesEn(minutes)})`,
      week: 'The last seven days',
      weekHelp: 'The time is counted only while the limits are on. The minutes given by an adult are included.',
      day: 'Day',
      time: 'Time',
      most: 'Games',
      date: (time) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(time),
      nothing: 'No games',
      little: 'less than a minute',
    },
  },
};

/** The texts in the language of the interface: French for now. */
export const t = (): LimitTexts => fr; // not `texts.fr`: the build then leaves the other language out of the page
