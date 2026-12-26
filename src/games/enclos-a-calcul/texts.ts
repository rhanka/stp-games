import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ToolId } from './layout';
import type { BestMap, FaultKind, HintReason, LevelId, ModeId } from './rules';

const pluralFr = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const pluralEn = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const formatTime = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60 < 10 ? '0' : ''}${s % 60}`;
};

export const fr = {
  title: 'Enclos à calcul',
  summary: 'Remplis la grille de 1 à N sans répétition ni erreur d’enclos.',
  learning: 'Déduire chaque chiffre grâce aux opérations et à l’élimination.',
  rules: [
    'Écris un chiffre de 1 à N dans chaque case, sans répétition par ligne ou colonne.',
    'Chaque enclos de pierre indique un résultat et un signe : +, −, ×, ÷ ou =.',
    'Dans un enclos en L, un chiffre peut revenir s’il change de ligne et de colonne.',
    'Pour − et ÷, l’enclos a deux cases et on part du plus grand chiffre.',
    [
      'Touche une case puis un chiffre en bas. Notes ajoute des pistes, Effacer vide la case.',
      'Déplace avec les flèches, choisis avec Entrée et annule avec X.',
    ],
  ] as Words[],
  level: {
    label: 'Niveau',
    facile: 'Facile',
    moyen: 'Moyen',
    difficile: 'Difficile',
  } satisfies Record<'label' | LevelId, string>,
  mode: {
    label: 'Partie',
    libre: 'Libre',
    jour: 'Du jour',
  } satisfies Record<'label' | ModeId, string>,
  view: 'Vue',
  tools: {
    notes: 'Notes',
    erase: 'Effacer',
    undo: 'Annuler',
    hint: 'Indice',
    reset: 'Vider',
  } satisfies Record<ToolId, string>,
  preparing: 'Taille des pierres…',
  start: 'Remplis chaque ligne et chaque enclos.',
  resumed: 'Partie reprise là où tu t’étais arrêté.',
  selectFirst: 'Choisis d’abord une case de la grille.',
  notesOn: 'Mode pistes activé.',
  notesOff: 'Mode pistes désactivé.',
  eraseFirst: 'Efface d’abord le chiffre de cette case.',
  placed: (d: number) => `Chiffre ${d} inscrit.`,
  noteToggled: (d: number) => `Piste ${d} modifiée.`,
  erased: 'Case effacée.',
  nothingUndo: 'Rien à annuler.',
  undone: 'Dernier geste annulé.',
  restarted: 'Grille vidée : tu peux repartir.',
  noHint: 'Plus d’indice sur cette grille.',
  penDone: 'Un enclos juste de plus.',
  puzzleLabel: 'Enclos',
  starsLabel: 'Étoiles',
  puzzleWon: (n: number, total: number, stars: number) =>
    `Grille ${n}/${total} réussie ! ${pluralFr(stars, 'étoile', 'étoiles')}.`,
  won: (total: number, stars: number, ms: number, best: boolean) =>
    `Bravo ! ${pluralFr(total, 'grille', 'grilles')} en ${formatTime(ms)}, ${pluralFr(stars, 'étoile', 'étoiles')}${best ? ', record !' : '.'}`,
  kept: (best: BestMap): string => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => {
        const entry = best[k]!;
        return `${fr.level[k]} ${pluralFr(entry.stars, 'étoile', 'étoiles')} (${formatTime(entry.ms)})`;
      });
    return parts.length > 0 ? `Meilleur : ${parts.join(', ')}.` : '';
  },
  fault: (kind: FaultKind): string => {
    if (kind === 'row') return 'Deux chiffres égaux sur la même ligne.';
    if (kind === 'column') return 'Deux chiffres égaux dans la même colonne.';
    if (kind === 'penFull') return 'Le calcul de cet enclos n’est pas bon.';
    if (kind === 'penImpossible') return 'Aucun chiffre ne finit cet enclos.';
    return 'Plus aucun chiffre ne va dans cette case.';
  },
  reason: (r: HintReason, digit: number, isElim: boolean, lineKind?: 'row' | 'column'): string => {
    if (r === 'error-digit') return `Ce ${digit} n’est pas à sa place.`;
    if (r === 'error-note') return `Tes pistes écartent le bon chiffre ici.`;
    if (r === 'single') return `Cet enclos impose le chiffre ${digit}.`;
    if (r === 'naked-single') return `Seul le ${digit} reste possible ici.`;
    if (r === 'pen-last') return `Il manque le ${digit} dans cet enclos.`;
    if (r === 'hidden-single') return `Le ${digit} n’a que cette place sur la ligne.`;
    if (r === 'pen-domain') return isElim ? `Le calcul de l’enclos écarte le ${digit}.` : `Seul le ${digit} convient dans l’enclos.`;
    if (r === 'locked-line') return isElim ? `L’enclos réserve le ${digit} sur cette ligne.` : `L’enclos réserve un chiffre : place ${digit}.`;
    if (r === 'naked-pair') return isElim ? `Une paire écarte le ${digit} ici.` : `Une paire ne laisse que le ${digit} ici.`;
    if (r === 'prime-factor') return isElim ? `Le produit réserve 3 et 6 : écarte ${digit}.` : `Le produit impose le ${digit} ici.`;
    if (r === 'line-sum') return `La somme de la ligne impose le ${digit}.`;
    if (r === 'line-conflict') {
      const where = lineKind === 'column' ? 'une colonne' : 'une ligne';
      return isElim ? `Le ${digit} bloque ${where}.` : `Seul le ${digit} laisse ${where} valide.`;
    }
    return isElim ? `Le ${digit} bloque un enclos voisin.` : `Seul le ${digit} laisse un enclos valide.`;
  },
  cursorCell: (row: number, col: number, digit: number, clue: string) =>
    `Ligne ${row}, colonne ${col}, ${digit > 0 ? `chiffre ${digit}` : 'vide'}, enclos ${clue}.`,
  cursorDigit: (d: number) => `Touche ${d}.`,
  cursorTool: (tool: ToolId) => `${fr.tools[tool]}.`,
  tutorial: [
    { text: 'Touche la case marquée 1= pour la choisir.', keys: 'Va sur la case 1= et appuie sur Entrée.' },
    { text: 'Touche la touche 1 pour y inscrire le 1.', keys: 'Va sur la touche 1 et appuie sur Entrée.' },
    { text: 'Touche Notes pour écrire de petits chiffres.', keys: 'Choisis Notes pour écrire des pistes.' },
    { text: 'Touche Indice pour voir le prochain coup sûr.', keys: 'Choisis Indice pour voir le prochain coup sûr.' },
  ],
};

export const en: typeof fr = {
  title: 'Number Pens',
  summary: 'Fill the grid from 1 to N with no repeat or pen mistake.',
  learning: 'Deduce every digit with arithmetic and elimination.',
  rules: [
    'Write a digit from 1 to N in each cell, with no repeat in any row or column.',
    'Each stone pen shows a target and a sign: +, −, ×, ÷ or =.',
    'Inside an L-shaped pen, a digit may repeat if row and column differ.',
    'For − and ÷, a pen holds two cells and starts from the larger digit.',
    [
      'Tap a cell then a digit below. Notes adds pencil marks, Erase clears a cell.',
      'Move with the arrows, choose with Enter and undo with X.',
    ],
  ],
  level: {
    label: 'Level',
    facile: 'Easy',
    moyen: 'Medium',
    difficile: 'Hard',
  },
  mode: {
    label: 'Game',
    libre: 'Free',
    jour: 'Daily',
  },
  view: 'View',
  tools: {
    notes: 'Notes',
    erase: 'Erase',
    undo: 'Undo',
    hint: 'Hint',
    reset: 'Reset',
  },
  preparing: 'Cutting stones…',
  start: 'Fill every row and every stone pen.',
  resumed: 'Round resumed where you left off.',
  selectFirst: 'Choose a cell on the grid first.',
  notesOn: 'Pencil mode on.',
  notesOff: 'Pencil mode off.',
  eraseFirst: 'Erase the digit in this cell first.',
  placed: (d) => `Digit ${d} placed.`,
  noteToggled: (d) => `Note ${d} updated.`,
  erased: 'Cell cleared.',
  nothingUndo: 'Nothing to undo.',
  undone: 'Last action undone.',
  restarted: 'Grid cleared to start again.',
  noHint: 'No hints left on this grid.',
  penDone: 'One more pen solved.',
  puzzleLabel: 'Pen',
  starsLabel: 'Stars',
  puzzleWon: (n, total, stars) =>
    `Grid ${n}/${total} solved! ${pluralEn(stars, 'star', 'stars')}.`,
  won: (total, stars, ms, best) =>
    `Well done! ${pluralEn(total, 'grid', 'grids')} in ${formatTime(ms)}, ${pluralEn(stars, 'star', 'stars')}${best ? ', new record!' : '.'}`,
  kept: (best) => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => {
        const entry = best[k]!;
        return `${en.level[k]} ${pluralEn(entry.stars, 'star', 'stars')} (${formatTime(entry.ms)})`;
      });
    return parts.length > 0 ? `Best: ${parts.join(', ')}.` : '';
  },
  fault: (kind) => {
    if (kind === 'row') return 'Two equal digits in the same row.';
    if (kind === 'column') return 'Two equal digits in the same column.';
    if (kind === 'penFull') return 'The result of this pen is wrong.';
    if (kind === 'penImpossible') return 'No digit can finish this pen.';
    return 'No digit can fit in this cell.';
  },
  reason: (r, digit, isElim, lineKind) => {
    if (r === 'error-digit') return `This ${digit} is out of place.`;
    if (r === 'error-note') return `Your notes rule out the right digit here.`;
    if (r === 'single') return `This pen forces digit ${digit}.`;
    if (r === 'naked-single') return `Only ${digit} remains possible here.`;
    if (r === 'pen-last') return `This pen needs ${digit} here.`;
    if (r === 'hidden-single') return `Only this cell can hold ${digit} on the line.`;
    if (r === 'pen-domain') return isElim ? `This pen rules out ${digit} here.` : `Only ${digit} fits inside this pen.`;
    if (r === 'locked-line') return isElim ? `This pen locks ${digit} on this line.` : `This pen locks a digit: place ${digit}.`;
    if (r === 'naked-pair') return isElim ? `A pair rules out ${digit} here.` : `A pair leaves only ${digit} here.`;
    if (r === 'prime-factor') return isElim ? `This product reserves 3 and 6: drop ${digit}.` : `This product forces ${digit} here.`;
    if (r === 'line-sum') return `The line sum forces digit ${digit}.`;
    if (r === 'line-conflict') {
      const where = lineKind === 'column' ? 'a column' : 'a row';
      return isElim ? `Digit ${digit} breaks ${where}.` : `Only ${digit} keeps ${where} valid.`;
    }
    return isElim ? `Digit ${digit} breaks a nearby pen.` : `Only ${digit} keeps nearby pens valid.`;
  },
  cursorCell: (row, col, digit, clue) =>
    `Row ${row}, column ${col}, ${digit > 0 ? `digit ${digit}` : 'empty'}, pen ${clue}.`,
  cursorDigit: (d) => `Key ${d}.`,
  cursorTool: (tool) => `${en.tools[tool]}.`,
  tutorial: [
    { text: 'Tap the cell marked 1= to select it.', keys: 'Move to the 1= cell and press Enter.' },
    { text: 'Tap key 1 to write 1 in that cell.', keys: 'Move to key 1 and press Enter.' },
    { text: 'Tap Notes to write small pencil digits.', keys: 'Choose Notes to write small pencil digits.' },
    { text: 'Tap Hint to show the next forced move.', keys: 'Choose Hint to show the next forced move.' },
  ],
};

export const texts = spoken({ fr, en });
