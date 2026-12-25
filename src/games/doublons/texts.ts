import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Dir } from './rules';

type StoneName = readonly [singular: string, plural: string];
type TutorialText = { text: string; keys?: string };

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  level: { label: string; easy: string; medium: string; hard: string };
  view: { label: string };
  /** [singular with article, plural] for ranks 1 to 11. */
  stones: readonly [
    StoneName, StoneName, StoneName, StoneName, StoneName, StoneName,
    StoneName, StoneName, StoneName, StoneName, StoneName,
  ];
  dirs: Record<Dir, string>;
  start: string;
  merged: (rank: number, extra: number) => string;
  slid: string;
  blocked: string;
  goal: (rank: number) => string;
  won: (score: number) => string;
  lost: (score: number) => string;
  hint: (dir: Dir) => string;
  undone: string;
  noUndo: string;
  noUndoLevel: string;
  resumed: string;
  goalShort: (rank: number) => string;
  goalTiny: (rank: number) => string;
  undo: string;
  hintBtn: string;
  finish: string;
  tutorial: readonly [TutorialText, TutorialText, TutorialText, TutorialText];
}

export const fr: Texts = {
  title: 'Doublons',
  summary: 'Glisse des pierres précieuses pour en former de plus rares.',
  learning: 'Prévoir un glissement entier et garder de la place sur le plateau.',
  rules: [
    ['Glisse le doigt sur le plateau pour déplacer toutes les pierres.', 'Utilise les flèches du clavier ou WASD pour déplacer les pierres.'],
    'Deux pierres pareilles (sauf le diamant, rang 11) forment la suivante, une seule fois par geste.',
    'Chaque geste qui bouge quelque chose ajoute une nouvelle pierre.',
    'Atteins la pierre demandée pour gagner, puis continue pour ton score ou termine.',
    'La partie s’arrête quand plus rien ne peut bouger.',
    ['', 'Au clavier : Entrée donne un indice, puis termine quand le but est atteint ; X annule.'],
  ],
  level: { label: 'Niveau', easy: 'Facile', medium: 'Moyen', hard: 'Difficile' },
  view: { label: 'Vue' },
  stones: [
    ['un quartz', 'quartz'], ['un grenat', 'grenats'], ['un saphir', 'saphirs'], ['une émeraude', 'émeraudes'],
    ['une topaze', 'topazes'], ['une améthyste', 'améthystes'], ['un rubis', 'rubis'], ['une turquoise', 'turquoises'],
    ['un béryl', 'béryls'], ['une opale', 'opales'], ['un diamant', 'diamants'],
  ],
  dirs: { up: 'le haut', down: 'le bas', left: 'la gauche', right: 'la droite' },
  start: 'Glisse pour assembler deux pierres pareilles.',
  merged: (rank, extra) => {
    const made = fr.stones[rank - 1][0];
    const from = fr.stones[rank - 2][1];
    return extra > 0 ? `Deux ${from} font ${made} (+${extra}).` : `Deux ${from} font ${made}.`;
  },
  slid: 'Les pierres glissent.',
  blocked: 'Rien ne bouge par là.',
  goal: (rank) => `Bravo ! Tu as atteint le rang ${rank}.`,
  won: (score) => `Bravo ! Score final : ${score}.`,
  lost: (score) => `Plus de mouvement. Score : ${score}.`,
  hint: (dir) => `Indice : vers ${fr.dirs[dir]}.`,
  undone: 'Geste annulé.',
  noUndo: 'Rien à annuler.',
  noUndoLevel: 'Pas d’annulation à ce niveau.',
  resumed: 'Partie reprise.',
  goalShort: (rank) => `But : rang ${rank}`,
  goalTiny: (rank) => `Rang ${rank}`,
  undo: 'Annuler',
  hintBtn: 'Indice',
  finish: 'Terminer',
  tutorial: [
    { text: 'Glisse sur le plateau pour déplacer les pierres.', keys: 'Appuie sur une flèche pour déplacer les pierres.' },
    { text: 'Deux pierres pareilles font la pierre suivante.', keys: 'Fais-les se toucher avec une flèche.' },
    { text: 'Touche Indice pour voir une bonne direction.', keys: 'Appuie sur Entrée pour voir une bonne direction.' },
    { text: 'Touche Annuler pour revenir en arrière.', keys: 'Appuie sur X pour annuler ton geste.' },
  ],
};

export const en: Texts = {
  title: 'Doubles',
  summary: 'Slide precious stones to cut rarer ones with more facets.',
  learning: 'Planning a full slide ahead and keeping space on the tray.',
  rules: [
    ['Swipe anywhere on the tray to slide every stone.', 'Use the arrow keys or WASD to slide every stone.'],
    'Two matching stones (except the rank-11 diamond) become the next one, once per slide.',
    'Every slide that moves something adds a new stone.',
    'Reach the target stone to win, then keep going for score or finish.',
    'The round ends when nothing can move any more.',
    ['', 'Keyboard: Enter gives a hint, then finishes once the goal is reached; X undoes.'],
  ],
  level: { label: 'Level', easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  view: { label: 'View' },
  stones: [
    ['a quartz', 'quartzes'], ['a garnet', 'garnets'], ['a sapphire', 'sapphires'], ['an emerald', 'emeralds'],
    ['a topaz', 'topazes'], ['an amethyst', 'amethysts'], ['a ruby', 'rubies'], ['a turquoise', 'turquoises'],
    ['a beryl', 'beryls'], ['an opal', 'opals'], ['a diamond', 'diamonds'],
  ],
  dirs: { up: 'up', down: 'down', left: 'left', right: 'right' },
  start: 'Slide to join two matching stones.',
  merged: (rank, extra) => {
    const made = en.stones[rank - 1][0];
    const from = en.stones[rank - 2][1];
    return extra > 0 ? `Two ${from} make ${made} (+${extra}).` : `Two ${from} make ${made}.`;
  },
  slid: 'The stones slide.',
  blocked: 'Nothing moves that way.',
  goal: (rank) => `Well done! You reached rank ${rank}.`,
  won: (score) => `Well done! Final score: ${score}.`,
  lost: (score) => `No moves left. Score: ${score}.`,
  hint: (dir) => `Hint: slide ${en.dirs[dir]}.`,
  undone: 'Move undone.',
  noUndo: 'Nothing to undo.',
  noUndoLevel: 'No undo at this level.',
  resumed: 'Round resumed.',
  goalShort: (rank) => `Goal: rank ${rank}`,
  goalTiny: (rank) => `Rank ${rank}`,
  undo: 'Undo',
  hintBtn: 'Hint',
  finish: 'Finish',
  tutorial: [
    { text: 'Swipe on the tray to slide every stone.', keys: 'Press an arrow key to slide every stone.' },
    { text: 'Two matching stones make the next one.', keys: 'Bring them together with an arrow key.' },
    { text: 'Tap Hint to see a good direction.', keys: 'Press Enter to see a good direction.' },
    { text: 'Tap Undo to go back one move.', keys: 'Press X to undo your move.' },
  ],
};

export const texts = spoken({ fr, en });
