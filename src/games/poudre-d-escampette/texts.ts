/** The texts of the game, in both languages. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export const fr = {
  title: 'Poudre d’escampette',
  summary: 'Dévale la montagne à skis, saute, tourne, et sème la boule de neige qui te suit.',
  learning: 'Anticiper une trajectoire, doser son élan et garder son sang-froid quand tout va vite.',
  rules: [
    ['Pose le pouce où tu veux et glisse-le de côté : plus il va loin, plus tu tournes.', 'Flèches gauche et droite : tu tournes.'],
    ['Garde le pouce sans tourner : tu te baisses, et tu vas plus vite.', 'Flèche du haut : tu te baisses, et tu vas plus vite.'],
    ['Un petit coup de pouce vers le haut : tu sautes.', 'Espace : tu sautes.'],
  ] as Words[],
  options: { level: 'Niveau' },
  levels: { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' },
  ready: 'Touche la neige pour partir',
  speed: (value: number) => `${value} km/h`,
  going: 'Tu dévales la pente',
  arrived: (time: string) => `Arrivée en ${time} s`,
  seconds: (value: number) => value.toFixed(1).replace('.', ','),
};
export type Texts = typeof fr;
export const en: Texts = {
  title: 'Snow and Away',
  summary: 'Race down the mountain on skis, jump, spin, and outrun the snowball behind you.',
  learning: 'Read the way ahead, manage your speed and stay cool when all goes fast.',
  rules: [
    ['Put your thumb anywhere and slide it sideways: the further it goes, the more you turn.', 'Left and right arrows: you turn.'],
    ['Keep your thumb still: you crouch and go faster.', 'Up arrow: you crouch and go faster.'],
    ['A quick flick of the thumb upwards: you jump.', 'Space: you jump.'],
  ],
  options: { level: 'Level' },
  levels: { facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  ready: 'Touch the snow to start',
  speed: (value) => `${value} km/h`,
  going: 'You are racing down',
  arrived: (time) => `You made it in ${time} s`,
  seconds: (value) => value.toFixed(1),
};
export const texts = spoken({ fr, en });
