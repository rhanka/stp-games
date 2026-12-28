import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import { fr as highwayFr, en as highwayEn } from '../../note-highway/texts';

export const fr = {
  title: 'Pluie de touches',
  summary: 'Joue des mélodies classiques sur un piano où les notes tombent en rythme.',
  learning: 'Associer la hauteur des notes à leur touche et suivre le rythme d’une mélodie.',
  rules: [
    'Joue la touche éclairée quand la note atteint la ligne.',
    highwayFr.learnRule,
    ['', highwayFr.keyRule],
    ['', 'Maintiens X pour actionner la pédale de sustain. Relâche X pour étouffer les notes dont tu as lâché la touche.'],
    'Headroom Piano, enregistrements de Bengt Nilsson, mappage SFZ de kinwie, sous licence CC BY 4.0. Échantillons mixés, raccourcis et ajustés.',
  ] satisfies Words[],
};
export const en: typeof fr = {
  title: 'Ivory Rain',
  summary: 'Play classical tunes on a piano with notes that fall in time.',
  learning: 'Match each pitch to its piano key and follow a melody’s rhythm.',
  rules: [
    'Play the lit key when the note reaches the line.',
    highwayEn.learnRule,
    ['', highwayEn.keyRule],
    ['', 'Hold X for the sustain pedal. Release X to damp the notes whose keys you have released.'],
    'Headroom Piano, recordings by Bengt Nilsson, SFZ mapping by kinwie, licensed under CC BY 4.0. Samples mixed, trimmed and adjusted.',
  ],
};

export const texts = spoken({ fr, en });
