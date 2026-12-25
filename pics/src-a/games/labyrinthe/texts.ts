/**
 * Every sentence shown or announced by the game, in French and in English.
 * Each status sentence fits on one line of the status area at 360 px: MAX_STATUS characters at most.
 */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { MothKind } from './rules';

export const MAX_STATUS = 38;

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  level: string;
  levels: { easy: string; medium: string; hard: string };
  setting: string;
  settings: { garden: string; forest: string };
  view: string;
  ready: readonly [touch: string, keys: string];
  lightsLeft: (count: number) => string;
  /** An arrow was given, and the firefly still waits for the pictures. */
  soon: string;
  bonusStart: string;
  bonusEnd: string;
  caught: (name: string) => string;
  respawn: string;
  waveClear: string;
  /** The small label over the maze, for example "Vague 2/3". */
  waveLabel: (wave: number, total: number) => string;
  wonStatus: string;
  lostStatus: string;
  wonOutcome: string;
  lostOutcome: (collected: number, score: number) => string;
  mothNames: Record<MothKind, string>;
}

export const fr: Texts = {
  title: 'Labyrinthe de lucioles',
  summary: 'Guide une luciole dans un jardin de haies : ramasse les lumières et évite les phalènes éveillées.',
  learning: 'S’orienter dans un labyrinthe, garder une direction en tête et reconnaître les habitudes de chacun.',
  rules: [
    [
      'Glisse le doigt ou touche une flèche du bas : la luciole garde la direction jusqu’au prochain carrefour.',
      'Utilise les flèches du clavier : la luciole garde la direction jusqu’au prochain carrefour.',
    ],
    'Ramasse toutes les petites étoiles du jardin pour finir une vague. Il y a deux vagues en Facile, trois en Moyen et en Difficile.',
    'Chaque lumière vaut un point, chaque fleur du soir deux points et chaque vague finie cinq points de plus.',
    'Margot, la phalène aux gros pois sombres, garde les lumières : elle vole vers la lumière non ramassée la plus proche d’elle, pas directement vers toi. Mais elle s’ennuie vite : après quelques secondes au-dessus d’une lumière, elle s’envole au loin, et tu peux la ramasser tranquillement.',
    'Oscar, la phalène aux grosses rayures claires, suit ta piste parfumée, avec quelques cases de retard sur tes pas.',
    'Rosalie, la phalène aux grosses taches sombres, se promène vers un endroit du jardin choisi au loin, sans te chercher.',
    'Mira, la phalène aux ailes festonnées, guette les fleurs du soir et tourne autour d’elles. Elle s’ennuie aussi : après quelques secondes, elle s’envole au loin et laisse la place libre.',
    'La fleur du soir endort toutes les phalènes éveillées, sur place, quelques instants : elles ne bougent plus, tu peux passer sans risque. Juste avant leur réveil, leurs ailes tremblent. Puis elles repartent dans leur sens.',
    'Touché par une phalène éveillée, tu perds une vie. Trois vies au départ, une vie rendue à chaque vague finie, puis la nuit douce pour tout le monde.',
    'Dans la forêt de nuit, les règles sont les mêmes : un drone ramasse des étincelles. Vesper, la chouette, garde les lumières comme Margot ; Cobalt, le lucane, suit ta piste comme Oscar ; Suie, la chauve-souris, se promène comme Rosalie ; Ronce, le serpent, guette les fleurs comme Mira.',
  ],
  level: 'Niveau',
  levels: { easy: 'Facile', medium: 'Moyen', hard: 'Difficile' },
  setting: 'Décor',
  settings: { garden: 'Jardin', forest: 'Forêt de nuit' },
  view: 'Vue',
  ready: ['Glisse le doigt pour partir.', 'Une flèche pour partir.'],
  soon: 'La luciole part dans un instant.',
  lightsLeft: (count) => (count === 1 ? '1 luciole à trouver.' : `${count} lucioles à trouver.`),
  bonusStart: 'Fleur du soir : les phalènes dorment !',
  bonusEnd: 'Les phalènes se réveillent.',
  caught: (name) => `${name} t’a rattrapé !`,
  respawn: 'Ouf ! On repart doucement.',
  waveClear: 'Jardin illuminé, bravo !',
  waveLabel: (wave, total) => `Vague ${wave}/${total}`,
  wonStatus: 'Le jardin brille tout entier !',
  lostStatus: 'La nuit douce pour tout le monde.',
  wonOutcome: 'Le jardin brille de mille feux : claire comme une luciole, tu as tout ramassé.',
  lostOutcome: (collected, score) =>
    `Tu as ramassé ${collected} luciole${collected > 1 ? 's' : ''} pour ${score} point${score > 1 ? 's' : ''}, malgré des phalènes bien rapides.`,
  mothNames: { keeper: 'Margot', tracker: 'Oscar', roamer: 'Rosalie', lurker: 'Mira' },
};

