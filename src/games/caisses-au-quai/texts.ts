/** Every sentence of the game. What all the games of tiles say is in src/tiles/texts.ts. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  chapters: readonly string[];
  counted: string;
  aim: string;
  advice: readonly string[];
  tutorial: readonly { text: string; keys?: string }[];
}

export const fr: Texts = {
  title: 'Les caisses au quai',
  summary: 'Pousse les caisses sur leurs marques.',
  learning: 'Prévoir plusieurs coups, et penser à ce qu’un geste rend impossible.',
  rules: [
    ['Glisse le doigt pour marcher. Contre une caisse, tu la pousses.', 'Les flèches font marcher. Contre une caisse, tu la pousses.'],
    ['Touche une dalle vide pour y aller tout droit.', 'Retour arrière annule une poussée.'],
    'Tu pousses une seule caisse à la fois, et tu ne tires jamais.',
    'Chaque caisse va sur une marque. Dans un coin, elle ne sort plus.',
    'Marcher est gratuit : moins tu pousses, plus tu gagnes d’étoiles.',
  ],
  chapters: ['Le petit quai', 'Les tonneaux', 'Le grand chargement', 'La marée haute'],
  counted: 'Poussées',
  aim: 'Pousse chaque caisse sur une marque.',
  advice: [
    'Marche vers la caisse, et continue.', 'Pousse vers le haut.', 'Fais le tour de la caisse pour la tourner.', 'Contourne les tonneaux.', 'Deux caisses, deux marques.',
    'Une des caisses doit attendre.', 'Les bords bloquent : attention aux coins.', 'La porte est étroite : passe l’une après l’autre.', 'Regarde d’abord, pousse ensuite.', 'Quelle caisse va où ?',
  ],
  tutorial: [
    { text: 'Glisse vers la droite pour pousser la caisse.', keys: 'Appuie sur la flèche droite pour pousser la caisse.' },
    { text: 'Touche Annuler pour reprendre ta poussée.' },
    { text: 'Dans le doute, touche Indice : une flèche te guide.' },
    { text: 'Pousse la caisse vers le haut, sur sa marque.' },
  ],
};

export const en: Texts = {
  title: 'Crates on the Quay',
  summary: 'Push the crates onto their marks.',
  learning: 'Planning several moves, and thinking of what a move makes impossible.',
  rules: [
    ['Slide your finger to walk. Against a crate, you push it.', 'The arrow keys walk. Against a crate, you push it.'],
    ['Tap an empty stone to go straight there.', 'Backspace takes a push back.'],
    'You push one crate at a time, and you never pull.',
    'Each crate goes on a mark. In a corner, it never comes out.',
    'Walking is free: the less you push, the more stars you win.',
  ],
  chapters: ['The small quay', 'The barrels', 'The big load', 'High tide'],
  counted: 'Pushes',
  aim: 'Push each crate onto a mark.',
  advice: [
    'Walk to the crate, and go on.', 'Push up.', 'Walk around the crate to turn it.', 'Go around the barrels.', 'Two crates, two marks.',
    'One of the crates has to wait.', 'The edges block: mind the corners.', 'The door is narrow: one after the other.', 'Look first, then push.', 'Which crate goes where?',
  ],
  tutorial: [
    { text: 'Swipe right to push the crate.', keys: 'Press the right arrow to push the crate.' },
    { text: 'Tap Undo to take your push back.' },
    { text: 'In doubt, tap Hint: it shows a good push.' },
    { text: 'Push the crate up, onto its mark.' },
  ],
};

export const texts = spoken({ fr, en });
