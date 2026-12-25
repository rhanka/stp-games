/** Every text of the game. The statuses fit on one line at 360 px: 38 characters at most. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Bonus, Level } from './rules';
import type { ShapeId } from './vehicles';
import type { Paint } from './paint';
import type { TrackId } from './tracks';

type Pair = readonly [name: string, of: string];

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  options: { track: string; level: string; pilot: string; paint: string; view: string };
  tracks: Record<TrackId, string>;
  levels: Record<Level, string>;
  pilots: Record<ShapeId, string>;
  paints: Record<Paint, string>;
  /** Name on the button, 11 characters at most, then the status when it is found. */
  bonuses: Record<Bonus, Pair>;
  /** Status when the player uses a bonus. */
  used: Record<Bonus, string>;
  /** Status when somebody plays a trick on the player. */
  tricked: Record<'trampoline' | 'carre' | 'fanfare', string>;
  drift: string;
  noBonus: string;
  /** Help of the countdown, shown by the shell: 60 characters at most. */
  hint: Words;
  ready: string;
  go: string;
  lap: (lap: number, laps: number) => string;
  rank: (rank: number) => string;
  of: (count: number) => string;
  state: (lap: number, laps: number, rank: string, count: number) => string;
  lastLap: string;
  empty: string;
  straight: string;
  dash: string;
  fullDash: string;
  edge: string;
  arrived: (rank: string) => string;
  timeUp: string;
  podium: string;
  /** Answer to a tap once the race is over. */
  hooray: string;
  outcome: (rank: string, place: number, time: string) => string;
  outcomeLate: (rank: string) => string;
  time: (seconds: number) => string;
}

