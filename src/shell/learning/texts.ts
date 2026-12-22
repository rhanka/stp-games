// Every text of the educational mode, in French and in English. Texts for a child say "tu", texts for an adult say "vous".
import type { Amount } from './minutes';

const minutesFr = (count: number) => `${count} ${count < 2 ? 'minute' : 'minutes'}`;
const minutesEn = (count: number) => `${count} ${count === 1 ? 'minute' : 'minutes'}`;

const fr = {
  // Catalogue
  tag: 'Éducatif',
  filter: 'Jeux éducatifs',
  noEducationalGame: 'Aucun jeu éducatif ne correspond à cette recherche.',
  minutes: minutesFr,
  left: (minutes: number) => (minutes > 0
    ? `Mode éducatif : il te reste environ ${minutesFr(minutes)} pour les autres jeux.`
    : 'Mode éducatif : les jeux éducatifs sont ouverts. Les autres attendent des minutes.'),
  parents: 'Réglages des parents',
  notErasedHere: 'Les réglages des parents ne sont pas effacés ici : ils le sont depuis leur page.',

  // During and after a round, for the player
  soon: 'Tes minutes sont bientôt finies.',
  over: 'Minutes finies : tu peux finir ta partie.',
  stopped: 'La partie s’arrête ici, car tes minutes sont finies. Ce n’est pas une partie perdue.',
  refusal: {
    stock: 'Il n’y a plus de minutes pour ce jeu.',
    day: 'Les minutes d’aujourd’hui sont finies pour ce jeu.',
  },
  reward: {
    earned: (minutes: number) => `Bravo, ${minutesFr(minutes)} de plus pour les autres jeux.`,
    full: 'Ta réserve de minutes est pleine : pas besoin d’en gagner plus.',
    short: 'Partie très courte : elle n’ajoute pas de minutes.',
  },

  // When no minutes are left
  timeUp: {
    title: { stock: 'Plus de minutes pour le moment', day: 'C’est fini pour aujourd’hui' },
    stock: (game: string, perRound: number) =>
      `${game} t’attend. Une vraie partie d’un jeu éducatif, gagnée ou perdue, ajoute ${minutesFr(perRound)}.`,
    day: (game: string, perDay: number) =>
      `Les ${minutesFr(perDay)} d’aujourd’hui pour les autres jeux sont utilisées. ${game} t’attend demain.`,
    score: (score: number) => `Ton score : ${score}.`,
    pause: 'C’est aussi un bon moment pour une pause : bouger, boire un verre d’eau ou regarder dehors.',
    games: 'Ces jeux sont toujours ouverts',
    adult: 'Je suis un adulte',
  },

  // The question for adults
  adult: {
    problem: (first: number, second: number, third: number, add: boolean) =>
      `Multipliez ${first} par ${second}, puis ${add ? 'ajoutez' : 'retirez'} ${third}.`,
    answer: 'Votre réponse',
    code: 'Votre code à 4 chiffres',
    submit: 'Valider',
    wait: (seconds: number) =>
      `Ce n’est pas la bonne réponse. Nouvel essai dans ${seconds < 60 ? `${seconds} secondes` : minutesFr(seconds / 60)}.`,
    again: 'Vous pouvez essayer de nouveau.',
    give: 'Donner des minutes',
    giveHelp: 'Elles s’ajoutent aux minutes gagnées, servent en premier et ne comptent pas dans la limite du jour.',
    given: (minutes: number) => `Il y a maintenant ${minutesFr(minutes)} données par un adulte.`,
    settings: 'Ouvrir les réglages des parents',
  },

  // Settings page
  settings: {
    title: 'Réglages des parents',
    intro: 'Le mode éducatif laisse les jeux éducatifs toujours ouverts. Les autres jeux utilisent des minutes, gagnées en jouant aux jeux éducatifs ou données par un adulte.',
    question: 'Pour ouvrir les réglages',
    on: 'Activer le mode éducatif',
    amounts: {
      perRound: 'Minutes gagnées par partie éducative',
      stock: 'Minutes en réserve, au plus',
      perDay: 'Minutes d’autres jeux par jour, au plus',
    } satisfies Record<Amount, string>,
    earning: 'Une partie compte quand elle va jusqu’au bout et dure au moins 30 secondes de vrai jeu, gagnée ou perdue. Les pauses ne comptent jamais.',
    now: 'En ce moment',
    balance: (minutes: number) => `En réserve : ${minutesFr(minutes)}.`,
    gift: (minutes: number) => `Données par un adulte : ${minutesFr(minutes)}.`,
    used: (minutes: number, perDay: number) => `Utilisées aujourd’hui : ${minutesFr(minutes)} sur ${perDay}.`,
    unlock: 'Question pour les adultes',
    usesProblem: 'Un calcul différent à chaque fois est demandé.',
    usesCode: 'Votre code est demandé.',
    newCode: 'Code à 4 chiffres, à la place du calcul',
    codeHelp: 'Ne reprenez pas le code d’une carte ou d’un téléphone : celui-ci est gardé tel quel dans ce navigateur. En cas d’oubli, il faut effacer les données du site.',
    setCode: 'Utiliser ce code',
    badCode: 'Le code doit avoir exactement 4 chiffres.',
    dropCode: 'Revenir au calcul',
    limits: 'Une aide, pas un verrou',
    limitsText: [
      'Un enfant plus grand peut réussir le calcul.',
      'Effacer les données du navigateur, ou en utiliser un autre, remet tout à zéro : le mode est alors désactivé.',
      'Changer la date de l’appareil peut rouvrir la limite du jour.',
      'Tout reste sur cet appareil. Rien n’est envoyé.',
    ],
    erase: 'Tout effacer',
    eraseHelp: 'Désactive le mode et supprime les minutes, les réglages et le code de cet appareil.',
    saved: 'C’est enregistré.',
    erased: 'Tout est effacé. Le mode éducatif est désactivé.',
    notKept: 'Ce navigateur n’enregistre pas les réglages : ils seront perdus à la fermeture de la page.',
  },
};

