import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

const pluralFr = (n: number, one: string, many: string): string => (n === 1 ? `${n} ${one}` : `${n} ${many}`);
const pluralEn = (n: number, one: string, many: string): string => (n === 1 ? `${n} ${one}` : `${n} ${many}`);
const shortCombos = (combos: readonly string[], count: number): string =>
  count <= 3 ? combos.join(', ') : `${combos.slice(0, 3).join(', ')} (+${count - 3})`;

export const fr = {
  title: 'Sommes croisées',
  summary: 'Remplis les cases blanches de 1 à 9 pour atteindre chaque somme sans doublon.',
  learning: 'Déduire par croisement de sommes et combinaisons de chiffres distincts, sans deviner.',
  rules: [
    'Chaque pierre fendue montre la somme de sa rangée (en haut à droite) et de sa colonne (en bas à gauche).',
    'Écris un chiffre de 1 à 9 dans chaque case blanche. Le 0 n’existe jamais.',
    'Dans une même série continue, tous les chiffres sont différents.',
    'Touche une pierre fendue pour surligner sa série et voir les combinaisons restantes.',
    'Active « Crayon » pour noter tes candidats dans une case avant de choisir.',
    'Une partie enchaîne trois grilles. Les indices sont limités pour laisser le plaisir de déduire.',
    ['', 'Au clavier : flèches pour bouger, Entrée pour poser, X pour effacer ou annuler.'],
  ] as Words[],
  levelLabel: 'Niveau',
  levels: ['Facile', 'Moyen', 'Difficile'] as string[],
  viewLabel: 'Vue',
  views: ['2D', '3D'] as string[],
  buttons: {
    pencil: 'Crayon',
    erase: 'Effacer',
    hint: 'Indice',
  },
  stageNames: [
    'L’angle', 'La diagonale', 'Le coin', 'La marche',
    'L’escalier', 'Le pont', 'L’octogone', 'La croix',
    'Le bastion', 'L’arche', 'Le donjon', 'Le cadran',
  ] as string[],
  stageCount: (current: number, total: number): string => `${current}/${total}`,
  kept: (stars: string, num: number): string => (num === 1 ? `${stars} étoile gagnée` : `${stars} étoiles gagnées`),
  outcomeWon: (starsText: string, starsNum: number, movesText: string, movesNum: number): string =>
    `Gagné ! ${starsNum === 1 ? `${starsText} étoile` : `${starsText} étoiles`} en ${movesNum === 1 ? `${movesText} coup` : `${movesText} coups`}.`,
  clueCombos: (sum: number, combos: readonly string[], count: number): string =>
    count === 0 ? `${sum} : aucune combinaison.` : `${sum} : ${shortCombos(combos, count)}`,
  hintLine: {
    pickCell: ['Choisis une case blanche ou une pierre.', 'Flèches pour choisir, Entrée pour poser.'] as Words,
    pencilOn: ['Mode crayon actif : note tes candidats.', 'Mode crayon : Entrée note un candidat.'] as Words,
  },
  status: {
    ready: (cells: number): string => `Remplis les ${pluralFr(cells, 'case', 'cases')} de 1 à 9.`,
    resumed: 'Partie reprise exactement où tu étais.',
    damaged: 'Sauvegarde illisible : nouvelle grille.',
    selected: (row: number, col: number): string => `Case (${row}, ${col}) choisie.`,
    placed: (digit: number, left: number): string =>
      left === 0 ? `Chiffre ${digit} posé.` : `${digit} posé. Encore ${pluralFr(left, 'case', 'cases')}.`,
    erased: 'Case effacée.',
    noted: (digit: number): string => `Candidat ${digit} basculé.`,
    pencilMode: (on: boolean): string => (on ? 'Crayon activé : note des candidats.' : 'Crayon rangé : pose des chiffres.'),
    undone: 'Dernier coup annulé.',
    noUndo: 'Rien à annuler.',
    runDone: 'Série réussie !',
    stageClear: (_name: string): string => 'Grille terminée !',
    repeatInRun: 'Doublon interdit dans cette série.',
    runWrongSum: (got: number, want: number): string => `Somme ${got} au lieu de ${want}.`,
    runImpossible: (sum: number): string => `Somme ${sum} devenue impossible.`,
    hintsSpent: 'Aucun indice restant pour cette partie.',
    hintLeft: (left: number): string =>
      left === 0 ? 'Dernier indice utilisé.' : `${pluralFr(left, 'indice restant', 'indices restants')}.`,
    hintApplied: 'Indice posé sur la grille.',
    hintNone: 'Tout est déjà cohérent.',
    hintUnique: (sum: number, len: number, left: number): string =>
      `${sum} en ${pluralFr(len, 'case', 'cases')} : une seule famille (${left}).`,
    hintLast: (sum: number, digit: number, left: number): string =>
      `Dernière case pour ${sum} : ${digit} (${left}).`,
    hintCross: (digit: number, left: number): string =>
      `Croisement forcé : essaie ${digit} (${left}).`,
    hintFilter: (digit: number, left: number): string =>
      `Par élimination de série : ${digit} (${left}).`,
    hintPair: (digit: number, left: number): string =>
      `Par équilibre croisé : ${digit} (${left}).`,
    hintError: 'Corrige d’abord la case fautive.',
  },
  hintShort: {
    unique: (sum: number, digit: number): string => `Somme unique ${sum} : place ${digit}.`,
    last: (sum: number, digit: number): string => `Dernière case pour ${sum} : ${digit}.`,
    cross: (digit: number): string => `Seul chiffre commun ici : ${digit}.`,
    filter: (digit: number): string => `Les séries imposent ${digit} ici.`,
    pair: (digit: number): string => `Par croisement : essaie ${digit}.`,
    error: 'Cette case contredit sa série.',
  },
  tutorial: [
    { text: 'Touche cette case blanche pour la choisir.', keys: 'Flèches jusqu’à cette case, puis Entrée.' },
    { text: 'Touche le chiffre 9 pour le poser.', keys: 'Choisis le 9 avec les flèches, puis Entrée.' },
    { text: 'Active « Crayon » pour noter tes candidats.', keys: 'Active « Crayon » avec Entrée.' },
    { text: 'Demande un indice si tu bloques.', keys: 'Va sur « Indice », puis Entrée.' },
    { text: 'Annule un coup avec ce bouton.', keys: 'Va sur « Annuler », puis Entrée.' },
  ],
};

