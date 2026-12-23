/**
 * Every text the player can read, in French and in English. The game uses `fr` for now.
 *
 * A status fits on one line of the shell, MAX_STATUS characters at most. An explanation fits in the hint panel
 * and a label on its button. texts.test.ts measures all of them, in both languages.
 */
import type { Words } from '../../core/words';
import type { BoxPlace, Unit } from './rules';
import type { Level } from './techniques';

export const MAX_STATUS = 38;

export type SymbolMode = 'digits' | 'shapes';

/** How to write a value in a sentence. */
export interface SymbolWords {
  name: string;
  /** With its article. */
  the: string;
  many: string;
}

type ByMode = Record<SymbolMode, string>;

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  options: {
    size: string;
    level: string;
    symbols: string;
    conflicts: string;
    levels: Record<Level, string>;
    symbolModes: ByMode;
    shown: string;
    hidden: string;
  };
  /** Button labels, one entry for each line. */
  keys: {
    notes: string[];
    digitFirst: Record<SymbolMode, string[]>;
    undo: string[];
    hint: string[];
    erase: string[];
    close: string[];
    apply: Record<'place' | 'eliminate' | 'mistake' | 'reveal', string[]>;
  };
  symbol(mode: SymbolMode, value: number): SymbolWords;
  /** Without an article: "ligne 3". `place` is given for a box. */
  unit(kind: Unit['kind'], index: number, place: BoxPlace | null): string;
  status: {
    start: ByMode;
    cellChosen: ByMode;
    cellChosenForNotes: ByMode;
    cellFirst: string;
    toolFirst: ByMode;
    toolReady(symbol: SymbolWords): string;
    eraserReady: string;
    cellFirstAgain: ByMode;
    notesOn: string;
    notesOff: string;
    noteAdded(symbol: SymbolWords): string;
    noteRemoved(symbol: SymbolWords): string;
    notesUpdated: string;
    placed(symbol: SymbolWords): string;
    already(symbol: SymbolWords): string;
    given: string;
    filled: string;
    erased: string;
    nothingToErase: string;
    undone: string;
    nothingToUndo: string;
    conflict(symbol: SymbolWords, unit: string): string;
    fullButWrong: string;
    won: string;
    hint: Record<'nakedSingle' | 'hiddenSingle' | 'lockedCandidates' | 'nakedPair' | 'mistake' | 'reveal', string>;
  };
  outcome: string;
  explain: {
    nakedSingle(symbol: SymbolWords, mode: SymbolMode, direct: boolean): string;
    hiddenSingle(symbol: SymbolWords, unit: Unit['kind'], unitName: string, direct: boolean): string;
    lockedCandidates(symbol: SymbolWords, unit: Unit['kind'], unitName: string, cleaned: Unit['kind'], cleanedName: string): string;
    nakedPair(first: SymbolWords, second: SymbolWords, unit: Unit['kind'], unitName: string): string;
    mistake(symbol: SymbolWords): string;
    reveal: string;
  };
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

const FR_SHAPES = ['rond', 'carré', 'triangle', 'losange'];
const frThe = (kind: Unit['kind'], name: string) => `${kind === 'box' ? 'le' : 'la'} ${name}`;