export const en: Texts = {
  title: 'Firefly Maze',
  summary: 'Guide a firefly through a garden of hedges: gather the lights and keep away from the moths that are awake.',
  learning: 'Finding your way in a maze, keeping a direction in mind and learning the habits of each moth.',
  rules: [
    [
      'Swipe, or tap an arrow at the bottom: the firefly keeps going that way until the next crossing.',
      'Use the arrow keys: the firefly keeps going that way until the next crossing.',
    ],
    'Gather all the little stars of the garden to finish a wave. There are two waves on Easy, three on Medium and on Hard.',
    'Each light is worth one point, each evening flower two points, and each finished wave five more points.',
    'Margot, the moth with big dark dots, guards the lights: she flies to the nearest light still to gather, not straight to you. But she soon gets bored: after a few seconds over a light, she flies far away, and you can gather it in peace.',
    'Oscar, the moth with big pale stripes, follows your scent, a few squares behind you.',
    'Rosie, the moth with big dark patches, wanders to some faraway corner of the garden and does not look for you.',
    'Mira, the moth with scalloped wings, watches the evening flowers and circles around them. She gets bored too: after a few seconds, she flies far away and leaves the way free.',
    'The evening flower puts all the moths to sleep where they are, for a moment: they stop moving and you can pass safely. Just before they wake up, their wings tremble. Then they set off again.',
    'If a moth that is awake touches you, you lose a life. You start with three lives and get one back after each wave, and then a soft night for everyone.',
    'In the night forest the rules are the same: a drone gathers sparks. Vesper the owl guards the lights like Margot, Cobalt the stag beetle follows your trail like Oscar, Soot the bat wanders like Rosie, and Bramble the snake watches the flowers like Mira.',
  ],
  level: 'Level',
  levels: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  setting: 'Setting',
  settings: { garden: 'Garden', forest: 'Night forest' },
  view: 'View',
  ready: ['Swipe to set off.', 'Press an arrow to set off.'],
  soon: 'The firefly leaves in a moment.',
  lightsLeft: (count) => (count === 1 ? '1 firefly to find.' : `${count} fireflies to find.`),
  bonusStart: 'Evening flower: the moths are asleep!',
  bonusEnd: 'The moths are waking up.',
  caught: (name) => `${name} caught you!`,
  respawn: 'Phew! Off we go, gently.',
  waveClear: 'The garden glows. Well done!',
  waveLabel: (wave, total) => `Wave ${wave}/${total}`,
  wonStatus: 'The whole garden glows!',
  lostStatus: 'A soft night for everyone.',
  wonOutcome: 'The garden sparkles with a thousand lights: bright as a firefly, you gathered them all.',
  lostOutcome: (collected, score) =>
    `You gathered ${collected} ${collected === 1 ? 'firefly' : 'fireflies'} for ${score} point${score === 1 ? '' : 's'}, in spite of some very quick moths.`,
  mothNames: { keeper: 'Margot', tracker: 'Oscar', roamer: 'Rosie', lurker: 'Mira' },
};

export const texts = spoken({ fr, en });
