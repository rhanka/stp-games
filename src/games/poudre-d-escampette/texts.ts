/** The texts of the game, in both languages. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { HeroId } from './rules';

export const fr = {
  alpine: {
    mountain: 'La grande combe',
    park: 'Le snowpark',
    bosses: 'Les bosses',
    gear: 'Équipement',
    skis: 'Skis',
    board: 'Snowboard',
    summary: 'Trace ta ligne en skis ou en snowboard dans une combe alpine.',
    rules: [
      ['Glisse de côté pour tourner.', 'Tourne avec ← et → ou le stick gauche.'],
      ['Maintiens pour te baisser. Relâche pour sauter.', 'Maintiens ↓, Espace ou le bouton du bas pour te baisser. Relâche pour sauter.'],
      'Suis le couloir entre les arbres et franchis les deux bosses.',
    ] as Words[],
  },
  title: 'Poudre d’escampette',
  summary: 'Dévale la montagne à skis, saute, tourne, et sème la boule de neige qui te suit.',
  learning: 'Anticiper une trajectoire, doser son élan et garder son sang-froid quand tout va vite.',
  rules: [
    ['Pose le pouce où tu veux et glisse-le de côté : plus il va loin, plus tu tournes.', 'Flèches gauche et droite : tu tournes.'],
    ['Garde le pouce sans tourner : tu te baisses, et tu vas plus vite.', 'Flèche du haut : tu te baisses, et tu vas plus vite.'],
    'Tiens un virage, puis relâche : la neige te relance.',
    ['Un petit coup de pouce vers le haut : tu sautes. Au bord d’une bosse, tu voles plus loin.', 'Espace : tu sautes. Au bord d’une bosse, tu voles plus loin.'],
    ['En l’air, glisse de côté pour tourner, en haut ou en bas pour un salto, ou ne bouge plus pour attraper tes skis.', 'En l’air, les flèches font tourner, et Espace attrape les skis.'],
    'Une figure compte si tu retombes sur tes skis.',
  ] as Words[],
  options: { mode: 'Départ', level: 'Niveau', view: 'Vue' },
  modes: { descente: 'La descente', libre: 'La glisse libre', jour: 'La piste du jour' },
  levels: { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' },
  tutorial: [
    { text: 'Glisse le pouce de côté pour tourner.', keys: 'Presse la flèche droite pour tourner.' },
    { text: 'Donne un coup de pouce vers le haut pour sauter.', keys: 'Presse Espace pour sauter.' },
    { text: 'En l’air, glisse de côté pour faire un tour.', keys: 'En l’air, presse la flèche droite pour faire un tour.' },
    { text: 'Vas-y, la montagne est à toi !' },
  ],
  heroes: {
    noisette: ['Noisette', 'Elle mord dans les virages.'], nox: ['Nox', 'Il retombe des deux côtés.'],
    louis: ['Grand-Louis', 'Rien ne l’arrête.'], fondue: ['Mamie Fondue', 'Elle glisse et marque plus.'],
  } satisfies Record<HeroId, readonly [string, string]> as Record<HeroId, readonly [string, string]>,
  go: 'C’est parti !',
  ready: ['Choisis ta piste et ton skieur', 'Flèches pour choisir, Espace pour partir'] as Words,
  going: 'Tu dévales la pente',
  locked: (count: number) => `Encore ${count} ${count > 1 ? 'étoiles' : 'étoile'} pour l’ouvrir`,
  speed: (value: number) => `${value} km/h`,
  tricks: { half: 'Demi-tour', turn: 'Tour complet', turns: (count: number) => `${count} tours`, flip: 'Salto', flips: (count: number) => `${count} saltos`, grab: 'Skis attrapés' },
  oops: ['Boule de neige !', 'Pouf !', 'Et hop, dans la poudreuse !'],
  shaky: 'Ouh là !',
  missed: 'Porte ratée',
  close: 'La boule est tout près !',
};
export type Texts = typeof fr;
export const en: Texts = {
  alpine: {
    mountain: 'The alpine bowl',
    park: 'The snowpark',
    bosses: 'Moguls',
    gear: 'Equipment',
    skis: 'Skis',
    board: 'Snowboard',
    summary: 'Pick a line through an alpine bowl on skis or a snowboard.',
    rules: [
      ['Slide sideways to turn.', 'Turn with ← and → or the left stick.'],
      ['Hold to crouch. Release to jump.', 'Hold ↓, Space or the bottom button to crouch. Release to jump.'],
      'Follow the corridor between the trees and ride over both jumps.',
    ],
  },
  title: 'Snow and Away',
  summary: 'Race down the mountain on skis, jump, spin, and outrun the snowball behind you.',
  learning: 'Read the way ahead, manage your speed and stay cool when all goes fast.',
  rules: [
    ['Put your thumb anywhere and slide it sideways: the further it goes, the more you turn.', 'Left and right arrows: you turn.'],
    ['Keep your thumb still: you crouch and go faster.', 'Up arrow: you crouch and go faster.'],
    'Hold a bend, then let go: the snow gives you a push.',
    ['A quick flick of the thumb upwards: you jump. At the edge of a bump, you fly further.', 'Space: you jump. At the edge of a bump, you fly further.'],
    ['In the air, slide sideways to spin, up or down for a somersault, or keep still to grab your skis.', 'In the air, the arrow keys spin you, and Space grabs the skis.'],
    'A trick counts when you land on your skis.',
  ],
  options: { mode: 'Start', level: 'Level', view: 'View' },
  modes: { descente: 'The descent', libre: 'Free ride', jour: 'Slope of the day' },
  levels: { facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  tutorial: [
    { text: 'Slide your thumb sideways to turn.', keys: 'Press the right arrow to turn.' },
    { text: 'Flick your thumb upwards to jump.', keys: 'Press Space to jump.' },
    { text: 'In the air, slide sideways to spin around.', keys: 'In the air, press the right arrow to spin around.' },
    { text: 'Off you go, the mountain is yours!' },
  ],
  heroes: {
    noisette: ['Hazel', 'She bites into the bends.'], nox: ['Dusk', 'He lands both ways.'],
    louis: ['Big Louis', 'Nothing stops him.'], fondue: ['Granny Fondue', 'She slides and scores more.'],
  },
  go: 'Let’s go!',
  ready: ['Choose your run and your skier', 'Arrow keys to choose, Space to start'],
  going: 'You are racing down',
  locked: (count) => `${count} ${count > 1 ? 'more stars' : 'more star'} to open it`,
  speed: (value) => `${value} km/h`,
  tricks: { half: 'Half turn', turn: 'Full turn', turns: (count) => `${count} turns`, flip: 'Somersault', flips: (count) => `${count} somersaults`, grab: 'Ski grab' },
  oops: ['Snowball!', 'Poof!', 'Headfirst into the powder!'],
  shaky: 'Whoa!',
  missed: 'Gate missed',
  close: 'The ball is right behind you!',
};
export const texts = spoken({ fr, en });