export const fr: Texts = {
  title: 'Sudoku',
  summary: 'Remplis la grille de 4 × 4, 6 × 6 ou 9 × 9, à ton rythme.',
  learning: 'Logique et déduction : chaque indice nomme une technique et montre pourquoi elle marche.',
  rules: [
    'Chaque ligne, chaque colonne et chaque bloc contient chaque symbole une seule fois.',
    'Choisis une case, puis un symbole : il s’écrit dans cette case.',
    '« Chiffre d’abord » : choisis un symbole, puis les cases où le poser. Le même bouton quitte ce mode.',
    'Notes écrit de petits symboles d’essai. Annuler revient en arrière, sans limite.',
    'Indice explique le prochain pas. C’est toi qui décides de le jouer.',
    ['', 'Clavier : les flèches déplacent le cadre. Entrée sur une case mène aux boutons, Entrée sur un bouton le choisit. Retour arrière efface.'],
  ],
  options: {
    size: 'Taille',
    level: 'Niveau',
    symbols: 'Symboles',
    conflicts: 'Symboles en double',
    levels: { easy: 'Facile', medium: 'Moyen', hard: 'Difficile' },
    symbolModes: { shapes: 'Formes', digits: 'Chiffres' },
    shown: 'Marqués d’une croix',
    hidden: 'Non marqués',
  },
  keys: {
    notes: ['Notes'],
    digitFirst: { digits: ['Chiffre', 'd’abord'], shapes: ['Forme', 'd’abord'] },
    undo: ['Annuler'],
    hint: ['Indice'],
    erase: ['Effacer'],
    close: ['Fermer'],
    apply: { place: ['Placer'], eliminate: ['Noter'], mistake: ['Effacer'], reveal: ['Révéler'] },
  },
  symbol(mode, value) {
    const name = mode === 'shapes' ? FR_SHAPES[value - 1] : String(value);
    return { name, the: `le ${name}`, many: mode === 'shapes' ? `${name}s` : name };
  },
  unit(kind, index, place) {
    if (!place) return `${kind === 'row' ? 'ligne' : 'colonne'} ${index + 1}`;
    if (place.vertical === 'middle' && place.horizontal === 'centre') return 'bloc central';
    const vertical = { top: 'en haut', middle: 'au milieu', bottom: 'en bas' }[place.vertical];
    const horizontal = { left: 'à gauche', centre: 'au centre', right: 'à droite' }[place.horizontal];
    return `bloc ${vertical} ${horizontal}`;
  },
  status: {
    start: { digits: 'Choisis une case, puis un chiffre.', shapes: 'Choisis une case, puis une forme.' },
    cellChosen: { digits: 'Choisis un chiffre pour cette case.', shapes: 'Choisis une forme pour cette case.' },
    cellChosenForNotes: { digits: 'Choisis un chiffre à noter ici.', shapes: 'Choisis une forme à noter ici.' },
    cellFirst: 'Choisis d’abord une case.',
    toolFirst: { digits: 'Choisis un chiffre, puis des cases.', shapes: 'Choisis une forme, puis des cases.' },
    toolReady: ({ name }) => `${capital(name)} prêt : choisis des cases.`,
    eraserReady: 'Gomme prête : choisis des cases.',
    cellFirstAgain: { digits: 'De nouveau : la case, puis le chiffre.', shapes: 'De nouveau : la case, puis la forme.' },
    notesOn: 'Notes activées.',
    notesOff: 'Notes désactivées.',
    noteAdded: ({ name }) => `Note ajoutée : ${name}.`,
    noteRemoved: ({ name }) => `Note retirée : ${name}.`,
    notesUpdated: 'Notes mises à jour.',
    placed: ({ name }) => `${capital(name)} posé.`,
    already: ({ name }) => `Il y a déjà un ${name} dans la case.`,
    given: 'Case de départ : elle ne change pas.',
    filled: 'Case remplie : efface-la pour noter.',
    erased: 'Case effacée.',
    nothingToErase: 'Case vide : rien à effacer.',
    undone: 'Coup annulé.',
    nothingToUndo: 'Rien à annuler.',
    conflict: ({ many }, unit) => `Deux ${many}, ${unit}.`,
    fullButWrong: 'Grille pleine, mais une erreur reste.',
    won: 'Bravo, la grille est terminée !',
    hint: {
      nakedSingle: 'Indice : case nue.',
      hiddenSingle: 'Indice : case cachée.',
      lockedCandidates: 'Indice : candidats alignés.',
      nakedPair: 'Indice : paire nue.',
      mistake: 'Indice : une case à revoir.',
      reveal: 'Indice : révéler une case ?',
    },
  },
  outcome: 'La grille est terminée !',
  explain: {
    nakedSingle: ({ the }, mode, direct) =>
      `Ici, seul ${the} convient. ` +
      (mode === 'shapes' ? 'Les autres formes sont déjà' : 'Les autres chiffres sont déjà') +
      ' dans sa ligne, sa colonne ou son bloc' +
      (direct ? ' : regarde les cases encadrées.' : ', ou retirés par les indices précédents.'),
    hiddenSingle: ({ the, many }, unit, name, direct) =>
      `Dans ${frThe(unit, name)}, ${the} n’a qu’une place : cette case. Les ${many} encadrés bloquent les autres` +
      (direct ? '.' : ', avec les indices précédents.'),
    lockedCandidates: ({ the }, unit, name, cleaned, cleanedName) =>
      `Dans ${frThe(unit, name)}, ${the} ne va que dans les cases encadrées, ` +
      `toutes dans ${frThe(cleaned, cleanedName)}. On le retire des cases en pointillé.`,
    nakedPair: (first, second, unit, name) =>
      `Dans ${frThe(unit, name)}, les deux cases encadrées se partagent ${first.the} et ${second.the}. ` +
      'On les retire des cases en pointillé.',
    mistake: ({ the }) =>
      `Ce n’est pas grave : ${the} de cette case n’est pas le bon. Efface-le, puis regarde bien autour.`,
    reveal: 'Aucune technique que je connais ne marche ici, et tes cases sont justes. Veux-tu que je révèle la case marquée ?',
  },
};

const EN_SHAPES = ['circle', 'square', 'triangle', 'diamond'];

