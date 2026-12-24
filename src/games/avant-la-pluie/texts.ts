import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Avant la pluie',
  summary: 'Tous ensemble, on rentre les jouets avant que les nuages soient pleins.',
  learning: 'Décider ensemble, et voir ce qui presse le plus.',
  rules: [
    'Tout le monde gagne ou perd ensemble. Chacun son tour, on rentre une chose, celle qu’on veut.',
    'Après chaque tour, le nuage qui tremble reçoit une goutte. Quand il est plein, il pleut sur sa rangée.',
    'S’il pleut sur une rangée vide, les fleurs poussent. S’il reste une chose dessous, elle est mouillée et la partie s’arrête.',
    'Une couverture demande deux tours : on la plie, puis on la rentre.',
    ['Si personne ne joue, la rangée à aider brille.', 'Si personne ne joue, la rangée à aider brille. Au clavier : flèches pour viser, Entrée pour jouer.'],
  ] as (string | [string, string])[],
  players: { label: 'Combien d’enfants ?', choices: ['1 enfant', '2 enfants', '3 enfants', '4 enfants'] },
  level: { label: 'Le temps', easy: 'Petits nuages', medium: 'Gros nuages', hard: 'Grand vent' },
  view: 'Vue',
  names: ['Le lapin', 'L’ours', 'Le chat', 'Le canard'],
  turn: (name: string) => `${name} : choisis une chose à rentrer.`,
  help: 'Regarde la rangée qui brille.',
  damaged: 'Ta partie était abîmée. On en commence une neuve !',
  saved: 'Tout est rentré !',
  wet: 'Voilà la pluie !',
  won: 'Bravo, tout est rentré avant la pluie !',
  lost: 'Plouf, la pluie est arrivée ! Tout va sécher. On recommence ?',
  tutorial: {
    bring: ['Touche un jouet : le lapin le rentre à l’abri.', 'Vise un jouet avec les flèches, puis Entrée.'],
    shake: ['Ce nuage tremble : touche un jouet dessous.', 'Ce nuage tremble : choisis un jouet dessous.'],
    last: ['Plus qu’un jouet : touche-le avant la pluie !', 'Plus qu’un jouet : choisis-le avant la pluie !'],
  },
};

export const en: typeof fr = {
  title: 'Before the Rain',
  summary: 'All together, bring the toys in before the clouds are full.',
  learning: 'Deciding together, and seeing what is most urgent.',
  rules: [
    'Everybody wins or loses together. Take turns: each one brings in one thing, any thing.',
    'After each turn, the cloud that shakes gets a drop. When it is full, it rains on its row.',
    'If it rains on an empty row, flowers grow. If a thing is still there, it gets wet and the round stops.',
    'A blanket takes two turns: fold it, then bring it in.',
    ['If nobody plays, the row to help shines.', 'If nobody plays, the row to help shines. On a keyboard: arrows to aim, Enter to play.'],
  ],
  players: { label: 'How many children?', choices: ['1 child', '2 children', '3 children', '4 children'] },
  level: { label: 'The weather', easy: 'Small clouds', medium: 'Big clouds', hard: 'Strong wind' },
  view: 'View',
  names: ['The rabbit', 'The bear', 'The cat', 'The duck'],
  turn: (name) => `${name}: choose a thing to bring in.`,
  help: 'Look at the row that shines.',
  damaged: 'Your round was damaged. Here is a new one!',
  saved: 'Everything is in!',
  wet: 'Here comes the rain!',
  won: 'Well done, everything is in before the rain!',
  lost: 'Splash, the rain is here! It will all dry. Try again?',
  tutorial: {
    bring: ['Tap a toy: the rabbit brings it in.', 'Aim at a toy with the arrows, then Enter.'],
    shake: ['This cloud shakes: tap a toy under it.', 'This cloud shakes: choose a toy under it.'],
    last: ['One toy left: tap it before the rain!', 'One toy left: choose it before the rain!'],
  },
};

export const texts = spoken({ fr, en });
