import { formatNumber, spoken } from '../core/i18n';
import type { Accidental } from './scores';

export const fr = {
  piece: 'Mélodie',
  mode: 'Mode',
  learn: 'Apprendre',
  play: 'En rythme',
  level: 'Niveau',
  levels: ['Tranquille', 'En cadence', 'Virtuose'],
  hit: 'Juste !',
  miss: 'Manquée',
  wrong: 'Essaie la note éclairée',
  waiting: 'À toi de jouer',
  hits: (count: number) => `Justes ${formatNumber(count)}`,
  misses: (count: number) => `Manquées ${formatNumber(count)}`,
  progress: (percent: number) => `${formatNumber(percent)} %`,
  result: (hits: number, total: number) => `${formatNumber(hits)} notes justes sur ${formatNumber(total)}.`,
  keyRule: 'Au clavier : flèches pour choisir, espace pour jouer.',
  learnRule: 'En mode Apprendre, la mélodie attend que tu joues la bonne note.',
  pitches: ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'Si♭', 'Si'],
  pieces: {
    mozart: 'Ah ! vous dirai-je, maman',
    ode: 'Ode à la joie',
    fifth: 'Cinquième symphonie',
    largo: 'Largo du Nouveau Monde',
    brahms: 'Berceuse de Brahms',
    elise: 'Lettre à Élise',
    minuet: 'Menuet en sol',
    farmer: 'Le gai laboureur',
  },
};

export const en: typeof fr = {
  piece: 'Tune',
  mode: 'Mode',
  learn: 'Learn',
  play: 'In time',
  level: 'Level',
  levels: ['Gentle', 'Steady', 'Virtuoso'],
  hit: 'On note!',
  miss: 'Missed',
  wrong: 'Try the lit note',
  waiting: 'Your turn',
  hits: (count) => `Hits ${formatNumber(count)}`,
  misses: (count) => `Misses ${formatNumber(count)}`,
  progress: (percent) => `${formatNumber(percent)}%`,
  result: (hits, total) => `${formatNumber(hits)} of ${formatNumber(total)} notes hit.`,
  keyRule: 'On a keyboard: arrows to choose, space to play.',
  learnRule: 'In Learn mode, the tune waits for you to play the right note.',
  pitches: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'],
  pieces: {
    mozart: 'Twinkle, Twinkle',
    ode: 'Ode to Joy',
    fifth: 'Fifth Symphony',
    largo: 'New World Largo',
    brahms: 'Brahms’s Lullaby',
    elise: 'Für Elise',
    minuet: 'Minuet in G',
    farmer: 'The Happy Farmer',
  },
};

export const texts = spoken({ fr, en });
export function noteName(pitch: number, accidental?: Accidental): string {
  const pitchClass = pitch % 12;
  if (!accidental) return texts.pitches[pitchClass];
  const natural = pitchClass + (accidental === '♯' ? -1 : 1);
  return texts.pitches[natural] + accidental;
}
export type TuneId = keyof typeof fr.pieces;
