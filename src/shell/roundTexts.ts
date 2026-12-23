/** Every text of a round, in French and in English. The shell uses `fr` for now. roundTexts.test.ts compares both. */
export const fr = {
  pause: 'Pause',
  rules: 'Comment jouer',
  score: 'Score',
  again: 'Revoir le message',
  view: 'Vue',
  turnLeft: 'Tourner la vue à gauche',
  turnRight: 'Tourner la vue à droite',
  base: 'Vue de base',
  solid: 'Vue 3D',
};

export const en: typeof fr = {
  pause: 'Pause',
  rules: 'How to play',
  score: 'Score',
  again: 'Show the message again',
  view: 'View',
  turnLeft: 'Turn the view to the left',
  turnRight: 'Turn the view to the right',
  base: 'First view',
  solid: '3D view',
};

export const texts = fr;
