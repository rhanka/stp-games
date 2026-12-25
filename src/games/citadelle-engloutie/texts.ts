import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { BodyName, TideName } from './dive';
import type { RoomId } from './rooms';

export interface Texts {
  title: string; summary: string; learning: string; rules: Words[];
  view: string; body: string; bodies: Record<BodyName, string>;
  tide: string; tides: Record<TideName, string>; drowned: string;
  room: string; all: string; rooms: Record<RoomId, string>;
  ready: string; bell: string; tablet: string; turned: string; back: string;
  help: Record<'move' | 'jump' | 'wheel', readonly [string, string]>;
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
  ],
  view: 'Vue', body: 'Départ', bodies: { lourd: 'Pesant', vif: 'Vif' },
  tide: 'Marée', tides: { basse: 'Basse', monte: 'Qui remonte', baisse: 'Qui descend' }, drowned: 'La mer a repris la salle. Marée basse suivante.',
  room: 'Salle', all: 'Toutes à la suite', rooms: { seuil: 'Le seuil', bassins: 'Les deux bassins', dalles: 'La ligne d’eau' },
  ready: 'La mer se retire', bell: 'La cloche sonne', tablet: 'Une tablette de pierre', turned: 'L’eau change de bassin', back: 'Retour au dernier bord',
  help: {
    move: ['Pose le pouce à gauche et tire.', 'Avance avec les flèches.'],
    jump: ['Touche à droite pour sauter.', 'Saute avec Espace.'],
    wheel: ['Touche la roue pour la tourner.', 'Appuie sur X pour tourner la roue.'],
  },
  won: (tablets, all, time) => `Tu es descendue en ${time}, avec ${tablets} tablette sur ${all}.`,
};
const en: Texts = {
  title: 'The Sunken Citadel',
  summary: 'The sea draws back for a few minutes: go down into the citadel, a lantern at your belt.',
  learning: 'You learn to judge a distance, to choose a way and to make use of the water.',
  rules: [
    ['Put your left thumb down and pull: a little to walk, all the way to run. Touch the right half to jump.', 'The arrows run, the down arrow walks crouched. Space jumps.'],
    ['Pull up to climb, pull down at an edge to hang from it.', 'The up arrow climbs. At an edge, the down arrow makes you hang from it.'],
    'Water takes any fall. A wheel sends it from one basin to the other.',
  ],
  view: 'View', body: 'Start', bodies: { lourd: 'Heavy', vif: 'Quick' },
  tide: 'Tide', tides: { basse: 'Low', monte: 'Coming in', baisse: 'Going out' }, drowned: 'The sea has taken the room back. The next low tide.',
  room: 'Room', all: 'All in a row', rooms: { seuil: 'The threshold', bassins: 'The two basins', dalles: 'The waterline' },
  ready: 'The sea draws back', bell: 'The bell rings', tablet: 'A stone tablet', turned: 'The water changes basin', back: 'Back to the last edge',
  help: {
    move: ['Put a thumb down on the left and pull.', 'Move with the arrows.'],
    jump: ['Touch the right to jump.', 'Jump with Space.'],
    wheel: ['Touch the wheel to turn it.', 'Press X to turn the wheel.'],
  },
  won: (tablets, all, time) => `You came down in ${time}, with ${tablets} tablet of ${all}.`,
};
export const texts = spoken({ fr, en });
export { en, fr };
