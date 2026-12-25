import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Pace } from './dive';
import type { RoomId } from './rooms';

export interface Texts {
  title: string; summary: string; learning: string; rules: Words[];
  view: string; pace: string; paces: Record<Pace, string>;
  room: string; all: string; rooms: Record<RoomId, string>;
  ready: string; lost: string; gone: string; bell: string; fell: string;
  /** The other rooms are on their way, or do not come: at the start, then at the way out of the first one. */
  coming: string; missing: string; absent: readonly [touch: string, keys: string]; again: string;
  help: Record<'move' | 'jump' | 'look' | 'again', readonly [string, string]>;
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
  room: 'Salle', all: 'Toutes à la suite', rooms: { seuil: 'Le seuil', bassins: 'Les deux bassins', dalles: 'La ligne d’eau', puits: 'Le puits aux marées', souffle: 'Le souffle' },
  ready: 'La mer se retire', lost: 'La partie gardée est illisible : on recommence', gone: 'La salle où tu étais n’existe plus : on recommence au seuil', bell: 'La cloche sonne', fell: 'Trop haut : plus de cinq mètres',
  coming: 'La salle arrive…', missing: 'La suite n’a pas pu venir : tu commences par le seuil', absent: ['La suite n’est pas arrivée : touche « Réessayer »', 'La suite n’est pas arrivée : réessaie avec Espace'], again: 'Réessayer',
  help: {
    move: ['Pose le pouce à gauche et tire.', 'Avance avec les flèches.'],
    jump: ['Touche à droite pour sauter.', 'Saute avec Espace.'],
    again: ['Regarde ta connexion, puis réessaie.', 'Regarde ta connexion, puis réessaie.'],
    look: ['Touche la jauge à gauche pour voir toute la salle.', 'Clique sur la jauge à gauche pour voir toute la salle.'],
  },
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
  room: 'Room', all: 'All in a row', rooms: { seuil: 'The threshold', bassins: 'The two basins', dalles: 'The waterline', puits: 'The tide well', souffle: 'The breath' },
  ready: 'The sea draws back', lost: 'The kept round cannot be read: a new one starts', gone: 'The room where you were is no longer there: you start again at the threshold', bell: 'The bell rings', fell: 'Too high: more than five metres',
  coming: 'The room is on its way…', missing: 'The rest could not come: you begin with the threshold', absent: ['The rest has not come: touch “Try again”', 'The rest has not come: try again with Space'], again: 'Try again',
  help: {
    move: ['Put a thumb down on the left and pull.', 'Move with the arrows.'],
    jump: ['Touch the right to jump.', 'Jump with Space.'],
    again: ['Look at your connection, then try again.', 'Look at your connection, then try again.'],
    look: ['Touch the gauge on the left to see the whole room.', 'Click the gauge on the left to see the whole room.'],
  },
  won: (tablets, all, time) => `You came down in ${time}, with ${tablets} of ${all} ${all === 1 ? 'tablet' : 'tablets'}.`,
};
export const texts = spoken({ fr, en });
export { en, fr };