export type LearningTexts = typeof fr;

export const texts: Readonly<Record<'fr' | 'en', LearningTexts>> = {
  fr,
  en: {
    tag: 'Educational',
    filter: 'Educational games',
    noEducationalGame: 'No educational game matches this search.',
    minutes: minutesEn,
    left: (minutes) => (minutes > 0
      ? `Educational mode: you have about ${minutesEn(minutes)} left for the other games.`
      : 'Educational mode: the educational games are open. The others are waiting for minutes.'),
    parents: 'Parent settings',
    notErasedHere: 'The parent settings are not erased here: use their own page.',

    soon: 'Your minutes are nearly used up.',
    over: 'No minutes left: you can finish your round.',
    stopped: 'The round stops here because your minutes are used up. You did not lose it.',
    refusal: {
      stock: 'There are no minutes left for this game.',
      day: 'Today’s minutes for this game are used up.',
    },
    reward: {
      earned: (minutes) => `Well done, ${minutesEn(minutes)} more for the other games.`,
      full: 'Your store of minutes is full: no need to earn more.',
      short: 'That was a very short round: it adds no minutes.',
    },

    timeUp: {
      title: { stock: 'No minutes left for now', day: 'That’s all for today' },
      stock: (game, perRound) =>
        `${game} will wait for you. A real round of an educational game, won or lost, adds ${minutesEn(perRound)}.`,
      day: (game, perDay) => `Today’s ${minutesEn(perDay)} for the other games are used up. ${game} will wait for you until tomorrow.`,
      score: (score) => `Your score: ${score}.`,
      pause: 'It is also a good time for a break: move around, drink some water or look outside.',
      games: 'These games are always open',
      adult: 'I am an adult',
    },

    adult: {
      problem: (first, second, third, add) => `Multiply ${first} by ${second}, then ${add ? 'add' : 'subtract'} ${third}.`,
      answer: 'Your answer',
      code: 'Your 4-digit code',
      submit: 'Submit',
      wait: (seconds) => `That is not the right answer. Try again in ${seconds < 60 ? `${seconds} seconds` : minutesEn(seconds / 60)}.`,
      again: 'You can try again.',
      give: 'Give minutes',
      giveHelp: 'They are added to the minutes earned, are used first and do not count towards the daily limit.',
      given: (minutes) => `There are now ${minutesEn(minutes)} given by an adult.`,
      settings: 'Open the parent settings',
    },

    settings: {
      title: 'Parent settings',
      intro: 'The educational mode keeps the educational games always open. The other games use minutes, earned by playing educational games or given by an adult.',
      question: 'To open the settings',
      on: 'Turn on the educational mode',
      amounts: {
        perRound: 'Minutes earned per educational round',
        stock: 'Minutes in store, at most',
        perDay: 'Minutes of other games per day, at most',
      },
      earning: 'A round counts when it is played to its end and lasts at least 30 seconds of real play, won or lost. Pauses never count.',
      now: 'Right now',
      balance: (minutes) => `In store: ${minutesEn(minutes)}.`,
      gift: (minutes) => `Given by an adult: ${minutesEn(minutes)}.`,
      used: (minutes, perDay) => `Used today: ${minutesEn(minutes)} of ${perDay}.`,
      unlock: 'Question for adults',
      usesProblem: 'A different calculation is asked each time.',
      usesCode: 'Your code is asked.',
      newCode: '4-digit code, instead of the calculation',
      codeHelp: 'Do not reuse the code of a card or a phone: this one is kept as it is in this browser. If you forget it, you have to clear the data of the site.',
      setCode: 'Use this code',
      badCode: 'The code must have exactly 4 digits.',
      dropCode: 'Go back to the calculation',
      limits: 'A help, not a lock',
      limitsText: [
        'An older child can solve the calculation.',
        'Clearing the browser data, or using another browser, resets everything: the mode is then off.',
        'Changing the date of the device can open the daily limit again.',
        'Everything stays on this device. Nothing is sent.',
      ],
      erase: 'Erase everything',
      eraseHelp: 'Turns off the mode and removes the minutes, the settings and the code from this device.',
      saved: 'Saved.',
      erased: 'Everything is erased. The educational mode is off.',
      notKept: 'This browser does not keep the settings: they will be lost when the page is closed.',
    },
  },
};

/** The texts in the language of the interface: French for now. */
export const t = (): LearningTexts => texts.fr;
