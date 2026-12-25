import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export interface Texts {
  title: string; summary: string; learning: string; rules: Words[];
  pace: string; paces: Record<'calme' | 'normal' | 'vif', string>;
  levels: Record<'etabli', string>;
  ready: string;
  pieces(count: number, all: number): string;
  back: string;
  hints: { run: Words; jump: Words; low: string };
  won(count: number, all: number, time: string): string;
}
const fr: Texts = {
  title: 'Le Grand Ressort',
  summary: 'Un petit jouet mécanique court dans un atelier grand comme une ville : garde son ressort remonté, saute et va plus loin.',
  learning: 'On apprend à doser un geste, à lire un rythme et à garder son élan.',
  rules: [
    ['Pose le pouce gauche et tire pour courir. Touche la moitié droite pour sauter : plus tu appuies, plus tu sautes haut.', 'Les flèches font courir. Espace ou la flèche du haut font sauter : plus tu appuies, plus tu sautes haut.'],
    'Le ressort se détend. Cours sans t’arrêter, rebondis ou tourne une clé pour le remonter : tu iras plus vite et plus haut.',
    'Après une chute, tu repars de la dernière lampe allumée. Les pièces ramassées restent à toi.',
  ],
  pace: 'Allure', paces: { calme: 'Calme', normal: 'Normale', vif: 'Vive' },
  levels: { etabli: 'L’établi' },
  ready: 'En route !',
  pieces: (count, all) => `Engrenages : ${count} sur ${all}`,
  back: 'On repart de la lampe',
  hints: { run: ['Pose le pouce à gauche et tire pour courir', 'Cours avec les flèches'], jump: ['Touche à droite pour sauter, appuie pour monter', 'Saute avec Espace, appuie pour monter'], low: 'Ressort détendu : cours, rebondis ou tourne une clé' },
  won: (count, all, time) => `Arrivé en ${time}, avec ${count} engrenages sur ${all}.`,
};
const en: Texts = {
  title: 'The Big Spring',
  summary: 'A small wind-up toy runs through a workshop as large as a city: keep its spring wound, jump and go further.',
  learning: 'You learn to measure a gesture, to read a rhythm and to keep your speed.',
  rules: [
    ['Put your left thumb down and pull to run. Touch the right half to jump: the longer you press, the higher you go.', 'The arrows run. Space or the up arrow jumps: the longer you press, the higher you go.'],
    'The spring runs down. Keep running, bounce or turn a key to wind it up: you go faster and higher.',
    'After a fall you start again from the last lamp you lit. The gears you took stay yours.',
  ],
  pace: 'Pace', paces: { calme: 'Calm', normal: 'Normal', vif: 'Lively' },
  levels: { etabli: 'The bench' },
  ready: 'Off we go!',
  pieces: (count, all) => `Gears: ${count} of ${all}`,
  back: 'Back to the lamp',
  hints: { run: ['Put a thumb down on the left and pull to run', 'Run with the arrows'], jump: ['Touch the right to jump, press longer to rise', 'Jump with Space, press longer to rise'], low: 'Spring run down: run, bounce or turn a key' },
  won: (count, all, time) => `There in ${time}, with ${count} gears of ${all}.`,
};
export const texts = spoken({ fr, en });
export { en, fr };