export const en: typeof fr = {
  title: 'Crossed Sums',
  summary: 'Fill every white cell with 1 to 9 so each run meets its sum without repeats.',
  learning: 'Deduce digits by crossing sums and distinct-digit sets, without guessing.',
  rules: [
    'Each split stone shows the sum of its row (top right) and column (bottom left).',
    'Write a digit from 1 to 9 in every white cell. Never use 0.',
    'Digits inside the same continuous run must all be different.',
    'Tap a split stone to highlight its run and see remaining valid combinations.',
    'Turn on “Pencil” to note candidate digits inside a cell before deciding.',
    'A round links three grids. Hints are capped so they cannot finish a round alone.',
    ['', 'With the keyboard: arrows move, Enter places, X clears or undoes.'],
  ],
  levelLabel: 'Level',
  levels: ['Easy', 'Medium', 'Hard'],
  viewLabel: 'View',
  views: ['2D', '3D'],
  buttons: {
    pencil: 'Pencil',
    erase: 'Erase',
    hint: 'Hint',
  },
  stageNames: [
    'The Corner', 'The Diagonal', 'The Notch', 'The Step',
    'The Stair', 'The Bridge', 'The Octagon', 'The Cross',
    'The Keep', 'The Arch', 'The Tower', 'The Dial',
  ],
  stageCount: (current, total) => `${current}/${total}`,
  kept: (stars, num) => (num === 1 ? `${stars} star earned` : `${stars} stars earned`),
  outcomeWon: (starsText, starsNum, movesText, movesNum) =>
    `You won! ${starsNum === 1 ? `${starsText} star` : `${starsText} stars`} in ${movesNum === 1 ? `${movesText} move` : `${movesText} moves`}.`,
  clueCombos: (sum, combos, count) =>
    count === 0 ? `${sum}: no option left.` : `${sum}: ${shortCombos(combos, count)}`,
  hintLine: {
    pickCell: ['Pick a white cell or a split stone.', 'Arrows move, Enter places a digit.'],
    pencilOn: ['Pencil mode on: toggle candidates.', 'Pencil mode: Enter toggles candidates.'],
  },
  status: {
    ready: (cells) => `Fill the ${pluralEn(cells, 'cell', 'cells')} from 1 to 9.`,
    resumed: 'Round resumed right where you left off.',
    damaged: 'Unreadable save: fresh grid started.',
    selected: (row, col) => `Cell (${row}, ${col}) selected.`,
    placed: (digit, left) =>
      left === 0 ? `Placed ${digit}.` : `Placed ${digit}. ${pluralEn(left, 'cell', 'cells')} left.`,
    erased: 'Cell cleared.',
    noted: (digit) => `Candidate ${digit} toggled.`,
    pencilMode: (on) => (on ? 'Pencil on: note candidate digits.' : 'Pencil off: place final digits.'),
    undone: 'Last move undone.',
    noUndo: 'Nothing to undo.',
    runDone: 'Run complete!',
    stageClear: (name) => `${name} cleared!`,
    repeatInRun: 'Duplicate digit in this run.',
    runWrongSum: (got, want) => `Sum is ${got} instead of ${want}.`,
    runImpossible: (sum) => `Sum ${sum} can no longer be reached.`,
    hintsSpent: 'No hints left for this round.',
    hintLeft: (left) =>
      left === 0 ? 'Last hint used.' : `${pluralEn(left, 'hint', 'hints')} left.`,
    hintApplied: 'Hint placed on the board.',
    hintNone: 'Everything looks consistent.',
    hintUnique: (sum, len, left) =>
      `${sum} in ${pluralEn(len, 'cell', 'cells')}: unique set (${left}).`,
    hintLast: (sum, digit, left) =>
      `Last cell for ${sum}: ${digit} (${left}).`,
    hintCross: (digit, left) =>
      `Forced crossing: try ${digit} (${left}).`,
    hintFilter: (digit, left) =>
      `Run elimination: ${digit} (${left}).`,
    hintPair: (digit, left) =>
      `Cross balance: ${digit} (${left}).`,
    hintError: 'Fix the marked cell first.',
  },
  hintShort: {
    unique: (sum, digit) => `Unique sum ${sum}: place ${digit}.`,
    last: (sum, digit) => `Last cell for ${sum}: ${digit}.`,
    cross: (digit) => `Only shared digit here: ${digit}.`,
    filter: (digit) => `Runs force ${digit} here.`,
    pair: (digit) => `Cross balance gives ${digit}.`,
    error: 'This cell breaks its run.',
  },
  tutorial: [
    { text: 'Tap this white cell to pick it.', keys: 'Arrows to this cell, then press Enter.' },
    { text: 'Tap digit 9 to place it.', keys: 'Pick 9 with the arrows, then press Enter.' },
    { text: 'Turn on “Pencil” to note candidates.', keys: 'Turn on “Pencil” with Enter.' },
    { text: 'Ask for a hint if stuck.', keys: 'Move to “Hint”, then press Enter.' },
    { text: 'Undo a move with this button.', keys: 'Move to “Undo”, then press Enter.' },
  ],
};

export const texts = spoken({ fr, en });
