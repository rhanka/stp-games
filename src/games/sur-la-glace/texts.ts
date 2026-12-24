/** Every sentence of the game. What all the games of tiles say is in src/tiles/texts.ts. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  chapters: readonly string[];
  counted: string;
  aim: string;
  advice: readonly string[];
  tutorial: readonly { text: string; keys?: string }[];
}

export const fr: Texts = {
  title: 'Sur la glace',
  summary: 'Tu glisses jusqu’à ce que quelque chose t’arrête. Ramène le manchot à son igloo.',
  learning: 'Suivre une trajectoire des yeux, et préparer son arrêt.',
  rules: [
    ['Glisse le doigt : le manchot part de ce côté, tout droit.', 'Les flèches lancent le manchot de ce côté, tout droit.'],
    'Il s’arrête contre un sapin, au bord du lac, ou dans la neige molle.',
    'Il attrape les poissons au passage. Il les lui faut tous.',
    'La glace fine casse derrière lui : il n’y passe qu’une fois.',
    'Moins tu glisses, plus tu gagnes d’étoiles.',
  ],
  chapters: ['Le petit lac', 'La pêche', 'La glace fine', 'La nuit polaire'],
  counted: 'Glissades',
  aim: 'Ramène le manchot à son igloo.',
  advice: [
    'Une seule glissade, tout droit.', 'Le bord du lac t’arrête.', 'Va d’abord te ranger au bon endroit.', 'Un sapin arrête le manchot.', 'Regarde où finit chaque glissade.',
    'Attrape le poisson avant de rentrer.', 'Deux poissons : lequel d’abord ?', 'La neige molle arrête le manchot.', 'La glace fine casse après ton passage.', 'Pars de l’igloo, et cherche à l’envers.',
  ],
  tutorial: [
    { text: 'Glisse vers le bas : le manchot file jusqu’au bord.', keys: 'Appuie sur la flèche du bas : il file jusqu’au bord.' },
    { text: 'Glisse vers la droite pour rentrer à l’igloo.', keys: 'La flèche droite le ramène à l’igloo.' },
    { text: 'Touche Annuler pour reprendre une glissade.' },
    { text: 'Touche Indice : une flèche montre où glisser.' },
  ],
};

export const en: Texts = {
  title: 'On the Ice',
  summary: 'You slide until something stops you. Bring the penguin home to its igloo.',
  learning: 'Following a path with your eyes, and preparing where to stop.',
  rules: [
    ['Slide your finger: the penguin goes that way, straight on.', 'The arrow keys send the penguin that way, straight on.'],
    'It stops against a fir tree, at the edge of the lake, or in soft snow.',
    'It catches the fish on its way. It needs all of them.',
    'Thin ice breaks behind it: it can pass there only once.',
    'The less you slide, the more stars you win.',
  ],
  chapters: ['The small lake', 'Fishing', 'Thin ice', 'The polar night'],
  counted: 'Slides',
  aim: 'Bring the penguin home to its igloo.',
  advice: [
    'A single slide, straight on.', 'The edge of the lake stops you.', 'First go and stand in the right place.', 'A fir tree stops the penguin.', 'See where each slide ends.',
    'Catch the fish before going home.', 'Two fish: which one first?', 'Soft snow stops the penguin.', 'Thin ice breaks after you.', 'Start from the igloo, and search backwards.',
  ],
  tutorial: [
    { text: 'Swipe down: the penguin rushes to the edge.', keys: 'Press the down arrow: it rushes to the edge.' },
    { text: 'Swipe right to go home to the igloo.', keys: 'The right arrow brings it home to the igloo.' },
    { text: 'Tap Undo to take a slide back.' },
    { text: 'Tap Hint to see where to slide.' },
  ],
};

export const texts = spoken({ fr, en });