export const fr: Texts = {
  title: 'Tout Roule !',
  summary: 'Choisis ta voiture et sa couleur, puis fonce sur trois circuits !',
  learning: 'Coordonner le regard et le geste, anticiper un virage et choisir le bon moment pour agir.',
  rules: [
    'Le bolide avance tout seul. Trois tours, puis le podium pour tout le monde.',
    ['Tiens un côté de l’écran, ou glisse le pouce, pour tourner.', 'Au clavier : flèches gauche et droite pour tourner.'],
    [
      'Dérape dans un virage avec le bouton. Trois pétales : tu repars avec un élan.',
      'Dérape dans un virage avec Entrée ou Espace. Trois pétales : tu repars avec un élan.',
    ],
    ['Depuis le bouton Dérape, glisse le pouce pour choisir le côté.', ''],
    [
      'Passe dans un lampion pour trouver un bonus. Lance-le avec son bouton.',
      'Passe dans un lampion pour trouver un bonus. Lance-le avec la touche X ou la flèche du haut.',
    ],
    'Vent : une voile te pousse. Cerf-volant : il te porte au-dessus de la route.',
    'Trampoline : il attend derrière toi. Roues carrées : pour le pilote devant toi, un petit moment.',
    'Fanfare : tous ceux qui sont devant se mettent à danser. Si tu es en tête, ce sont ceux de derrière.',
    'Au niveau Facile, le bolide suit la route avec toi.',
    ['', 'La flèche du bas ralentit.'],
  ],
  options: { track: 'Circuit', level: 'Niveau', pilot: 'Voiture', paint: 'Couleur', view: 'Vue' },
  tracks: { potager: 'Potager géant', plage: 'Baie des dunes', montagne: 'Col des sapins' },
  levels: { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' },
  pilots: { sprint: 'Kart bas', aileron: 'Nez pointu', dune: 'Grandes roues', bolide: 'Toit rond', derive: 'Ailes larges' },
  paints: { rouge: 'Rouge à bande', bleu: 'Bleu à barre', jaune: 'Jaune à rayures', vert: 'Vert à rond', orange: 'Orange à chevron', violet: 'Violet à éclair' },
  bonuses: {
    vent: ['Vent', 'Lampion : un coup de vent !'],
    trampoline: ['Trampoline', 'Lampion : un trampoline !'],
    carre: ['Carrées', 'Lampion : les roues carrées !'],
    fanfare: ['Fanfare', 'Lampion : la fanfare !'],
    cerfvolant: ['Cerf-volant', 'Lampion : un cerf-volant !'],
  },
  used: {
    vent: 'La voile se gonfle : en avant !',
    trampoline: 'Le trampoline attend derrière toi.',
    carre: 'Des roues carrées : cloc, cloc, cloc !',
    fanfare: 'La fanfare joue pour tes rivaux !',
    cerfvolant: 'Tu t’envoles : le vent te conduit.',
  },
  tricked: {
    trampoline: 'Boing ! Tu sautes sur un trampoline.',
    carre: 'Tes roues sont carrées : cloc, cloc !',
    fanfare: 'La fanfare te fait danser !',
  },
  drift: 'Dérape',
  noBonus: 'Bonus',
  hint: ['Pour tourner, tiens un côté ou glisse le pouce.', 'Pour tourner, tiens une flèche.'],
  ready: 'À tes roulettes…',
  go: 'Pars !',
  lap: (lap, laps) => `Tour ${lap}/${laps}`,
  rank: (rank) => (rank === 1 ? '1er' : `${rank}e`),
  of: (count) => `sur ${count}`,
  state: (lap, laps, rank, count) => `Tour ${lap} sur ${laps}, ${rank} sur ${count}`,
  lastLap: 'Dernier tour !',
  empty: 'Pas de bonus : passe dans un lampion.',
  straight: 'Dérape dans un virage, ou en tournant.',
  dash: 'Petit élan !',
  fullDash: 'Trois pétales : grand élan !',
  edge: 'Les piquets te remettent sur la route.',
  arrived: (rank) => `Arrivée : ${rank} !`,
  timeUp: 'Tout le monde au podium !',
  podium: 'Bravo à tous les pilotes !',
  hooray: 'Hourra !',
  outcome: (rank, place, time) =>
    place === 1 ? `Première place en ${time} : quelle course !`
      : place <= 3 ? `${rank} en ${time} : te voilà sur le podium !`
        : `${rank} en ${time}. Tout le monde a bien roulé !`,
  outcomeLate: (rank) => `${rank}, après une longue balade. Tout le monde a bien roulé !`,
  time: (seconds) => (seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`),
};

const ordinal = (rank: number) => `${rank}${['th', 'st', 'nd', 'rd'][rank] ?? 'th'}`;

export const en: Texts = {
  title: 'All Rolling!',
  summary: 'Pick a car and a colour, then race on three tracks!',
  learning: 'Coordinate eye and hand, see a bend coming and choose the right moment to act.',
  rules: [
    'Your kart drives on by itself. Three laps, then the podium for everybody.',
    ['Hold one side of the screen, or slide your thumb, to steer.', 'On a keyboard: left and right arrows to steer.'],
    ['Drift in a bend with the button. Three petals: you leave with a dash.', 'Drift in a bend with Enter or Space. Three petals: you leave with a dash.'],
    ['From the Drift button, slide your thumb to choose the side.', ''],
    ['Drive through a lantern to find a bonus. Use it with its button.', 'Drive through a lantern to find a bonus. Use it with the X key or the up arrow.'],
    'Wind: a sail pushes you. Kite: it carries you above the road.',
    'Trampoline: it waits behind you. Square wheels: for the driver ahead of you, for a little while.',
    'Brass band: everybody ahead starts to dance. If you lead, those behind you do.',
    'On the Easy level, the kart follows the road with you.',
    ['', 'The down arrow slows down.'],
  ],
  options: { track: 'Track', level: 'Level', pilot: 'Car', paint: 'Colour', view: 'View' },
  tracks: { potager: 'Giant garden', plage: 'Dune bay', montagne: 'Fir tree pass' },
  levels: { facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  pilots: { sprint: 'Low kart', aileron: 'Pointed nose', dune: 'Big wheels', bolide: 'Round top', derive: 'Wide wings' },
  paints: { rouge: 'Red stripe', bleu: 'Blue band', jaune: 'Yellow stripes', vert: 'Green dot', orange: 'Orange chevron', violet: 'Purple flash' },
  bonuses: {
    vent: ['Wind', 'Lantern: a gust of wind!'],
    trampoline: ['Trampoline', 'Lantern: a trampoline!'],
    carre: ['Square', 'Lantern: the square wheels!'],
    fanfare: ['Brass band', 'Lantern: the brass band!'],
    cerfvolant: ['Kite', 'Lantern: a kite!'],
  },
  used: {
    vent: 'The sail fills: here we go!',
    trampoline: 'The trampoline waits behind you.',
    carre: 'Square wheels: clop, clop, clop!',
    fanfare: 'The brass band plays for your rivals!',
    cerfvolant: 'Up you go: the wind drives for you.',
  },
  tricked: {
    trampoline: 'Boing! You jump on a trampoline.',
    carre: 'Your wheels are square: clop, clop!',
    fanfare: 'The brass band makes you dance!',
  },
  drift: 'Drift',
  noBonus: 'Bonus',
  hint: ['To steer, hold one side or slide your thumb.', 'To steer, hold an arrow.'],
  ready: 'On your wheels…',
  go: 'Go!',
  lap: (lap, laps) => `Lap ${lap}/${laps}`,
  rank: ordinal,
  of: (count) => `of ${count}`,
  state: (lap, laps, rank, count) => `Lap ${lap} of ${laps}, ${rank} of ${count}`,
  lastLap: 'Last lap!',
  empty: 'No bonus: drive through a lantern.',
  straight: 'Drift in a bend, or while steering.',
  dash: 'A little dash!',
  fullDash: 'Three petals: a big dash!',
  edge: 'The posts put you back on the road.',
  arrived: (rank) => `Finished: ${rank}!`,
  timeUp: 'Everybody to the podium!',
  podium: 'Well done, all the drivers!',
  hooray: 'Hooray!',
  outcome: (rank, place, time) =>
    place === 1 ? `First place in ${time}: what a race!`
      : place <= 3 ? `${rank} in ${time}: you are on the podium!`
        : `${rank} in ${time}. Everybody drove well!`,
  outcomeLate: (rank) => `${rank}, after a long stroll. Everybody drove well!`,
  time: (seconds) => (seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`),
};

export const texts = spoken({ fr, en });
