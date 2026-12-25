import { spoken } from '../../core/i18n';
import type { Moment } from './dive';
import type { RoomId } from './rooms';

/** What only the rooms under the first one say. */
export interface DeeperTexts {
  /** What the sea does, each time that it changes. */
  sea: Record<Moment, string>; drowned: string;
  tablet: string; turned: string; blown: string; stung: string; shut: string; vault: string;
  /** Said when she comes into a room, in place of its name. */
  enter: Partial<Record<RoomId, string>>;
  wheel: readonly [touch: string, keys: string]; float: string;
  /** The end of a whole descent, in three sentences. */
  end: string;
}
const fr: DeeperTexts = {
  sea: { ebb: 'La mer se retire', slack: 'La mer est basse', flood: 'La mer remonte' }, drowned: 'La mer a repris la salle. Marée basse suivante.',
  blown: 'Le souffle te repousse', tablet: 'Une tablette de pierre', turned: 'L’eau change de bassin', stung: 'Les oursins piquent : l’eau les couvre', shut: 'Fermée : c’est le flotteur qui la lève', vault: 'La voûte t’arrête : attends que l’eau redescende',
  enter: { dalles: 'La sortie est sous l’eau, et tu ne plonges pas', puits: 'La sortie est en haut : la mer peut te porter' },
  wheel: ['Touche la roue pour la tourner.', 'Appuie sur X pour tourner la roue.'], float: 'Tu flottes sans plonger : cherche comment vider le bassin.',
  end: 'Tu sors au sec, et ta lanterne brûle encore. Derrière toi, la mer referme la citadelle, salle après salle. Dehors, l’aube se lève sur le sable mouillé.',
};
const en: DeeperTexts = {
  sea: { ebb: 'The sea draws back', slack: 'The sea is low', flood: 'The sea is coming back' }, drowned: 'The sea has taken the room back. The next low tide.',
  blown: 'The jet blows you back', tablet: 'A stone tablet', turned: 'The water changes basin', stung: 'The urchins sting: water covers them', shut: 'Shut: the float is what lifts it', vault: 'The vault holds you: wait for the water to go down',
  enter: { dalles: 'The way out is under water, and you do not dive', puits: 'The way out is at the top: the sea can carry you' },
  wheel: ['Touch the wheel to turn it.', 'Press X to turn the wheel.'], float: 'You float and do not dive: find how to empty the basin.',
  end: 'You come out on dry ground, and your lantern still burns. Behind you the sea shuts the citadel, room after room. Outside, dawn rises over the wet sand.',
};
export const deeperTexts = spoken({ fr, en });
export { en, fr };
