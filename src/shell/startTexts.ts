/** Every text of the start screen, in French and in English. startPlan.test.ts compares both. */
import { formatNumber, spoken } from '../core/i18n';

export const fr = {
  back: 'Tous les jeux',
  play: 'Jouer',
  previous: 'Précédent',
  next: 'Suivant',
  resume: 'Reprendre',
  help: 'Comment jouer',
  settings: 'Réglages',
  modelCredits: 'Crédits des modèles',
  // Under the picture of a part: nothing done yet, or what was done
  untold: 'À découvrir',
  best: (score: number) => `Record : ${formatNumber(score)}`,
  wonAt: (level: string) => `Réussi, niveau ${level}.`,
  needsConnection: 'Connexion nécessaire',
  eachInTurn: 'Chacun son tour',
  rules: 'Règles',
  learning: 'Ce que l’on apprend',
  fromStart: 'Recommencer au début',
  erase: 'Effacer ma progression',
  eraseNow: 'Oui, effacer',
  suite: 'Suite',
  failed: 'Ce jeu a rencontré un problème et la partie s’est arrêtée.',
};

export const en: typeof fr = {
  back: 'All games',
  play: 'Play',
  previous: 'Previous',
  next: 'Next',
  resume: 'Resume',
  help: 'How to play',
  settings: 'Settings',
  modelCredits: 'Model credits',
  untold: 'To discover',
  best: (score) => `Best: ${formatNumber(score)}`,
  wonAt: (level) => `Won, level ${level}.`,
  needsConnection: 'Connection needed',
  eachInTurn: 'Take turns',
  rules: 'Rules',
  learning: 'What you learn',
  fromStart: 'Start from the beginning',
  erase: 'Erase my progress',
  eraseNow: 'Yes, erase it',
  suite: 'Continue',
  failed: 'This game had a problem and the round has stopped.',
};

export const texts = spoken({ fr, en });
