import type { GameOption } from '../../core/contract';
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import { fr as highwayFr, en as highwayEn } from '../../note-highway/texts';

export const fr = {
  title: 'Cordes d’ambre',
  summary: 'Pince les cordes au bon moment pour jouer huit thèmes classiques à la guitare.',
  learning: 'Relier le son aux cordes et aux cases de la guitare, et suivre la durée des notes.',
  rules: [
    'Touche la corde éclairée quand le médiator atteint la ligne.',
    'Le chiffre indique la case. Garde le doigt posé tant que la note a une traîne.',
    highwayFr.learnRule,
    highwayFr.scoreRule,
    ['', highwayFr.keyRule],
    'Guitare électrique adaptée de Geoff’s Guitar DI, par Geoffrey Waggott (CC BY 4.0). Échantillons raccourcis et ajustés.',
    'Guitare acoustique adaptée de GuitarSet, par Qingyang Xi, Rachel M. Bittner, Johan Pauwels, Xuzhou Ye et Juan P. Bello (CC BY 4.0). Échantillons isolés, réaccordés et ajustés.',
  ] satisfies Words[],
};
export const en: typeof fr = {
  title: 'Amber Strings',
  summary: 'Pluck the strings in time to play eight classical tunes on guitar.',
  learning: 'Connect guitar pitches to strings and frets, and follow each note’s duration.',
  rules: [
    'Tap the lit string when the pick reaches the line.',
    'The number shows the fret. Hold the string until the note’s tail reaches the line.',
    highwayEn.learnRule,
    highwayEn.scoreRule,
    ['', highwayEn.keyRule],
    'Electric guitar adapted from Geoff’s Guitar DI by Geoffrey Waggott (CC BY 4.0). Samples trimmed and level-adjusted.',
    'Acoustic guitar adapted from GuitarSet by Qingyang Xi, Rachel M. Bittner, Johan Pauwels, Xuzhou Ye and Juan P. Bello (CC BY 4.0). Samples isolated, retuned and level-adjusted.',
  ],
};

export const texts = spoken({ fr, en });
const guitarLabels = spoken({
  fr: { guitar: 'Guitare', electric: 'Électrique', acoustic: 'Acoustique' },
  en: { guitar: 'Guitar', electric: 'Electric', acoustic: 'Acoustic' },
});

export const guitarOption: GameOption = {
  id: 'guitar',
  label: guitarLabels.guitar,
  default: 'electric',
  choices: [
    { value: 'electric', label: guitarLabels.electric },
    { value: 'acoustic', label: guitarLabels.acoustic },
  ],
};
