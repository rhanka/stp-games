/** Every text of the start screen, in French and in English. The shell uses `fr` for now. startPlan.test.ts compares both. */
export const fr = {
  back: 'Tous les jeux',
  play: 'Jouer',
  help: 'Comment jouer',
  settings: 'Réglages',
  eachInTurn: 'Chacun son tour',
  oneLevel: 'Un seul niveau',
  rules: 'Règles',
  learning: 'Ce que l’on apprend',
  failed: 'Ce jeu a rencontré un problème et la partie s’est arrêtée.',
};

export const en: typeof fr = {
  back: 'All games',
  play: 'Play',
  help: 'How to play',
  settings: 'Settings',
  eachInTurn: 'Take turns',
  oneLevel: 'Only one level',
  rules: 'Rules',
  learning: 'What you learn',
  failed: 'This game had a problem and the round has stopped.',
};

export const texts = fr;
