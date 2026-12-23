/**
 * Every player-facing string of the game, in one place. `fr` is the
 * language shown today; `en` carries the same keys so switching later
 * only changes the exported `texts` alias. Both languages must fit the
 * same places: status lines stay within one short line, toolbar and
 * aim-bubble labels fit their buttons (checked by texts.test.ts).
 */
import type { Words } from '../../core/words';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  optionLevel: string;
  levelFacile: string;
  levelMoyen: string;
  levelDifficile: string;
  toolbarUncover: string;
  toolbarMark: string;
  counter: (remaining: number) => string;
  initialStatus: (level: string) => string;
  flagPlaced: string;
  flagRemoved: string;
  flaggedCell: string;
  preparing: string;
  alreadyOpen: string;
  stillHidden: string;
  missingMarks: string;
  wokeStatus: string;
  wonStatus: string;
  lostMessage: string;
  wonMessage: string;
  remainingOne: string;
  remainingMany: (remaining: number) => string;
  slideCancelled: string;
  bubbleChord: string;
  bubbleUnmark: string;
  bubbleFlagged: string;
  bubbleMissingMarks: string;
  bubbleStillHidden: string;
}

export const fr: Texts = {
  title: 'Démineur',
  summary: 'Découvre le champ sans réveiller les hérissons endormis, en lisant les nombres.',
  learning: 'Logique et déduction : lire les nombres, marquer les cases certaines, avancer sans deviner.',
  rules: [
    'Des hérissons dorment dans le champ : découvre les cases sans les réveiller.',
    'La première case découverte est toujours sûre et ouvre une zone entière.',
    'Un nombre dit combien de hérissons dorment dans les cases voisines.',
    ['Marque les hérissons endormis avec le bouton Marquer.', 'Marque les hérissons endormis avec la touche X ou le clic droit.'],
    'Découvrir un nombre dont toutes les marques voisines sont posées ouvre ses autres voisines.',
    'Chaque grille est vérifiée par un solveur : elle se déduit logiquement, sans deviner.',
    ['', 'Au clavier : flèches pour viser, Entrée pour découvrir, X pour marquer.'],
  ],
  optionLevel: 'Niveau',
  levelFacile: 'Facile',
  levelMoyen: 'Moyen',
  levelDifficile: 'Difficile',
  toolbarUncover: 'Découvrir',
  toolbarMark: 'Marquer',
  counter: (remaining) => `Reste : ${remaining}`,
  initialStatus: (level) => `${level} : découvre une case.`,
  flagPlaced: 'Marque posée sur le champ.',
  flagRemoved: 'Marque retirée.',
  flaggedCell: 'Case marquée : retire la marque.',
  preparing: 'Le champ se prépare…',
  alreadyOpen: 'Case déjà ouverte.',
  stillHidden: 'Ce nombre garde des voisins cachés.',
  missingMarks: 'Encore des marques à poser.',
  wokeStatus: 'Un hérisson se réveille en douceur.',
  wonStatus: 'Bravo ! Champ entièrement découvert.',
  lostMessage: 'Un hérisson endormi s’est réveillé. Merci d’avoir joué en douceur.',
  wonMessage: 'Bravo ! Tu as découvert tout le champ sans réveiller les hérissons.',
  remainingOne: 'Encore 1 case à découvrir.',
  remainingMany: (remaining) => `Encore ${remaining} cases à découvrir.`,
  slideCancelled: 'Relâche sur une case.',
  bubbleChord: 'Ouvrir les voisines',
  bubbleUnmark: 'Retirer',
  bubbleFlagged: 'Marquée',
  bubbleMissingMarks: 'Marques à poser',
  bubbleStillHidden: 'Voisins cachés',
};

export const en: Texts = {
  title: 'Minesweeper',
  summary: 'Uncover the field without waking the sleeping hedgehogs, by reading the numbers.',
  learning: 'Logic and deduction: read the numbers, flag certain cells, advance without guessing.',
  rules: [
    'Hedgehogs sleep in the field: uncover the cells without waking them.',
    'The first uncovered cell is always safe and opens a whole area.',
    'A number says how many hedgehogs sleep in the neighboring cells.',
    ['Flag sleeping hedgehogs with the Mark button.', 'Flag sleeping hedgehogs with the X key or a right click.'],
    'Uncovering a number whose neighboring flags are all placed opens its other neighbors.',
    'Every grid is checked by a solver: it can be deduced by logic, with no guessing.',
    ['', 'On the keyboard: arrows to aim, Enter to uncover, X to flag.'],
  ],
  optionLevel: 'Level',
  levelFacile: 'Easy',
  levelMoyen: 'Medium',
  levelDifficile: 'Hard',
  toolbarUncover: 'Uncover',
  toolbarMark: 'Mark',
  counter: (remaining) => `Left: ${remaining}`,
  initialStatus: (level) => `${level}: uncover a cell.`,
  flagPlaced: 'Flag placed.',
  flagRemoved: 'Flag removed.',
  flaggedCell: 'Flagged cell: remove the flag.',
  preparing: 'Preparing the field…',
  alreadyOpen: 'Already open.',
  stillHidden: 'This number still hides neighbors.',
  missingMarks: 'More marks to place first.',
  wokeStatus: 'A hedgehog wakes up gently.',
  wonStatus: 'Bravo! Field fully uncovered.',
  lostMessage: 'A sleeping hedgehog woke up. Thanks for playing gently.',
  wonMessage: 'Bravo! You uncovered the whole field without waking the hedgehogs.',
  remainingOne: '1 cell left to uncover.',
  remainingMany: (remaining) => `${remaining} cells left to uncover.`,
  slideCancelled: 'Release on a cell.',
  bubbleChord: 'Open neighbors',
  bubbleUnmark: 'Remove',
  bubbleFlagged: 'Flagged',
  bubbleMissingMarks: 'Place more marks',
  bubbleStillHidden: 'Neighbors hidden',
};

/** The language shown to the player today. */
export const texts: Texts = fr;
