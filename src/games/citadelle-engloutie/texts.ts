import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Moment, Pace } from './dive';
import type { RoomId } from './rooms';

export interface Texts {
  title: string; summary: string; learning: string; rules: Words[];
  view: string; pace: string; paces: Record<Pace, string>;
  /** What the sea does, each time that it changes. */
  sea: Record<Moment, string>; drowned: string;
  room: string; all: string; rooms: Record<RoomId, string>;
  ready: string; lost: string; bell: string; tablet: string; turned: string; fell: string; stung: string; shut: string; vault: string;
  /** Said when she comes into a room, in place of its name. */
  enter: Partial<Record<RoomId, string>>;
  help: Record<'move' | 'jump' | 'wheel' | 'float' | 'look', readonly [string, string]>;
  /** The end of a whole descent, in three sentences. */
  end: string;
  won(tablets: number, all: number, time: string): string;
}
const fr: Texts = {
  title: 'La citadelle engloutie',
  summary: 'La mer se retire pour quelques minutes : descends dans la citadelle, une lanterne à la ceinture.',
  learning: 'On apprend à juger une distance, à choisir son chemin et à se servir de l’eau.',
  rules: [
    ['Pose le pouce gauche et tire : un peu pour marcher, à fond pour courir. Touche la moitié droite pour sauter.', 'Les flèches font courir, la flèche du bas fait marcher accroupi. Espace fait sauter.'],
    ['Tire vers le haut pour grimper, vers le bas au bord du vide pour te suspendre.', 'La flèche du haut fait grimper. Au bord du vide, la flèche du bas te suspend.'],
    'L’eau amortit toutes les chutes. Une roue l’envoie d’un bassin à l’autre.',
    'La mer est l’horloge : elle se retire, puis revient. La jauge montre sa hauteur ; sors avant qu’elle reprenne la salle.',
  ],
  view: 'Vue', pace: 'Allure', paces: { calme: 'Calme', normal: 'Normale', vif: 'Vive' },
  sea: { ebb: 'La mer se retire', slack: 'La mer est basse', flood: 'La mer remonte' }, drowned: 'La mer a repris la salle. Marée basse suivante.',
  room: 'Salle', all: 'Toutes à la suite', rooms: { seuil: 'Le seuil', bassins: 'Les deux bassins', dalles: 'La ligne d’eau', puits: 'Le puits aux marées' },
  ready: 'La mer se retire', lost: 'La partie gardée est illisible : on recommence', bell: 'La cloche sonne', tablet: 'Une tablette de pierre', turned: 'L’eau change de bassin', fell: 'Trop haut : plus de cinq mètres', stung: 'Les oursins piquent : l’eau les couvre', shut: 'Fermée : c’est le flotteur qui la lève', vault: 'La voûte t’arrête : attends que l’eau redescende',
  enter: { dalles: 'La sortie est sous l’eau, et tu ne plonges pas', puits: 'La sortie est en haut : la mer peut te porter' },
  help: {
    move: ['Pose le pouce à gauche et tire.', 'Avance avec les flèches.'],
    jump: ['Touche à droite pour sauter.', 'Saute avec Espace.'],
    wheel: ['Touche la roue pour la tourner.', 'Appuie sur X pour tourner la roue.'],
    float: ['Tu flottes sans plonger : cherche comment vider le bassin.', 'Tu flottes sans plonger : cherche comment vider le bassin.'],
    look: ['Touche la jauge à gauche pour voir toute la salle.', 'Clique sur la jauge à gauche pour voir toute la salle.'],
  },
  end: 'Tu sors au sec, et ta lanterne brûle encore. Derrière toi, la mer referme la citadelle, salle après salle. Dehors, l’aube se lève sur le sable mouillé.',
  won: (tablets, all, time) => `Tu es descendue en ${time}, avec ${tablets} tablette${tablets > 1 ? 's' : ''} sur ${all}.`,
};
const en: Texts = {
  title: 'The Sunken Citadel',
  summary: 'The sea draws back for a few minutes: go down into the citadel, a lantern at your belt.',
  learning: 'You learn to judge a distance, to choose a way and to make use of the water.',
  rules: [
    ['Put your left thumb down and pull: a little to walk, all the way to run. Touch the right half to jump.', 'The arrows run, the down arrow walks crouched. Space jumps.'],
    ['Pull up to climb, pull down at an edge to hang from it.', 'The up arrow climbs. At an edge, the down arrow makes you hang from it.'],
    'Water takes any fall. A wheel sends it from one basin to the other.',
    'The sea is the clock: it draws back, then returns. The gauge shows how high it is; get out before it takes the room back.',
  ],
  view: 'View', pace: 'Pace', paces: { calme: 'Calm', normal: 'Normal', vif: 'Lively' },
  sea: { ebb: 'The sea draws back', slack: 'The sea is low', flood: 'The sea is coming back' }, drowned: 'The sea has taken the room back. The next low tide.',
  room: 'Room', all: 'All in a row', rooms: { seuil: 'The threshold', bassins: 'The two basins', dalles: 'The waterline', puits: 'The tide well' },
  ready: 'The sea draws back', lost: 'The kept round cannot be read: a new one starts', bell: 'The bell rings', tablet: 'A stone tablet', turned: 'The water changes basin', fell: 'Too high: more than five metres', stung: 'The urchins sting: water covers them', shut: 'Shut: the float is what lifts it', vault: 'The vault holds you: wait for the water to go down',
  enter: { dalles: 'The way out is under water, and you do not dive', puits: 'The way out is at the top: the sea can carry you' },
  help: {
    move: ['Put a thumb down on the left and pull.', 'Move with the arrows.'],
    jump: ['Touch the right to jump.', 'Jump with Space.'],
    wheel: ['Touch the wheel to turn it.', 'Press X to turn the wheel.'],
    float: ['You float and do not dive: find how to empty the basin.', 'You float and do not dive: find how to empty the basin.'],
    look: ['Touch the gauge on the left to see the whole room.', 'Click the gauge on the left to see the whole room.'],
  },
  end: 'You come out on dry ground, and your lantern still burns. Behind you the sea shuts the citadel, room after room. Outside, dawn rises over the wet sand.',
  won: (tablets, all, time) => `You came down in ${time}, with ${tablets} of ${all} ${all === 1 ? 'tablet' : 'tablets'}.`,
};
export const texts = spoken({ fr, en });
export { en, fr };