export const en: Texts = {
  title: 'Sudoku',
  summary: 'Fill the 4 × 4, 6 × 6 or 9 × 9 grid, at your own pace.',
  learning: 'Logic and deduction: each hint names a technique and shows why it works.',
  rules: [
    'Each row, each column and each box holds every symbol exactly once.',
    'Choose a cell, then a symbol: it is written in that cell.',
    '“Digit first”: choose a symbol, then the cells to put it in. The same button leaves this mode.',
    'Notes writes small trial symbols. Undo goes back, without limit.',
    'Hint explains the next step. You decide whether to play it.',
    ['', 'Keyboard: arrows move the frame. Enter on a cell leads to the buttons, Enter on a button chooses it. Backspace erases.'],
  ],
  options: {
    size: 'Size',
    level: 'Level',
    symbols: 'Symbols',
    conflicts: 'Repeated symbols',
    levels: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
    symbolModes: { shapes: 'Shapes', digits: 'Digits' },
    shown: 'Marked with a cross',
    hidden: 'Not marked',
  },
  keys: {
    notes: ['Notes'],
    digitFirst: { digits: ['Digit', 'first'], shapes: ['Shape', 'first'] },
    undo: ['Undo'],
    hint: ['Hint'],
    erase: ['Erase'],
    close: ['Close'],
    apply: { place: ['Place it'], eliminate: ['Note it'], mistake: ['Erase'], reveal: ['Reveal'] },
  },
  symbol(mode, value) {
    const name = mode === 'shapes' ? EN_SHAPES[value - 1] : String(value);
    return { name, the: `the ${name}`, many: `${name}s` };
  },
  unit(kind, index, place) {
    if (!place) return `${kind === 'row' ? 'row' : 'column'} ${index + 1}`;
    if (place.vertical === 'middle' && place.horizontal === 'centre') return 'central box';
    return `${place.vertical}-${place.horizontal} box`;
  },
  status: {
    start: { digits: 'Choose a cell, then a digit.', shapes: 'Choose a cell, then a shape.' },
    cellChosen: { digits: 'Choose a digit for this cell.', shapes: 'Choose a shape for this cell.' },
    cellChosenForNotes: { digits: 'Choose a digit to note here.', shapes: 'Choose a shape to note here.' },
    cellFirst: 'Choose a cell first.',
    toolFirst: { digits: 'Choose a digit, then cells.', shapes: 'Choose a shape, then cells.' },
    toolReady: ({ name }) => `${capital(name)} ready: choose cells.`,
    eraserReady: 'Eraser ready: choose cells.',
    cellFirstAgain: { digits: 'Back to: the cell, then the digit.', shapes: 'Back to: the cell, then the shape.' },
    notesOn: 'Notes on.',
    notesOff: 'Notes off.',
    noteAdded: ({ name }) => `Note added: ${name}.`,
    noteRemoved: ({ name }) => `Note removed: ${name}.`,
    notesUpdated: 'Notes updated.',
    placed: ({ name }) => `${capital(name)} placed.`,
    already: ({ name }) => `This cell already has a ${name}.`,
    given: 'Starting cell: it does not change.',
    filled: 'Filled cell: erase it to take notes.',
    erased: 'Cell erased.',
    nothingToErase: 'Empty cell: nothing to erase.',
    undone: 'Move undone.',
    nothingToUndo: 'Nothing to undo.',
    conflict: ({ many }, unit) => `Two ${many}, ${unit}.`,
    fullButWrong: 'Full grid, but one mistake remains.',
    won: 'Well done, the grid is complete!',
    hint: {
      nakedSingle: 'Hint: naked single.',
      hiddenSingle: 'Hint: hidden single.',
      lockedCandidates: 'Hint: locked candidates.',
      nakedPair: 'Hint: naked pair.',
      mistake: 'Hint: a cell to look at again.',
      reveal: 'Hint: reveal a cell?',
    },
  },
  outcome: 'The grid is complete!',
  explain: {
    nakedSingle: ({ the }, mode, direct) =>
      `Only ${the} fits here. The other ${mode} are already in its row, column or box` +
      (direct ? ': look at the framed cells.' : ', or were removed by earlier hints.'),
    hiddenSingle: ({ the, many }, _unit, name, direct) =>
      `In the ${name}, ${the} has one place left: this cell. The framed ${many} block the others` +
      (direct ? '.' : ', together with earlier hints.'),
    lockedCandidates: ({ the }, _unit, name, _cleaned, cleanedName) =>
      `In the ${name}, ${the} only fits in the framed cells. ` +
      `They are all in the ${cleanedName}, so it leaves the dashed cells.`,
    nakedPair: (first, second, _unit, name) =>
      `In the ${name}, the two framed cells share ${first.the} and ${second.the}. Both leave the dashed cells.`,
    mistake: ({ the }) => `No harm done: ${the} in this cell is not the right one. Erase it, then look around it.`,
    reveal: 'No technique I know works here, and your cells are right. Shall I reveal the marked cell?',
  },
};

/** The language of the game. */
export const texts: Texts = fr;
