import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { BoatNames } from './controls';

interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  aim: string;
  counted: string;
  setting: string;
  settings: { plaisance: string; petit: string };
  chapters: string[];
  advice: string[];
  names: BoatNames;
  tutorial: { text: string; keys: string }[];
}

export const fr: Texts = {
  title: 'La barque coincée',
  summary: 'Les bateaux se serrent dans le port. Fais une place à la barque à voile pour qu’elle rejoigne la mer.',
  learning: 'Prévoir où chaque bateau pourra passer et dans quel ordre les déplacer.',
  aim: 'Mène la barque à voile entre les deux feux.',
  counted: 'Coups',
  setting: 'Décor',
  settings: { plaisance: 'Port de plaisance', petit: 'Petit port' },
  chapters: ['Le petit port', 'Les longs bateaux', 'Un chemin à ouvrir', 'Les rochers du quai'],
  names: { water: 'eau', rock: 'rocher', sail: 'barque à voile', dinghy: 'canot', barge: 'long bateau', horizontal: 'gauche ou droite', vertical: 'haut ou bas', held: 'en main' },
  rules: [
    'Fais sortir la barque à voile entre les deux feux à droite.',
    ['Fais avancer ou reculer un bateau avec ton doigt. Tu peux aussi le toucher puis toucher une case libre devant ou derrière lui.',
      'Déplace le cadre avec les flèches. Entrée prend ou lâche le bateau. En main, il avance ou recule avec les flèches.'],
    'Tant que tu bouges le même bateau, ça compte pour un seul coup.',
    ['Annuler reprend ton dernier coup.', 'X annule ton dernier coup. Descends sous le port pour atteindre les boutons.'],
    'Indice montre le chemin. Un deuxième appui joue le coup.',
    'Chaque sortie te vaut une étoile ou plus !',
  ],
  advice: ['Monte le canot pour ouvrir le passage.', 'Essaie de descendre le canot.', 'Regarde devant la barque à voile.', 'Écarte les deux canots.', 'Fais de la place sous le canot.'],
  tutorial: [
    { text: 'Touche la barque à voile.', keys: 'Une flèche puis Entrée pour la barque.' },
    { text: 'Monte le canot pour dégager la sortie.', keys: 'Trois fois → puis Entrée et ↑.' },
    { text: 'Touche Annuler pour revenir.', keys: 'Appuie sur X pour annuler.' },
    { text: 'Touche Indice pour voir le chemin.', keys: 'Appuie sur Entrée deux fois.' },
    { text: 'Glisse la barque vers la droite !', keys: 'Appuie sur →, Entrée puis → !' },
  ],
};

export const en: Texts = {
  title: 'The Stuck Boat',
  summary: 'The harbour is packed. Make room for the little sailboat to reach the sea.',
  learning: 'Planning where each boat can go and which one to move first.',
  aim: 'Take the sailboat between the lights.',
  counted: 'Moves',
  setting: 'Setting',
  settings: { plaisance: 'Marina', petit: 'Little harbour' },
  chapters: ['Small Harbour', 'Long Boats', 'Make a Path', 'Harbour Rocks'],
  names: { water: 'water', rock: 'rock', sail: 'sailboat', dinghy: 'dinghy', barge: 'long boat', horizontal: 'left or right', vertical: 'up or down', held: 'held' },
  rules: [
    'Sail out between the two lights on the right.',
    ['Slide a boat forwards or back. You can also tap it, then tap an empty square in front or behind.',
      'Use the arrow keys to move the frame. Enter takes or drops a boat. Use the arrows to slide it forwards or back.'],
    'Keep sliding the same boat and it counts as one move.',
    ['Undo takes back your last move.', 'X takes back your last move. Go below the harbour to reach the buttons.'],
    'Hint shows the way. Press again to play the move.',
    'You get at least one star when you reach the sea!',
  ],
  advice: ['Slide the dinghy up to clear the way.', 'Try sliding the dinghy down.', 'Look just ahead of the sailboat.', 'Move both dinghies aside.', 'Make room below the dinghy.'],
  tutorial: [
    { text: 'Tap the sailboat.', keys: 'Press an arrow then Enter to grab it.' },
    { text: 'Slide the dinghy up to clear the way.', keys: 'Press → three times, Enter, then ↑.' },
    { text: 'Tap Undo to go back.', keys: 'Press X to undo.' },
    { text: 'Tap Hint to see the way.', keys: 'Press Enter twice.' },
    { text: 'Slide the sailboat to the right!', keys: 'Press →, Enter, then →!' },
  ],
};

export const texts = spoken({ fr, en });
