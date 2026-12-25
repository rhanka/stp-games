/** All texts of Cinq fois cinq in French and English. No betting, casino or money words. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import { FIGURE_POINTS, type FigureId, LEVEL_CONFIG } from './rules';

const pts = (figure: FigureId) => FIGURE_POINTS[figure];

export const fr = {
  title: 'Cinq fois cinq',
  summary: 'Place 25 cartes une par une sur une grille 5 × 5 pour former les dix plus belles lignes.',
  learning: 'Anticiper les combinaisons sur deux axes et évaluer ce qui reste possible.',
  rules: [
    'On tire 25 cartes une par une dans un jeu de 52. Chaque carte posée dans une case libre y reste pour la partie.',
    'Les cinq lignes et les cinq colonnes sont comptées dès qu’elles sont pleines, puis additionnées à la fin.',
    `Barème : Paire ${pts('pair')}, Deux paires ${pts('twoPairs')}, Brelan ${pts('three')}, Suite ${pts('straight')}, `
      + `Couleur ${pts('flush')}, Plein ${pts('full')}, Carré ${pts('four')}, Suite couleur ${pts('straightFlush')}.`,
    'Dans une Suite, l’as vaut 1 (A-2-3-4-5) ou se place après le roi (10-V-D-R-A), jamais au milieu.',
    `Facile : 3 cartes suivantes visibles, objectif ${LEVEL_CONFIG.facile.target}, Annuler une fois par carte (3 max). `
      + `Moyen : 1 carte visible, objectif ${LEVEL_CONFIG.moyen.target}. Difficile : carte en main seule, objectif ${LEVEL_CONFIG.difficile.target}.`,
    'Une partie sous l’objectif est terminée et ton score compte quand même. Indice est proposé deux fois par partie.',
    ['Touche une case libre ou glisse la carte depuis ta main.', ''],
    ['', 'Au clavier : flèches et Entrée pour poser ; X pour annuler en mode Facile.'],
    'En 3D, fais glisser le tapis pour tourner autour de la table.',
    ['', 'La vue au clavier : Maj et flèches pour tourner, Début (Home) pour revenir, V pour passer en 2D.'],
  ] as Words[],
  view: 'Vue',
  mode: { label: 'Partie', free: 'Libre', daily: 'Du jour' },
  level: { label: 'Niveau', names: ['Facile', 'Moyen', 'Difficile'] },
  figures: {
    none: 'Rien',
    pair: 'Paire',
    twoPairs: 'Deux paires',
    three: 'Brelan',
    straight: 'Suite',
    flush: 'Couleur',
    full: 'Plein',
    four: 'Carré',
    straightFlush: 'Suite couleur',
  } as Readonly<Record<FigureId, string>>,
  shortFigures: {
    none: 'Libre',
    pair: 'Paire',
    twoPairs: '2 paires',
    three: 'Brelan',
    straight: 'Suite',
    flush: 'Couleur',
    full: 'Plein',
    four: 'Carré',
    straightFlush: 'Suite c.',
  } as Readonly<Record<FigureId, string>>,
  lineNow: {
    none: 'Rien',
    pair: 'Paire',
    twoPairs: '2 paires',
    three: 'Brelan',
    straight: 'Suite',
    flush: 'Couleur',
    full: 'Plein',
    four: 'Carré',
    straightFlush: 'Suite c.',
  } as Readonly<Record<FigureId, string>>,
  rowShort: (index: number) => `L${index + 1}`,
  colShort: (index: number) => `C${index + 1}`,
  rowName: (index: number) => `ligne ${index + 1}`,
  colName: (index: number) => `colonne ${index + 1}`,
  handLabel: 'En main',
  nextLabel: 'À venir',
  packLabel: 'Paquet',
  scoreLabel: (score: number, target: number) => `${score} / ${target}`,
  start: 'Pose la carte en main dans une case libre.',
  nextCard: (card: string, left: number) => `${card} en main (${left} restante${left > 1 ? 's' : ''}).`,
  placed: (card: string, row: number, col: number) => `${card} en ligne ${row + 1}, colonne ${col + 1}.`,
  madeLine: (card: string, name: string, figure: string, points: number) => `${card} : ${name}, ${figure} (+${points}).`,
  squareInfo: (row: number, col: number, rowText: string, colText: string) =>
    `L${row + 1} : ${rowText} · C${col + 1} : ${colText}`,
  occupied: (card: string, row: number, col: number) => `${card} déjà posé en L${row + 1}, C${col + 1}.`,
  previewPair: (now: string, best: string) => (now === best ? now : `${now} → ${best}`),
  undone: (left: number) => `Carte reprise (${left} annulation${left > 1 ? 's' : ''} restante${left > 1 ? 's' : ''}).`,
  noUndo: 'Annuler n’est pas disponible ici.',
  undoLimit: 'Tu as déjà utilisé tes trois annulations.',
  undoOnce: 'Tu peux reprendre une seule carte à la suite.',
  nothingToUndo: 'Aucune carte à reprendre.',
  hintAt: (row: number, col: number, left: number) => `Indice : L${row + 1}, C${col + 1} (${left} restant${left > 1 ? 's' : ''}).`,
  noHint: 'Plus d’indice disponible dans cette partie.',
  damaged: 'Ta partie était abîmée. On en commence une neuve !',
  won: (score: number, target: number) => `Objectif atteint : ${score} points sur ${target} !`,
  finished: (score: number, target: number) => `Partie terminée : ${score} points (objectif ${target}).`,
  summaryTitle: 'Bilan des dix lignes',
  totalLabel: 'Total',
  targetShort: 'Objectif',
  buttons: { undo: 'Annuler', hint: 'Indice' },
  kept: (f: number, m: number, d: number) => {
    const parts: string[] = [];
    if (f > 0) parts.push(`Facile ${f}`);
    if (m > 0) parts.push(`Moyen ${m}`);
    if (d > 0) parts.push(`Difficile ${d}`);
    return parts.length ? `Meilleurs scores : ${parts.join(', ')}.` : '';
  },
  tutorial: [
    ['Touche une case libre pour poser ta carte.', 'Choisis une case libre avec les flèches et Entrée.'],
    ['Pose ce 7 à côté de l’autre pour faire une paire.', 'Mets ce 7 près de l’autre pour faire une paire.'],
    ['Touche Indice pour voir la meilleure case.', 'Choisis Indice pour voir la meilleure case.'],
  ] as readonly (readonly [string, string])[],
};

export const en: typeof fr = {
  title: 'Five by Five',
  summary: 'Place 25 cards one by one on a 5 × 5 grid to build the ten strongest lines.',
  learning: 'Planning patterns across two axes and judging what can still be completed.',
  rules: [
    'You draw 25 cards one by one from a pack of 52. Each card placed in a free square stays there for the round.',
    'All five rows and five columns are scored as soon as they are full, then added together at the end.',
    `Scale: Pair ${pts('pair')}, Two pairs ${pts('twoPairs')}, Three of a kind ${pts('three')}, Straight ${pts('straight')}, `
      + `One suit ${pts('flush')}, Full house ${pts('full')}, Four of a kind ${pts('four')}, Suit straight ${pts('straightFlush')}.`,
    'In a Straight, the ace counts low (A-2-3-4-5) or high (10-J-Q-K-A), never in the middle.',
    `Easy: 3 next cards shown, target ${LEVEL_CONFIG.facile.target}, Undo once per card (3 max). `
      + `Medium: 1 next card shown, target ${LEVEL_CONFIG.moyen.target}. Hard: card in hand only, target ${LEVEL_CONFIG.difficile.target}.`,
    'A round below the target is finished and your score still counts. Hint can be used twice per round.',
    ['Tap a free square or drag the card from your hand.', ''],
    ['', 'With the keyboard: arrows and Enter to place; X to undo in Easy mode.'],
    'In 3D, drag the cloth to turn around the table.',
    ['', 'The view with the keyboard: Shift and arrows to turn, Home to come back, V for 2D.'],
  ],
  view: 'View',
  mode: { label: 'Round', free: 'Free', daily: 'Daily' },
  level: { label: 'Level', names: ['Easy', 'Medium', 'Hard'] },
  figures: {
    none: 'None',
    pair: 'Pair',
    twoPairs: 'Two pairs',
    three: 'Three of a kind',
    straight: 'Straight',
    flush: 'One suit',
    full: 'Full house',
    four: 'Four of a kind',
    straightFlush: 'Suit straight',
  },
  shortFigures: {
    none: 'Open',
    pair: 'Pair',
    twoPairs: '2 pairs',
    three: '3 kind',
    straight: 'Straight',
    flush: 'One suit',
    full: 'Full',
    four: '4 kind',
    straightFlush: 'Suit str.',
  },
  lineNow: {
    none: 'None',
    pair: 'Pair',
    twoPairs: '2 pairs',
    three: '3 kind',
    straight: 'Straight',
    flush: 'One suit',
    full: 'Full',
    four: '4 kind',
    straightFlush: 'Suit str.',
  },
  rowShort: (index) => `R${index + 1}`,
  colShort: (index) => `C${index + 1}`,
  rowName: (index) => `row ${index + 1}`,
  colName: (index) => `column ${index + 1}`,
  handLabel: 'In hand',
  nextLabel: 'Next',
  packLabel: 'Pack',
  scoreLabel: (score, target) => `${score} / ${target}`,
  start: 'Place the card in hand on a free square.',
  nextCard: (card, left) => `${card} in hand (${left} left).`,
  placed: (card, row, col) => `${card} in row ${row + 1}, column ${col + 1}.`,
  madeLine: (card, name, figure, points) => `${card}: ${name}, ${figure} (+${points}).`,
  squareInfo: (row, col, rowText, colText) =>
    `R${row + 1}: ${rowText} · C${col + 1}: ${colText}`,
  occupied: (card, row, col) => `${card} is already in R${row + 1}, C${col + 1}.`,
  previewPair: (now, best) => (now === best ? now : `${now} → ${best}`),
  undone: (left) => `Card taken back (${left} undo${left > 1 ? 's' : ''} left).`,
  noUndo: 'Undo is not available at this level.',
  undoLimit: 'You already used all three undos.',
  undoOnce: 'You can only take back one card in a row.',
  nothingToUndo: 'No card to take back.',
  hintAt: (row, col, left) => `Hint: R${row + 1}, C${col + 1} (${left} left).`,
  noHint: 'No hints left in this round.',
  damaged: 'Your round was damaged. Starting a fresh one!',
  won: (score, target) => `Target reached: ${score} out of ${target}!`,
  finished: (score, target) => `Round finished: ${score} points (target ${target}).`,
  summaryTitle: 'Ten-line summary',
  totalLabel: 'Total',
  targetShort: 'Target',
  buttons: { undo: 'Undo', hint: 'Hint' },
  kept: (f, m, d) => {
    const parts: string[] = [];
    if (f > 0) parts.push(`Easy ${f}`);
    if (m > 0) parts.push(`Medium ${m}`);
    if (d > 0) parts.push(`Hard ${d}`);
    return parts.length ? `Best scores: ${parts.join(', ')}.` : '';
  },
  tutorial: [
    ['Tap a free square to place your card.', 'Choose a free square with arrows and Enter.'],
    ['Put this 7 next to the other to make a pair.', 'Place this 7 next to the other for a pair.'],
    ['Tap Hint to see the best square.', 'Choose Hint to see the best square.'],
  ],
};

export const texts = spoken({ fr, en });
