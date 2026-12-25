import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export const fr = {
  title: 'Bonne nuit, la maison',
  summary: 'Un dernier bâillement et au lit ! Éteins toutes les fenêtres.',
  learning: 'Prévoir les effets de deux gestes et repérer ceux qui s’annulent.',
  rules: [
    ['Pose le doigt sur une fenêtre pour voir les points sur ses voisines. Relâche pour changer les lumières.',
      'Vise avec les flèches et joue avec Entrée. Descends sous la maison pour les boutons.'],
    'La fenêtre et ses voisines changent ensemble, en haut, en bas et sur les côtés.',
    'Tu peux choisir une fenêtre éteinte. Deux fois au même endroit, et tout revient comme avant.',
    'Pour une chambre avec un croissant de lune, utilise une fenêtre voisine.',
    'Indice entoure une fenêtre sur le chemin le plus court. Un autre indice la joue.',
    'Endors trois maisons sur le chemin ou essaie la maison du jour.',
  ] as Words[],
  chapters: ['Le chalet', 'La grande maison', 'Sous les toits', 'Les quatre étages', 'La chambre du bébé', 'Les deux berceaux'],
  tips: [
    'Deux gestes peuvent laisser une fenêtre pareille.',
    'Essaie aussi une fenêtre éteinte.',
    'Sous le toit, la croix perd un bras.',
    'Pour éteindre en haut, joue juste en dessous.',
    'Une petite lune ? Joue à côté.',
    'Entre deux lunes, un geste suffit pour les deux.',
  ],
  sleeping: 'La maison s’endort…',
  first: 'Éteins tout. Essaie le milieu.',
  aim: 'Éteins toutes les fenêtres.',
  counted: 'Gestes',
  lit: 'éveillée', dark: 'endormie', nursery: 'chambre du bébé',
  locked: 'Choisis une fenêtre voisine de la lune.',
  hint: (row: number, col: number) => `Essaie la ligne ${row}, colonne ${col}.`,
  tutorial: [
    { text: 'Touche en haut à gauche et regarde les voisines.', keys: 'Va en haut à gauche et appuie sur Entrée.' },
    { text: 'Touche encore au même endroit pour tout remettre.', keys: 'Au même endroit, appuie encore sur Entrée.' },
    { text: 'Touche Annuler pour revenir.', keys: 'Avec X, annule ton geste.' },
    { text: 'Touche Indice pour voir où jouer.', keys: 'Descends sous la maison et choisis Indice.' },
    { text: 'Touche le milieu pour endormir la maison.', keys: 'Appuie sur Entrée au milieu de la maison.' },
  ],
};

export const en: typeof fr = {
  title: 'Good Night, House',
  summary: 'One last yawn before bed! Turn out every light in the house.',
  learning: 'Predicting what two moves will change and which effects cancel out.',
  rules: [
    ['Hold a window to see dots on its neighbours. Lift your finger to switch the lights.',
      'Aim with the arrow keys and press Enter. Go below the house to reach the buttons.'],
    'The window switches along with its neighbours above, below and on either side.',
    'You can pick a dark window too. Twice in the same place puts everything back.',
    'Use a nearby window to switch a room with a crescent moon.',
    'Hint circles one window on a shortest path. Another hint plays it.',
    'Put three houses to bed on the path or try the house of the day.',
  ],
  chapters: ['The cottage', 'The long house', 'Under the roof', 'Four floors', 'The baby’s room', 'Two cradles'],
  tips: [
    'Two taps can leave a window unchanged.',
    'Try a dark window too.',
    'Under the roof, the cross loses an arm.',
    'To turn off the top row, play just below it.',
    'A little moon? Play next door.',
    'Between two moons, one tap switches both.',
  ],
  sleeping: 'The house is falling asleep…',
  first: 'Turn out every light. Try the middle.',
  aim: 'Turn out every light.',
  counted: 'Moves',
  lit: 'awake', dark: 'asleep', nursery: 'baby’s room',
  locked: 'Choose a window next to the moon.',
  hint: (row, col) => `Try row ${row}, column ${col}.`,
  tutorial: [
    { text: 'Tap the top left and watch the neighbours.', keys: 'Go to the top left and press Enter.' },
    { text: 'Tap the same spot to put everything back.', keys: 'Press Enter again in the same place.' },
    { text: 'Tap Undo to go back.', keys: 'Press X to undo your move.' },
    { text: 'Tap Hint to see where to play.', keys: 'Go below the house and choose Hint.' },
    { text: 'Tap the middle to put the house to bed.', keys: 'Press Enter in the middle of the house.' },
  ],
};

export const texts = spoken({ fr, en });
